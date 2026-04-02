import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { LogCategory, logError, logInfo } from '../../../utils/log-util.js';
import { db } from '../index.js';
import {
  apiScheduledRuns,
  legacyScheduledRuns,
  uiTestsSchemaScheduledRuns,
} from '../schema.js';

const TABLE_REGISTRY = {
  ui2: { table: uiTestsSchemaScheduledRuns, schema: 'ui_tests' },
  legacy: { table: legacyScheduledRuns, schema: 'ui_tests_legacy' },
  api: { table: apiScheduledRuns, schema: 'api_tests' },
} as const;

export type ScheduledRunType = keyof typeof TABLE_REGISTRY;

const VALID_TYPES = new Set<string>(Object.keys(TABLE_REGISTRY));

export function isValidType(type: unknown): type is ScheduledRunType {
  return typeof type === 'string' && VALID_TYPES.has(type);
}

function getTable(type: ScheduledRunType) {
  return TABLE_REGISTRY[type].table;
}

function getSchema(type: ScheduledRunType) {
  return TABLE_REGISTRY[type].schema;
}

export async function getScheduledRuns(
  type: ScheduledRunType,
): Promise<Record<string, unknown>[]> {
  const table = getTable(type);
  try {
    const rows = await db.select().from(table).orderBy(desc(table.createdAt));
    return rows as Record<string, unknown>[];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch ${type} scheduled runs: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function createScheduledRun(
  type: ScheduledRunType,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const table = getTable(type);
  try {
    const [row] = await db
      .insert(table)
      .values(input as never)
      .returning();
    return row as Record<string, unknown>;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to create ${type} scheduled run: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function updateScheduledRun(
  type: ScheduledRunType,
  uid: string,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const table = getTable(type);
  try {
    const setValues: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined) {
        setValues[key] = value;
      }
    }

    if (input.cronExpression !== undefined) {
      setValues.nextRunAt = null;
    }

    const [row] = await db
      .update(table)
      .set(setValues as never)
      .where(eq(table.uid, uid))
      .returning();

    if (!row) {
      throw new Error(`Scheduled run with uid ${uid} not found`);
    }

    return row as Record<string, unknown>;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update ${type} scheduled run ${uid}: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function deleteScheduledRun(
  type: ScheduledRunType,
  uid: string,
): Promise<void> {
  const table = getTable(type);
  try {
    const result = await db
      .delete(table)
      .where(eq(table.uid, uid))
      .returning({ uid: table.uid });

    if (result.length === 0) {
      throw new Error(`Scheduled run with uid ${uid} not found`);
    }
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to delete ${type} scheduled run ${uid}: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function pauseScheduledRuns(
  type: ScheduledRunType,
  pausedUntil: string,
): Promise<number> {
  const table = getTable(type);
  try {
    const result = await db
      .update(table)
      .set({
        pausedUntil,
        nextRunAt: null,
        updatedAt: new Date().toISOString(),
      } as never)
      .where(eq(table.enabled, true))
      .returning({ uid: table.uid });

    logInfo(
      LogCategory.PSQL,
      `Paused ${result.length} ${type} scheduled runs until ${pausedUntil}`,
    );
    return result.length;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to pause ${type} scheduled runs: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function resumeScheduledRuns(
  type: ScheduledRunType,
): Promise<number> {
  const table = getTable(type);
  try {
    const result = await db
      .update(table)
      .set({
        pausedUntil: null,
        nextRunAt: null,
        updatedAt: new Date().toISOString(),
      } as never)
      .where(sql`${table.pausedUntil} IS NOT NULL`)
      .returning({ uid: table.uid });

    logInfo(
      LogCategory.PSQL,
      `Resumed ${result.length} ${type} scheduled runs`,
    );
    return result.length;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to resume ${type} scheduled runs: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function clearExpiredPauses(
  type: ScheduledRunType,
): Promise<void> {
  const table = getTable(type);
  try {
    const result = await db
      .update(table)
      .set({
        pausedUntil: null,
        nextRunAt: null,
        updatedAt: new Date().toISOString(),
      } as never)
      .where(
        and(
          sql`${table.pausedUntil} IS NOT NULL`,
          sql`${table.pausedUntil} <= NOW()`,
        ),
      )
      .returning({ uid: table.uid, name: table.name });

    for (const row of result) {
      logInfo(
        LogCategory.CRON,
        `Auto-resumed expired pause for ${type} run '${row.name}' (uid: ${row.uid})`,
      );
    }
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to clear expired ${type} pauses: ${(error as Error).message}`,
    );
  }
}

export async function initializeNextRunAt(
  type: ScheduledRunType,
  computeNextRunAt: (cronExpression: string) => string,
): Promise<void> {
  const table = getTable(type);
  try {
    const rows = await db
      .select({
        uid: table.uid,
        cronExpression: table.cronExpression,
        name: table.name,
      })
      .from(table)
      .where(and(eq(table.enabled, true), isNull(table.nextRunAt)));

    for (const row of rows) {
      const nextRunAt = computeNextRunAt(row.cronExpression);
      await db
        .update(table)
        .set({ nextRunAt, updatedAt: new Date().toISOString() } as never)
        .where(eq(table.uid, row.uid));
      logInfo(
        LogCategory.CRON,
        `Initialized next_run_at for ${type} run '${row.name}' (uid: ${row.uid}): ${nextRunAt}`,
      );
    }
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to initialize ${type} next_run_at values: ${(error as Error).message}`,
    );
  }
}

function snakeToCamelCase(key: string): string {
  return key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

function mapRowKeysToCamelCase(
  row: Record<string, unknown>,
): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    mapped[snakeToCamelCase(key)] = value;
  }
  return mapped;
}

export async function claimDueScheduledRun(
  type: ScheduledRunType,
  replicaId: string,
): Promise<Record<string, unknown> | null> {
  const schema = getSchema(type);
  try {
    const rows = await db.execute(sql`
      UPDATE ${sql.raw(`${schema}.scheduled_runs`)}
      SET locked_by = ${replicaId}, locked_at = NOW()
      WHERE uid = (
        SELECT uid FROM ${sql.raw(`${schema}.scheduled_runs`)}
        WHERE enabled = true
          AND next_run_at IS NOT NULL
          AND next_run_at <= NOW()
          AND (paused_until IS NULL OR paused_until <= NOW())
          AND (locked_by IS NULL OR locked_at < NOW() - INTERVAL '5 minutes')
        ORDER BY next_run_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING *
    `);

    if (rows.rows.length === 0) {
      return null;
    }

    return mapRowKeysToCamelCase(rows.rows[0] as Record<string, unknown>);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to claim ${type} scheduled run: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function completeScheduledRun(
  type: ScheduledRunType,
  uid: string,
  nextRunAt: string,
): Promise<void> {
  const table = getTable(type);
  try {
    await db
      .update(table)
      .set({
        lockedBy: null,
        lockedAt: null,
        lastRunAt: new Date().toISOString(),
        nextRunAt,
        updatedAt: new Date().toISOString(),
      } as never)
      .where(eq(table.uid, uid));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to complete ${type} scheduled run ${uid}: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function releaseScheduledRunLock(
  type: ScheduledRunType,
  uid: string,
): Promise<void> {
  const table = getTable(type);
  try {
    await db
      .update(table)
      .set({
        lockedBy: null,
        lockedAt: null,
        updatedAt: new Date().toISOString(),
      } as never)
      .where(eq(table.uid, uid));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to release lock on ${type} scheduled run ${uid}: ${(error as Error).message}`,
    );
    throw error;
  }
}
