#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/../.env"

usage() {
  cat <<'USAGE'
Usage: refresh-local-db.sh [options]

Refresh the local database from a prod snapshot or from a pre-made dump / archive.

Options:
  -f, --dump-file PATH   Restore only (no prod connection). PATH may be:
                         - A pg_dump custom-format .dump file; for partial data, expect
                           a sibling directory: strip ".dump" and add "-partial.d/"
                           with load-partial.sql and CSVs.
                         - A .tar.gz, .tgz, .tar, or .zip bundle (see partial handoff
                           below). Extracted to a temp directory for restore.
  -h, --help             Show this help.

Partial handoff: after a partial snapshot from prod, a .tar.gz bundle is created next
to the .dump (same basename + "-partial-bundle.tar.gz") containing the dump and the
*-partial.d/ folder. Share that single file; recipients use -f on the archive.

Environment: configure DB_* in .env. PROD_* is required only when creating a new dump
from prod (not when using --dump-file).

PostgreSQL clients: install PostgreSQL 16 and ensure pg_dump is on PATH, or set PG_BIN
in .env to the bin directory. On Windows (Git Bash), use a Unix-style path such as
/c/Program Files/PostgreSQL/16/bin
USAGE
}

EXPLICIT_DUMP_FILE=''
while [[ $# -gt 0 ]]; do
  case "$1" in
    -f | --dump-file)
      EXPLICIT_DUMP_FILE="${2:-}"
      if [[ -z "${EXPLICIT_DUMP_FILE}" ]]; then
        echo 'Error: --dump-file requires a path'
        exit 1
      fi
      shift 2
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      echo "Error: unknown option: $1"
      usage
      exit 1
      ;;
  esac
done

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Error: .env file not found at ${ENV_FILE}"
  exit 1
fi

set -a
eval "$(grep -E '^[A-Za-z_][A-Za-z_0-9]*=' "${ENV_FILE}")"
set +a

REQUIRED_LOCAL_VARS=(DB_HOST DB_NAME DB_USERNAME)
for var in "${REQUIRED_LOCAL_VARS[@]}"; do
  if [[ -z "${!var:-}" ]]; then
    echo "Error: ${var} is not set in .env"
    exit 1
  fi
done

require_prod_vars() {
  local var
  local prod_vars=(PROD_DB_HOST PROD_DB_NAME PROD_DB_USERNAME PROD_DB_PASSWORD)
  for var in "${prod_vars[@]}"; do
    if [[ -z "${!var:-}" ]]; then
      echo "Error: ${var} is not set in .env (required to pull a new dump from prod)"
      exit 1
    fi
  done
}

PROD_DB_PORT="${PROD_DB_PORT:-5432}"
DB_PORT="${DB_PORT:-5432}"
DEFAULT_DUMP_FILE="/tmp/sdet-analytics-prod.dump"
DUMP_FILE="${DEFAULT_DUMP_FILE}"
PARTIAL_DIR=''
EXTRACT_TMP=''
BUNDLE_TAR=''

cleanup_extract_tmp() {
  if [[ -n "${EXTRACT_TMP:-}" ]]; then
    rm -rf "${EXTRACT_TMP}"
  fi
}
trap cleanup_extract_tmp EXIT

PARTIAL_DIR_FOR_DUMP() {
  # foo.dump -> foo-partial.d (directory of CSVs + load-partial.sql)
  local base="${1%.dump}"
  echo "${base}-partial.d"
}

# Approximate whole days since file mtime (no perl; works on macOS, Linux, Git Bash).
file_age_days() {
  local f="$1"
  local now_sec mt_sec
  now_sec=$(date +%s)
  if stat -c %Y "${f}" >/dev/null 2>&1; then
    mt_sec=$(stat -c %Y "${f}")
  else
    mt_sec=$(stat -f %m "${f}")
  fi
  echo $(((now_sec - mt_sec) / 86400))
}

resolve_pg_bin() {
  local d
  for d in "${PG_BIN:-}" "${PG16_BIN:-}"; do
    if [[ -n "${d}" ]] && [[ -d "${d}" ]] && [[ -x "${d}/pg_dump" ]]; then
      echo "${d}"
      return 0
    fi
  done
  if command -v pg_dump >/dev/null 2>&1; then
    dirname "$(command -v pg_dump)"
    return 0
  fi
  for d in \
    '/opt/homebrew/opt/postgresql@16/bin' \
    '/usr/local/opt/postgresql@16/bin' \
    '/c/Program Files/PostgreSQL/16/bin' \
    '/c/Program Files (x86)/PostgreSQL/16/bin'; do
    if [[ -x "${d}/pg_dump" ]]; then
      echo "${d}"
      return 0
    fi
  done
  return 1
}

extract_archive_to() {
  local archive="$1"
  local dest="$2"
  case "${archive}" in
    *.zip)
      unzip -q -o "${archive}" -d "${dest}"
      ;;
    *.tar.gz | *.tgz)
      tar xzf "${archive}" -C "${dest}"
      ;;
    *.tar)
      tar xf "${archive}" -C "${dest}"
      ;;
    *)
      echo "Error: unsupported archive type: ${archive}"
      exit 1
      ;;
  esac
}

resolve_dump_from_extract() {
  local root="$1"
  local found
  found=$(find "${root}" -type f -name '*.dump' 2>/dev/null | head -1)
  if [[ -z "${found}" ]]; then
    echo 'Error: archive does not contain a .dump file'
    exit 1
  fi
  echo "${found}"
}

resolve_partial_dir_from_extract() {
  local root="$1"
  local load_sql
  load_sql=$(find "${root}" -type f -name 'load-partial.sql' 2>/dev/null | head -1)
  if [[ -n "${load_sql}" ]]; then
    dirname "${load_sql}"
  fi
}

if [[ -n "${EXPLICIT_DUMP_FILE}" ]]; then
  RAW_DUMP_ARG="$(cd "$(dirname "${EXPLICIT_DUMP_FILE}")" && pwd)/$(basename "${EXPLICIT_DUMP_FILE}")"
  if [[ ! -f "${RAW_DUMP_ARG}" ]]; then
    echo "Error: file not found: ${RAW_DUMP_ARG}"
    exit 1
  fi
  case "${RAW_DUMP_ARG}" in
    *.tar.gz | *.tgz | *.tar | *.zip)
      EXTRACT_TMP=$(mktemp -d)
      echo "    Extracting archive to ${EXTRACT_TMP}..."
      extract_archive_to "${RAW_DUMP_ARG}" "${EXTRACT_TMP}"
      DUMP_FILE=$(resolve_dump_from_extract "${EXTRACT_TMP}")
      PARTIAL_DIR=$(resolve_partial_dir_from_extract "${EXTRACT_TMP}")
      PARTIAL_DIR="${PARTIAL_DIR:-}"
      ;;
    *)
      DUMP_FILE="${RAW_DUMP_ARG}"
      PARTIAL_DIR="$(PARTIAL_DIR_FOR_DUMP "${DUMP_FILE}")"
      ;;
  esac
else
  PARTIAL_DIR="$(PARTIAL_DIR_FOR_DUMP "${DUMP_FILE}")"
fi

ALLOWED_LOCAL_HOSTS="localhost 127.0.0.1 ::1"
IS_LOCAL=false
for host in ${ALLOWED_LOCAL_HOSTS}; do
  if [[ "${DB_HOST}" == "${host}" ]]; then
    IS_LOCAL=true
    break
  fi
done
if [[ "${IS_LOCAL}" == false ]]; then
  echo "Error: DB_HOST '${DB_HOST}' is not a localhost address."
  echo "       This script only targets local databases to prevent accidental production writes."
  echo "       Allowed hosts: ${ALLOWED_LOCAL_HOSTS}"
  exit 1
fi

if ! PG_BIN="$(resolve_pg_bin)"; then
  echo 'Error: PostgreSQL 16 client tools not found.'
  echo '       Install PostgreSQL 16, add its bin directory to PATH, or set PG_BIN in .env'
  echo '       (directory containing pg_dump). On Windows Git Bash try:'
  echo "       export PG_BIN='/c/Program Files/PostgreSQL/16/bin'"
  exit 1
fi

echo '==> Refreshing local database...'
if [[ -z "${EXPLICIT_DUMP_FILE}" ]]; then
  echo "    Source (read-only): ${PROD_DB_HOST:-?}/${PROD_DB_NAME:-?}"
else
  echo "    Source: dump file (no prod connection)"
fi
echo "    Target (local):     ${DB_HOST}/${DB_NAME}"
echo "    WARNING: This will DROP and recreate the local database '${DB_NAME}'."
echo ''

SKIP_DUMP=false
DUMP_KIND='' # full | partial

if [[ -n "${EXPLICIT_DUMP_FILE}" ]]; then
  SKIP_DUMP=true
  if [[ -f "${PARTIAL_DIR}/load-partial.sql" ]]; then
    DUMP_KIND='partial'
  else
    DUMP_KIND='full'
  fi
  if [[ -n "${EXTRACT_TMP}" ]]; then
    echo "    Using archive:     ${RAW_DUMP_ARG}"
    echo "    Extracted .dump: ${DUMP_FILE}"
  else
    echo "    Using dump file: ${DUMP_FILE}"
  fi
  if [[ "${DUMP_KIND}" == partial ]]; then
    echo "    Partial data:    ${PARTIAL_DIR}/"
  fi
  echo ''
elif [[ -f "${DUMP_FILE}" ]]; then
  DUMP_AGE=$(file_age_days "${DUMP_FILE}")
  DUMP_SIZE=$(du -h "${DUMP_FILE}" | cut -f1)
  echo "    Existing dump found: ${DUMP_FILE} (${DUMP_SIZE}, ${DUMP_AGE} day(s) old)"
  read -rp "    Use existing dump? [Y/n] " answer
  if [[ "${answer}" =~ ^[Nn] ]]; then
    echo ''
  else
    SKIP_DUMP=true
    if [[ -f "${PARTIAL_DIR}/load-partial.sql" ]]; then
      DUMP_KIND='partial'
    else
      DUMP_KIND='full'
    fi
    echo ''
  fi
fi

if [[ "${SKIP_DUMP}" == false ]]; then
  require_prod_vars
  PROD_DB_SSLMODE="${PROD_DB_SSLMODE:-require}"
  PROD_CONN="postgresql://${PROD_DB_USERNAME}:${PROD_DB_PASSWORD}@${PROD_DB_HOST}:${PROD_DB_PORT}/${PROD_DB_NAME}?sslmode=${PROD_DB_SSLMODE}"

  echo '    New snapshot from prod:'
  read -rp "    (1) Full dump  (2) Partial (recent rows in large tables) [1/2] " dump_mode
  if [[ "${dump_mode}" == 2 ]]; then
    DUMP_KIND='partial'
    while true; do
      read -rp "    How many days of data for the large tables? (integer) " partial_days
      if [[ "${partial_days}" =~ ^[0-9]+$ ]] && [[ "${partial_days}" -gt 0 ]]; then
        break
      fi
      echo '      Enter a positive integer.'
    done
    echo ''
  else
    DUMP_KIND='full'
    echo ''
  fi

  if [[ "${DUMP_KIND}" == full ]]; then
    echo '==> Taking read-only snapshot of prod database (this may take several minutes)...'
    START_TIME=$(date +%s)

    PGSSLMODE="${PROD_DB_SSLMODE}" "${PG_BIN}/pg_dump" \
      "${PROD_CONN}" \
      --format=custom \
      --no-owner \
      --no-privileges \
      --verbose \
      --file="${DUMP_FILE}"

    END_TIME=$(date +%s)
    DUMP_SIZE=$(du -h "${DUMP_FILE}" | cut -f1)
    echo "==> Snapshot complete in $((END_TIME - START_TIME))s (${DUMP_SIZE})"
    rm -rf "${PARTIAL_DIR}"
    echo ''
  else
    # Partial: full schema + all table data except large tables; those rows come from CSVs.
    # test_results_failure_groupings is included so FKs match filtered test_results.
    echo '==> Taking partial snapshot from prod (base dump + filtered CSVs, may take several minutes)...'
    START_TIME=$(date +%s)
    rm -rf "${PARTIAL_DIR}"
    mkdir -p "${PARTIAL_DIR}"

    EXCLUDE_DATA=(
      --exclude-table-data=public.api_test_results
      --exclude-table-data=public.ui_test_results
      --exclude-table-data=ui_tests.test_batches
      --exclude-table-data=ui_tests.test_results
      --exclude-table-data=ui_tests.test_results_failure_groupings
    )

    PGSSLMODE="${PROD_DB_SSLMODE}" "${PG_BIN}/pg_dump" \
      "${PROD_CONN}" \
      --format=custom \
      --no-owner \
      --no-privileges \
      --verbose \
      "${EXCLUDE_DATA[@]}" \
      --file="${DUMP_FILE}"

    # shellcheck disable=SC2016
    PARTIAL_DAYS_SQL="${partial_days}::int * INTERVAL '1 day'"

    PGSSLMODE="${PROD_DB_SSLMODE}" PGPASSWORD="${PROD_DB_PASSWORD}" "${PG_BIN}/psql" \
      -h "${PROD_DB_HOST}" \
      -p "${PROD_DB_PORT}" \
      -U "${PROD_DB_USERNAME}" \
      -d "${PROD_DB_NAME}" \
      -v ON_ERROR_STOP=1 \
      -c "COPY (
        SELECT * FROM public.api_test_results
        WHERE COALESCE(batch_time, time_of_test_run) >= CURRENT_TIMESTAMP - (${PARTIAL_DAYS_SQL})
      ) TO STDOUT WITH (FORMAT csv, HEADER true)" \
      >"${PARTIAL_DIR}/api_test_results.csv"

    PGSSLMODE="${PROD_DB_SSLMODE}" PGPASSWORD="${PROD_DB_PASSWORD}" "${PG_BIN}/psql" \
      -h "${PROD_DB_HOST}" \
      -p "${PROD_DB_PORT}" \
      -U "${PROD_DB_USERNAME}" \
      -d "${PROD_DB_NAME}" \
      -v ON_ERROR_STOP=1 \
      -c "COPY (
        SELECT * FROM public.ui_test_results
        WHERE COALESCE(batch_time, time_of_test_run) >= CURRENT_TIMESTAMP - (${PARTIAL_DAYS_SQL})
      ) TO STDOUT WITH (FORMAT csv, HEADER true)" \
      >"${PARTIAL_DIR}/ui_test_results.csv"

    # One psql session: materialize batches in a temp table, then CSV all ui_tests.* from it.
    # Separate invocations can see different snapshots and break test_results_batch_uid_fkey.
    PGSSLMODE="${PROD_DB_SSLMODE}" PGPASSWORD="${PROD_DB_PASSWORD}" "${PG_BIN}/psql" \
      -h "${PROD_DB_HOST}" \
      -p "${PROD_DB_PORT}" \
      -U "${PROD_DB_USERNAME}" \
      -d "${PROD_DB_NAME}" \
      -v ON_ERROR_STOP=1 \
      <<EOSQL
CREATE TEMP TABLE _sdet_refresh_partial_batches AS
  SELECT * FROM ui_tests.test_batches
  WHERE start_time >= CURRENT_TIMESTAMP - (${PARTIAL_DAYS_SQL});

\copy (SELECT * FROM _sdet_refresh_partial_batches) TO '${PARTIAL_DIR}/test_batches.csv' WITH (FORMAT csv, HEADER true)
\copy (SELECT tr.* FROM ui_tests.test_results tr WHERE tr.batch_uid IS NULL OR tr.batch_uid IN (SELECT uid FROM _sdet_refresh_partial_batches)) TO '${PARTIAL_DIR}/test_results.csv' WITH (FORMAT csv, HEADER true)
\copy (SELECT fg.* FROM ui_tests.test_results_failure_groupings fg WHERE EXISTS (SELECT 1 FROM ui_tests.test_results tr WHERE tr.uid = fg.test_result_uid AND (tr.batch_uid IS NULL OR tr.batch_uid IN (SELECT uid FROM _sdet_refresh_partial_batches)))) TO '${PARTIAL_DIR}/test_results_failure_groupings.csv' WITH (FORMAT csv, HEADER true)
EOSQL

    cat >"${PARTIAL_DIR}/load-partial.sql" <<LOADSQL
-- Loaded after pg_restore of base dump; paths are relative to this file's directory.
-- Order respects FKs: test_batches before test_results; failure_groupings last.
BEGIN;
\\copy ui_tests.test_batches FROM 'test_batches.csv' CSV HEADER
\\copy public.api_test_results FROM 'api_test_results.csv' CSV HEADER
\\copy public.ui_test_results FROM 'ui_test_results.csv' CSV HEADER
\\copy ui_tests.test_results FROM 'test_results.csv' CSV HEADER
\\copy ui_tests.test_results_failure_groupings FROM 'test_results_failure_groupings.csv' CSV HEADER
COMMIT;
LOADSQL

    END_TIME=$(date +%s)
    DUMP_SIZE=$(du -h "${DUMP_FILE}" | cut -f1)
    PARTIAL_SIZE=$(du -sh "${PARTIAL_DIR}" | cut -f1)
    BUNDLE_TAR="$(dirname "$DUMP_FILE")/$(basename "${DUMP_FILE%.dump}")-partial-bundle.tar.gz"
    tar czf "${BUNDLE_TAR}" -C "$(dirname "$DUMP_FILE")" \
      "$(basename "$DUMP_FILE")" \
      "$(basename "$PARTIAL_DIR")"
    BUNDLE_SIZE=$(du -h "${BUNDLE_TAR}" | cut -f1)
    echo "==> Partial snapshot complete in $((END_TIME - START_TIME))s (dump ${DUMP_SIZE}, partial ${PARTIAL_SIZE})"
    echo "    Handoff archive: ${BUNDLE_TAR} (${BUNDLE_SIZE})"
    echo "    (unpackaged paths: ${DUMP_FILE} + ${PARTIAL_DIR}/)"
    echo ''
  fi
fi

# Prod dump used PGSSLMODE=require; local Postgres usually has no TLS. Reset libpq env.
unset PGSSLMODE
unset PGPASSWORD
export PGSSLMODE="${DB_SSLMODE:-disable}"
if [[ -n "${DB_PASSWORD:-}" ]]; then
  export PGPASSWORD="${DB_PASSWORD}"
fi

read -rp "==> Drop and recreate local database '${DB_NAME}' now? [y/N] " drop_answer
if [[ ! "${drop_answer}" =~ ^[Yy]$ ]]; then
  echo 'Aborted.'
  exit 1
fi
echo ''

echo "==> Dropping local database '${DB_NAME}'..."
if "${PG_BIN}/dropdb" \
  --host="${DB_HOST}" \
  --port="${DB_PORT}" \
  --username="${DB_USERNAME}" \
  --maintenance-db=postgres \
  --if-exists \
  --force \
  "${DB_NAME}"; then
  :
else
  echo '    dropdb --force failed; attempting to terminate connections and drop...'
  if ! "${PG_BIN}/psql" \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --username="${DB_USERNAME}" \
    --dbname=postgres \
    --set=ON_ERROR_STOP=1 \
    --command="SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB_NAME}' AND pid <> pg_backend_pid();" >/dev/null; then
    echo "Error: Unable to terminate existing connections to '${DB_NAME}'."
    echo '       Close any apps connected to the local DB and retry.'
    exit 1
  fi

  "${PG_BIN}/dropdb" \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --username="${DB_USERNAME}" \
    --maintenance-db=postgres \
    --if-exists \
    "${DB_NAME}"
fi
echo ''

echo "==> Creating local database '${DB_NAME}'..."
"${PG_BIN}/createdb" \
  --host="${DB_HOST}" \
  --port="${DB_PORT}" \
  --username="${DB_USERNAME}" \
  "${DB_NAME}"
echo ''

echo '==> Restoring snapshot into local database...'
START_TIME=$(date +%s)

"${PG_BIN}/pg_restore" \
  --host="${DB_HOST}" \
  --port="${DB_PORT}" \
  --username="${DB_USERNAME}" \
  --dbname="${DB_NAME}" \
  --no-owner \
  --no-privileges \
  --verbose \
  "${DUMP_FILE}"

if [[ -f "${PARTIAL_DIR}/load-partial.sql" ]]; then
  echo ''
  echo '==> Loading partial table data (CSV)...'
  (
    cd "${PARTIAL_DIR}"
    "${PG_BIN}/psql" \
      --host="${DB_HOST}" \
      --port="${DB_PORT}" \
      --username="${DB_USERNAME}" \
      --dbname="${DB_NAME}" \
      -v ON_ERROR_STOP=1 \
      -f load-partial.sql
  )
fi

END_TIME=$(date +%s)
echo "==> Restore complete in $((END_TIME - START_TIME))s"
echo ''

echo '==> Disabling scheduled runs in local database...'
SCHEDULED_RUNS_TABLES=(
  "ui_tests.scheduled_runs"
  "api_tests.scheduled_runs"
  "ui_tests_legacy.scheduled_runs"
)
for t in "${SCHEDULED_RUNS_TABLES[@]}"; do
  "${PG_BIN}/psql" \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --username="${DB_USERNAME}" \
    --dbname="${DB_NAME}" \
    --tuples-only \
    --no-align \
    --command="SELECT to_regclass('${t}')" 2>/dev/null | grep -q "${t##*.}" && {
    "${PG_BIN}/psql" \
      --host="${DB_HOST}" \
      --port="${DB_PORT}" \
      --username="${DB_USERNAME}" \
      --dbname="${DB_NAME}" \
      --command="UPDATE ${t} SET enabled = FALSE WHERE enabled = TRUE"
    echo "    -> Disabled all scheduled runs in ${t}"
  } || {
    echo "    -> Table ${t} does not exist, skipping."
  }
done
echo ''

echo "==> Done! Local database '${DB_NAME}' has been refreshed from prod."
if [[ -n "${EXTRACT_TMP}" ]]; then
  echo "    Source archive: ${RAW_DUMP_ARG}"
fi
echo "    Dump file used: ${DUMP_FILE}"
if [[ -n "${BUNDLE_TAR}" ]]; then
  echo "    Handoff archive: ${BUNDLE_TAR}"
fi
if [[ -d "${PARTIAL_DIR}" ]] && [[ -f "${PARTIAL_DIR}/load-partial.sql" ]] && [[ -z "${EXTRACT_TMP}" ]]; then
  echo "    Partial data dir: ${PARTIAL_DIR}"
fi
if [[ -z "${EXTRACT_TMP}" ]]; then
  RM_LIST=("${DUMP_FILE}")
  if [[ -n "${PARTIAL_DIR}" ]] && [[ -d "${PARTIAL_DIR}" ]]; then
    RM_LIST+=("${PARTIAL_DIR}")
  fi
  if [[ -n "${BUNDLE_TAR}" ]]; then
    RM_LIST+=("${BUNDLE_TAR}")
  fi
  echo "    To free disk space: rm -rf ${RM_LIST[*]}"
else
  echo '    Extracted files were removed from the temp directory.'
fi
