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

const tableName = 'api_test_info';

/**
 * Deletes the given test info row from the 'api_test_info' table.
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
 * Upserts the given test info row in the 'api_test_info' table, based on the test_name.
 * @param {*} testInfo the object which is being upserted.
 */
export async function upsertRow(testInfo) {
  try {
    // Replace single quotes with double single quotes, so that they can be inserted into the DB.
    testInfo = testInfo.replace(/'/g, "''");

    const json = JSON.parse(testInfo);

    // Get temporary/formatted strings for some values.
    const createdAt = json['createdAt'] ? `'${json['createdAt']}'` : null;

    const query = `INSERT INTO api_test_info (
        client,
        test_file_name,
        test_name,
        is_ignored,
        data_interaction,
        runs_in_production,
        created_at,
        test_description,
        test_level,
        suite,
        component,
        product
      )
      VALUES (
        '${json['client']}',
        '${json['test_file_name']}',
        '${json['test_name']}',
        '${json['is_ignored']}',
        '${json['data_interaction']}',
        '${json['runs_in_production']}',
        ${createdAt},
        '${json['test_description']}',
        '${json['test_level']}',
        '${json['suite']}',
        '${json['component']}',
        '${json['product']}'
      )
      ON CONFLICT ON CONSTRAINT api_test_info_test_name_key
      DO UPDATE SET
        client = EXCLUDED.client,
        test_file_name = EXCLUDED.test_file_name,
        is_ignored = EXCLUDED.is_ignored,
        data_interaction = EXCLUDED.data_interaction,
        runs_in_production = EXCLUDED.runs_in_production,
        created_at = EXCLUDED.created_at,
        test_description = EXCLUDED.test_description,
        test_level = EXCLUDED.test_level,
        suite = EXCLUDED.suite,
        component = EXCLUDED.component,
        product = EXCLUDED.product;`;

    pool.query(query, (error, results) => {
      if (error) {
        // This will catch any errors from this asynchronous call.
        console.error(
          ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to upsert record${Colors.Reset} into the '${tableName}' table: '${testInfo}'`,
          error,
        );
        postToSlackDebugChannel(
          `[PSQL] Failed to upsert a record into the '${tableName}' table: ${error.message}`,
        );
      } else {
        for (const row of results.rows) {
          console.log(row);
        }

        console.log(
          ` ${Colors.Purple}[PSQL]${Colors.Reset} Upserted record into the '${tableName}' table: '${testInfo}'`,
        );
      }
    });
  } catch (error) {
    // This will catch any errors from synchronous code in this function.
    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to upsert record${Colors.Reset} into the '${tableName}' table: '${testInfo}'`,
      error,
    );
    postToSlackDebugChannel(
      `[PSQL] Failed to upsert a record into the '${tableName}' table: ${error.message}`,
    );
  }
}

/**
 * Get distinct test suites from api_test_info table.
 * @returns {Promise<Array<string>>} - A promise that resolves to an array of unique suite names.
 */
export async function getDistinctAPITestSuites() {
  try {
    const query = `
      SELECT DISTINCT suite 
      FROM ${tableName} 
      WHERE suite IS NOT NULL 
      ORDER BY suite ASC
    `;
    const { rows } = await pool.query(query);
    return rows.map((row) => row.suite);
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch distinct API test suites${Colors.Reset} from the '${tableName}' table`,
      error,
    );
    throw error;
  }
}

/**
 * Get distinct test products from api_test_info table.
 * @returns {Promise<Array<string>>} - A promise that resolves to an array of unique product names.
 */
export async function getDistinctAPITestProducts() {
  try {
    const query = `
      SELECT DISTINCT product 
      FROM ${tableName} 
      WHERE product IS NOT NULL 
      ORDER BY product ASC
    `;
    const { rows } = await pool.query(query);
    return rows.map((row) => row.product);
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch distinct API test products${Colors.Reset} from the '${tableName}' table`,
      error,
    );
    throw error;
  }
}

/**
 * Get suite-to-products mapping from api_test_info table.
 * @returns {Promise<Object>} - A promise that resolves to an object mapping suites to arrays of products.
 */
export async function getAPISuiteToProductsMapping() {
  try {
    const query = `
      SELECT DISTINCT suite, product 
      FROM ${tableName} 
      WHERE suite IS NOT NULL 
        AND product IS NOT NULL
      ORDER BY suite ASC, product ASC
    `;
    const { rows } = await pool.query(query);

    const mapping = {};
    rows.forEach((row) => {
      const suite = row.suite;
      const product = row.product;
      if (!mapping[suite]) {
        mapping[suite] = [];
      }
      mapping[suite].push(product);
    });

    return mapping;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API suite-to-products mapping${Colors.Reset} from the '${tableName}' table`,
      error,
    );
    throw error;
  }
}

/**
 * Get manager-to-products mapping for API tests.
 * Joins api_test_info.product -> products.slug_2 -> products.manager_uid -> managers.uid/name.
 * @returns {Promise<Object>} - A promise that resolves to an object mapping manager names to arrays of products.
 */
export async function getAPIManagerToProductsMapping() {
  try {
    const query = `
      SELECT DISTINCT m.name AS manager_name, i.product
      FROM ${tableName} i
      JOIN products p ON i.product = p.slug_2
      JOIN managers m ON p.manager_uid = m.uid
      WHERE i.product IS NOT NULL 
        AND m.name IS NOT NULL 
        AND m.name != ''
      ORDER BY m.name ASC, i.product ASC
    `;
    const { rows } = await pool.query(query);

    const mapping = {};
    rows.forEach((row) => {
      const manager = row.manager_name;
      const product = row.product;
      if (!mapping[manager]) {
        mapping[manager] = [];
      }
      mapping[manager].push(product);
    });

    return mapping;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API manager-to-products mapping${Colors.Reset}`,
      error,
    );
    throw error;
  }
}
