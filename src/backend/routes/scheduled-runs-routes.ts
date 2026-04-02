import express, { type Request, type Response } from 'express';
import { Permission } from '../../shared/rbac.js';
import {
  authenticate,
  requirePermission,
} from '../../utils/auth-middleware.js';
import {
  LogCategory,
  logError,
  logInfo,
  logSuccess,
} from '../../utils/log-util.js';
import {
  createScheduledRun,
  deleteScheduledRun,
  getScheduledRuns,
  isValidType,
  pauseScheduledRuns,
  resumeScheduledRuns,
  type ScheduledRunType,
  updateScheduledRun,
} from '../db/queries/scheduled-runs.js';
import {
  triggerApiTestsWorkflow,
  triggerLegacyUiWorkflow,
} from '../services/github-actions-trigger.js';
import { triggerTestBatch } from '../services/test-batch-trigger.js';

export const router = express.Router();

const REQUIRED_FIELDS: Record<ScheduledRunType, readonly string[]> = {
  ui2: ['name', 'cronExpression', 'environment', 'typeOfRun', 'branch'],
  legacy: ['name', 'cronExpression', 'entrypoint', 'mvnCommand'],
  api: ['name', 'cronExpression', 'environment', 'track', 'typeOfRun'],
};

function validateRequiredStrings(
  body: Record<string, unknown>,
  fields: readonly string[],
): string | null {
  const missing = fields.filter((f) => {
    const val = body[f];
    return (
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim().length === 0)
    );
  });
  if (missing.length === 0) return null;
  return missing.length === 1
    ? `${missing[0]} is required`
    : `The following fields are required: ${missing.join(', ')}`;
}

function extractType(
  source: Record<string, unknown>,
  label: string,
  res: Response,
): ScheduledRunType | null {
  const { type } = source;
  if (!isValidType(type)) {
    logError(
      LogCategory.APP,
      `${label} → 400: invalid or missing type '${type}'`,
    );
    res.status(400).json({ error: 'type must be one of: ui2, legacy, api' });
    return null;
  }
  return type;
}

/**
 * GET /scheduled-runs?type=ui2|legacy|api
 */
router.get(
  '/',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_VIEW),
  async (req: Request, res: Response) => {
    const type = extractType(
      req.query as Record<string, unknown>,
      'GET /scheduled-runs',
      res,
    );
    if (!type) return;

    try {
      const runs = await getScheduledRuns(type);
      res.status(200).json(runs);
    } catch (error) {
      logError(
        LogCategory.APP,
        `GET /scheduled-runs?type=${type} → 500: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to fetch scheduled runs',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * POST /scheduled-runs/create
 */
router.post(
  '/create',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_CREATE),
  async (req: Request, res: Response) => {
    logInfo(
      LogCategory.APP,
      `POST /scheduled-runs/create → body: ${JSON.stringify(req.body)}`,
    );
    const type = extractType(req.body, 'POST /scheduled-runs/create', res);
    if (!type) return;

    try {
      const validationError = validateRequiredStrings(
        req.body,
        REQUIRED_FIELDS[type],
      );
      if (validationError) {
        logError(
          LogCategory.APP,
          `POST /scheduled-runs/create → 400: ${validationError}`,
        );
        return res.status(400).json({ error: validationError });
      }

      const { type: _type, ...fields } = req.body;

      if (type === 'ui2') {
        const { includePaths, excludePaths } = fields;
        if (
          includePaths !== undefined &&
          includePaths !== null &&
          !Array.isArray(includePaths)
        ) {
          return res
            .status(400)
            .json({ error: 'includePaths must be an array of strings' });
        }
        if (
          excludePaths !== undefined &&
          excludePaths !== null &&
          !Array.isArray(excludePaths)
        ) {
          return res
            .status(400)
            .json({ error: 'excludePaths must be an array of strings' });
        }
      }

      const input: Record<string, unknown> = {};
      for (const key of REQUIRED_FIELDS[type]) {
        const val = fields[key];
        input[key] = typeof val === 'string' ? val.trim() : val;
      }

      if (type === 'ui2') {
        input.includePaths = fields.includePaths ?? null;
        input.excludePaths = fields.excludePaths ?? null;
      }
      if (type === 'legacy') {
        input.branch = fields.branch?.trim() ?? 'main';
        input.postToSlack = fields.postToSlack ?? true;
      }
      if (type === 'api') {
        input.branch = fields.branch?.trim() ?? 'main';
      }
      input.enabled = fields.enabled ?? true;

      const run = await createScheduledRun(type, input);
      logSuccess(
        LogCategory.APP,
        `POST /scheduled-runs/create → 201: created '${(run as Record<string, unknown>).name}' (type: ${type})`,
      );
      res.status(201).json(run);
    } catch (error) {
      const message = (error as Error).message;
      const isDuplicate =
        message.includes('duplicate') || message.includes('unique');
      const status = isDuplicate ? 409 : 500;
      logError(
        LogCategory.APP,
        `POST /scheduled-runs/create → ${status}: ${message}`,
      );
      res.status(status).json({
        error: isDuplicate
          ? 'A scheduled run with that name already exists'
          : 'Failed to create scheduled run',
        details: message,
      });
    }
  },
);

/**
 * POST /scheduled-runs/update
 */
router.post(
  '/update',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_UPDATE),
  async (req: Request, res: Response) => {
    logInfo(
      LogCategory.APP,
      `POST /scheduled-runs/update → body: ${JSON.stringify(req.body)}`,
    );
    const type = extractType(req.body, 'POST /scheduled-runs/update', res);
    if (!type) return;

    try {
      const { uid, type: _type, ...fields } = req.body;

      if (!uid || (typeof uid === 'string' && !uid.trim())) {
        logError(
          LogCategory.APP,
          'POST /scheduled-runs/update → 400: uid is required',
        );
        return res.status(400).json({ error: 'uid is required' });
      }

      if (type === 'ui2') {
        const { includePaths, excludePaths } = fields;
        if (
          includePaths !== undefined &&
          includePaths !== null &&
          !Array.isArray(includePaths)
        ) {
          return res
            .status(400)
            .json({ error: 'includePaths must be an array of strings' });
        }
        if (
          excludePaths !== undefined &&
          excludePaths !== null &&
          !Array.isArray(excludePaths)
        ) {
          return res
            .status(400)
            .json({ error: 'excludePaths must be an array of strings' });
        }
      }

      const input: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined) {
          input[key] = typeof value === 'string' ? value.trim() : value;
        }
      }

      const run = await updateScheduledRun(type, uid.trim(), input);
      logSuccess(
        LogCategory.APP,
        `POST /scheduled-runs/update → 200: updated (uid: ${uid}, type: ${type})`,
      );
      res.status(200).json(run);
    } catch (error) {
      const message = (error as Error).message;
      const isNotFound = message.includes('not found');
      const isDuplicate =
        message.includes('duplicate') || message.includes('unique');
      const status = isNotFound ? 404 : isDuplicate ? 409 : 500;
      logError(
        LogCategory.APP,
        `POST /scheduled-runs/update → ${status}: ${message}`,
      );
      res.status(status).json({
        error: isNotFound
          ? message
          : isDuplicate
            ? 'A scheduled run with that name already exists'
            : 'Failed to update scheduled run',
        details: message,
      });
    }
  },
);

/**
 * POST /scheduled-runs/delete
 */
router.post(
  '/delete',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_DELETE),
  async (req: Request, res: Response) => {
    logInfo(
      LogCategory.APP,
      `POST /scheduled-runs/delete → body: ${JSON.stringify(req.body)}`,
    );
    const type = extractType(req.body, 'POST /scheduled-runs/delete', res);
    if (!type) return;

    try {
      const { uid } = req.body;
      if (!uid || (typeof uid === 'string' && !uid.trim())) {
        logError(
          LogCategory.APP,
          'POST /scheduled-runs/delete → 400: uid is required',
        );
        return res.status(400).json({ error: 'uid is required' });
      }

      await deleteScheduledRun(type, uid.trim());
      logSuccess(
        LogCategory.APP,
        `POST /scheduled-runs/delete → 200: deleted (uid: ${uid}, type: ${type})`,
      );
      res.status(200).json({ message: 'Scheduled run deleted' });
    } catch (error) {
      const message = (error as Error).message;
      const isNotFound = message.includes('not found');
      const status = isNotFound ? 404 : 500;
      logError(
        LogCategory.APP,
        `POST /scheduled-runs/delete → ${status}: ${message}`,
      );
      res.status(status).json({
        error: isNotFound ? message : 'Failed to delete scheduled run',
        details: message,
      });
    }
  },
);

/**
 * POST /scheduled-runs/pause
 */
router.post(
  '/pause',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_PAUSE),
  async (req: Request, res: Response) => {
    logInfo(
      LogCategory.APP,
      `POST /scheduled-runs/pause → body: ${JSON.stringify(req.body)}`,
    );
    const type = extractType(req.body, 'POST /scheduled-runs/pause', res);
    if (!type) return;

    try {
      const { pausedUntil } = req.body;
      if (
        !pausedUntil ||
        (typeof pausedUntil === 'string' && !pausedUntil.trim())
      ) {
        logError(
          LogCategory.APP,
          'POST /scheduled-runs/pause → 400: pausedUntil is required',
        );
        return res.status(400).json({ error: 'pausedUntil is required' });
      }

      const parsed = new Date(pausedUntil);
      if (isNaN(parsed.getTime())) {
        return res
          .status(400)
          .json({ error: 'pausedUntil must be a valid date' });
      }
      if (parsed <= new Date()) {
        return res
          .status(400)
          .json({ error: 'pausedUntil must be in the future' });
      }

      const count = await pauseScheduledRuns(type, parsed.toISOString());
      logSuccess(
        LogCategory.APP,
        `POST /scheduled-runs/pause → 200: paused ${count} ${type} runs until ${parsed.toISOString()}`,
      );
      res.status(200).json({
        message: `Paused ${count} scheduled runs until ${parsed.toISOString()}`,
        count,
      });
    } catch (error) {
      const message = (error as Error).message;
      logError(LogCategory.APP, `POST /scheduled-runs/pause → 500: ${message}`);
      res
        .status(500)
        .json({ error: 'Failed to pause scheduled runs', details: message });
    }
  },
);

/**
 * POST /scheduled-runs/resume
 */
router.post(
  '/resume',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_PAUSE),
  async (req: Request, res: Response) => {
    logInfo(
      LogCategory.APP,
      `POST /scheduled-runs/resume → body: ${JSON.stringify(req.body)}`,
    );
    const type = extractType(req.body, 'POST /scheduled-runs/resume', res);
    if (!type) return;

    try {
      const count = await resumeScheduledRuns(type);
      logSuccess(
        LogCategory.APP,
        `POST /scheduled-runs/resume → 200: resumed ${count} ${type} runs`,
      );
      res
        .status(200)
        .json({ message: `Resumed ${count} scheduled runs`, count });
    } catch (error) {
      const message = (error as Error).message;
      logError(
        LogCategory.APP,
        `POST /scheduled-runs/resume → 500: ${message}`,
      );
      res
        .status(500)
        .json({ error: 'Failed to resume scheduled runs', details: message });
    }
  },
);

/**
 * POST /scheduled-runs/trigger/ui2
 */
router.post(
  '/trigger/ui2',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_RUN),
  async (req: Request, res: Response) => {
    const { uid } = req.body;
    logInfo(LogCategory.APP, `POST /scheduled-runs/trigger/ui2 → uid: ${uid}`);
    try {
      if (!uid || (typeof uid === 'string' && !uid.trim())) {
        return res.status(400).json({ error: 'uid is required' });
      }

      const runs = await getScheduledRuns('ui2');
      const run = runs.find(
        (r: Record<string, unknown>) => r.uid === uid.trim(),
      ) as Record<string, unknown> | undefined;
      if (!run) {
        return res
          .status(404)
          .json({ error: `Scheduled run with uid ${uid} not found` });
      }

      const result = await triggerTestBatch({
        includePaths: (run.includePaths as string[] | null) ?? undefined,
        excludePaths: (run.excludePaths as string[] | null) ?? undefined,
        environment: run.environment as string,
        typeOfRun: run.typeOfRun as string,
        branch: run.branch as string,
      });

      logSuccess(
        LogCategory.APP,
        `POST /scheduled-runs/trigger/ui2 → 200: triggered '${run.name}' (batch: ${result.batchUid})`,
      );
      res.status(200).json({
        message: `Triggered '${run.name}' successfully`,
        batchUid: result.batchUid,
        testsQueued: result.testsQueued,
        testsSentToQueue: result.testsSentToQueue,
      });
    } catch (error) {
      const message = (error as Error).message;
      logError(
        LogCategory.APP,
        `POST /scheduled-runs/trigger/ui2 → 500: ${message}`,
      );
      res
        .status(500)
        .json({ error: 'Failed to trigger scheduled run', details: message });
    }
  },
);

/**
 * POST /scheduled-runs/trigger/legacy
 */
router.post(
  '/trigger/legacy',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_RUN),
  async (req: Request, res: Response) => {
    const { uid } = req.body;
    logInfo(
      LogCategory.APP,
      `POST /scheduled-runs/trigger/legacy → uid: ${uid}`,
    );
    try {
      if (!uid || (typeof uid === 'string' && !uid.trim())) {
        return res.status(400).json({ error: 'uid is required' });
      }

      const runs = await getScheduledRuns('legacy');
      const run = runs.find(
        (r: Record<string, unknown>) => r.uid === uid.trim(),
      ) as Record<string, unknown> | undefined;
      if (!run) {
        return res
          .status(404)
          .json({ error: `Legacy scheduled run with uid ${uid} not found` });
      }

      await triggerLegacyUiWorkflow({
        entrypoint: run.entrypoint as string,
        mvnCommand: run.mvnCommand as string,
        postToSlack: run.postToSlack as boolean,
        branch: run.branch as string,
      });

      logSuccess(
        LogCategory.APP,
        `POST /scheduled-runs/trigger/legacy → 200: triggered '${run.name}'`,
      );
      res.status(200).json({ message: `Triggered '${run.name}' successfully` });
    } catch (error) {
      const message = (error as Error).message;
      logError(
        LogCategory.APP,
        `POST /scheduled-runs/trigger/legacy → 500: ${message}`,
      );
      res.status(500).json({
        error: 'Failed to trigger legacy scheduled run',
        details: message,
      });
    }
  },
);

/**
 * POST /scheduled-runs/trigger/api
 */
router.post(
  '/trigger/api',
  authenticate,
  requirePermission(Permission.SCHEDULED_RUNS_RUN),
  async (req: Request, res: Response) => {
    const { uid } = req.body;
    logInfo(LogCategory.APP, `POST /scheduled-runs/trigger/api → uid: ${uid}`);
    try {
      if (!uid || (typeof uid === 'string' && !uid.trim())) {
        return res.status(400).json({ error: 'uid is required' });
      }

      const runs = await getScheduledRuns('api');
      const run = runs.find(
        (r: Record<string, unknown>) => r.uid === uid.trim(),
      ) as Record<string, unknown> | undefined;
      if (!run) {
        return res
          .status(404)
          .json({ error: `API scheduled run with uid ${uid} not found` });
      }

      await triggerApiTestsWorkflow({
        environment: run.environment as string,
        track: run.track as string,
        typeOfRun: run.typeOfRun as string,
        branch: run.branch as string,
      });

      logSuccess(
        LogCategory.APP,
        `POST /scheduled-runs/trigger/api → 200: triggered '${run.name}'`,
      );
      res.status(200).json({ message: `Triggered '${run.name}' successfully` });
    } catch (error) {
      const message = (error as Error).message;
      logError(
        LogCategory.APP,
        `POST /scheduled-runs/trigger/api → 500: ${message}`,
      );
      res.status(500).json({
        error: 'Failed to trigger API scheduled run',
        details: message,
      });
    }
  },
);
