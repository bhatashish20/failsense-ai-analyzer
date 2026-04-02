import express, { type Request, type Response } from 'express';
import { Permission } from '../../shared/rbac.js';
import {
  authenticate,
  requirePermission,
} from '../../utils/auth-middleware.js';
import { LogCategory, logError } from '../../utils/log-util.js';
import { getTaapUiTestBatches } from '../db/queries/ui-test-batches.js';
import { triggerTestBatch } from '../services/test-batch-trigger.js';

/**
 * Express router for UI test batch/run triggering endpoints.
 * Handles triggering and managing UI test execution batches.
 */
export const router = express.Router();

interface ValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates that a value is an array of non-empty strings.
 */
function validateStringArray(
  value: unknown,
  fieldName: string,
  required = false,
): ValidationResult {
  if (value === undefined || value === null) {
    if (required) {
      return { valid: false, error: `${fieldName} is required` };
    }
    return { valid: true };
  }

  if (!Array.isArray(value)) {
    return { valid: false, error: `${fieldName} must be an array` };
  }

  if (required && value.length === 0) {
    return { valid: false, error: `${fieldName} must not be empty` };
  }

  if (
    value.length > 0 &&
    !value.every((item) => typeof item === 'string' && item.trim().length > 0)
  ) {
    return {
      valid: false,
      error: `${fieldName} must be an array of non-empty strings`,
    };
  }

  return { valid: true };
}

/**
 * Validates that a value is a non-empty string.
 */
function validateString(
  value: unknown,
  fieldName: string,
  required = false,
): ValidationResult {
  if (value === undefined || value === null) {
    if (required) {
      return { valid: false, error: `${fieldName} is required` };
    }
    return { valid: true };
  }

  if (typeof value !== 'string' || value.trim().length === 0) {
    return { valid: false, error: `${fieldName} must be a non-empty string` };
  }

  return { valid: true };
}

interface TriggerRequestBody {
  include_paths?: string[];
  exclude_paths?: string[];
  environment?: string;
  type_of_run?: string;
  branch?: string;
  visible_in_reporting?: boolean;
  concurrency_limit?: number;
}

/**
 * POST /ui-tests/test-batches/trigger
 * Trigger a new UI test batch/run.
 */
router.post(
  '/trigger',
  authenticate,
  requirePermission(Permission.TEST_RUNS_RERUN),
  async (req: Request<unknown, unknown, TriggerRequestBody>, res: Response) => {
    try {
      const {
        include_paths,
        exclude_paths,
        environment,
        type_of_run,
        branch,
        visible_in_reporting,
        concurrency_limit,
      } = req.body;

      // Collect all validation errors
      const missingRequiredFields: string[] = [];

      const includePathsValidation = validateStringArray(
        include_paths,
        'include_paths',
        false,
      );
      if (!includePathsValidation.valid) {
        return res.status(400).json({ error: includePathsValidation.error });
      }

      const excludePathsValidation = validateStringArray(
        exclude_paths,
        'exclude_paths',
        false,
      );
      if (!excludePathsValidation.valid) {
        return res.status(400).json({ error: excludePathsValidation.error });
      }

      const envValidation = validateString(environment, 'environment', true);
      if (!envValidation.valid) {
        missingRequiredFields.push('environment');
      }

      const typeOfRunValidation = validateString(
        type_of_run,
        'type_of_run',
        true,
      );
      if (!typeOfRunValidation.valid) {
        missingRequiredFields.push('type_of_run');
      }

      const branchValidation = validateString(branch, 'branch', true);
      if (!branchValidation.valid) {
        missingRequiredFields.push('branch');
      }

      // Return all errors in a human-readable format
      if (missingRequiredFields.length > 0) {
        const errorMessage =
          missingRequiredFields.length === 1
            ? missingRequiredFields[0]
            : `The following fields are required: ${missingRequiredFields.join(', ')}.`;
        return res.status(400).json({ error: errorMessage });
      }

      if (
        concurrency_limit !== undefined &&
        (typeof concurrency_limit !== 'number' ||
          !Number.isInteger(concurrency_limit) ||
          concurrency_limit < 1)
      ) {
        return res
          .status(400)
          .json({ error: 'concurrency_limit must be a positive integer' });
      }

      const result = await triggerTestBatch({
        includePaths: include_paths,
        excludePaths: exclude_paths,
        environment: environment!,
        typeOfRun: type_of_run!,
        branch: branch!,
        visibleInReporting: visible_in_reporting,
        concurrencyLimit: concurrency_limit,
      });

      res.status(200).json({
        message: 'UI test batch triggered successfully',
        batch_uid: result.batchUid,
        tests_queued: result.testsQueued,
        tests_sent_to_queue: result.testsSentToQueue,
      });
    } catch (error) {
      console.error('Failed to trigger UI test batch:', error);
      res.status(500).json({
        error: 'Failed to trigger UI test batch',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * GET /ui-tests/test-batches/batches
 * Fetch TAAP test batches from the last 7 days.
 */
router.get('/batches', authenticate, async (req: Request, res: Response) => {
  try {
    const { type_of_run, visible_in_reporting } = req.query;
    if (type_of_run !== undefined && typeof type_of_run !== 'string') {
      return res
        .status(400)
        .json({ error: 'type_of_run query parameter must be a string' });
    }
    if (
      visible_in_reporting !== undefined &&
      typeof visible_in_reporting !== 'string'
    ) {
      return res.status(400).json({
        error: 'visible_in_reporting query parameter must be a string',
      });
    }
    const typeOfRunValue =
      typeof type_of_run === 'string' && type_of_run.trim().length > 0
        ? type_of_run.trim()
        : undefined;
    let visibleInReportingValue: boolean | undefined;
    if (
      typeof visible_in_reporting === 'string' &&
      visible_in_reporting.trim().length > 0
    ) {
      if (visible_in_reporting === 'true') {
        visibleInReportingValue = true;
      } else if (visible_in_reporting === 'false') {
        visibleInReportingValue = false;
      } else {
        return res
          .status(400)
          .json({ error: 'visible_in_reporting must be "true" or "false"' });
      }
    }
    const batches = await getTaapUiTestBatches(
      typeOfRunValue,
      visibleInReportingValue,
    );
    res.status(200).json(batches);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP test batches: ${(error as Error).message}`,
    );
    res.status(500).json({
      error: 'Failed to fetch TAAP test batches',
      details: (error as Error).message,
    });
  }
});
