import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { postToSlackDebugChannel } from '../../../utils/http-tool.js';
import { LogCategory, logError, logInfo } from '../../../utils/log-util.js';
import { db } from '../index.js';
import {
  labels,
  managers,
  products,
  uiTestsSchemaTestInfo,
  uiTestsSchemaTestLabels,
} from '../schema.js';

interface TestInfoPayload {
  momenticUid: string;
  branch: string;
  testName: string;
  description?: string | null;
  suite?: string | null;
  component?: string | null;
  product?: string | null;
  path?: string | null;
  labels?: string[];
  active?: boolean;
  totalSteps?: number | null;
}

/**
 * Upserts the given test info row in the 'ui_tests.test_info' table, based on the momenticUid and branch.
 */
export async function upsertRow(testInfo: string): Promise<void> {
  try {
    const json: TestInfoPayload = JSON.parse(testInfo);
    const {
      momenticUid,
      branch,
      testName,
      description = null,
      suite = null,
      component = null,
      product = null,
      path = null,
      labels: labelNames = [],
      active = true,
      totalSteps = null,
    } = json;

    if (!branch) {
      throw new Error('Branch is required for upserting test info');
    }

    logInfo(
      LogCategory.PSQL,
      `Attempting to upsert test with momenticUid: '${momenticUid}', branch: '${branch}', active: ${active}, labels: [${labelNames.join(', ')}]`,
    );

    // Check if a record already exists with this momenticUid + branch
    const existingRecord = await db
      .select({ uid: uiTestsSchemaTestInfo.uid })
      .from(uiTestsSchemaTestInfo)
      .where(
        and(
          eq(uiTestsSchemaTestInfo.momenticUid, momenticUid),
          eq(uiTestsSchemaTestInfo.branch, branch),
        ),
      )
      .limit(1);

    let testUid: string;

    if (existingRecord.length > 0) {
      // Update existing record
      testUid = existingRecord[0].uid;
      await db
        .update(uiTestsSchemaTestInfo)
        .set({
          testName,
          description,
          suite,
          component,
          product,
          path,
          active,
          totalSteps,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(uiTestsSchemaTestInfo.uid, testUid));

      logInfo(
        LogCategory.PSQL,
        `Updated existing record with uid: '${testUid}'`,
      );
    } else {
      // Insert new record
      const insertResult = await db
        .insert(uiTestsSchemaTestInfo)
        .values({
          momenticUid,
          branch,
          testName,
          description,
          suite,
          component,
          product,
          path,
          active,
          totalSteps,
        })
        .returning({ uid: uiTestsSchemaTestInfo.uid });

      testUid = insertResult[0].uid;
      logInfo(LogCategory.PSQL, `Inserted new record with uid: '${testUid}'`);
    }

    // Handle labels mapping using the test's uid
    await upsertLabels(testUid, labelNames);

    logInfo(
      LogCategory.PSQL,
      `Successfully upserted the '${momenticUid}' (branch: '${branch}') record with active=${active}`,
    );
  } catch (error) {
    logError(LogCategory.PSQL, 'Failed to upsert record');
    postToSlackDebugChannel(
      `[PSQL] Failed to upsert record: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Upserts labels and creates mappings for a test.
 */
async function upsertLabels(
  testUid: string,
  labelNames: string[],
): Promise<void> {
  try {
    // Delete existing mappings for this test first
    await db
      .delete(uiTestsSchemaTestLabels)
      .where(eq(uiTestsSchemaTestLabels.testUid, testUid));

    logInfo(
      LogCategory.PSQL,
      `Cleared existing label mappings for test '${testUid}'`,
    );

    // If no labels provided, we're done
    if (labelNames.length === 0) {
      logInfo(LogCategory.PSQL, `No labels to add for test '${testUid}'`);
      return;
    }

    // Ensure all labels exist in the labels table (batch insert)
    await db
      .insert(labels)
      .values(labelNames.map((name) => ({ name })))
      .onConflictDoNothing({ target: labels.name });

    // Get label UIDs for the given names
    const labelRecords = await db
      .select({ uid: labels.uid })
      .from(labels)
      .where(inArray(labels.name, labelNames));

    const labelUids = labelRecords.map((row) => row.uid);

    // Insert new mappings
    if (labelUids.length > 0) {
      await db
        .insert(uiTestsSchemaTestLabels)
        .values(
          labelUids.map((labelUid) => ({
            testUid,
            labelUid,
          })),
        )
        .onConflictDoNothing();
    }

    logInfo(
      LogCategory.PSQL,
      `Added ${labelUids.length} label mapping(s) for test '${testUid}'`,
    );
  } catch (error) {
    logError(LogCategory.PSQL, `Failed to upsert labels for test '${testUid}'`);
    throw error;
  }
}

// ============================================================================
// TAAP Test Info Filter Queries
// ============================================================================

/**
 * Get distinct test suites from ui_tests.test_info table.
 * Only returns suites from active tests.
 * @returns {Promise<string[]>} - Array of unique suite names sorted alphabetically.
 */
export async function getTaapUiDistinctSuites(): Promise<string[]> {
  try {
    const results = await db
      .selectDistinct({ suite: uiTestsSchemaTestInfo.suite })
      .from(uiTestsSchemaTestInfo)
      .where(
        and(
          isNotNull(uiTestsSchemaTestInfo.suite),
          eq(uiTestsSchemaTestInfo.active, true),
        ),
      )
      .orderBy(uiTestsSchemaTestInfo.suite);

    return results
      .map((row) => row.suite)
      .filter((suite): suite is string => suite !== null);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch distinct TAAP test suites: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Get distinct test products from ui_tests.test_info table.
 * Only returns products from active tests.
 * @returns {Promise<string[]>} - Array of unique product names sorted alphabetically.
 */
export async function getTaapUiDistinctProducts(): Promise<string[]> {
  try {
    const results = await db
      .selectDistinct({ product: uiTestsSchemaTestInfo.product })
      .from(uiTestsSchemaTestInfo)
      .where(
        and(
          isNotNull(uiTestsSchemaTestInfo.product),
          eq(uiTestsSchemaTestInfo.active, true),
        ),
      )
      .orderBy(uiTestsSchemaTestInfo.product);

    return results
      .map((row) => row.product)
      .filter((product): product is string => product !== null);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch distinct TAAP test products: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Get all distinct labels from tests in ui_tests.test_info table.
 * Only returns labels from active tests.
 * @returns {Promise<string[]>} - Array of unique label names sorted alphabetically.
 */
export async function getTaapUiDistinctLabels(): Promise<string[]> {
  try {
    const results = await db
      .selectDistinct({ name: labels.name })
      .from(labels)
      .innerJoin(
        uiTestsSchemaTestLabels,
        eq(uiTestsSchemaTestLabels.labelUid, labels.uid),
      )
      .innerJoin(
        uiTestsSchemaTestInfo,
        eq(uiTestsSchemaTestInfo.uid, uiTestsSchemaTestLabels.testUid),
      )
      .where(eq(uiTestsSchemaTestInfo.active, true))
      .orderBy(labels.name);

    return results.map((row) => row.name);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch distinct TAAP test labels: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Get manager-to-products mapping for TAAP tests.
 * Uses products->managers relation.
 * @returns {Promise<Record<string, string[]>>} - Object mapping manager names to product arrays.
 */
export async function getTaapUiManagerToProductsMapping(): Promise<
  Record<string, string[]>
> {
  try {
    const rows = await db
      .selectDistinct({
        managerName: managers.name,
        productName: products.slug1,
      })
      .from(products)
      .innerJoin(managers, eq(products.managerUid, managers.uid))
      .orderBy(managers.name, products.slug1);

    const mapping: Record<string, string[]> = {};
    rows.forEach((row) => {
      const managerName = row.managerName;
      const productName = row.productName;
      if (!managerName || !productName) {
        return;
      }
      if (!mapping[managerName]) {
        mapping[managerName] = [];
      }
      mapping[managerName].push(productName);
    });

    return mapping;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch TAAP manager-to-products mapping: ${(error as Error).message}`,
    );
    throw error;
  }
}
