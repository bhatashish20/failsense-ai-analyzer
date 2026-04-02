import pg from 'pg';
import { Colors } from '../utils/colors.js';
import { postToSlackDebugChannel } from '../utils/http-tool.js';

const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

const tableName = 'ui_test_info';

/**
 * Deletes the given test info row from the 'ui_test_info' table.
 * @param {*} testName the test name of the row which is being deleted.
 */
export async function deleteRow(testName) {
  try {
    const query = `DELETE FROM ${tableName} x WHERE x.test_name = '${testName}';`;

    pool.query(query, (error, results) => {
      if (error) {
        // This will catch any errors from this asynchronous call.
        console.error(
          ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to delete the '${testName}' row${Colors.Reset} from the '${tableName}' table: '${testName}'`,
          error,
        );
        postToSlackDebugChannel(
          `[PSQL] Failed to delete the '${testName}' row from the '${tableName}' table: ${error.message}`,
        );
      } else {
        for (const row of results.rows) {
          console.log(row);
        }

        console.log(
          ` ${Colors.Purple}[PSQL]${Colors.Reset} Deleted the '${testName}' row from the '${tableName}' table: '${testName}'`,
        );
      }
    });
  } catch (error) {
    // This will catch any errors from synchronous code in this function.
    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to delete the '${testName}' row${Colors.Reset} from the '${tableName}' table: '${testName}'`,
      error,
    );
    postToSlackDebugChannel(
      `[PSQL] Failed to delete the '${testName}' row from the '${tableName}' table: ${error.message}`,
    );
  }
}

/**
 * Upserts the given test info row in the 'ui_test_info' table, based on the test_name.
 * @param {*} testInfo the object which is being upserted.
 */
export async function upsertRow(testInfo) {
  try {
    // Replace single quotes with double single quotes, so that they can be inserted into the DB.
    testInfo = testInfo.replace(/'/g, "''");

    const json = JSON.parse(testInfo);
    const testName = json['testName'];

    // Get temporary/formatted strings for some values.
    const testBlockerTicketCreationDate = json['testBlockerTicketCreationDate']
      ? `'${json['testBlockerTicketCreationDate']}'`
      : null;
    const createdAt = json['createdAt'] ? `'${json['createdAt']}'` : null;
    const whitelistedAt = json['whitelistedAt']
      ? `'${json['whitelistedAt']}'`
      : null;

    const query = `INSERT INTO ui_test_info (
      client,
      test_suite,
      test_sub_suite,
      test_product,
      test_class,
      test_name,
      is_ignored,
      test_description,
      manual_test_ids,
      test_level,
      data_interaction,
      is_whitelisted,
      runs_in_production,
      has_data_or_environment_test_blocker,
      test_blocker_ticket_creation_date,
      test_blocker_ticket_url,
      executive_focus_description,
      executive_focus_initial_release,
      executive_focus_latest_release,
      created_at,
      whitelisted_at,
      verticals,
      manager_name
      )
      VALUES (
        '${json['client']}',
        '${json['testSuite']}',
        '${json['testSubSuite']}',
        '${json['testProduct']}',
        '${json['testClass']}',
        '${json['testName']}',
        '${json['isIgnored']}',
        '${json['testDescription']}',
        '${json['manualTestIDs']}',
        '${json['testLevel']}',
        '${json['dataInteraction']}',
        '${json['releaseWhitelist']}',
        '${json['runsInProduction']}',
        ${json['hasDataOrEnvironmentTestBlocker']},
        ${testBlockerTicketCreationDate},
        '${json['testBlockerTicketURL']}',
        '${json['executiveFocusDescription']}',
        '${json['executiveFocusInitialRelease']}',
        '${json['executiveFocusLatestRelease']}',
        ${createdAt},
        ${whitelistedAt},
        '${json['verticals']}',
        '${json['managerName']}'
      )
      ON CONFLICT ON CONSTRAINT ui_test_info_test_name_key
      DO UPDATE SET
        client = EXCLUDED.client,
        test_suite = EXCLUDED.test_suite,
        test_sub_suite = EXCLUDED.test_sub_suite,
        test_product = EXCLUDED.test_product,
        test_class = EXCLUDED.test_class,
        is_ignored = EXCLUDED.is_ignored,
        test_description = EXCLUDED.test_description,
        manual_test_ids = EXCLUDED.manual_test_ids,
        test_level = EXCLUDED.test_level,
        data_interaction = EXCLUDED.data_interaction,
        is_whitelisted = EXCLUDED.is_whitelisted,
        runs_in_production = EXCLUDED.runs_in_production,
        has_data_or_environment_test_blocker = EXCLUDED.has_data_or_environment_test_blocker,
        test_blocker_ticket_creation_date = EXCLUDED.test_blocker_ticket_creation_date,
        test_blocker_ticket_url = EXCLUDED.test_blocker_ticket_url,
        executive_focus_description = EXCLUDED.executive_focus_description,
        executive_focus_initial_release = EXCLUDED.executive_focus_initial_release,
        executive_focus_latest_release = EXCLUDED.executive_focus_latest_release,
        created_at = EXCLUDED.created_at,
        whitelisted_at = EXCLUDED.whitelisted_at,
        verticals = EXCLUDED.verticals,
        manager_name = EXCLUDED.manager_name;`;

    pool.query(query, (error, results) => {
      if (error) {
        // This will catch any errors from this asynchronous call.
        console.error(
          ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to upsert the '${testName}' record${Colors.Reset} in the '${tableName}' table: '${testInfo}'`,
          error,
        );
        postToSlackDebugChannel(
          `[PSQL] Failed to upsert the '${testName}' record in the '${tableName}' table: ${error.message}`,
        );
      } else {
        for (const row of results.rows) {
          console.log(row);
        }

        console.log(
          ` ${Colors.Purple}[PSQL]${Colors.Reset} Upserted the '${testName}' record in the '${tableName}' table: '${testInfo}'`,
        );
      }
    });
  } catch (error) {
    // This will catch any errors from synchronous code in this function.
    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to upsert the '${testName}' record${Colors.Reset} in the '${tableName}' table: '${testInfo}'`,
      error,
    );
    postToSlackDebugChannel(
      `[PSQL] Failed to upsert the '${testName}' record in the '${tableName}' table: ${error.message}`,
    );
  }
}

/**
 * Get distinct test suites from ui_test_info table.
 * @returns {Promise<Array<string>>} - A promise that resolves to an array of unique test suite names.
 */
export async function getDistinctTestSuites() {
  try {
    const query = `
      SELECT DISTINCT test_suite 
      FROM ${tableName} 
      WHERE test_suite IS NOT NULL 
      ORDER BY test_suite ASC
    `;
    const { rows } = await pool.query(query);
    const distinctTestSuites = rows.map((row) => row.test_suite);
    return distinctTestSuites;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch distinct UI test suites${Colors.Reset} from the '${tableName}' table`,
      error,
    );
    throw error;
  }
}

/**
 * Get distinct test products from ui_test_info table.
 * @returns {Promise<Array<string>>} - A promise that resolves to an array of unique test product names.
 */
export async function getDistinctTestProducts() {
  try {
    const query = `
      SELECT DISTINCT test_product 
      FROM ${tableName} 
      WHERE test_product IS NOT NULL 
      ORDER BY test_product ASC
    `;
    const { rows } = await pool.query(query);
    const distinctTestProducts = rows.map((row) => row.test_product);
    return distinctTestProducts;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch distinct UI test products${Colors.Reset} from the '${tableName}' table`,
      error,
    );
    throw error;
  }
}

/**
 * Get suite-to-products mapping from ui_test_info table.
 * Returns all suite-product relationships, not just those with failures.
 * @returns {Promise<Object>} - A promise that resolves to an object mapping suites to arrays of products.
 */
export async function getSuiteToProductsMapping() {
  try {
    const query = `
      SELECT DISTINCT test_suite, test_product 
      FROM ${tableName} 
      WHERE test_suite IS NOT NULL 
        AND test_product IS NOT NULL
        AND is_ignored = FALSE
      ORDER BY test_suite ASC, test_product ASC
    `;
    const { rows } = await pool.query(query);

    // Build a mapping object: { suite: [product1, product2, ...] }
    const mapping = {};
    rows.forEach((row) => {
      const suite = row.test_suite;
      const product = row.test_product;

      if (!mapping[suite]) {
        mapping[suite] = [];
      }
      mapping[suite].push(product);
    });

    return mapping;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch UI suite-to-products mapping${Colors.Reset} from the '${tableName}' table`,
      error,
    );
    throw error;
  }
}

/**
 * Get manager-to-products mapping from ui_test_info table.
 * Returns all manager-product relationships based on the manager_name field.
 * @returns {Promise<Object>} - A promise that resolves to an object mapping managers to arrays of products.
 */
export async function getManagerToProductsMapping() {
  try {
    const query = `
      SELECT DISTINCT manager_name, test_product 
      FROM ${tableName} 
      WHERE manager_name IS NOT NULL 
        AND manager_name != ''
        AND test_product IS NOT NULL
        AND is_ignored = FALSE
      ORDER BY manager_name ASC, test_product ASC
    `;
    const { rows } = await pool.query(query);

    // Build a mapping object: { manager: [product1, product2, ...] }
    const mapping = {};
    rows.forEach((row) => {
      const manager = row.manager_name;
      const product = row.test_product;

      if (!mapping[manager]) {
        mapping[manager] = [];
      }
      mapping[manager].push(product);
    });

    return mapping;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch UI manager-to-products mapping${Colors.Reset} from the '${tableName}' table`,
      error,
    );
    throw error;
  }
}
