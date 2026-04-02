import express, { type Request, type Response } from 'express';
import { Permission } from '../../shared/rbac.js';
import {
  authenticate,
  requirePermission,
} from '../../utils/auth-middleware.js';
import { LogCategory, logError } from '../../utils/log-util.js';
import {
  runFailSenseApi,
  runFailSenseLegacyUi,
  runFailSenseTaap,
} from '../services/failsense-ai.js';
import {
  isUi20BatchSlackWatchFeatureEnabled,
  listUi20BatchSlackWatchBatchUids,
  registerUi20BatchSlackWatch,
  unregisterUi20BatchSlackWatch,
} from '../services/ui20-batch-slack-watch.js';

export const router = express.Router();

/**
 * POST /failsense/taap
 * body: { batch_uid, dry_run?: boolean, test_uids?: string[] }
 */
router.post(
  '/taap',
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
      const dry_run =
        typeof req.body?.dry_run === 'boolean' ? req.body.dry_run : undefined;
      const testUidsBody = req.body?.test_uids;
      const testUids = Array.isArray(testUidsBody)
        ? testUidsBody.filter((u: unknown): u is string => typeof u === 'string')
        : undefined;
      const result = await runFailSenseTaap(batchUid.trim(), {
        dryRun: dry_run,
        ...(testUids !== undefined ? { testUids } : {}),
      });
      res.status(200).json(result);
    } catch (error) {
      logError(LogCategory.APP, `FailSense TAAP: ${(error as Error).message}`);
      res.status(500).json({
        error: 'FailSense AI failed',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * GET /failsense/taap/batch-slack-watch
 * Lists batch_uids currently receiving periodic UI [2.0] Slack digests (in-memory; cleared on restart).
 */
router.get(
  '/taap/batch-slack-watch',
  authenticate,
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  (_req: Request, res: Response) => {
    res.status(200).json({
      enabled: isUi20BatchSlackWatchFeatureEnabled(),
      batch_uids: listUi20BatchSlackWatchBatchUids(),
    });
  },
);

/**
 * POST /failsense/taap/batch-slack-watch
 * body: { batch_uid, post_immediately?: boolean } — start 24/7 digest every N min until stopped.
 */
router.post(
  '/taap/batch-slack-watch',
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
      const postImmediately =
        typeof req.body?.post_immediately === 'boolean' ?
          req.body.post_immediately
        : undefined;
      const result = await registerUi20BatchSlackWatch(batchUid.trim(), {
        ...(postImmediately !== undefined ? { postImmediately } : {}),
      });
      if (result.ok === false) {
        const msg = result.error;
        const code =
          msg.includes('disabled') ? 503
          : msg.includes('At most') ? 429
          : 400;
        return res.status(code).json({ error: msg });
      }
      res.status(200).json({
        message: 'Batch Slack watch started',
        batch_uids: listUi20BatchSlackWatchBatchUids(),
      });
    } catch (error) {
      logError(
        LogCategory.APP,
        `batch-slack-watch start: ${(error as Error).message}`,
      );
      res.status(500).json({ error: 'Failed to start batch Slack watch' });
    }
  },
);

/**
 * POST /failsense/taap/batch-slack-watch/stop
 * body: { batch_uid }
 */
router.post(
  '/taap/batch-slack-watch/stop',
  authenticate,
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  (req: Request, res: Response) => {
    try {
      const batchUid = req.body?.batch_uid;
      if (
        !batchUid ||
        typeof batchUid !== 'string' ||
        batchUid.trim().length === 0
      ) {
        return res.status(400).json({ error: 'batch_uid is required' });
      }
      const removed = unregisterUi20BatchSlackWatch(batchUid.trim());
      res.status(200).json({
        message: removed ? 'Batch Slack watch stopped' : 'Batch was not watched',
        removed,
        batch_uids: listUi20BatchSlackWatchBatchUids(),
      });
    } catch (error) {
      logError(
        LogCategory.APP,
        `batch-slack-watch stop: ${(error as Error).message}`,
      );
      res.status(500).json({ error: 'Failed to stop batch Slack watch' });
    }
  },
);

/**
 * POST /failsense/legacy-ui
 * body: { batch_time, dry_run?: boolean }
 */
router.post(
  '/legacy-ui',
  authenticate,
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req: Request, res: Response) => {
    try {
      const batchTime = req.body?.batch_time;
      if (
        !batchTime ||
        typeof batchTime !== 'string' ||
        batchTime.trim().length === 0
      ) {
        return res.status(400).json({ error: 'batch_time is required' });
      }
      const dry_run =
        typeof req.body?.dry_run === 'boolean' ? req.body.dry_run : undefined;
      const result = await runFailSenseLegacyUi(batchTime.trim(), {
        dryRun: dry_run,
      });
      res.status(200).json(result);
    } catch (error) {
      logError(
        LogCategory.APP,
        `FailSense legacy UI: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'FailSense AI failed',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * POST /failsense/api
 * body: { batch_time, dry_run?: boolean }
 */
router.post(
  '/api',
  authenticate,
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req: Request, res: Response) => {
    try {
      const batchTime = req.body?.batch_time;
      if (
        !batchTime ||
        typeof batchTime !== 'string' ||
        batchTime.trim().length === 0
      ) {
        return res.status(400).json({ error: 'batch_time is required' });
      }
      const dry_run =
        typeof req.body?.dry_run === 'boolean' ? req.body.dry_run : undefined;
      const result = await runFailSenseApi(batchTime.trim(), {
        dryRun: dry_run,
      });
      res.status(200).json(result);
    } catch (error) {
      logError(LogCategory.APP, `FailSense API: ${(error as Error).message}`);
      res.status(500).json({
        error: 'FailSense AI failed',
        details: (error as Error).message,
      });
    }
  },
);
