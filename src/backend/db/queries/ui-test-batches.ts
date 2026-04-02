import { and, desc, eq, gte, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { LogCategory, logError } from '../../../utils/log-util.js';
import { db } from '../index.js';
import { uiTestsSchemaTestBatches } from '../schema.js';

/** Format timestamptz as UTC ISO string for API responses. Exported for use in ui-test-results-v2. */
export const toUtcIso = (col: PgColumn) =>
  sql<string>`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/**
 * Fetches TAAP test batches from the last 7 days (wall clock), ordered by most recent first.
 * Uses `CURRENT_TIMESTAMP`, not `MAX(start_time)`, so one bad future-dated batch cannot hide
 * every real run from the Test Runs / UI 2.0 list.
 */
export async function getTaapUiTestBatches(
  typeOfRun?: string,
  visibleInReporting?: boolean,
) {
  try {
    const conditions = [
      gte(
        uiTestsSchemaTestBatches.startTime,
        sql`(CURRENT_TIMESTAMP - INTERVAL '7 days')`,
      ),
    ];
    if (typeOfRun) {
      conditions.push(eq(uiTestsSchemaTestBatches.typeOfRun, typeOfRun));
    }
    if (visibleInReporting !== undefined) {
      conditions.push(
        eq(uiTestsSchemaTestBatches.visibleInReporting, visibleInReporting),
      );
    }

    const batches = await db
      .select({
        startTime: toUtcIso(uiTestsSchemaTestBatches.startTime),
        environment: uiTestsSchemaTestBatches.environment,
        typeOfRun: uiTestsSchemaTestBatches.typeOfRun,
        branch: uiTestsSchemaTestBatches.branch,
        uid: uiTestsSchemaTestBatches.uid,
        testCount: uiTestsSchemaTestBatches.testCount,
        visibleInReporting: uiTestsSchemaTestBatches.visibleInReporting,
      })
      .from(uiTestsSchemaTestBatches)
      .where(and(...conditions))
      .orderBy(desc(uiTestsSchemaTestBatches.startTime));

    // Convert startTime to string format for API consistency
    return batches.map((batch) => ({
      start_time: batch.startTime,
      environment: batch.environment || null,
      type_of_run: batch.typeOfRun || null,
      branch: batch.branch || null,
      uid: batch.uid,
      test_count: batch.testCount || 0,
      visible_in_reporting: batch.visibleInReporting,
    }));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP test batches: ${(error as Error).message}`,
    );
    throw error;
  }
}

export interface GetTestBatchFilters {
  suite?: string[];
  product?: string[];
  manager?: string[];
  label?: string[];
  rootCause?: string[];
  assignedTo?: string[];
  reviewed?: string[];
}

/**
 * Get consolidated test batch info and stats in a single query.
 *
 * Batch metadata (start_time, environment, type_of_run, branch, test_count) comes
 * from ui_tests.test_batches.
 *
 * Pipeline status counts (queued, dispatched, running) are derived from first
 * attempts only (earliest queued_time per test_uid), so reruns never inflate
 * these counters.
 *
 * Result counts (passed, failed) reflect the current state of each unique test
 * (latest attempt by queued_time). A test is:
 *   PASSED      – end_time is set, passed = true
 *   FAILED      – end_time is set, passed = false
 *
 * For tests_ran / tests_passed / tests_failed (used for pass-rate calculations),
 * only the most recent *finished* result per test_uid is considered, so an
 * in-progress rerun does not affect the numbers until it finishes.
 *
 * tests_rerunning counts tests that have at least one finished attempt AND a
 * currently in-progress attempt in the same batch.
 *
 * Duration is calculated from first attempts only (earliest queued_time per
 * test_uid): MIN(start_time) to MAX(end_time).
 *
 * When optional filters are provided, all counts are scoped to only the
 * matching test_uids. Info-level filters (suite, product, manager, label)
 * restrict via ui_tests.test_info / products / managers / labels joins.
 * Result-level filters (rootCause, assignedTo, reviewed) restrict to tests
 * whose latest finished result matches the criteria.
 */
export async function getTestBatch(
  batchUid: string,
  filters?: GetTestBatchFilters,
) {
  try {
    const hasInfoFilters = !!(
      filters?.suite?.length ||
      filters?.product?.length ||
      filters?.manager?.length ||
      filters?.label?.length
    );
    const hasResultFilters = !!(
      filters?.rootCause?.length ||
      filters?.assignedTo?.length ||
      filters?.reviewed?.length
    );
    const hasAnyFilters = hasInfoFilters || hasResultFilters;

    const toSqlList = (values: string[]) =>
      sql.join(
        values.map((v) => sql`${v}`),
        sql`, `,
      );

    const suiteCondition = filters?.suite?.length
      ? sql`AND EXISTS (
          SELECT 1 FROM ui_tests.test_info _ti
          WHERE _ti.uid = _tr.test_uid AND _ti.suite IN (${toSqlList(filters.suite)})
        )`
      : sql``;

    const productCondition = filters?.product?.length
      ? sql`AND EXISTS (
          SELECT 1 FROM ui_tests.test_info _ti2
          WHERE _ti2.uid = _tr.test_uid AND _ti2.product IN (${toSqlList(filters.product)})
        )`
      : sql``;

    const managerCondition = filters?.manager?.length
      ? sql`AND EXISTS (
          SELECT 1 FROM ui_tests.test_info _ti3
          JOIN products _p ON _p.slug_1 = _ti3.product
          JOIN managers _m ON _m.uid = _p.manager_uid
          WHERE _ti3.uid = _tr.test_uid AND _m.name IN (${toSqlList(filters.manager)})
        )`
      : sql``;

    const labelCondition = filters?.label?.length
      ? sql`AND EXISTS (
          SELECT 1 FROM ui_tests.test_labels _tl
          JOIN labels _l ON _l.uid = _tl.label_uid
          WHERE _tl.test_uid = _tr.test_uid AND _l.name IN (${toSqlList(filters.label)})
        )`
      : sql``;

    const rootCauseCondition = filters?.rootCause?.length
      ? sql`AND COALESCE(NULLIF(_sub.root_cause, ''), 'UNASSIGNED') IN (${toSqlList(filters.rootCause)})`
      : sql``;

    const assignedToCondition = filters?.assignedTo?.length
      ? sql`AND COALESCE(NULLIF(_sub.assigned_to, ''), 'UNASSIGNED') IN (${toSqlList(filters.assignedTo)})`
      : sql``;

    const reviewedCondition = filters?.reviewed?.length
      ? sql`AND _sub.mark_as_reviewed::text IN (${toSqlList(filters.reviewed)})`
      : sql``;

    const filteredUidsCte = hasAnyFilters
      ? sql`
        filtered_test_uids AS (
          SELECT DISTINCT _tr.test_uid
          FROM ui_tests.test_results _tr
          WHERE _tr.batch_uid = ${batchUid}
          ${suiteCondition}
          ${productCondition}
          ${managerCondition}
          ${labelCondition}
          ${
            hasResultFilters
              ? sql`
              AND _tr.test_uid IN (
                SELECT _sub.test_uid FROM (
                  SELECT test_uid, root_cause, assigned_to, mark_as_reviewed,
                    ROW_NUMBER() OVER (
                      PARTITION BY test_uid ORDER BY queued_time DESC, end_time DESC
                    ) AS rn
                  FROM ui_tests.test_results
                  WHERE batch_uid = ${batchUid} AND end_time IS NOT NULL
                ) _sub
                WHERE _sub.rn = 1
                ${rootCauseCondition}
                ${assignedToCondition}
                ${reviewedCondition}
              )`
              : sql``
          }
        ),
        filtered_count AS (
          SELECT COUNT(*)::int AS test_count FROM filtered_test_uids
        ),`
      : sql``;

    const testUidFilter = hasAnyFilters
      ? sql`AND test_uid IN (SELECT test_uid FROM filtered_test_uids)`
      : sql``;

    const rTestUidFilter = hasAnyFilters
      ? sql`AND r.test_uid IN (SELECT test_uid FROM filtered_test_uids)`
      : sql``;

    const testCountColumn = hasAnyFilters
      ? sql`fc.test_count`
      : sql`b.test_count`;

    const filteredCountJoin = hasAnyFilters
      ? sql`CROSS JOIN filtered_count fc`
      : sql``;

    const result = await db.execute(sql`
      WITH ${filteredUidsCte}
      latest_per_test AS (
        SELECT
          test_uid,
          passed,
          dispatched_at,
          start_time,
          end_time,
          ROW_NUMBER() OVER (
            PARTITION BY test_uid
            ORDER BY queued_time DESC, end_time DESC NULLS FIRST
          ) AS rn
        FROM ui_tests.test_results
        WHERE batch_uid = ${batchUid}
        ${testUidFilter}
      ),
      latest_finished AS (
        SELECT
          test_uid,
          passed,
          mark_as_reviewed,
          assigned_to,
          ROW_NUMBER() OVER (
            PARTITION BY test_uid
            ORDER BY queued_time DESC, end_time DESC
          ) AS rn
        FROM ui_tests.test_results
        WHERE batch_uid = ${batchUid}
          AND end_time IS NOT NULL
        ${testUidFilter}
      ),
      first_attempts AS (
        SELECT
          dispatched_at,
          start_time,
          end_time,
          ROW_NUMBER() OVER (
            PARTITION BY test_uid
            ORDER BY queued_time ASC
          ) AS rn
        FROM ui_tests.test_results
        WHERE batch_uid = ${batchUid}
        ${testUidFilter}
      ),
      pipeline AS (
        SELECT
          COUNT(*) FILTER (WHERE end_time IS NULL AND start_time IS NULL AND dispatched_at IS NULL)::int AS tests_queued,
          COUNT(*) FILTER (WHERE end_time IS NULL AND start_time IS NULL AND dispatched_at IS NOT NULL)::int AS tests_dispatched,
          COUNT(*) FILTER (WHERE end_time IS NULL AND start_time IS NOT NULL)::int AS tests_running
        FROM first_attempts
        WHERE rn = 1
      ),
      lifecycle AS (
        SELECT
          COUNT(*) FILTER (WHERE passed = true)::int AS tests_passed,
          COUNT(*) FILTER (WHERE passed = false)::int AS tests_failed
        FROM latest_finished
        WHERE rn = 1
      ),
      finished_stats AS (
        SELECT
          COUNT(*)::int AS tests_ran,
          COUNT(*) FILTER (WHERE passed = true)::int AS finished_passed,
          COUNT(*) FILTER (WHERE passed = false)::int AS finished_failed,
          COUNT(*) FILTER (WHERE passed = false AND mark_as_reviewed = true)::int AS reviewed_count,
          COUNT(*) FILTER (WHERE passed = false AND assigned_to IS NOT NULL AND assigned_to != '')::int AS assigned_count
        FROM latest_finished
        WHERE rn = 1
      ),
      rerunning AS (
        SELECT COUNT(DISTINCT r.test_uid)::int AS tests_rerunning
        FROM ui_tests.test_results r
        WHERE r.batch_uid = ${batchUid}
          AND r.end_time IS NULL
          ${rTestUidFilter}
          AND EXISTS (
            SELECT 1 FROM ui_tests.test_results r2
            WHERE r2.batch_uid = ${batchUid}
              AND r2.test_uid = r.test_uid
              AND r2.end_time IS NOT NULL
          )
      ),
      dur AS (
        SELECT
          MAX(end_time) - MIN(start_time) AS duration,
          TO_CHAR(MAX(end_time) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS batch_end_time
        FROM first_attempts
        WHERE rn = 1
      )
      SELECT
        to_char(b.start_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS start_time,
        b.environment,
        b.type_of_run,
        b.branch,
        ${testCountColumn} AS test_count,
        p.tests_queued,
        p.tests_dispatched,
        p.tests_running,
        lc.tests_passed,
        lc.tests_failed,
        fs.tests_ran,
        fs.finished_passed,
        fs.finished_failed,
        fs.reviewed_count,
        fs.assigned_count,
        rr.tests_rerunning,
        d.duration,
        d.batch_end_time
      FROM ui_tests.test_batches b
      ${filteredCountJoin}
      CROSS JOIN pipeline p
      CROSS JOIN lifecycle lc
      CROSS JOIN finished_stats fs
      CROSS JOIN rerunning rr
      CROSS JOIN dur d
      WHERE b.uid = ${batchUid}
    `);

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0] as {
      start_time: string | null;
      environment: string | null;
      type_of_run: string | null;
      branch: string | null;
      test_count: number;
      tests_queued: number;
      tests_dispatched: number;
      tests_running: number;
      tests_passed: number;
      tests_failed: number;
      tests_ran: number;
      finished_passed: number;
      finished_failed: number;
      reviewed_count: number;
      assigned_count: number;
      tests_rerunning: number;
      duration: string | null;
      batch_end_time: string | null;
    };

    return {
      start_time: row.start_time,
      environment: row.environment,
      type_of_run: row.type_of_run,
      branch: row.branch,
      test_count: row.test_count,
      tests_queued: row.tests_queued,
      tests_dispatched: row.tests_dispatched,
      tests_running: row.tests_running,
      tests_passed: row.tests_passed,
      tests_failed: row.tests_failed,
      tests_ran: row.tests_ran,
      finished_passed: row.finished_passed,
      finished_failed: row.finished_failed,
      reviewed_count: row.reviewed_count,
      assigned_count: row.assigned_count,
      tests_rerunning: row.tests_rerunning,
      duration: row.duration,
      batch_end_time: row.batch_end_time,
    };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch test batch for batchUid='${batchUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}

/** One row per unreviewed failed test (latest finished attempt), for Slack digests. */
export type TaapUiUnreviewedFailedTestDetail = {
  suite: string | null;
  sub_suite: string | null;
  test_name: string;
  assignee: string | null;
  root_cause: string | null;
  manager_name: string | null;
};

/** Same `latest_finished` CTE as {@link getTaapUiBatchUnreviewedFailedTestDetails} — keep filters in sync. */
function sqlTaapUiBatchLatestFinishedCte(batchUid: string) {
  return sql`
    WITH latest_finished AS (
      SELECT
        tr.test_uid,
        tr.assigned_to,
        tr.root_cause,
        tr.manager_uid,
        tr.passed,
        tr.mark_as_reviewed,
        ROW_NUMBER() OVER (
          PARTITION BY tr.test_uid
          ORDER BY tr.queued_time DESC, tr.end_time DESC
        ) AS rn
      FROM ui_tests.test_results tr
      WHERE tr.batch_uid = ${batchUid}
        AND tr.end_time IS NOT NULL
    )
  `;
}

/**
 * Count of tests whose latest *finished* result in this batch is failed and not reviewed.
 * Cheaper than {@link getTaapUiBatchUnreviewedFailedTestDetails} (no product/manager joins).
 */
export async function countTaapUiBatchUnreviewedFailedTests(
  batchUid: string,
): Promise<number> {
  try {
    const result = await db.execute(sql`
      ${sqlTaapUiBatchLatestFinishedCte(batchUid)}
      SELECT COUNT(*)::int AS c
      FROM latest_finished lf
      INNER JOIN ui_tests.test_info ti ON ti.uid = lf.test_uid
      WHERE lf.rn = 1
        AND lf.passed = false
        AND COALESCE(lf.mark_as_reviewed, false) = false
    `);
    const row = result.rows[0] as { c: number } | undefined;
    return Number(row?.c ?? 0);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed unreviewed failed test count for batchUid='${batchUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Full row details for tests whose latest *finished* result in this batch is failed and not reviewed.
 * Same partition/order as `getTestBatch` (`latest_finished` rn = 1). Manager: result manager, else product manager.
 */
export async function getTaapUiBatchUnreviewedFailedTestDetails(
  batchUid: string,
): Promise<TaapUiUnreviewedFailedTestDetail[]> {
  try {
    const result = await db.execute(sql`
      ${sqlTaapUiBatchLatestFinishedCte(batchUid)}
      SELECT
        ti.suite AS suite,
        NULLIF(TRIM(ti.component), '') AS sub_suite,
        ti.test_name AS test_name,
        NULLIF(TRIM(lf.assigned_to), '') AS assignee,
        NULLIF(TRIM(lf.root_cause), '') AS root_cause,
        COALESCE(
          NULLIF(TRIM(mr.name), ''),
          NULLIF(TRIM(mp.name), ''),
          NULL
        ) AS manager_name
      FROM latest_finished lf
      INNER JOIN ui_tests.test_info ti ON ti.uid = lf.test_uid
      LEFT JOIN products p ON (
        ti.product = p.slug_1
        OR ti.product = p.slug_2
        OR ti.product = p.name
        OR LOWER(TRIM(ti.product)) = LOWER(TRIM(p.slug_1))
        OR LOWER(TRIM(ti.product)) = LOWER(TRIM(p.name))
      )
      LEFT JOIN managers mp ON mp.uid = p.manager_uid
      LEFT JOIN managers mr ON mr.uid = lf.manager_uid
      WHERE lf.rn = 1
        AND lf.passed = false
        AND COALESCE(lf.mark_as_reviewed, false) = false
      ORDER BY ti.suite NULLS LAST, ti.test_name
    `);
    const rows = result.rows as Record<string, unknown>[];
    return rows.map((r) => ({
      suite: r.suite != null ? String(r.suite) : null,
      sub_suite: r.sub_suite != null ? String(r.sub_suite) : null,
      test_name: String(r.test_name ?? '').trim() || '—',
      assignee: r.assignee != null ? String(r.assignee) : null,
      root_cause: r.root_cause != null ? String(r.root_cause) : null,
      manager_name: r.manager_name != null ? String(r.manager_name) : null,
    }));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed unreviewed failed test details for batchUid='${batchUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function getTaapUiBatchUnreviewedFailedTestNames(
  batchUid: string,
): Promise<string[]> {
  try {
    const result = await db.execute(sql`
      ${sqlTaapUiBatchLatestFinishedCte(batchUid)}
      SELECT ti.test_name AS test_name
      FROM latest_finished lf
      INNER JOIN ui_tests.test_info ti ON ti.uid = lf.test_uid
      WHERE lf.rn = 1
        AND lf.passed = false
        AND COALESCE(lf.mark_as_reviewed, false) = false
      ORDER BY ti.suite NULLS LAST, ti.test_name
    `);
    const rows = result.rows as { test_name: string }[];
    return rows
      .map((r) => String(r.test_name ?? '').trim())
      .filter((n) => n.length > 0);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed unreviewed failed test names for batchUid='${batchUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}
