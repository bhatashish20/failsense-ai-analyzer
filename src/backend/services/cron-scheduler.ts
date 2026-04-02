import { CronExpressionParser } from 'cron-parser';
import { randomUUID } from 'crypto';
import { hostname } from 'os';
import {
  LogCategory,
  logError,
  logInfo,
  logSuccess,
} from '../../utils/log-util.js';
import {
  claimDueScheduledRun,
  clearExpiredPauses,
  completeScheduledRun,
  initializeNextRunAt,
  releaseScheduledRunLock,
  type ScheduledRunType,
} from '../db/queries/scheduled-runs.js';
import {
  triggerApiTestsWorkflow,
  triggerLegacyUiWorkflow,
} from './github-actions-trigger.js';
import { triggerTestBatch } from './test-batch-trigger.js';

const POLL_INTERVAL_MS = 30_000;
const STALE_LOCK_LOG_INTERVAL_MS = 300_000;
const ALL_TYPES: ScheduledRunType[] = ['ui2', 'legacy', 'api'];

const replicaId = `${hostname()}-${process.pid}-${randomUUID().slice(0, 8)}`;

let pollTimer: ReturnType<typeof setInterval> | undefined;
let lastStaleLogTime = 0;

export function computeNextRunAt(cronExpression: string): string {
  const expression = CronExpressionParser.parse(cronExpression, { tz: 'UTC' });
  return expression.next().toISOString();
}

async function executeUi2Run(run: Record<string, unknown>): Promise<void> {
  const { uid, name, cronExpression } = run as {
    uid: string;
    name: string;
    cronExpression: string;
  };

  logInfo(
    LogCategory.CRON,
    `Executing UI 2.0 scheduled run '${name}' [${cronExpression}] (uid: ${uid})`,
  );

  try {
    const result = await triggerTestBatch({
      includePaths: (run.includePaths as string[] | null) ?? undefined,
      excludePaths: (run.excludePaths as string[] | null) ?? undefined,
      environment: run.environment as string,
      typeOfRun: run.typeOfRun as string,
      branch: run.branch as string,
    });

    const nextRunAt = computeNextRunAt(cronExpression);
    await completeScheduledRun('ui2', uid, nextRunAt);

    logSuccess(
      LogCategory.CRON,
      `Scheduled run '${name}' [${cronExpression}] completed: batch=${result.batchUid}, queued=${result.testsQueued}, sent=${result.testsSentToQueue}. Next run: ${nextRunAt}`,
    );
  } catch (error) {
    logError(
      LogCategory.CRON,
      `Scheduled run '${name}' [${cronExpression}] (uid: ${uid}) failed: ${(error as Error).message}`,
    );
    await releaseScheduledRunLock('ui2', uid);
  }
}

async function executeLegacyRun(run: Record<string, unknown>): Promise<void> {
  const { uid, name, cronExpression } = run as {
    uid: string;
    name: string;
    cronExpression: string;
  };

  logInfo(
    LogCategory.CRON,
    `Executing legacy UI scheduled run '${name}' [${cronExpression}] (uid: ${uid})`,
  );

  try {
    await triggerLegacyUiWorkflow({
      entrypoint: run.entrypoint as string,
      mvnCommand: run.mvnCommand as string,
      postToSlack: run.postToSlack as boolean,
      branch: run.branch as string,
    });

    const nextRunAt = computeNextRunAt(cronExpression);
    await completeScheduledRun('legacy', uid, nextRunAt);

    logSuccess(
      LogCategory.CRON,
      `Legacy scheduled run '${name}' [${cronExpression}] triggered. Next run: ${nextRunAt}`,
    );
  } catch (error) {
    logError(
      LogCategory.CRON,
      `Legacy scheduled run '${name}' [${cronExpression}] (uid: ${uid}) failed: ${(error as Error).message}`,
    );
    await releaseScheduledRunLock('legacy', uid);
  }
}

async function executeApiRun(run: Record<string, unknown>): Promise<void> {
  const { uid, name, cronExpression } = run as {
    uid: string;
    name: string;
    cronExpression: string;
  };

  logInfo(
    LogCategory.CRON,
    `Executing API test scheduled run '${name}' [${cronExpression}] (uid: ${uid})`,
  );

  try {
    await triggerApiTestsWorkflow({
      environment: run.environment as string,
      track: run.track as string,
      typeOfRun: run.typeOfRun as string,
      branch: run.branch as string,
    });

    const nextRunAt = computeNextRunAt(cronExpression);
    await completeScheduledRun('api', uid, nextRunAt);

    logSuccess(
      LogCategory.CRON,
      `API scheduled run '${name}' [${cronExpression}] triggered. Next run: ${nextRunAt}`,
    );
  } catch (error) {
    logError(
      LogCategory.CRON,
      `API scheduled run '${name}' [${cronExpression}] (uid: ${uid}) failed: ${(error as Error).message}`,
    );
    await releaseScheduledRunLock('api', uid);
  }
}

const EXECUTORS: Record<
  ScheduledRunType,
  (run: Record<string, unknown>) => Promise<void>
> = {
  ui2: executeUi2Run,
  legacy: executeLegacyRun,
  api: executeApiRun,
};

async function poll(): Promise<void> {
  logInfo(LogCategory.CRON, 'Polling for due scheduled runs...');
  try {
    await Promise.all(ALL_TYPES.map((t) => clearExpiredPauses(t)));
    await Promise.all(
      ALL_TYPES.map((t) => initializeNextRunAt(t, computeNextRunAt)),
    );

    for (const type of ALL_TYPES) {
      const execute = EXECUTORS[type];
      const schedule = await claimDueScheduledRun(type, replicaId);
      if (schedule) {
        await execute(schedule);
        const next = await claimDueScheduledRun(type, replicaId);
        if (next) await execute(next);
      }
    }
  } catch (error) {
    const now = Date.now();
    if (now - lastStaleLogTime > STALE_LOCK_LOG_INTERVAL_MS) {
      logError(
        LogCategory.CRON,
        `Scheduler poll error: ${(error as Error).message}`,
      );
      lastStaleLogTime = now;
    }
  }
}

export function startCronScheduler(): void {
  if (pollTimer) {
    return;
  }

  logInfo(
    LogCategory.CRON,
    `Starting cron scheduler (replica: ${replicaId}, poll interval: ${POLL_INTERVAL_MS / 1000}s)`,
  );

  poll().catch((error) => {
    logError(
      LogCategory.CRON,
      `Initial scheduler poll failed: ${(error as Error).message}`,
    );
  });

  pollTimer = setInterval(() => {
    poll().catch((error) => {
      logError(
        LogCategory.CRON,
        `Scheduler poll failed: ${(error as Error).message}`,
      );
    });
  }, POLL_INTERVAL_MS);

  if (typeof pollTimer.unref === 'function') {
    pollTimer.unref();
  }
}

export function stopCronScheduler(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
    logInfo(LogCategory.CRON, 'Cron scheduler stopped');
  }
}
