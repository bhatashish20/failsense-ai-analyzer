# sdet-analytics

A test reporting and orchestration app for Test Engineering.

## Prerequisites (for local use)

- Node.js
  - For macs, install via `brew install node`
  - After installing node, install necessary packages by running `npm install`
- Environment Variables
  - Create a `.env` file by duplicating the `.env.example`
  - Open the `.env` file and set the required values (see sections below for details)
- AWS
  - Use AWS SSO for AWS access. Do not rely on long-lived IAM access keys in `.env`.
- PostgreSQL
  - Install PostgreSQL 16 locally. On macOS, use [Homebrew](https://brew.sh/) (for example, `brew install postgresql@16`).
  - Create the database. The default name for this app is `sdet-analytics`.
  - Set the database variables in your `.env` file (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` — see `.env.example`). For local development, `DB_HOST` is usually `localhost`.
  - [Postico](https://eggerapps.at/postico/) is a good Mac client for inspecting and editing data in your local database.
  - Run database migrations: `npm run migrate:up`

## Adding environment variables

When you add a variable the app reads from the environment:

- Document it in `.env.example` (and use it in your local `.env` as usual).
- For Kubernetes, update `helm/values-dev.yaml` so the deploy exposes the new variable: add it alongside the existing `env` entries and keep the External Secrets / template sections in that file consistent with the same name, following the patterns already there.

## Database Migrations (Drizzle ORM)

This project uses [Drizzle ORM](https://orm.drizzle.team/) for database interactions and migrations. The schema is defined in `src/backend/db/schema.ts` and migrations are stored in `src/backend/db/migrations/`.

### Creating a Migration

1. Make your changes to the schema file at `src/backend/db/schema.ts`
2. Generate the migration file by running:
  ```bash
   npm run migrate:create
  ```
3. Review the generated migration files in `src/backend/db/migrations/` to ensure they match your intended changes

### Running Migrations

To apply pending migrations to your database:

```bash
npm run migrate:up
```

**Note**: Ensure your `.env` file has the correct database credentials (`DB_HOST`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`) before running migrations.

### Refreshing local data from production

`bin/refresh-local-db.sh` takes a read-only snapshot from the production database and restores it into your **local** Postgres.

**Check `.env` before every run.** `PROD_DB_*` must point at the production database you intend to copy from—wrong values mean connecting to the wrong server or credentials. `DB_*` must be your real local instance and the local database name you want replaced; the script **drops and recreates** the database named `DB_NAME`, so a typo there can wipe a different local database you care about. See `.env.example` for the variable names.

The script expects PostgreSQL 16 client tools (for example `brew install postgresql@16` on macOS with Homebrew). Run:

```bash
./bin/refresh-local-db.sh
```

## Getting started

- Run `npm run start`

## Style checks

- Run `npm run lint`

## Playwright E2E tests

End-to-end tests live under `test/` (for example `test/test-runs/`, `test/scheduled-runs/`, `test/users/`). They drive the real UI against Cognito-backed logins.

### Environment variables

In your project root `.env` (copy from `.env.example` if needed), set:

- `**PLAYWRIGHT_BASE_URL`** — Base URL for the app (defaults to `http://localhost:3000` in `playwright.config.ts` if unset).
- **Per-role credentials** — For each role you want to exercise, set the matching `E2E_USER_`* email and password (see `.env.example`). Tests for a role are skipped if that pair is missing.

  | Variable                                                   | Role        |
  | ---------------------------------------------------------- | ----------- |
  | `E2E_USER_ADMIN_EMAIL` / `E2E_USER_ADMIN_PASSWORD`         | `admin`     |
  | `E2E_USER_MANAGER_EMAIL` / `E2E_USER_MANAGER_PASSWORD`     | `manager`   |
  | `E2E_USER_TECH_LEAD_EMAIL` / `E2E_USER_TECH_LEAD_PASSWORD` | `tech_lead` |
  | `E2E_USER_SDET_EMAIL` / `E2E_USER_SDET_PASSWORD`           | `sdet`      |
  | `E2E_USER_GUEST_EMAIL` / `E2E_USER_GUEST_PASSWORD`         | `guest`     |


Playwright loads `.env` from the repo root when the config runs.

### Running tests

1. **Start the stack locally** — Run `npm run dev` so the **frontend and backend** are both up (Vite + API). The browser tests use the same origin as the app (typically port 3000).
2. **Use a database with real data** — Scenarios assume there are recent test-run batches, failing tests to open, scheduled-run rows where applicable, and users visible on the Users page for admin/manager flows. An empty or brand-new database will cause failures.
3. Run the suite:
  ```bash
   npm test
  ```
   Target a file or folder, for example:
  ```bash
  npx playwright test test/test-runs
  ```
