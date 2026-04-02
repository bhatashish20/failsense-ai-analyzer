import {
  postToSlackDebugChannel,
  postToSlackTestResults,
} from '../../utils/http-tool.js';
import { LogCategory, logError, logInfo } from '../../utils/log-util.js';
import {
  getTaapUiBatchAllCompleted,
  getTaapUiBatchInfo,
  getTaapUiBatchOfficialPassRate,
  getTaapUiBatchTestsPassed,
  getTaapUiBatchTestsRan,
} from '../db/queries/ui-test-results-v2.js';

const POLL_INTERVAL_MS = 1 * 60 * 1000; // 1 minute
const DELAY_AFTER_COMPLETE_MS = 10 * 60 * 1000; // 10 minutes
const POLL_TIMEOUT_MS = 4 * 60 * 60 * 1000; // 4 hours

/**
 * Batch context from triggerTestBatch; when provided, avoids a second getTaapUiBatchInfo call.
 */
export interface BatchContext {
  typeOfRun: string;
  testCount: number;
}

/**
 * Fetches batch summary data and posts a formatted results message to Slack.
 * Uses batchContext when provided (from triggerTestBatch); otherwise fetches via getTaapUiBatchInfo.
 * Skips posting if batch has no tests.
 */
async function postBatchResultsToSlack(
  batchUid: string,
  batchContext?: BatchContext,
): Promise<void> {
  let typeOfRun: string;
  let testCount: number;

  if (batchContext) {
    typeOfRun = batchContext.typeOfRun;
    testCount = batchContext.testCount;
  } else {
    const batchInfo = await getTaapUiBatchInfo(batchUid);
    if (!batchInfo || batchInfo.test_count === 0) {
      logInfo(
        LogCategory.CRON,
        `Skipping Slack post for batch ${batchUid}: no batch info or empty batch`,
      );
      return;
    }

    typeOfRun = batchInfo.type_of_run ?? 'N/A';
    testCount = batchInfo.test_count;
  }

  if (testCount === 0) {
    logInfo(
      LogCategory.CRON,
      `Skipping Slack post for batch ${batchUid}: empty batch`,
    );
    return;
  }

  const [passRate, passed, ran] = await Promise.all([
    getTaapUiBatchOfficialPassRate(batchUid),
    getTaapUiBatchTestsPassed(batchUid),
    getTaapUiBatchTestsRan(batchUid),
  ]);

  const failed = ran.total - passed.total;

  let runType: string;
  if (typeOfRun === 'entrata') {
    runType = 'UI 2.0';
  } else if (typeOfRun === 'eli+') {
    runType = 'eli+';
  } else {
    runType = typeOfRun;
  }

  const detailsUrl =
    typeOfRun === 'eli+'
      ? `https://testify.develop.entrata.io/ui/batch?batch_uid=${batchUid}&type=eli%2B`
      : `https://testify.develop.entrata.io/ui/batch?batch_uid=${batchUid}`;

  const message = [
    `${runType} Test Results: ${passed.total}/${ran.total} passed, ${failed} failed | *Pass rate: ${passRate.pass_rate}%*`,
    `[View details] <${detailsUrl}|Testify>`,
  ].join('\n');

  await postToSlackDebugChannel(message);
  await postToSlackTestResults(message);
  logInfo(LogCategory.CRON, `Posted batch ${batchUid} results to Slack`);
}

/**
 * Polls until every test result for the batch has an end_time set, then waits
 * 10 minutes and posts a summary to Slack. Runs in the background; errors are
 * logged and reported to Slack.
 */
async function runListener(
  batchUid: string,
  batchContext?: BatchContext,
): Promise<void> {
  const startTime = Date.now();

  try {
    logInfo(
      LogCategory.CRON,
      `Slack results listener started for batch ${batchUid}`,
    );

    // Poll until all test results have end_time
    while (Date.now() - startTime < POLL_TIMEOUT_MS) {
      const completed = await getTaapUiBatchAllCompleted(batchUid);
      if (completed) {
        logInfo(
          LogCategory.CRON,
          `Batch ${batchUid} all complete; waiting 10 min before posting to Slack`,
        );
        break;
      }
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    }

    if (Date.now() - startTime >= POLL_TIMEOUT_MS) {
      const msg = `Slack results listener timed out for batch ${batchUid} after 4 hours`;
      logError(LogCategory.CRON, msg);
      await postToSlackDebugChannel(msg);
      return;
    }

    // Wait 10 minutes after all complete
    await new Promise((r) => setTimeout(r, DELAY_AFTER_COMPLETE_MS));

    await postBatchResultsToSlack(batchUid, batchContext);
  } catch (error) {
    const msg = `Slack results listener failed for batch ${batchUid}: ${(error as Error).message}`;
    logError(LogCategory.CRON, msg);
    await postToSlackDebugChannel(msg);
  }
}

/**
 * Schedules a background job that waits until every test result for the given
 * batch has an end_time, then waits 10 minutes and posts a summary to Slack.
 * Does not block; the listener runs asynchronously.
 * When batchContext is provided (e.g. from triggerTestBatch), branch/env/type/startTime/testCount are taken from it instead of querying the DB.
 */
export function scheduleSlackResultsPostForBatch(
  batchUid: string,
  batchContext?: BatchContext,
): void {
  void runListener(batchUid, batchContext).catch((err) => {
    logError(
      LogCategory.CRON,
      `Slack results listener unhandled error for batch ${batchUid}: ${(err as Error).message}`,
    );
  });
}
