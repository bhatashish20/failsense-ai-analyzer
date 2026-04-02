import express, { type Request, type Response } from 'express';
import { Permission } from '../../shared/rbac.js';
import {
  authenticate,
  requirePermission,
} from '../../utils/auth-middleware.js';
import { LogCategory, logError } from '../../utils/log-util.js';
import {
  type GetTestBatchFilters,
  getTestBatch,
} from '../db/queries/ui-test-batches.js';
import {
  bulkUpdateTaapUiTestResults,
  getTaapEliPlusUiTestFailureHistory,
  getTaapUiFailedTests,
  getTaapUiTestDetailsByTestUid,
  getTestResults,
} from '../db/queries/ui-test-results-v2.js';
import { io } from '../main.js';
import { runFailureIntelligenceEnforcement } from '../services/failure-intelligence-enforcement.js';
import { rerunTests } from '../services/test-batch-trigger.js';

/**
 * Express router for TAAP test results endpoints.
 * Handles fetching failed tests and summary statistics for TAAP batches.
 */
export const router = express.Router();

/**
 * GET /taap/test-results/failures
 * Fetch failed tests for a batch.
 * @query batch_uid - The UID of the batch.
 */
router.get('/failures', authenticate, async (req: Request, res: Response) => {
  try {
    const { batch_uid } = req.query;
    if (!batch_uid || typeof batch_uid !== 'string') {
      return res
        .status(400)
        .json({ error: 'batch_uid query parameter is required' });
    }
    const results = await getTaapUiFailedTests(batch_uid);
    res.status(200).json(results);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP failed tests: ${(error as Error).message}`,
    );
    res.status(500).json({
      error: 'Failed to fetch TAAP failed tests',
      details: (error as Error).message,
    });
  }
});

/**
 * GET /ui-tests/test-results/results
 * Get all test results for a batch, grouped by test with attempts array.
 * @query batch_uid - The UID of the batch.
 */
router.get('/results', authenticate, async (req: Request, res: Response) => {
  try {
    const { batch_uid } = req.query;
    if (!batch_uid || typeof batch_uid !== 'string') {
      return res
        .status(400)
        .json({ error: 'batch_uid query parameter is required' });
    }

    const results = await getTestResults(batch_uid);
    res.status(200).json(results);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch test results: ${(error as Error).message}`,
    );
    res.status(500).json({
      error: 'Failed to fetch test results',
      details: (error as Error).message,
    });
  }
});

/**
 * GET /ui-tests/test-results/test-batch
 * Get consolidated test batch info and stats in a single query.
 * @query batch_uid - The UID of the batch.
 * @query suite - Comma-separated suite names to filter by.
 * @query product - Comma-separated product names to filter by.
 * @query manager - Comma-separated manager names to filter by.
 * @query label - Comma-separated label names to filter by.
 * @query root_cause - Comma-separated root cause values to filter by.
 * @query assigned_to - Comma-separated assigned-to values to filter by.
 * @query reviewed - Comma-separated reviewed values ("true"/"false") to filter by.
 */
router.get('/test-batch', authenticate, async (req: Request, res: Response) => {
  try {
    const { batch_uid } = req.query;
    if (!batch_uid || typeof batch_uid !== 'string') {
      return res
        .status(400)
        .json({ error: 'batch_uid query parameter is required' });
    }

    const parseArrayParam = (value: unknown): string[] | undefined => {
      if (!value || typeof value !== 'string' || value.trim().length === 0)
        return undefined;
      return value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
    };

    const filters: GetTestBatchFilters = {};
    const suite = parseArrayParam(req.query.suite);
    const product = parseArrayParam(req.query.product);
    const manager = parseArrayParam(req.query.manager);
    const label = parseArrayParam(req.query.label);
    const rootCause = parseArrayParam(req.query.root_cause);
    const assignedTo = parseArrayParam(req.query.assigned_to);
    const reviewed = parseArrayParam(req.query.reviewed);

    if (suite) filters.suite = suite;
    if (product) filters.product = product;
    if (manager) filters.manager = manager;
    if (label) filters.label = label;
    if (rootCause) filters.rootCause = rootCause;
    if (assignedTo) filters.assignedTo = assignedTo;
    if (reviewed) filters.reviewed = reviewed;

    const hasFilters = Object.keys(filters).length > 0;
    const result = await getTestBatch(
      batch_uid,
      hasFilters ? filters : undefined,
    );
    if (!result) {
      return res.status(404).json({ error: 'Batch not found' });
    }
    res.status(200).json(result);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch test batch: ${(error as Error).message}`,
    );
    res.status(500).json({
      error: 'Failed to fetch test batch',
      details: (error as Error).message,
    });
  }
});

/**
 * PATCH /ui-tests/test-results/bulk-update
 * Bulk update multiple TAAP test results with selective field updates.
 * @body testUids - Array of test result UIDs to update
 * @body updates - Object containing field updates
 */
router.patch(
  '/bulk-update',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req: Request, res: Response) => {
    try {
      const { testUids, updates } = req.body;

      // Validate required parameters
      if (!testUids || !Array.isArray(testUids) || testUids.length === 0) {
        return res
          .status(400)
          .json({ error: 'testUids must be a non-empty array' });
      }

      if (!updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'updates must be an object' });
      }

      // Validate testUids are strings (UUIDs)
      if (
        !testUids.every(
          (uid: unknown) => typeof uid === 'string' && uid.length > 0,
        )
      ) {
        return res
          .status(400)
          .json({ error: 'All testUids must be non-empty strings' });
      }

      // Perform bulk update
      const updatedRecords = await bulkUpdateTaapUiTestResults(
        testUids,
        updates,
      );

      res.status(200).json({
        message: `Successfully updated ${updatedRecords.length} test records`,
        updatedCount: updatedRecords.length,
        updatedRecords: updatedRecords,
      });

      // Emit websocket event for each updated test to notify clients in real-time
      for (const record of updatedRecords) {
        io.emit('taap-test-updated', {
          testUid: record.uid,
          batchUid: record.batch_uid,
          assigned_to: record.assigned_to,
          root_cause: record.root_cause,
          reviewed: record.mark_as_reviewed,
          r_and_d_task: record.r_and_d_task,
          sdet_task: record.sdet_task,
          notes: record.notes,
        });
      }
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `Failed to bulk update TAAP test results: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to bulk update test results',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * GET /ui-tests/test-results/test-details
 * Get all test result records for a given test_uid and batch_uid.
 * Returns every attempt/rerun for that test within the batch, ordered by queued_time descending.
 * @query test_uid - The uid from ui_tests.test_info (test_results.test_uid).
 * @query batch_uid - The uid of the batch (test_results.batch_uid).
 */
router.get(
  '/test-details',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const { test_uid, batch_uid } = req.query;
      if (!test_uid || typeof test_uid !== 'string') {
        return res
          .status(400)
          .json({ error: 'test_uid query parameter is required' });
      }
      if (!batch_uid || typeof batch_uid !== 'string') {
        return res
          .status(400)
          .json({ error: 'batch_uid query parameter is required' });
      }
      const results = await getTaapUiTestDetailsByTestUid(test_uid, batch_uid);
      if (!results) {
        return res.status(404).json({ error: 'Test result not found' });
      }
      res.status(200).json(results);
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `Failed to fetch TAAP test details: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to fetch test details',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * GET /ui-tests/test-results/failure-history/:testName
 * Fetch failure history for a TAAP/ELI+ test in the last 100 days.
 */
/**
 * POST /ui-tests/test-results/enforce-failures
 * Failure Intelligence & Ownership Engine — classification, history, Slack, optional Jira.
 * @body batch_uid - Required. TAAP batch to scan for failed tests.
 * @body dry_run - Optional. If true, no Slack/Jira; full JSON previews only. Defaults to false unless FIOE_DRY_RUN env is true.
 * @body test_uids - Optional. If provided, only failures for these test_info uids are processed (e.g. current table filters). Omit for the whole batch.
 */
router.post(
  '/enforce-failures',
  authenticate,
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req: Request, res: Response) => {
    try {
      const batchUid = req.body?.batch_uid;
      if (
        !batchUid ||
        typeof batchUid !== 'string' ||
        batchUid.trim().length === 0
      ) {
        return res.status(400).json({ error: 'batch_uid is required' });
      }
      const threshold =
        typeof req.body?.unreviewed_threshold_minutes === 'number' &&
        req.body.unreviewed_threshold_minutes >= 0
          ? req.body.unreviewed_threshold_minutes
          : undefined;
      const dryRun =
        typeof req.body?.dry_run === 'boolean' ? req.body.dry_run : undefined;
      const testUidsBody = req.body?.test_uids;
      const testUids = Array.isArray(testUidsBody)
        ? testUidsBody.filter((u: unknown): u is string => typeof u === 'string')
        : undefined;
      const result = await runFailureIntelligenceEnforcement(
        batchUid.trim(),
        {
          ...(threshold != null ? { unreviewedThresholdMinutes: threshold } : {}),
          ...(dryRun !== undefined ? { dryRun } : {}),
          ...(testUids !== undefined ? { testUids } : {}),
        },
      );
      res.status(200).json(result);
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `FIOE enforce-failures: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failure intelligence enforcement failed',
        details: (error as Error).message,
      });
    }
  },
);

router.get(
  '/failure-history/:testName',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const testNameParam = req.params.testName;
      const testName =
        typeof testNameParam === 'string' ? testNameParam : testNameParam?.[0];
      const {
        currentBatchTime,
        showAllFailedMethods = 'false',
        typeOfRun,
        failureMessage,
      } = req.query;

      if (
        !testName ||
        !currentBatchTime ||
        typeof currentBatchTime !== 'string'
      ) {
        return res.status(400).json({
          error: 'testName and currentBatchTime are required',
        });
      }

      const refDate = new Date(currentBatchTime);
      if (Number.isNaN(refDate.getTime())) {
        return res.status(400).json({
          error: 'currentBatchTime must be a valid date/time string',
        });
      }

      const results = await getTaapEliPlusUiTestFailureHistory(
        decodeURIComponent(testName),
        currentBatchTime,
        showAllFailedMethods === 'true',
        typeof typeOfRun === 'string' ? typeOfRun : null,
        typeof failureMessage === 'string' ? failureMessage : null,
      );

      res.status(200).json(results);
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `Failed to fetch TAAP/ELI+ test failure history: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to fetch test failure history',
        details: (error as Error).message,
      });
    }
  },
);

interface RerunRequestBody {
  batch_uid?: string;
  test_uids?: string[];
}

/**
 * POST /ui-tests/test-results/rerun
 * Rerun specific tests within an existing batch.
 * @body batch_uid - The UID of the batch.
 * @body test_uids - Array of test UIDs (from ui_tests.test_info) to rerun.
 */
router.post(
  '/rerun',
  authenticate,
  requirePermission(Permission.TEST_RUNS_RERUN),
  async (req: Request<unknown, unknown, RerunRequestBody>, res: Response) => {
    try {
      const { batch_uid, test_uids } = req.body;

      if (
        !batch_uid ||
        typeof batch_uid !== 'string' ||
        batch_uid.trim().length === 0
      ) {
        return res.status(400).json({ error: 'batch_uid is required' });
      }

      if (!test_uids || !Array.isArray(test_uids) || test_uids.length === 0) {
        return res
          .status(400)
          .json({ error: 'test_uids must be a non-empty array' });
      }

      if (
        !test_uids.every(
          (uid) => typeof uid === 'string' && uid.trim().length > 0,
        )
      ) {
        return res
          .status(400)
          .json({ error: 'test_uids must be an array of non-empty strings' });
      }

      const result = await rerunTests({
        batchUid: batch_uid,
        testUids: test_uids,
      });

      res.status(200).json({
        message: 'Rerun tests queued successfully',
        batch_uid: result.batchUid,
        tests_queued: result.testsQueued,
        tests_sent_to_queue: result.testsSentToQueue,
        already_running: result.alreadyRunning,
      });
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `Failed to rerun tests: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to rerun tests',
        details: (error as Error).message,
      });
    }
  },
);
