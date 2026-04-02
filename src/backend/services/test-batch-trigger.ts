import {
  SendMessageBatchCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { fromSSO } from '@aws-sdk/credential-provider-sso';
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  sql,
} from 'drizzle-orm';
import {
  LogCategory,
  logError,
  logInfo,
  logSuccess,
} from '../../utils/log-util.js';
import { db } from '../db/index.js';
import {
  labels,
  uiTestsSchemaTestBatches,
  uiTestsSchemaTestInfo,
  uiTestsSchemaTestLabels,
  uiTestsSchemaTestResults,
} from '../db/schema.js';
import { scheduleSlackResultsPostForBatch } from './update-slack-results.js';

const DEFAULT_CONCURRENCY_LIMIT = 100;

// SQS Configuration (lazy client so local dev can start without AWS_REGION until rerun/trigger runs)
const TAAP_MOMENTIC_QUEUE_URL = process.env.SQS_TAAP_MOMENTIC_QUEUE!;
const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const AWS_SESSION_TOKEN = process.env.AWS_SESSION_TOKEN;

let sqsClientSingleton: SQSClient | null = null;

function getSqsClient(): SQSClient {
  if (sqsClientSingleton) {
    return sqsClientSingleton;
  }
  const region = process.env.AWS_REGION?.trim();
  if (!region) {
    throw new Error(
      'AWS_REGION must be set to use TAAP/Momentic SQS (batch trigger / rerun).',
    );
  }
  sqsClientSingleton = new SQSClient({
    region,
    credentials:
      AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY
        ? {
            accessKeyId: AWS_ACCESS_KEY_ID,
            secretAccessKey: AWS_SECRET_ACCESS_KEY,
            sessionToken: AWS_SESSION_TOKEN,
          }
        : fromSSO(),
  });
  return sqsClientSingleton;
}

const PRODUCTION_ENVIRONMENTS = ['production-rapid', 'production-standard'];
const APPROVED_FOR_PROD_LABEL = 'approved-for-prod';

interface TestResultMapping {
  testName: string;
  resultUid: string;
}

export interface TriggerTestBatchParams {
  includePaths?: string[];
  excludePaths?: string[];
  environment: string;
  typeOfRun: string;
  branch: string;
  visibleInReporting?: boolean;
  concurrencyLimit?: number;
}

export interface TriggerTestBatchResult {
  batchUid: string;
  testsQueued: number;
  testsSentToQueue: number;
}

export interface RerunTestsParams {
  batchUid: string;
  testUids: string[];
}

export interface RerunTestsResult {
  batchUid: string;
  testsQueued: number;
  testsSentToQueue: number;
  alreadyRunning: string[];
}

interface ActiveTest {
  uid: string;
  path: string | null;
}

/**
 * Fetches all active tests (uid + path) for a given branch.
 */
async function getActiveTestsByBranch(branch: string): Promise<ActiveTest[]> {
  return db
    .select({
      uid: uiTestsSchemaTestInfo.uid,
      path: uiTestsSchemaTestInfo.path,
    })
    .from(uiTestsSchemaTestInfo)
    .where(
      and(
        eq(uiTestsSchemaTestInfo.branch, branch),
        eq(uiTestsSchemaTestInfo.active, true),
      ),
    );
}

/**
 * Returns true if the test's path starts with any of the provided filter paths.
 */
function matchesAnyPath(
  testPath: string | null,
  filterPaths: string[],
): boolean {
  if (!testPath) {
    return false;
  }
  return filterPaths.some((filterPath) => testPath.startsWith(filterPath));
}

/**
 * Filters active tests by include/exclude path patterns.
 *
 * - If `includePaths` is provided and non-empty, only tests whose path starts with
 *   at least one include path are kept.
 * - If `includePaths` is empty or not provided, all active tests are included.
 * - `excludePaths` then removes any tests whose path starts with any exclude path.
 * - Results are deduped by uid.
 */
export function filterTestsByPaths(
  tests: ActiveTest[],
  includePaths?: string[],
  excludePaths?: string[],
): string[] {
  let filtered = tests;

  if (includePaths && includePaths.length > 0) {
    filtered = filtered.filter((test) =>
      matchesAnyPath(test.path, includePaths),
    );
  }

  if (excludePaths && excludePaths.length > 0) {
    filtered = filtered.filter(
      (test) => !matchesAnyPath(test.path, excludePaths),
    );
  }

  const uniqueUids = [...new Set(filtered.map((test) => test.uid))];
  return uniqueUids;
}

function isProductionEnvironment(environment: string): boolean {
  return PRODUCTION_ENVIRONMENTS.includes(environment);
}

async function getTestUidsApprovedForProd(): Promise<Set<string>> {
  const results = await db
    .select({ testUid: uiTestsSchemaTestLabels.testUid })
    .from(uiTestsSchemaTestLabels)
    .innerJoin(labels, eq(uiTestsSchemaTestLabels.labelUid, labels.uid))
    .where(eq(labels.name, APPROVED_FOR_PROD_LABEL));

  return new Set(results.map((r) => r.testUid));
}

/**
 * Creates a new test batch record.
 */
async function createTestBatch(
  startTime: Date,
  environment: string,
  typeOfRun: string,
  branch: string,
  testCount: number,
  visibleInReporting: boolean,
  concurrencyLimit: number | null,
): Promise<string> {
  const result = await db
    .insert(uiTestsSchemaTestBatches)
    .values({
      startTime: startTime.toISOString(),
      environment,
      typeOfRun,
      branch,
      testCount,
      visibleInReporting,
      concurrencyLimit,
    })
    .returning({ uid: uiTestsSchemaTestBatches.uid });

  return result[0].uid;
}

type TotalStepsSource = 'test_info' | 'latest_result';

async function getTotalStepsFromTestInfo(
  testUids: string[],
): Promise<Map<string, number | null>> {
  if (testUids.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({
      uid: uiTestsSchemaTestInfo.uid,
      totalSteps: uiTestsSchemaTestInfo.totalSteps,
    })
    .from(uiTestsSchemaTestInfo)
    .where(inArray(uiTestsSchemaTestInfo.uid, testUids));

  return new Map(rows.map((r) => [r.uid, r.totalSteps ?? null]));
}

/**
 * Latest non-null total_steps per test_uid from prior test_results, by queued_time.
 */
async function getLatestTotalStepsFromPriorResults(
  testUids: string[],
): Promise<Map<string, number | null>> {
  if (testUids.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({
      testUid: uiTestsSchemaTestResults.testUid,
      totalSteps: uiTestsSchemaTestResults.totalSteps,
    })
    .from(uiTestsSchemaTestResults)
    .where(
      and(
        inArray(uiTestsSchemaTestResults.testUid, testUids),
        isNotNull(uiTestsSchemaTestResults.totalSteps),
      ),
    )
    .orderBy(
      uiTestsSchemaTestResults.testUid,
      desc(uiTestsSchemaTestResults.queuedTime),
    );

  const map = new Map<string, number | null>();
  for (const row of rows) {
    if (!map.has(row.testUid)) {
      map.set(row.testUid, row.totalSteps);
    }
  }
  return map;
}

async function resolveTotalStepsForQueuedResults(
  testUids: string[],
  source: TotalStepsSource,
): Promise<Map<string, number | null>> {
  const fromInfo = await getTotalStepsFromTestInfo(testUids);
  if (source === 'test_info') {
    return fromInfo;
  }
  const fromPrior = await getLatestTotalStepsFromPriorResults(testUids);
  const merged = new Map<string, number | null>();
  for (const uid of testUids) {
    merged.set(uid, fromPrior.get(uid) ?? fromInfo.get(uid) ?? null);
  }
  return merged;
}

/**
 * Creates queued test result records for the given test UIDs.
 * Returns mappings with test names looked up from the test_info table.
 */
async function createQueuedTestResults(
  testUids: string[],
  batchUid: string,
  queuedTime: Date,
  totalStepsSource: TotalStepsSource,
): Promise<TestResultMapping[]> {
  if (testUids.length === 0) {
    return [];
  }

  const totalStepsByUid = await resolveTotalStepsForQueuedResults(
    testUids,
    totalStepsSource,
  );

  const insertedResults = await db
    .insert(uiTestsSchemaTestResults)
    .values(
      testUids.map((testUid) => ({
        testUid,
        batchUid,
        queuedTime: queuedTime.toISOString(),
        totalSteps: totalStepsByUid.get(testUid) ?? null,
      })),
    )
    .returning({
      resultUid: uiTestsSchemaTestResults.uid,
      testUid: uiTestsSchemaTestResults.testUid,
    });

  const mappings: TestResultMapping[] = [];

  for (const row of insertedResults) {
    const testInfo = await db
      .select({ testName: uiTestsSchemaTestInfo.testName })
      .from(uiTestsSchemaTestInfo)
      .where(eq(uiTestsSchemaTestInfo.uid, row.testUid))
      .limit(1);

    mappings.push({
      testName: testInfo[0]?.testName ?? row.testUid,
      resultUid: row.resultUid,
    });
  }

  return mappings;
}

const SQS_BATCH_SIZE = 10;
const SQS_PARALLEL_BATCHES = 10;

function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

/**
 * Sends a single test execution message to the SQS queue.
 * Used by dispatchNextTests to dispatch individual tests as slots open.
 */
async function sendTestToQueue(
  testName: string,
  environment: string,
  testResultsUid: string,
  batchUid: string,
): Promise<void> {
  const payload = {
    testName: `${testName}.test.yaml`,
    environment,
    testResultsUid,
    batchUid,
  };

  const command = new SendMessageCommand({
    QueueUrl: TAAP_MOMENTIC_QUEUE_URL,
    MessageBody: JSON.stringify(payload),
  });

  await getSqsClient().send(command);
}

/**
 * Sends tests to the SQS queue using SendMessageBatch (up to 10 per call)
 * with parallel dispatch. Marks each successfully sent test with dispatchedAt.
 */
async function sendTestsToQueue(
  testResultMappings: TestResultMapping[],
  environment: string,
  batchUid: string,
): Promise<number> {
  let sentCount = 0;

  const sqsBatches = chunkArray(testResultMappings, SQS_BATCH_SIZE);
  const parallelGroups = chunkArray(sqsBatches, SQS_PARALLEL_BATCHES);

  for (const group of parallelGroups) {
    const results = await Promise.allSettled(
      group.map(async (batch) => {
        const command = new SendMessageBatchCommand({
          QueueUrl: TAAP_MOMENTIC_QUEUE_URL,
          Entries: batch.map(({ testName, resultUid }, index) => ({
            Id: String(index),
            MessageBody: JSON.stringify({
              testName: `${testName}.test.yaml`,
              environment,
              testResultsUid: resultUid,
              batchUid,
            }),
          })),
        });

        const response = await getSqsClient().send(command);

        const successfulUids = (response.Successful ?? []).map(
          (s) => batch[Number(s.Id)].resultUid,
        );
        if (successfulUids.length > 0) {
          await db
            .update(uiTestsSchemaTestResults)
            .set({ dispatchedAt: new Date().toISOString() })
            .where(inArray(uiTestsSchemaTestResults.uid, successfulUids));
        }

        for (const failed of response.Failed ?? []) {
          const entry = batch[Number(failed.Id)];
          logError(
            LogCategory.SQS,
            `Failed to send test '${entry.testName}' (result: ${entry.resultUid}) to queue: ${failed.Message}`,
          );
        }

        return successfulUids.length;
      }),
    );

    for (const result of results) {
      if (result.status === 'fulfilled') {
        sentCount += result.value;
      } else {
        logError(
          LogCategory.SQS,
          `SQS batch request failed: ${(result.reason as Error).message}`,
        );
      }
    }
  }

  return sentCount;
}

/**
 * Triggers a UI test batch: resolves test UIDs, creates batch + result records, and sends to SQS.
 * This is the core logic shared by both the HTTP trigger endpoint and the cron scheduler.
 *
 * Only the first `concurrencyLimit` tests are dispatched immediately. Remaining tests stay
 * queued (dispatchedAt = null) and are dispatched by `dispatchNextTests` as earlier tests complete.
 * A null concurrencyLimit means all tests are dispatched immediately with no auto-dispatch on
 * completion (used for reruns).
 */
export async function triggerTestBatch(
  params: TriggerTestBatchParams,
): Promise<TriggerTestBatchResult> {
  const { environment, typeOfRun, branch, visibleInReporting = true } = params;
  const concurrencyLimit = params.concurrencyLimit ?? DEFAULT_CONCURRENCY_LIMIT;

  const activeTests = await getActiveTestsByBranch(branch);

  if (activeTests.length === 0) {
    throw new Error(`No active tests found for branch: ${branch}`);
  }

  logInfo(
    LogCategory.PSQL,
    `Found ${activeTests.length} active test(s) for branch: ${branch}`,
  );

  let testUidsToRun = filterTestsByPaths(
    activeTests,
    params.includePaths,
    params.excludePaths,
  );

  if (testUidsToRun.length === 0) {
    throw new Error(
      'No tests matched the provided include/exclude path filters',
    );
  }

  logInfo(
    LogCategory.PSQL,
    `${testUidsToRun.length} test(s) remaining after path filtering`,
  );

  if (isProductionEnvironment(environment)) {
    const approvedUids = await getTestUidsApprovedForProd();
    testUidsToRun = testUidsToRun.filter((uid) => approvedUids.has(uid));

    if (testUidsToRun.length === 0) {
      throw new Error(
        `No tests with the "${APPROVED_FOR_PROD_LABEL}" label matched the provided filters`,
      );
    }

    logInfo(
      LogCategory.PSQL,
      `${testUidsToRun.length} test(s) remaining after "${APPROVED_FOR_PROD_LABEL}" label filtering`,
    );
  }

  const currentTime = new Date();

  const batchUid = await createTestBatch(
    currentTime,
    environment,
    typeOfRun,
    branch,
    testUidsToRun.length,
    visibleInReporting,
    concurrencyLimit,
  );

  logSuccess(
    LogCategory.PSQL,
    `Created test batch with uid: ${batchUid} (concurrency limit: ${concurrencyLimit})`,
  );

  const testResultMappings = await createQueuedTestResults(
    testUidsToRun,
    batchUid,
    currentTime,
    'test_info',
  );
  logSuccess(
    LogCategory.PSQL,
    `Queued ${testResultMappings.length} test(s) for batch uid: ${batchUid}`,
  );

  const initialBatch = testResultMappings.slice(0, concurrencyLimit);
  const sentCount = await sendTestsToQueue(initialBatch, environment, batchUid);
  logSuccess(
    LogCategory.SQS,
    `Sent ${sentCount}/${testResultMappings.length} test(s) to queue '${TAAP_MOMENTIC_QUEUE_URL}' for batch uid: ${batchUid}`,
  );

  if (visibleInReporting) {
    void scheduleSlackResultsPostForBatch(batchUid, {
      typeOfRun,
      testCount: testUidsToRun.length,
    });
  }

  return {
    batchUid,
    testsQueued: testResultMappings.length,
    testsSentToQueue: sentCount,
  };
}

/**
 * Reruns specific tests within an existing batch: creates new test_results records
 * and dispatches them to SQS, respecting the batch's concurrency limit.
 *
 * If the batch has a concurrency limit, only available slots are dispatched immediately;
 * remaining tests stay queued and are dispatched by `dispatchNextTests` as slots open.
 * If the batch has no concurrency limit (null), all tests are dispatched immediately.
 */
export async function rerunTests(
  params: RerunTestsParams,
): Promise<RerunTestsResult> {
  const { batchUid, testUids } = params;

  const batch = await db
    .select({
      environment: uiTestsSchemaTestBatches.environment,
      concurrencyLimit: uiTestsSchemaTestBatches.concurrencyLimit,
    })
    .from(uiTestsSchemaTestBatches)
    .where(eq(uiTestsSchemaTestBatches.uid, batchUid))
    .limit(1);

  if (batch.length === 0) {
    throw new Error(`Batch not found: ${batchUid}`);
  }

  const { environment, concurrencyLimit } = batch[0];
  if (!environment) {
    throw new Error(`Batch ${batchUid} has no environment set`);
  }

  const inProgressRows = await db
    .select({
      testUid: uiTestsSchemaTestResults.testUid,
      testName: uiTestsSchemaTestInfo.testName,
    })
    .from(uiTestsSchemaTestResults)
    .innerJoin(
      uiTestsSchemaTestInfo,
      eq(uiTestsSchemaTestResults.testUid, uiTestsSchemaTestInfo.uid),
    )
    .where(
      and(
        eq(uiTestsSchemaTestResults.batchUid, batchUid),
        isNull(uiTestsSchemaTestResults.endTime),
        inArray(uiTestsSchemaTestResults.testUid, testUids),
      ),
    );

  const inProgressUids = new Set(inProgressRows.map((r) => r.testUid));
  const alreadyRunning = [...new Set(inProgressRows.map((r) => r.testName))];
  const eligibleUids = testUids.filter((uid) => !inProgressUids.has(uid));

  if (eligibleUids.length === 0) {
    logInfo(
      LogCategory.SQS,
      `All ${testUids.length} test(s) already in-progress for batch uid: ${batchUid}, skipping rerun`,
    );
    return {
      batchUid,
      testsQueued: 0,
      testsSentToQueue: 0,
      alreadyRunning,
    };
  }

  const currentTime = new Date();
  const testResultMappings = await createQueuedTestResults(
    eligibleUids,
    batchUid,
    currentTime,
    'latest_result',
  );

  logSuccess(
    LogCategory.PSQL,
    `Queued ${testResultMappings.length} rerun test(s) for batch uid: ${batchUid}${alreadyRunning.length > 0 ? ` (${alreadyRunning.length} already in-progress, skipped)` : ''}`,
  );

  let toDispatch: TestResultMapping[];

  if (concurrencyLimit === null) {
    toDispatch = testResultMappings;
  } else {
    const inFlightResult = await db
      .select({ total: count() })
      .from(uiTestsSchemaTestResults)
      .where(
        and(
          eq(uiTestsSchemaTestResults.batchUid, batchUid),
          isNotNull(uiTestsSchemaTestResults.dispatchedAt),
          isNull(uiTestsSchemaTestResults.endTime),
        ),
      );

    const inFlightCount = Number(inFlightResult[0]?.total ?? 0);
    const availableSlots = Math.max(0, concurrencyLimit - inFlightCount);
    toDispatch = testResultMappings.slice(0, availableSlots);

    logInfo(
      LogCategory.SQS,
      `Rerun dispatch: ${inFlightCount} in-flight, ${availableSlots} slot(s) available, dispatching ${toDispatch.length}/${testResultMappings.length}`,
    );
  }

  const sentCount =
    toDispatch.length > 0
      ? await sendTestsToQueue(toDispatch, environment, batchUid)
      : 0;

  logSuccess(
    LogCategory.SQS,
    `Sent ${sentCount}/${testResultMappings.length} rerun test(s) to queue for batch uid: ${batchUid}`,
  );

  return {
    batchUid,
    testsQueued: testResultMappings.length,
    testsSentToQueue: sentCount,
    alreadyRunning,
  };
}

/**
 * Called when a test result with an endTime is consumed. Checks the batch's concurrency limit
 * and dispatches the next queued test(s) if slots are available.
 *
 * Skips dispatch when concurrencyLimit is null (e.g. manual reruns).
 * Uses FOR UPDATE SKIP LOCKED to prevent double-dispatch across replicas.
 */
export async function dispatchNextTests(testResultUid: string): Promise<void> {
  const testResult = await db
    .select({
      batchUid: uiTestsSchemaTestResults.batchUid,
    })
    .from(uiTestsSchemaTestResults)
    .where(eq(uiTestsSchemaTestResults.uid, testResultUid))
    .limit(1);

  const batchUid = testResult[0]?.batchUid;
  if (!batchUid) {
    return;
  }

  const batch = await db
    .select({
      concurrencyLimit: uiTestsSchemaTestBatches.concurrencyLimit,
      environment: uiTestsSchemaTestBatches.environment,
    })
    .from(uiTestsSchemaTestBatches)
    .where(eq(uiTestsSchemaTestBatches.uid, batchUid))
    .limit(1);

  const concurrencyLimit = batch[0]?.concurrencyLimit;
  const environment = batch[0]?.environment;

  if (
    concurrencyLimit === null ||
    concurrencyLimit === undefined ||
    !environment
  ) {
    return;
  }

  const inFlightResult = await db
    .select({ total: count() })
    .from(uiTestsSchemaTestResults)
    .where(
      and(
        eq(uiTestsSchemaTestResults.batchUid, batchUid),
        isNotNull(uiTestsSchemaTestResults.dispatchedAt),
        isNull(uiTestsSchemaTestResults.endTime),
      ),
    );

  const inFlightCount = Number(inFlightResult[0]?.total ?? 0);
  const availableSlots = concurrencyLimit - inFlightCount;

  if (availableSlots <= 0) {
    return;
  }

  const claimed = await db.execute<{ uid: string; test_uid: string }>(sql`
    UPDATE ui_tests.test_results
    SET dispatched_at = NOW()
    WHERE uid IN (
      SELECT uid FROM ui_tests.test_results
      WHERE batch_uid = ${batchUid}
        AND dispatched_at IS NULL
        AND queued_time IS NOT NULL
      ORDER BY queued_time ASC
      LIMIT ${availableSlots}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING uid, test_uid
  `);

  if (claimed.rows.length === 0) {
    return;
  }

  logInfo(
    LogCategory.SQS,
    `Claimed ${claimed.rows.length} test(s) for dispatch in batch ${batchUid}`,
  );

  let dispatched = 0;
  for (const row of claimed.rows) {
    const testInfo = await db
      .select({ testName: uiTestsSchemaTestInfo.testName })
      .from(uiTestsSchemaTestInfo)
      .where(eq(uiTestsSchemaTestInfo.uid, row.test_uid))
      .limit(1);

    const testName = testInfo[0]?.testName ?? row.test_uid;

    try {
      await sendTestToQueue(testName, environment, row.uid, batchUid);
      dispatched++;
    } catch (error) {
      await db
        .update(uiTestsSchemaTestResults)
        .set({ dispatchedAt: null })
        .where(eq(uiTestsSchemaTestResults.uid, row.uid));
      logError(
        LogCategory.SQS,
        `Failed to dispatch test '${testName}' (result: ${row.uid}): ${(error as Error).message}`,
      );
    }
  }

  if (dispatched > 0) {
    logSuccess(
      LogCategory.SQS,
      `Dispatched ${dispatched} test(s) for batch ${batchUid} (in-flight: ${inFlightCount + dispatched}/${concurrencyLimit})`,
    );
  }
}
