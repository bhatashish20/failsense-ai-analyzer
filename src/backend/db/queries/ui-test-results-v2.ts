import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { postToSlackDebugChannel } from '../../../utils/http-tool.js';
import { LogCategory, logError, logInfo } from '../../../utils/log-util.js';
import { db } from '../index.js';
import {
  labels,
  managers,
  products,
  uiTestsSchemaFailureGroupings,
  uiTestsSchemaTestBatches,
  uiTestsSchemaTestInfo,
  uiTestsSchemaTestLabels,
  uiTestsSchemaTestResults,
  uiTestsSchemaTestResultsFailureGroupings,
} from '../schema.js';
import { toUtcIso } from './ui-test-batches.js';

interface TestResultPayload {
  uid: string;
  startTime?: string | null;
  endTime?: string | null;
  passed?: boolean | null;
  failureSummary?: string | null;
  failureRootCause?: string | null;
  momenticUrl?: string | null;
  traceUrl?: string | null;
  videoUrl?: string | null;
  sdetTask?: string | null;
  sdetTaskStatus?: string | null;
  rAndDTask?: string | null;
  rAndDTaskStatus?: string | null;
  notes?: string | null;
  managerName?: string | null;
  failureGroupings?: string[];
  stepCompleted?: number | null;
  totalSteps?: number | null;
}

function getTaapUiSuiteProductConditions(
  suites?: string[],
  products?: string[],
) {
  const conditions: SQL[] = [];
  if (suites && suites.length > 0) {
    conditions.push(inArray(uiTestsSchemaTestInfo.suite, suites) as SQL);
  }
  if (products && products.length > 0) {
    conditions.push(inArray(uiTestsSchemaTestInfo.product, products) as SQL);
  }
  return conditions;
}

function buildTaapUiWhereCondition(conditions: SQL[]) {
  if (conditions.length === 1) {
    return conditions[0];
  }
  return and(...conditions);
}

const FAILURE_SUMMARY_MAX_LENGTH = 5000;
const FAILURE_ROOT_CAUSE_MAX_LENGTH = 5000;
const TRUNCATION_SUFFIX = '... [truncated]';

/**
 * Truncates a string to maxLength, appending a suffix when truncated.
 * Used for failureSummary and failureRootCause to fit varchar column limits.
 */
function truncateForStorage(
  value: string | null | undefined,
  maxLength: number,
  fieldName: string,
  uid: string,
): string | null {
  if (value == null || value === '') return null;
  if (value.length <= maxLength) return value;
  logInfo(
    LogCategory.PSQL,
    `Truncated ${fieldName} for uid='${uid}' (${value.length} -> ${maxLength} chars)`,
  );
  return (
    value.slice(0, maxLength - TRUNCATION_SUFFIX.length) + TRUNCATION_SUFFIX
  );
}

/**
 * Normalizes a timestamp string to UTC ISO format for storage.
 * Ensures values are stored as UTC regardless of sender timezone or format.
 */
function toUtcIsoString(value: string | null | undefined): string | null {
  if (value == null || value === '') {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Updates the test result row in the 'ui_tests.test_results' table by uid.
 * Only updates fields that are provided in the payload.
 * For startTime and endTime, only updates if the new value is later than the existing value
 * to handle out-of-order SQS message processing.
 * For stepCompleted, stores the maximum of the incoming value and the row value (same reason).
 */
export async function updateTestResult(testResult: string): Promise<string> {
  try {
    const json: TestResultPayload = JSON.parse(testResult);
    const { uid, failureGroupings, managerName, ...updateFields } = json;

    logInfo(
      LogCategory.PSQL,
      `Attempting to update test result with uid: '${uid}'`,
    );

    // Build the update object with only provided fields
    const updateData: Record<string, unknown> = {};

    const needsExistingForTimestamps =
      updateFields.startTime !== undefined ||
      updateFields.endTime !== undefined;
    const needsExistingForStep = updateFields.stepCompleted !== undefined;

    let existing:
      | {
          startTime: string | null;
          endTime: string | null;
          stepCompleted: number | null;
        }
      | undefined;

    if (needsExistingForTimestamps || needsExistingForStep) {
      const existingResult = await db
        .select({
          startTime: uiTestsSchemaTestResults.startTime,
          endTime: uiTestsSchemaTestResults.endTime,
          stepCompleted: uiTestsSchemaTestResults.stepCompleted,
        })
        .from(uiTestsSchemaTestResults)
        .where(eq(uiTestsSchemaTestResults.uid, uid))
        .limit(1);

      existing = existingResult[0];
    }

    // For timestamp fields, only update if the new value is later than existing (out-of-order SQS)
    if (needsExistingForTimestamps) {
      // Only update startTime if new value is later than existing (or existing is null)
      if (updateFields.startTime !== undefined) {
        const newStartTime = updateFields.startTime
          ? new Date(updateFields.startTime)
          : null;
        const existingStartTime = existing?.startTime
          ? new Date(existing.startTime)
          : null;

        if (
          !existingStartTime ||
          (newStartTime && newStartTime >= existingStartTime)
        ) {
          updateData.startTime = toUtcIsoString(updateFields.startTime);
        } else {
          logInfo(
            LogCategory.PSQL,
            'Skipping startTime update - new value is earlier than existing',
          );
        }
      }

      // Only update endTime if new value is later than existing (or existing is null)
      if (updateFields.endTime !== undefined) {
        const newEndTime = updateFields.endTime
          ? new Date(updateFields.endTime)
          : null;
        const existingEndTime = existing?.endTime
          ? new Date(existing.endTime)
          : null;

        if (!existingEndTime || (newEndTime && newEndTime >= existingEndTime)) {
          updateData.endTime = toUtcIsoString(updateFields.endTime);
        } else {
          logInfo(
            LogCategory.PSQL,
            'Skipping endTime update - new value is earlier than existing',
          );
        }
      }
    }

    // step_completed: keep the higher value (SQS is not strictly ordered)
    if (needsExistingForStep) {
      const raw = updateFields.stepCompleted;
      if (raw != null && Number.isFinite(Number(raw))) {
        const newNum = Number(raw);
        const existingNum =
          existing?.stepCompleted != null
            ? Number(existing.stepCompleted)
            : null;
        const merged = Math.max(existingNum ?? 0, newNum);
        if (merged !== existingNum) {
          updateData.stepCompleted = merged;
        }
      }
    }

    if (updateFields.passed !== undefined) {
      updateData.passed = updateFields.passed;
    }
    if (updateFields.failureSummary !== undefined) {
      updateData.failureSummary = truncateForStorage(
        updateFields.failureSummary,
        FAILURE_SUMMARY_MAX_LENGTH,
        'failureSummary',
        uid,
      );
    }
    if (updateFields.failureRootCause !== undefined) {
      updateData.failureRootCause = truncateForStorage(
        updateFields.failureRootCause,
        FAILURE_ROOT_CAUSE_MAX_LENGTH,
        'failureRootCause',
        uid,
      );
    }
    if (updateFields.momenticUrl !== undefined) {
      updateData.momenticUrl = updateFields.momenticUrl;
    }
    if (updateFields.traceUrl !== undefined) {
      updateData.traceUrl = updateFields.traceUrl;
    }
    if (updateFields.videoUrl !== undefined) {
      updateData.videoUrl = updateFields.videoUrl;
    }
    if (updateFields.sdetTask !== undefined) {
      updateData.sdetTask = updateFields.sdetTask;
    }
    if (updateFields.sdetTaskStatus !== undefined) {
      updateData.sdetTaskStatus = updateFields.sdetTaskStatus;
    }
    if (updateFields.rAndDTask !== undefined) {
      updateData.rAndDTask = updateFields.rAndDTask;
    }
    if (updateFields.rAndDTaskStatus !== undefined) {
      updateData.rAndDTaskStatus = updateFields.rAndDTaskStatus;
    }
    if (updateFields.notes !== undefined) {
      updateData.notes = updateFields.notes;
    }
    if (updateFields.totalSteps !== undefined) {
      updateData.totalSteps = updateFields.totalSteps;
    }

    // Get manager UID if manager name is provided
    if (managerName !== undefined) {
      if (managerName) {
        updateData.managerUid = await getOrCreateManager(managerName);
      } else {
        updateData.managerUid = null;
      }
    }

    // Update test result if there are fields to update
    if (Object.keys(updateData).length > 0) {
      await db
        .update(uiTestsSchemaTestResults)
        .set(updateData)
        .where(eq(uiTestsSchemaTestResults.uid, uid));

      logInfo(
        LogCategory.PSQL,
        `Updated test result with uid: '${uid}' (${Object.keys(updateData).length} field(s))`,
      );
    }

    // Handle failure groupings if provided
    if (failureGroupings !== undefined && failureGroupings.length > 0) {
      await addFailureGroupings(uid, failureGroupings);
    }

    logInfo(
      LogCategory.PSQL,
      `Successfully updated test result with uid: '${uid}'`,
    );
    return uid;
  } catch (error) {
    logError(LogCategory.PSQL, 'Failed to update test result');
    postToSlackDebugChannel(
      `[PSQL] Failed to update test result: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Gets or creates a manager record and returns its UID.
 */
async function getOrCreateManager(managerName: string): Promise<string> {
  try {
    // Try to find existing manager
    const existingManager = await db
      .select({ uid: managers.uid })
      .from(managers)
      .where(eq(managers.name, managerName))
      .limit(1);

    if (existingManager.length > 0) {
      return existingManager[0].uid;
    }

    // Create new manager
    const insertResult = await db
      .insert(managers)
      .values({ name: managerName })
      .returning({ uid: managers.uid });

    logInfo(
      LogCategory.PSQL,
      `Created new manager '${managerName}' with uid: '${insertResult[0].uid}'`,
    );
    return insertResult[0].uid;
  } catch (error) {
    logError(LogCategory.PSQL, 'Failed to get or create manager');
    throw error;
  }
}

/**
 * Adds failure groupings for a test result.
 */
async function addFailureGroupings(
  testResultUid: string,
  failureGroupingDescriptions: string[],
): Promise<void> {
  try {
    for (const description of failureGroupingDescriptions) {
      // Get or create failure grouping
      let failureGroupingUid: string;

      const existingGrouping = await db
        .select({ uid: uiTestsSchemaFailureGroupings.uid })
        .from(uiTestsSchemaFailureGroupings)
        .where(eq(uiTestsSchemaFailureGroupings.description, description))
        .limit(1);

      if (existingGrouping.length > 0) {
        failureGroupingUid = existingGrouping[0].uid;
      } else {
        const insertResult = await db
          .insert(uiTestsSchemaFailureGroupings)
          .values({ description })
          .returning({ uid: uiTestsSchemaFailureGroupings.uid });
        failureGroupingUid = insertResult[0].uid;
      }

      // Create mapping
      await db
        .insert(uiTestsSchemaTestResultsFailureGroupings)
        .values({
          testResultUid,
          failureGroupingUid,
        })
        .onConflictDoNothing();
    }

    logInfo(
      LogCategory.PSQL,
      `Added ${failureGroupingDescriptions.length} failure grouping(s) for test result '${testResultUid}'`,
    );
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to add failure groupings for test result '${testResultUid}'`,
    );
    throw error;
  }
}

/**
 * Check previous batches for a duplicate failure (same step token in failureSummary).
 * If found, copy assigned_to, root_cause, sdet_task, r_and_d_task, and notes
 * to the newly updated test result for this incoming payload.
 */
export async function checkForDuplicateFailure(
  testResult: string,
): Promise<boolean> {
  try {
    const json: TestResultPayload = JSON.parse(testResult);

    if (!json.uid || !json.failureSummary) {
      logInfo(
        LogCategory.PSQL,
        'Duplicate check skipped: missing uid or failureSummary',
      );
      return false;
    }

    const stepMatch = json.failureSummary.match(/step\s\d{1,3}/i);
    if (!stepMatch) {
      logInfo(
        LogCategory.PSQL,
        `Duplicate check skipped: no step token in failureSummary for uid='${json.uid}'`,
      );
      return false;
    }
    const stepToken = stepMatch[0];

    const currentResult = await db
      .select({
        uid: uiTestsSchemaTestResults.uid,
        testUid: uiTestsSchemaTestResults.testUid,
        batchUid: uiTestsSchemaTestResults.batchUid,
      })
      .from(uiTestsSchemaTestResults)
      .where(eq(uiTestsSchemaTestResults.uid, json.uid))
      .limit(1);

    const current = currentResult[0];
    if (!current?.testUid || !current.batchUid) {
      logInfo(
        LogCategory.PSQL,
        `Duplicate check skipped: missing testUid/batchUid for uid='${json.uid}'`,
      );
      return false;
    }

    const batchResult = await db
      .select({ startTime: uiTestsSchemaTestBatches.startTime })
      .from(uiTestsSchemaTestBatches)
      .where(eq(uiTestsSchemaTestBatches.uid, current.batchUid))
      .limit(1);

    const currentStartTime = batchResult[0]?.startTime;
    if (!currentStartTime) {
      logInfo(
        LogCategory.PSQL,
        `Duplicate check skipped: missing batch startTime for uid='${json.uid}'`,
      );
      return false;
    }

    const duplicate = await db
      .select({
        uid: uiTestsSchemaTestResults.uid,
        assignedTo: uiTestsSchemaTestResults.assignedTo,
        rootCause: uiTestsSchemaTestResults.rootCause,
        sdetTask: uiTestsSchemaTestResults.sdetTask,
        sdetTaskStatus: uiTestsSchemaTestResults.sdetTaskStatus,
        rAndDTask: uiTestsSchemaTestResults.rAndDTask,
        rAndDTaskStatus: uiTestsSchemaTestResults.rAndDTaskStatus,
        notes: uiTestsSchemaTestResults.notes,
      })
      .from(uiTestsSchemaTestResults)
      .innerJoin(
        uiTestsSchemaTestBatches,
        eq(uiTestsSchemaTestResults.batchUid, uiTestsSchemaTestBatches.uid),
      )
      .where(
        and(
          eq(uiTestsSchemaTestResults.testUid, current.testUid),
          eq(uiTestsSchemaTestResults.passed, false),
          sql`${uiTestsSchemaTestBatches.startTime} < to_timestamp(${currentStartTime}, 'MM/DD/YYYY HH24:MI:SS.MS')`,
          sql`${uiTestsSchemaTestBatches.startTime} >= to_timestamp(${currentStartTime}, 'MM/DD/YYYY HH24:MI:SS.MS') - interval '3 days'`,
          sql`${uiTestsSchemaTestResults.failureSummary} ILIKE ${`%${stepToken}%`}`,
        ),
      )
      .orderBy(sql`${uiTestsSchemaTestBatches.startTime} DESC`)
      .limit(1);

    if (!duplicate.length) {
      logInfo(
        LogCategory.PSQL,
        `No duplicate failure found for uid='${json.uid}', stepToken='${stepToken}'`,
      );
      return false;
    }

    const duplicateData = duplicate[0];
    if (duplicateData.rootCause === null) {
      logInfo(
        LogCategory.PSQL,
        `Duplicate failure has no rootCause for uid='${json.uid}', stepToken='${stepToken}'`,
      );
      return false;
    }

    const updated = await db
      .update(uiTestsSchemaTestResults)
      .set({
        assignedTo: duplicateData.assignedTo ?? null,
        rootCause: duplicateData.rootCause ?? null,
        sdetTask: duplicateData.sdetTask ?? null,
        sdetTaskStatus: duplicateData.sdetTaskStatus ?? null,
        rAndDTask: duplicateData.rAndDTask ?? null,
        rAndDTaskStatus: duplicateData.rAndDTaskStatus ?? null,
        notes: duplicateData.notes ?? null,
      })
      .where(eq(uiTestsSchemaTestResults.uid, json.uid))
      .returning({ uid: uiTestsSchemaTestResults.uid });

    if (updated.length) {
      logInfo(
        LogCategory.PSQL,
        `Copied duplicate failure metadata for uid='${json.uid}', stepToken='${stepToken}'`,
      );
      return true;
    }

    logError(
      LogCategory.PSQL,
      `Unable to update duplicate failure metadata for uid='${json.uid}', stepToken='${stepToken}'`,
    );
    return false;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to check/copy duplicate failure metadata: ${(error as Error).message}`,
    );
    postToSlackDebugChannel(
      `[PSQL] Failed to check/copy duplicate failure metadata: ${(error as Error).message}`,
    );
    return false;
  }
}

// ============================================================================
// TAAP Batch Statistics Queries
// ============================================================================

/**
 * Get the total number of tests that ran (end_time not null) in a batch.
 * @param {string} batchUid - The UID of the batch to get stats for.
 * @returns {Promise<{ total: number }>} - The count of tests that ran.
 */
export async function getTaapUiBatchTestsRan(
  batchUid: string,
  suites: string[] = [],
  products: string[] = [],
): Promise<{ total: number }> {
  try {
    const suiteProductConditions = getTaapUiSuiteProductConditions(
      suites,
      products,
    );
    const query = db
      .select({
        total: count(),
      })
      .from(uiTestsSchemaTestResults)
      .innerJoin(
        uiTestsSchemaTestInfo,
        eq(uiTestsSchemaTestResults.testUid, uiTestsSchemaTestInfo.uid),
      );

    const conditions: SQL[] = [
      eq(uiTestsSchemaTestResults.batchUid, batchUid),
      isNotNull(uiTestsSchemaTestResults.endTime),
      ...suiteProductConditions,
    ];

    const result = await query.where(buildTaapUiWhereCondition(conditions));

    return { total: Number(result[0]?.total ?? 0) };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch batch tests ran for batchUid='${batchUid}'`,
    );
    throw error;
  }
}

/**
 * Get the official pass rate for a batch as a percentage.
 * @param {string} batchUid - The UID of the batch to get stats for.
 * @returns {Promise<{ pass_rate: number }>} - The pass rate percentage (0-100).
 */
export async function getTaapUiBatchOfficialPassRate(
  batchUid: string,
  suites: string[] = [],
  products: string[] = [],
): Promise<{ pass_rate: number }> {
  try {
    const suiteProductConditions = getTaapUiSuiteProductConditions(
      suites,
      products,
    );
    const query = db
      .select({
        pass_rate: sql<number>`COALESCE(ROUND(100.0 * CAST(COUNT(*) FILTER(WHERE ${uiTestsSchemaTestResults.passed} = true AND ${uiTestsSchemaTestResults.endTime} IS NOT NULL) AS NUMERIC) / NULLIF(CAST(COUNT(*) FILTER(WHERE ${uiTestsSchemaTestResults.endTime} IS NOT NULL) AS NUMERIC), 0), 2), 0)`,
      })
      .from(uiTestsSchemaTestResults)
      .innerJoin(
        uiTestsSchemaTestInfo,
        eq(uiTestsSchemaTestResults.testUid, uiTestsSchemaTestInfo.uid),
      );

    const conditions: SQL[] = [
      eq(uiTestsSchemaTestResults.batchUid, batchUid),
      ...suiteProductConditions,
    ];

    const result = await query.where(buildTaapUiWhereCondition(conditions));

    return { pass_rate: Number(result[0]?.pass_rate ?? 0) };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch batch official pass rate for batchUid='${batchUid}'`,
    );
    throw error;
  }
}

/**
 * Returns true when every test result for the batch has an end_time set.
 * @param {string} batchUid - The UID of the batch.
 * @returns {Promise<boolean>} - True if no rows have null end_time for this batch.
 */
export async function getTaapUiBatchAllCompleted(
  batchUid: string,
): Promise<boolean> {
  try {
    const result = await db
      .select({ count: count() })
      .from(uiTestsSchemaTestResults)
      .where(
        and(
          eq(uiTestsSchemaTestResults.batchUid, batchUid),
          isNull(uiTestsSchemaTestResults.endTime),
        ),
      );
    const incompleteCount = Number(result[0]?.count ?? 0);
    return incompleteCount === 0;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to check batch all completed for batchUid='${batchUid}'`,
    );
    throw error;
  }
}

// ============================================================================
// TAAP Queries
// ============================================================================

/**
 * Get all failed tests for a batch, joining test_results with test_info and labels.
 * @param {string} batchUid - The UID of the batch to get failed tests for.
 * @returns {Promise<Array>} - Array of failed test results with test info and labels.
 */
export async function getTaapUiFailedTests(batchUid: string) {
  try {
    const managerViaProduct = alias(managers, 'manager_via_product');
    const managerViaResult = alias(managers, 'manager_via_result');
    // Manager: test_results.manager_uid if set, else product assignment (test_info.product
    // may match slug_1, slug_2, product name, or case-insensitive trimmed slug/name).
    const results = await db
      .select({
        uid: uiTestsSchemaTestResults.uid,
        testUid: uiTestsSchemaTestResults.testUid,
        startTime: toUtcIso(uiTestsSchemaTestResults.startTime),
        endTime: toUtcIso(uiTestsSchemaTestResults.endTime),
        passed: uiTestsSchemaTestResults.passed,
        failureSummary: uiTestsSchemaTestResults.failureSummary,
        failureRootCause: uiTestsSchemaTestResults.failureRootCause,
        momenticUrl: uiTestsSchemaTestResults.momenticUrl,
        traceUrl: uiTestsSchemaTestResults.traceUrl,
        videoUrl: uiTestsSchemaTestResults.videoUrl,
        sdetTask: uiTestsSchemaTestResults.sdetTask,
        sdetTaskStatus: uiTestsSchemaTestResults.sdetTaskStatus,
        rAndDTask: uiTestsSchemaTestResults.rAndDTask,
        rAndDTaskStatus: uiTestsSchemaTestResults.rAndDTaskStatus,
        notes: uiTestsSchemaTestResults.notes,
        assignedTo: uiTestsSchemaTestResults.assignedTo,
        markAsReviewed: uiTestsSchemaTestResults.markAsReviewed,
        rootCause: uiTestsSchemaTestResults.rootCause,
        queuedTime: toUtcIso(uiTestsSchemaTestResults.queuedTime),
        stepCompleted: uiTestsSchemaTestResults.stepCompleted,
        totalSteps: uiTestsSchemaTestResults.totalSteps,
        testName: uiTestsSchemaTestInfo.testName,
        description: uiTestsSchemaTestInfo.description,
        suite: uiTestsSchemaTestInfo.suite,
        component: uiTestsSchemaTestInfo.component,
        product: uiTestsSchemaTestInfo.product,
        path: uiTestsSchemaTestInfo.path,
        managerNameDirect: managerViaResult.name,
        managerSlackDirect: managerViaResult.slackMemberId,
        managerNameProduct: managerViaProduct.name,
        managerSlackProduct: managerViaProduct.slackMemberId,
      })
      .from(uiTestsSchemaTestResults)
      .innerJoin(
        uiTestsSchemaTestInfo,
        eq(uiTestsSchemaTestResults.testUid, uiTestsSchemaTestInfo.uid),
      )
      .leftJoin(
        products,
        or(
          eq(uiTestsSchemaTestInfo.product, products.slug1),
          eq(uiTestsSchemaTestInfo.product, products.slug2),
          eq(uiTestsSchemaTestInfo.product, products.name),
          sql`LOWER(TRIM(${uiTestsSchemaTestInfo.product})) = LOWER(TRIM(${products.slug1}))`,
          sql`LOWER(TRIM(${uiTestsSchemaTestInfo.product})) = LOWER(TRIM(${products.name}))`,
        ),
      )
      .leftJoin(
        managerViaProduct,
        eq(products.managerUid, managerViaProduct.uid),
      )
      .leftJoin(
        managerViaResult,
        eq(uiTestsSchemaTestResults.managerUid, managerViaResult.uid),
      )
      .where(
        and(
          eq(uiTestsSchemaTestResults.batchUid, batchUid),
          eq(uiTestsSchemaTestResults.passed, false),
        ),
      )
      .orderBy(uiTestsSchemaTestInfo.testName);

    // Get unique test UIDs to fetch labels
    const testUids = [...new Set(results.map((r) => r.testUid))];

    // Build a map of testUid -> labels array
    const labelsMap = new Map<string, string[]>();

    if (testUids.length > 0) {
      // Fetch labels for all test UIDs by joining test_labels with labels
      const labelResults = await db
        .select({
          testUid: uiTestsSchemaTestLabels.testUid,
          labelName: labels.name,
        })
        .from(uiTestsSchemaTestLabels)
        .innerJoin(labels, eq(uiTestsSchemaTestLabels.labelUid, labels.uid))
        .where(inArray(uiTestsSchemaTestLabels.testUid, testUids));

      // Group labels by testUid
      for (const row of labelResults) {
        const existing = labelsMap.get(row.testUid) || [];
        existing.push(row.labelName);
        labelsMap.set(row.testUid, existing);
      }
    }

    return results.map((row) => ({
      uid: row.uid,
      test_uid: row.testUid,
      start_time: row.startTime,
      end_time: row.endTime,
      passed: row.passed,
      failure_summary: row.failureSummary,
      failure_root_cause: row.failureRootCause,
      momentic_url: row.momenticUrl,
      trace_url: row.traceUrl,
      video_url: row.videoUrl,
      sdet_task: row.sdetTask,
      sdet_task_status: row.sdetTaskStatus,
      r_and_d_task: row.rAndDTask,
      r_and_d_task_status: row.rAndDTaskStatus,
      notes: row.notes,
      assigned_to: row.assignedTo,
      mark_as_reviewed: row.markAsReviewed,
      root_cause: row.rootCause,
      queued_time: row.queuedTime,
      step_completed: row.stepCompleted,
      total_steps: row.totalSteps,
      test_name: row.testName,
      description: row.description,
      suite: row.suite,
      component: row.component,
      product: row.product,
      path: row.path,
      manager_name:
        row.managerNameDirect ?? row.managerNameProduct ?? null,
      manager_slack_member_id:
        row.managerSlackDirect ?? row.managerSlackProduct ?? null,
      labels: labelsMap.get(row.testUid) || [],
    }));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP failed tests for batchUid='${batchUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}

export type AttemptStatus =
  | 'queued'
  | 'dispatched'
  | 'running'
  | 'passed'
  | 'failed';

/**
 * Get all tests in a batch, grouped by test_uid with an attempts array.
 *
 * Each test is represented once. Its `attempts` array contains every
 * test_results row for that test_uid in the batch, ordered newest-first.
 *
 * Each attempt has a `status` derived from its lifecycle columns:
 *   passed      – end_time set, passed = true
 *   failed      – end_time set, passed = false
 *   running     – start_time set, end_time null
 *   dispatched  – dispatched_at set, start_time null, end_time null
 *   queued      – none of the above timestamps set
 *
 * @param batchUid - The UID of the batch.
 */
export async function getTestResults(batchUid: string) {
  try {
    const result = await db.execute(sql`
      SELECT
        r.uid,
        r.test_uid,
        to_char(r.start_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS start_time,
        to_char(r.end_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS end_time,
        r.passed,
        r.failure_summary,
        r.failure_root_cause,
        r.momentic_url,
        r.trace_url,
        r.video_url,
        r.sdet_task,
        r.sdet_task_status,
        r.r_and_d_task,
        r.r_and_d_task_status,
        r.notes,
        r.assigned_to,
        r.mark_as_reviewed,
        r.root_cause,
        to_char(r.queued_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS queued_time,
        to_char(r.dispatched_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS dispatched_at,
        r.step_completed,
        r.total_steps,
        CASE
          WHEN r.end_time IS NOT NULL AND r.passed = true THEN 'passed'
          WHEN r.end_time IS NOT NULL AND r.passed = false THEN 'failed'
          WHEN r.start_time IS NOT NULL AND r.end_time IS NULL THEN 'running'
          WHEN r.dispatched_at IS NOT NULL AND r.start_time IS NULL AND r.end_time IS NULL THEN 'dispatched'
          ELSE 'queued'
        END AS status,
        ti.test_name,
        ti.description,
        ti.suite,
        ti.component,
        ti.product,
        ti.path,
        COALESCE(m_direct.name, m_product.name) AS manager_name,
        COALESCE(m_direct.slack_member_id, m_product.slack_member_id) AS manager_slack_member_id
      FROM ui_tests.test_results r
      INNER JOIN ui_tests.test_info ti ON ti.uid = r.test_uid
      LEFT JOIN managers m_direct ON m_direct.uid = r.manager_uid
      LEFT JOIN products p ON (
        p.slug_1 = ti.product
        OR p.slug_2 = ti.product
        OR p.name = ti.product
        OR LOWER(TRIM(ti.product)) = LOWER(TRIM(p.slug_1))
        OR LOWER(TRIM(ti.product)) = LOWER(TRIM(p.name))
      )
      LEFT JOIN managers m_product ON m_product.uid = p.manager_uid
      WHERE r.batch_uid = ${batchUid}
      ORDER BY ti.test_name, r.queued_time DESC
    `);

    const rows = result.rows as Array<{
      uid: string;
      test_uid: string;
      start_time: string | null;
      end_time: string | null;
      passed: boolean | null;
      failure_summary: string | null;
      failure_root_cause: string | null;
      momentic_url: string | null;
      trace_url: string | null;
      video_url: string | null;
      sdet_task: string | null;
      sdet_task_status: string | null;
      r_and_d_task: string | null;
      r_and_d_task_status: string | null;
      notes: string | null;
      assigned_to: string | null;
      mark_as_reviewed: boolean | null;
      root_cause: string | null;
      queued_time: string | null;
      dispatched_at: string | null;
      step_completed: number | null;
      total_steps: number | null;
      status: AttemptStatus;
      test_name: string;
      description: string | null;
      suite: string | null;
      component: string | null;
      product: string | null;
      path: string | null;
      manager_name: string | null;
      manager_slack_member_id: string | null;
    }>;

    const testUids = [...new Set(rows.map((r) => r.test_uid))];
    const labelsMap = new Map<string, string[]>();

    if (testUids.length > 0) {
      const labelResults = await db
        .select({
          testUid: uiTestsSchemaTestLabels.testUid,
          labelName: labels.name,
        })
        .from(uiTestsSchemaTestLabels)
        .innerJoin(labels, eq(uiTestsSchemaTestLabels.labelUid, labels.uid))
        .where(inArray(uiTestsSchemaTestLabels.testUid, testUids));

      for (const row of labelResults) {
        const existing = labelsMap.get(row.testUid) || [];
        existing.push(row.labelName);
        labelsMap.set(row.testUid, existing);
      }
    }

    const testsMap = new Map<
      string,
      {
        test_uid: string;
        test_name: string;
        description: string | null;
        suite: string | null;
        component: string | null;
        product: string | null;
        path: string | null;
        manager_name: string | null;
        labels: string[];
        attempts: Array<{
          uid: string;
          start_time: string | null;
          end_time: string | null;
          passed: boolean | null;
          failure_summary: string | null;
          failure_root_cause: string | null;
          momentic_url: string | null;
          trace_url: string | null;
          video_url: string | null;
          sdet_task: string | null;
          sdet_task_status: string | null;
          r_and_d_task: string | null;
          r_and_d_task_status: string | null;
          notes: string | null;
          assigned_to: string | null;
          mark_as_reviewed: boolean | null;
          root_cause: string | null;
          queued_time: string | null;
          dispatched_at: string | null;
          status: AttemptStatus;
          step_completed: number | null;
          total_steps: number | null;
        }>;
      }
    >();

    for (const row of rows) {
      let test = testsMap.get(row.test_uid);
      if (!test) {
        test = {
          test_uid: row.test_uid,
          test_name: row.test_name,
          description: row.description,
          suite: row.suite,
          component: row.component,
          product: row.product,
          path: row.path,
          manager_name: row.manager_name,
          labels: labelsMap.get(row.test_uid) || [],
          attempts: [],
        };
        testsMap.set(row.test_uid, test);
      }

      test.attempts.push({
        uid: row.uid,
        start_time: row.start_time,
        end_time: row.end_time,
        passed: row.passed,
        failure_summary: row.failure_summary,
        failure_root_cause: row.failure_root_cause,
        momentic_url: row.momentic_url,
        trace_url: row.trace_url,
        video_url: row.video_url,
        sdet_task: row.sdet_task,
        sdet_task_status: row.sdet_task_status,
        r_and_d_task: row.r_and_d_task,
        r_and_d_task_status: row.r_and_d_task_status,
        notes: row.notes,
        assigned_to: row.assigned_to,
        mark_as_reviewed: row.mark_as_reviewed,
        root_cause: row.root_cause,
        queued_time: row.queued_time,
        dispatched_at: row.dispatched_at,
        status: row.status,
        step_completed: row.step_completed,
        total_steps: row.total_steps,
      });
    }

    return [...testsMap.values()];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch test results for batchUid='${batchUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Get the count of passed tests for a batch.
 * @param {string} batchUid - The UID of the batch to get stats for.
 * @returns {Promise<{ total: number }>} - The count of passed tests.
 */
export async function getTaapUiBatchTestsPassed(
  batchUid: string,
  suites: string[] = [],
  products: string[] = [],
): Promise<{ total: number }> {
  try {
    const suiteProductConditions = getTaapUiSuiteProductConditions(
      suites,
      products,
    );
    const query = db
      .select({
        total: count(),
      })
      .from(uiTestsSchemaTestResults)
      .innerJoin(
        uiTestsSchemaTestInfo,
        eq(uiTestsSchemaTestResults.testUid, uiTestsSchemaTestInfo.uid),
      );

    const conditions: SQL[] = [
      eq(uiTestsSchemaTestResults.batchUid, batchUid),
      eq(uiTestsSchemaTestResults.passed, true),
      ...suiteProductConditions,
    ];

    const result = await query.where(buildTaapUiWhereCondition(conditions));

    return { total: Number(result[0]?.total ?? 0) };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP batch tests passed for batchUid='${batchUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Get batch information by UID.
 * @param {string} batchUid - The UID of the batch.
 * @returns {Promise<Object | null>} - The batch information or null if not found.
 */
export async function getTaapUiBatchInfo(batchUid: string) {
  try {
    const result = await db
      .select({
        startTime: uiTestsSchemaTestBatches.startTime,
        environment: uiTestsSchemaTestBatches.environment,
        typeOfRun: uiTestsSchemaTestBatches.typeOfRun,
        branch: uiTestsSchemaTestBatches.branch,
        uid: uiTestsSchemaTestBatches.uid,
        testCount: uiTestsSchemaTestBatches.testCount,
      })
      .from(uiTestsSchemaTestBatches)
      .where(eq(uiTestsSchemaTestBatches.uid, batchUid))
      .limit(1);

    if (result.length === 0) {
      return null;
    }

    const batch = result[0];
    return {
      start_time: batch.startTime,
      environment: batch.environment,
      type_of_run: batch.typeOfRun,
      branch: batch.branch,
      uid: batch.uid,
      test_count: batch.testCount,
    };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP batch info for batchUid='${batchUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Interface for bulk update fields
 */
interface BulkUpdateFields {
  assigned_to?: string | null;
  root_cause?: string | null;
  reviewed?: string;
  sdet_task?: string | null;
  r_and_d_task?: string | null;
  notes?: string | null;
}

/**
 * Bulk update multiple test results by UID.
 * @param {string[]} testUids - Array of test result UIDs to update.
 * @param {BulkUpdateFields} updates - Object containing field updates.
 * @returns {Promise<Array>} - Array of updated records.
 */
export async function bulkUpdateTaapUiTestResults(
  testUids: string[],
  updates: BulkUpdateFields,
) {
  try {
    logInfo(
      LogCategory.PSQL,
      `Bulk updating ${testUids.length} TAAP test results`,
    );

    // Build the update object with only provided fields
    const updateData: Record<string, unknown> = {};

    if (updates.assigned_to !== undefined) {
      updateData.assignedTo = updates.assigned_to;
    }
    if (updates.root_cause !== undefined) {
      // Convert 'Unassigned' to null for consistency
      updateData.rootCause =
        updates.root_cause === 'Unassigned' ? null : updates.root_cause;
    }
    if (updates.reviewed !== undefined && updates.reviewed !== 'no-change') {
      updateData.markAsReviewed = updates.reviewed === 'reviewed';
    }
    if (updates.sdet_task !== undefined) {
      updateData.sdetTask = updates.sdet_task;
    }
    if (updates.r_and_d_task !== undefined) {
      updateData.rAndDTask = updates.r_and_d_task;
    }
    if (updates.notes !== undefined) {
      updateData.notes = updates.notes;
    }

    if (Object.keys(updateData).length === 0) {
      logInfo(LogCategory.PSQL, 'No fields to update in bulk update request');
      return [];
    }

    // Update all matching records
    const updatedRecords = await db
      .update(uiTestsSchemaTestResults)
      .set(updateData)
      .where(inArray(uiTestsSchemaTestResults.uid, testUids))
      .returning({
        uid: uiTestsSchemaTestResults.uid,
        batchUid: uiTestsSchemaTestResults.batchUid,
        assignedTo: uiTestsSchemaTestResults.assignedTo,
        rootCause: uiTestsSchemaTestResults.rootCause,
        markAsReviewed: uiTestsSchemaTestResults.markAsReviewed,
        sdetTask: uiTestsSchemaTestResults.sdetTask,
        rAndDTask: uiTestsSchemaTestResults.rAndDTask,
        notes: uiTestsSchemaTestResults.notes,
      });

    logInfo(
      LogCategory.PSQL,
      `Successfully bulk updated ${updatedRecords.length} TAAP test results`,
    );

    // Transform to snake_case for API response
    return updatedRecords.map((record) => ({
      uid: record.uid,
      batch_uid: record.batchUid,
      assigned_to: record.assignedTo,
      root_cause: record.rootCause,
      mark_as_reviewed: record.markAsReviewed,
      sdet_task: record.sdetTask,
      r_and_d_task: record.rAndDTask,
      notes: record.notes,
    }));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to bulk update TAAP test results: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Get all test result records for a given test_uid and batch_uid.
 * Returns every attempt/rerun for that test within the batch, ordered by start_time descending.
 */
export async function getTaapUiTestDetailsByTestUid(
  testUid: string,
  batchUid: string,
) {
  try {
    const results = await db
      .select({
        startTime: toUtcIso(uiTestsSchemaTestResults.startTime),
        endTime: toUtcIso(uiTestsSchemaTestResults.endTime),
        duration: sql<
          string | null
        >`(${uiTestsSchemaTestResults.endTime} - ${uiTestsSchemaTestResults.startTime})`,
        passed: uiTestsSchemaTestResults.passed,
        momenticUrl: uiTestsSchemaTestResults.momenticUrl,
        traceUrl: uiTestsSchemaTestResults.traceUrl,
        videoUrl: uiTestsSchemaTestResults.videoUrl,
        sdetTask: uiTestsSchemaTestResults.sdetTask,
        sdetTaskStatus: uiTestsSchemaTestResults.sdetTaskStatus,
        rAndDTask: uiTestsSchemaTestResults.rAndDTask,
        rAndDTaskStatus: uiTestsSchemaTestResults.rAndDTaskStatus,
        notes: uiTestsSchemaTestResults.notes,
        managerUid: uiTestsSchemaTestResults.managerUid,
        batchUid: uiTestsSchemaTestResults.batchUid,
        uid: uiTestsSchemaTestResults.uid,
        queuedTime: toUtcIso(uiTestsSchemaTestResults.queuedTime),
        dispatchedAt: toUtcIso(uiTestsSchemaTestResults.dispatchedAt),
        testUid: uiTestsSchemaTestResults.testUid,
        failureSummary: uiTestsSchemaTestResults.failureSummary,
        failureRootCause: uiTestsSchemaTestResults.failureRootCause,
        assignedTo: uiTestsSchemaTestResults.assignedTo,
        markAsReviewed: uiTestsSchemaTestResults.markAsReviewed,
        rootCause: uiTestsSchemaTestResults.rootCause,
        stepCompleted: uiTestsSchemaTestResults.stepCompleted,
        totalSteps: uiTestsSchemaTestResults.totalSteps,
        testName: uiTestsSchemaTestInfo.testName,
        description: uiTestsSchemaTestInfo.description,
        path: uiTestsSchemaTestInfo.path,
        suite: uiTestsSchemaTestInfo.suite,
        product: uiTestsSchemaTestInfo.product,
        component: uiTestsSchemaTestInfo.component,
        batchEnvironment: uiTestsSchemaTestBatches.environment,
        batchTypeOfRun: uiTestsSchemaTestBatches.typeOfRun,
        batchBranch: uiTestsSchemaTestBatches.branch,
      })
      .from(uiTestsSchemaTestResults)
      .innerJoin(
        uiTestsSchemaTestInfo,
        eq(uiTestsSchemaTestResults.testUid, uiTestsSchemaTestInfo.uid),
      )
      .leftJoin(
        uiTestsSchemaTestBatches,
        eq(uiTestsSchemaTestResults.batchUid, uiTestsSchemaTestBatches.uid),
      )
      .where(
        and(
          eq(uiTestsSchemaTestResults.testUid, testUid),
          eq(uiTestsSchemaTestResults.batchUid, batchUid),
        ),
      )
      .orderBy(sql`${uiTestsSchemaTestResults.queuedTime} desc nulls last`);

    if (results.length === 0) {
      return null;
    }

    const labelResults = await db
      .select({
        labelName: labels.name,
      })
      .from(uiTestsSchemaTestLabels)
      .innerJoin(labels, eq(uiTestsSchemaTestLabels.labelUid, labels.uid))
      .where(eq(uiTestsSchemaTestLabels.testUid, testUid));

    const testLabels = labelResults.map((r) => r.labelName);

    return results.map((row) => ({
      start_time: row.startTime,
      duration: row.duration,
      passed: row.passed,
      momentic_url: row.momenticUrl,
      trace_url: row.traceUrl,
      video_url: row.videoUrl,
      labels: testLabels,
      sdet_task: row.sdetTask,
      sdet_task_status: row.sdetTaskStatus,
      r_and_d_task: row.rAndDTask,
      r_and_d_task_status: row.rAndDTaskStatus,
      notes: row.notes,
      manager_uid: row.managerUid,
      batch_uid: row.batchUid,
      uid: row.uid,
      queued_time: row.queuedTime,
      dispatched_at: row.dispatchedAt,
      test_uid: row.testUid,
      end_time: row.endTime,
      failure_summary: row.failureSummary,
      failure_root_cause: row.failureRootCause,
      assigned_to: row.assignedTo,
      mark_as_reviewed: row.markAsReviewed,
      root_cause: row.rootCause,
      step_completed: row.stepCompleted,
      total_steps: row.totalSteps,
      test_name: row.testName,
      description: row.description ?? null,
      path: row.path ?? null,
      suite: row.suite,
      product: row.product,
      component: row.component ?? null,
      environment: row.batchEnvironment ?? null,
      type_of_run: row.batchTypeOfRun ?? null,
      branch: row.batchBranch ?? null,
    }));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP test details for testUid='${testUid}': ${(error as Error).message}`,
    );
    throw error;
  }
}

// ============================================================================
// Task status sync (JIRA) for ui_tests – Taap UI and ELI+ (same table, filter by type_of_run)
// ============================================================================

/** type_of_run values (must match frontend TestRunsTable): 'entrata' = Taap, 'eli+' = ELI+ */
const UI_TESTS_TYPE_OF_RUN = { TAAP: 'entrata', ELI_PLUS: 'eli+' } as const;

/**
 * Fetch distinct SDET and R&D tasks for the most recent batch of a given type_of_run.
 * Use for both Taap UI (typeOfRun = 'entrata') and ELI+ (typeOfRun = 'eli+').
 * @param typeOfRun - 'entrata' for Taap UI, 'eli+' for ELI+
 * @returns {Promise<{sdetTasks: string[], randdTasks: string[], batchUid: string|null}>}
 */
export async function getDistinctUiTestsTasksForMostRecentRun(
  typeOfRun: string,
): Promise<{
  sdetTasks: string[];
  randdTasks: string[];
  batchUid: string | null;
}> {
  const label = typeOfRun === UI_TESTS_TYPE_OF_RUN.ELI_PLUS ? 'ELI+' : 'TAAP';
  try {
    const mostRecentBatch = await db
      .select({ uid: uiTestsSchemaTestBatches.uid })
      .from(uiTestsSchemaTestBatches)
      .where(eq(uiTestsSchemaTestBatches.typeOfRun, typeOfRun))
      .orderBy(desc(uiTestsSchemaTestBatches.startTime))
      .limit(1);

    if (!mostRecentBatch.length || !mostRecentBatch[0].uid) {
      logInfo(
        LogCategory.PSQL,
        `No ${label} batch found in ui_tests.test_batches table`,
      );
      return { sdetTasks: [], randdTasks: [], batchUid: null };
    }

    const batchUid = mostRecentBatch[0].uid;
    logInfo(
      LogCategory.PSQL,
      `Found most recent ${label} batch_uid: ${batchUid}`,
    );

    const [sdetRows, randdRows] = await Promise.all([
      db
        .selectDistinct({ sdetTask: uiTestsSchemaTestResults.sdetTask })
        .from(uiTestsSchemaTestResults)
        .where(
          and(
            eq(uiTestsSchemaTestResults.batchUid, batchUid),
            isNotNull(uiTestsSchemaTestResults.sdetTask),
            ne(uiTestsSchemaTestResults.sdetTask, ''),
          ),
        ),
      db
        .selectDistinct({ rAndDTask: uiTestsSchemaTestResults.rAndDTask })
        .from(uiTestsSchemaTestResults)
        .where(
          and(
            eq(uiTestsSchemaTestResults.batchUid, batchUid),
            isNotNull(uiTestsSchemaTestResults.rAndDTask),
            ne(uiTestsSchemaTestResults.rAndDTask, ''),
          ),
        ),
    ]);

    const sdetTasks = sdetRows.map((r) => r.sdetTask!).filter(Boolean);
    const randdTasks = randdRows.map((r) => r.rAndDTask!).filter(Boolean);

    logInfo(
      LogCategory.PSQL,
      `Found ${sdetTasks.length} SDET tasks and ${randdTasks.length} R&D tasks for ${label} batch_uid ${batchUid}`,
    );

    return { sdetTasks, randdTasks, batchUid };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch distinct ${label} task IDs for most recent run`,
    );
    throw error;
  }
}

/**
 * Update task statuses for SDET and R&D tasks for a given batch_uid in ui_tests.test_results.
 * Used for both Taap UI and ELI+ (same table, different batch_uid).
 * @param statuses - Maps of task URL -> JIRA status name
 * @param batchUid - The batch UID to update.
 */
export async function updateUiTestsTaskStatusesForBatchUid(
  {
    sdetStatuses,
    randdStatuses,
  }: {
    sdetStatuses: Map<string, string | null>;
    randdStatuses: Map<string, string | null>;
  },
  batchUid: string,
): Promise<void> {
  const updates: Promise<unknown>[] = [];

  for (const [task, status] of sdetStatuses.entries()) {
    updates.push(
      db
        .update(uiTestsSchemaTestResults)
        .set({ sdetTaskStatus: status })
        .where(
          and(
            eq(uiTestsSchemaTestResults.batchUid, batchUid),
            eq(uiTestsSchemaTestResults.sdetTask, task),
          ),
        ),
    );
  }

  for (const [task, status] of randdStatuses.entries()) {
    updates.push(
      db
        .update(uiTestsSchemaTestResults)
        .set({ rAndDTaskStatus: status })
        .where(
          and(
            eq(uiTestsSchemaTestResults.batchUid, batchUid),
            eq(uiTestsSchemaTestResults.rAndDTask, task),
          ),
        ),
    );
  }

  try {
    await Promise.all(updates);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update ui_tests task statuses for batchUid='${batchUid}'`,
    );
    throw error;
  }
}

/**
 * Fetch failure history for a UI test (TAAP/ELI+) in the last 100 days.
 * Always filters by typeOfRun when provided. By default filters to the same failure message
 * as the current run; when showAllFailedMethods is true, returns all failures for the test.
 */
export async function getTaapEliPlusUiTestFailureHistory(
  testName: string,
  referenceTime: string,
  showAllFailedMethods: boolean,
  typeOfRun: string | null,
  failureMessage: string | null,
): Promise<
  Array<{
    batch_time: string;
    result_uid: string;
    environment: string | null;
    branch: string | null;
    failure_message: string | null;
    failure_root_cause: string | null;
    assigned_to: string | null;
    root_cause: string | null;
    sdet_task: string | null;
    r_and_d_task: string | null;
    notes: string | null;
    trace_url: string | null;
    passed: boolean | null;
  }>
> {
  try {
    const refDate = new Date(referenceTime);
    if (Number.isNaN(refDate.getTime())) {
      throw new Error('referenceTime must be a valid date/time string');
    }
    const fromTime = new Date(refDate);
    fromTime.setDate(fromTime.getDate() - 100);

    const conditions: SQL[] = [
      eq(uiTestsSchemaTestInfo.testName, testName),
      gte(uiTestsSchemaTestBatches.startTime, fromTime.toISOString()),
    ];

    if (typeOfRun) {
      conditions.push(eq(uiTestsSchemaTestBatches.typeOfRun, typeOfRun) as SQL);
    }

    // TAAP/ELI+: by default show only runs with the same failure message; when "Show All Failures" is checked, show all.
    if (
      !showAllFailedMethods &&
      failureMessage != null &&
      failureMessage.trim() !== ''
    ) {
      const prefix = failureMessage.trim().split('.')[0].trim();
      conditions.push(
        sql`split_part(trim(${uiTestsSchemaTestResults.failureSummary}), '.', 1) = ${prefix}` as SQL,
      );
    }

    const rows = await db
      .select({
        batchTime: toUtcIso(uiTestsSchemaTestBatches.startTime),
        resultUid: uiTestsSchemaTestResults.uid,
        environment: uiTestsSchemaTestBatches.environment,
        branch: uiTestsSchemaTestBatches.branch,
        failureSummary: uiTestsSchemaTestResults.failureSummary,
        failureRootCause: uiTestsSchemaTestResults.failureRootCause,
        assignedTo: uiTestsSchemaTestResults.assignedTo,
        rootCause: uiTestsSchemaTestResults.rootCause,
        sdetTask: uiTestsSchemaTestResults.sdetTask,
        rAndDTask: uiTestsSchemaTestResults.rAndDTask,
        notes: uiTestsSchemaTestResults.notes,
        passed: uiTestsSchemaTestResults.passed,
        traceUrl: uiTestsSchemaTestResults.traceUrl,
        momenticUrl: uiTestsSchemaTestResults.momenticUrl,
      })
      .from(uiTestsSchemaTestResults)
      .innerJoin(
        uiTestsSchemaTestInfo,
        eq(uiTestsSchemaTestResults.testUid, uiTestsSchemaTestInfo.uid),
      )
      .innerJoin(
        uiTestsSchemaTestBatches,
        eq(uiTestsSchemaTestResults.batchUid, uiTestsSchemaTestBatches.uid),
      )
      .where(and(...conditions))
      .orderBy(
        desc(uiTestsSchemaTestBatches.startTime),
        sql`${uiTestsSchemaTestResults.startTime} DESC NULLS LAST`,
      );

    const traceBaseUrl =
      'https://entrata-taap.s3.us-east-1.amazonaws.com/index.html?zipUrl=https%3A%2F%2Fentrata-taap.s3.us-east-1.amazonaws.com%2F';
    const traceMarker = 's3://entrata-taap/';

    return rows.map((row) => {
      let traceUrl: string | null = row.traceUrl ?? null;
      const raw = row.momenticUrl;
      if (raw && typeof raw === 'string') {
        const markerIndex = raw.indexOf(traceMarker);
        if (markerIndex !== -1) {
          const remainder = raw.slice(markerIndex + traceMarker.length);
          if (remainder.startsWith('taap-momentic')) {
            traceUrl = `${traceBaseUrl}${encodeURIComponent(remainder)}`;
          }
        }
      }
      return {
        batch_time: row.batchTime ?? '',
        result_uid: row.resultUid,
        environment: row.environment ?? null,
        branch: row.branch ?? null,
        failure_message: row.failureSummary ?? null,
        failure_root_cause: row.failureRootCause ?? null,
        assigned_to: row.assignedTo ?? null,
        root_cause: row.rootCause ?? null,
        sdet_task: row.sdetTask ?? null,
        r_and_d_task: row.rAndDTask ?? null,
        notes: row.notes ?? null,
        trace_url: traceUrl,
        passed: row.passed ?? null,
      };
    });
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP/ELI+ test failure history for testName='${testName}': ${(error as Error).message}`,
    );
    throw error;
  }
}
