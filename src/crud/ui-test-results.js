import pg from 'pg';
import { postToSlackDebugChannel } from '../utils/http-tool.js';
import { LogCategory, logError, logInfo } from '../utils/log-util.js';

const { Pool } = pg;

const table = 'ui_test_results';

const pool = new Pool({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

/**
 * Inserts the given testResult object into the 'ui_test_results' table.
 * @param {*} testResult the object which is being inserted.
 */
export async function insertUITestResult(testResult) {
  try {
    // Replace single quotes with double single quotes, so that they can be inserted into the DB.
    testResult = testResult.replace(/'/g, "''");

    const json = JSON.parse(testResult);

    // Get temporary/formatted strings for some values.
    const testBlockerTicketCreationDate = json['testBlockerTicketCreationDate']
      ? `'${json['testBlockerTicketCreationDate']}'`
      : null;
    const batchTime = json['batchTime'] ? `'${json['batchTime']}'` : null;

    const query = `INSERT INTO ${table} (
      time_of_test_run,
      environment,
      type_of_run,
      test_suite,
      test_sub_suite,
      test_product,
      test_class,
      test_name,
      test_level,
      data_interaction,
      has_data_or_environment_test_blocker,
      test_blocker_ticket_creation_date,
      test_blocker_ticket_url,
      duration,
      passed,
      final_attempt,
      failed_method_class,
      failed_method,
      failure_message,
      failure_screenshot,
      expected_screenshot,
      test_log,
      html_snapshot,
      url_at_time_of_failure,
      thread_count_methods,
      fork_count,
      batch_time,
      manager,
      custom_exception,
      logged_in_user
      )
      VALUES (
        '${json['timeOfTestRun']}',
        '${json['environment']}',
        '${json['typeOfRun']}',
        '${json['testSuite']}',
        '${json['testSubSuite']}',
        '${json['testProduct']}',
        '${json['testClass']}',
        '${json['testName']}',
        '${json['testLevel']}',
        '${json['dataInteraction']}',
        ${json['hasDataOrEnvironmentTestBlocker']},
        ${testBlockerTicketCreationDate},
        '${json['testBlockerTicketURL']}',
        ${json['duration']},
        ${json['passed']},
        ${json['finalAttempt']},
        '${json['failedMethodClass']}',
        '${json['failedMethod']}',
        '${json['failureLineNumber']} ${json['failureMessage']}',
        '${json['failureScreenshot']}',
        '${json['expectedScreenshot']}',
        '${json['testLog']}',
        '${json['htmlSnapshot']}',
        '${json['urlAtTimeOfFailure']}',
        ${json['threadCountMethods']},
        ${json['forkCount']},
        ${batchTime},
        '${json['managerName']}',
        '${json['customException']}',
        '${json['loggedInUser']}'
      )`;

    await pool.query(query, (error, results) => {
      if (error) {
        // This will catch any errors from this asynchronous call.
        logError(
          LogCategory.PSQL,
          `Failed to insert record into the '${table}' table: '${testResult}'`,
        );
        postToSlackDebugChannel(
          `[PSQL] Failed to insert a record into the '${table}' table: ${error.message}`,
        );
      } else {
        for (const row of results.rows) {
          console.log(row);
        }

        logInfo(
          LogCategory.PSQL,
          `Inserted record into the '${table}' table: '${testResult}'`,
        );
      }
    });
  } catch (error) {
    // This will catch any errors from synchronous code in this function.
    logError(
      LogCategory.PSQL,
      `Failed to insert record into the '${table}' table: '${testResult}'`,
    );
    postToSlackDebugChannel(
      `[PSQL] Failed to insert a record into the '${table}' table: ${error.message}`,
    );
  }
}

/**
 * Fetch failed UI test results for a given batch time.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Array>} - A promise that resolves to an array of failed test result records.
 */
export async function getFailedUITestResults(batchTime) {
  try {
    const query = `
      SELECT 
        id,
        batch_time::text as batch_time,
        environment,
        type_of_run,
        time_of_test_run::text as time_of_test_run,
        assigned_to,
        manager,
        r_and_d_task,
        r_and_d_task_status,
        sdet_task,
        sdet_task_status,
        mark_as_reviewed,
        root_cause,
        test_suite,
        test_product,
        test_class,
        test_name,
        test_level,
        failure_message,
        failed_method_class,
        failed_method,
        failure_screenshot
      FROM ${table} 
      WHERE batch_time = $1 
        AND passed = false 
        AND final_attempt = true
      ORDER BY time_of_test_run ASC
    `;
    const { rows } = await pool.query(query, [batchTime]);
    return rows;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch failed UI test result from the '${table}' table for batchTime='${batchTime}'`,
    );
    throw error;
  }
}

/**
 * Fetch unique batch runs with their environment and type of run.
 * @returns {Promise<Array>} - A promise that resolves to an array of unique batch run records.
 */
export async function getUITestResultUniqueBatchRuns() {
  try {
    const query = `
    -- Outer query: Convert batch_time to text for API response (order is preserved from inner query)
    SELECT batch_time::text AS batch_time, environment, type_of_run
    FROM (
      -- Inner query: Get unique runs from last 7 days, sorted by TIMESTAMP (not text)
      SELECT DISTINCT batch_time, environment, type_of_run
      FROM ${table}
      WHERE batch_time >= (SELECT MAX(batch_time) FROM ${table}) - INTERVAL '7 days'
      ORDER BY batch_time DESC
    ) sub
    `;
    const { rows } = await pool.query(query);
    return rows;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch unique UI batch runs from the '${table}' table`,
    );
    throw error;
  }
}

/**
 * Fetch a single UI test record by its ID.
 * @param {number} testId - The ID of the test record to fetch.
 * @returns {Promise<Object|null>} - A promise that resolves to the test record object, or null if not found.
 */
export async function getUITestById(testId) {
  try {
    const query = `
      SELECT
        id,
        time_of_test_run::text as time_of_test_run,
        environment,
        type_of_run,
        test_suite,
        test_sub_suite,
        test_product,
        test_class,
        test_name,
        test_level,
        data_interaction,
        duration,
        passed,
        final_attempt,
        failed_method_class,
        failed_method,
        failure_message,
        failure_screenshot,
        expected_screenshot,
        test_log,
        url_at_time_of_failure,
        batch_time::text as batch_time,
        html_snapshot,
        assigned_to,
        root_cause,
        mark_as_reviewed,
        sdet_task,
        sdet_task_status,
        r_and_d_task,
        r_and_d_task_status,
        notes,
        logged_in_user
      FROM ${table} WHERE id = $1
    `;
    const { rows } = await pool.query(query, [testId]);
    return rows[0]; // Return the first (and only) result
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch test by ID from the '${table}' table for testId='${testId}'`,
    );
    throw error;
  }
}

/**
 * Update the notes for a UI test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} notes - The notes to set for the test result.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateUITestNotes(testId, notes) {
  try {
    const query = `UPDATE ${table} SET notes = NULLIF(TRIM($1), '') WHERE id = $2 RETURNING *`;
    const { rows } = await pool.query(query, [notes, testId]);
    return rows[0] || null;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update notes in the '${table}' table for testId='${testId}'`,
    );
    throw error;
  }
}

/**
 * Update the assigned user for a UI test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} assignedTo - The user to assign the test result to.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateUITestAssignedTo(testId, assignedTo) {
  try {
    // Return batch_time as text to ensure consistent format with other queries
    const query = `UPDATE ${table} SET assigned_to = $1 WHERE id = $2 RETURNING *, batch_time::text as batch_time`;
    const { rows } = await pool.query(query, [assignedTo, testId]);
    return rows[0] || null;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update assigned_to in the '${table}' table for testId='${testId}', assignedTo='${assignedTo}'`,
    );
    throw error;
  }
}

/**
 * Update the root cause for a UI test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} rootCause - The root cause to set for the test result.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateUITestRootCause(testId, rootCause) {
  try {
    const query = `UPDATE ${table} SET root_cause = $1 WHERE id = $2 RETURNING *`;
    const { rows } = await pool.query(query, [rootCause, testId]);
    return rows[0] || null;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update root cause in the '${table}' table for testId='${testId}', rootCause='${rootCause}'`,
    );
    throw error;
  }
}

/**
 * Update the mark_as_reviewed flag for a UI test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {boolean} markAsReviewed - The value to set for mark_as_reviewed.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateUITestMarkAsReviewed(testId, markAsReviewed) {
  try {
    const query = `UPDATE ${table} SET mark_as_reviewed = $1 WHERE id = $2 RETURNING *`;
    const { rows } = await pool.query(query, [markAsReviewed, testId]);
    return rows[0] || null;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update mark_as_reviewed in the '${table}' table for testId='${testId}', markAsReviewed='${markAsReviewed}'`,
    );
    throw error;
  }
}

/**
 * Get the progress of a test run as a percentage of completed tests.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {string} typeOfRun - The type of run (e.g., 'production-official-run').
 * @param {Array<string>} suites - Optional array of test suites to filter by.
 * @param {Array<string>} products - Optional array of test products to filter by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the progress percentage.
 */
export async function getUITestRunProgress(
  batchTime,
  typeOfRun,
  suites = [],
  products = [],
) {
  try {
    let query = `
      SELECT
        FLOOR(100 * count(*) / cast(
          (SELECT
            SUM(
              CASE
                WHEN $2 != 'production-official-run' THEN 1
                WHEN $2 = 'production-official-run' AND runs_in_production = True THEN 1
                ELSE 0
              END
            )
          FROM ui_test_info
          WHERE
            is_ignored IS FALSE
            AND created_at AT TIME ZONE 'UTC' < $1::timestamp`;

    const params = [batchTime, typeOfRun];
    let paramIndex = 3;

    // Add suite filter to subquery if suites are provided
    if (suites.length > 0) {
      query += ` AND test_suite = ANY($${paramIndex})`;
      params.push(suites);
      paramIndex++;
    }

    // Add product filter to subquery if products are provided
    if (products.length > 0) {
      query += ` AND test_product = ANY($${paramIndex})`;
      params.push(products);
      paramIndex++;
    }

    query += `)
           as decimal)) as progress_percentage
      FROM ${table} x
      LEFT JOIN ui_test_info y ON x.test_name = y.test_name
      WHERE
        x.final_attempt = True
        AND x.batch_time = $1`;

    // Reset paramIndex for main query filters
    paramIndex = 3;

    // Add suite filter to main query if suites are provided
    if (suites.length > 0) {
      query += ` AND y.test_suite = ANY($${paramIndex})`;
      paramIndex++;
    }

    // Add product filter to main query if products are provided
    if (products.length > 0) {
      query += ` AND y.test_product = ANY($${paramIndex})`;
    }

    const { rows } = await pool.query(query, params);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch test run progress for batchTime='${batchTime}', typeOfRun='${typeOfRun}', suites='${suites}', products='${products}'`,
    );
    throw error;
  }
}

/**
 * Get the pass rate of a test run as a percentage of passed tests.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {Array<string>} suites - Optional array of test suites to filter by.
 * @param {Array<string>} products - Optional array of test products to filter by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the pass rate.
 */
export async function getUITestRunPassRate(
  batchTime,
  suites = [],
  products = [],
) {
  try {
    let query = `
      SELECT
        COALESCE(ROUND((100.0 * CAST(count(*) FILTER(WHERE x.passed = True AND x.final_attempt = True) AS NUMERIC) / NULLIF(CAST(count(*) FILTER(WHERE x.final_attempt = True) AS NUMERIC), 0)), 2), 0) as pass_rate 
      FROM ${table} x`;

    const params = [batchTime];
    let paramIndex = 2;

    // Add join if suite or product filter is needed
    if (suites.length > 0 || products.length > 0) {
      query += `
      LEFT JOIN ui_test_info y ON x.test_name = y.test_name`;
    }

    query += `
      WHERE 
        x.batch_time = $1`;

    // Add suite filter if suites are provided
    if (suites.length > 0) {
      query += ` AND y.test_suite = ANY($${paramIndex})`;
      params.push(suites);
      paramIndex++;
    }

    // Add product filter if products are provided
    if (products.length > 0) {
      query += ` AND y.test_product = ANY($${paramIndex})`;
      params.push(products);
    }

    const { rows } = await pool.query(query, params);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch UI test run pass rate for batchTime='${batchTime}', suites='${suites}', products='${products}'`,
    );
    throw error;
  }
}

/**
 * Get the total number of tests in the repository.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {string} typeOfRun - The type of run (e.g., 'production-official-run').
 * @param {Array<string>} suites - Optional array of test suites to filter by.
 * @param {Array<string>} products - Optional array of test products to filter by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the tests count.
 */
export async function getUITestsInRepo(
  batchTime,
  typeOfRun,
  suites = [],
  products = [],
) {
  try {
    let query = `
      SELECT
        SUM(
          CASE
            WHEN $2 != 'production-official-run' THEN 1
            WHEN $2 = 'production-official-run' AND runs_in_production = True THEN 1
            ELSE 0
          END
        )
      FROM ui_test_info
      WHERE
        is_ignored IS FALSE
        AND created_at AT TIME ZONE 'UTC' < $1::timestamp
    `;

    const params = [batchTime, typeOfRun];
    let paramIndex = 3;

    // Add suite filter if suites are provided
    if (suites.length > 0) {
      query += ` AND test_suite = ANY($${paramIndex})`;
      params.push(suites);
      paramIndex++;
    }

    // Add product filter if products are provided
    if (products.length > 0) {
      query += ` AND test_product = ANY($${paramIndex})`;
      params.push(products);
    }

    const { rows } = await pool.query(query, params);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch UI tests in repo for batchTime='${batchTime}', typeOfRun='${typeOfRun}', suites='${suites}', products='${products}'`,
    );
    throw error;
  }
}

/**
 * Get the total number of tests that ran.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {Array<string>} suites - Optional array of test suites to filter by.
 * @param {Array<string>} products - Optional array of test products to filter by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the tests ran count.
 */
export async function getUITestsRan(batchTime, suites = [], products = []) {
  try {
    let query = `
      SELECT
        count(*) as total
      FROM ${table}
      WHERE
        final_attempt = True 
        AND batch_time = $1
    `;

    const params = [batchTime];
    let paramIndex = 2;

    // Add suite filter if suites are provided
    if (suites.length > 0) {
      query += ` AND test_suite = ANY($${paramIndex})`;
      params.push(suites);
      paramIndex++;
    }

    // Add product filter if products are provided
    if (products.length > 0) {
      query += ` AND test_product = ANY($${paramIndex})`;
      params.push(products);
    }

    const { rows } = await pool.query(query, params);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch UI tests ran for batchTime='${batchTime}', suites='${suites}', products='${products}'`,
    );
    throw error;
  }
}

/**
 * Get the total number of tests that failed.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {Array<string>} suites - Optional array of test suites to filter by.
 * @param {Array<string>} products - Optional array of test products to filter by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the tests failed count.
 */
export async function getUITestsFailed(batchTime, suites = [], products = []) {
  try {
    let query = `
      SELECT
        count(*) as total
      FROM ${table}
      WHERE
        passed = False
        AND final_attempt = True
        AND batch_time = $1
    `;

    const params = [batchTime];
    let paramIndex = 2;

    // Add suite filter if suites are provided
    if (suites.length > 0) {
      query += ` AND test_suite = ANY($${paramIndex})`;
      params.push(suites);
      paramIndex++;
    }

    // Add product filter if products are provided
    if (products.length > 0) {
      query += ` AND test_product = ANY($${paramIndex})`;
      params.push(products);
    }

    const { rows } = await pool.query(query, params);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch UI tests failed for batchTime='${batchTime}', suites='${suites}', products='${products}'`,
    );
    throw error;
  }
}

/**
 * Get the total number of tests that passed.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {Array<string>} suites - Optional array of test suites to filter by.
 * @param {Array<string>} products - Optional array of test products to filter by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the tests passed count.
 */
export async function getUITestsPassed(batchTime, suites = [], products = []) {
  try {
    let query = `
      SELECT
        count(*) as total
      FROM ${table}
      WHERE
        passed = True
        AND final_attempt = True
        AND batch_time = $1
    `;

    const params = [batchTime];
    let paramIndex = 2;

    // Add suite filter if suites are provided
    if (suites.length > 0) {
      query += ` AND test_suite = ANY($${paramIndex})`;
      params.push(suites);
      paramIndex++;
    }

    // Add product filter if products are provided
    if (products.length > 0) {
      query += ` AND test_product = ANY($${paramIndex})`;
      params.push(products);
    }

    const { rows } = await pool.query(query, params);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch UI tests passed for batchTime='${batchTime}', suites='${suites}', products='${products}'`,
    );
    throw error;
  }
}

/**
 * Get the test run duration (total time for the entire test run, not filtered).
 * Duration represents the wall-clock time from first test start to last test finish.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the test run duration.
 */
export async function getUITestRunDuration(batchTime) {
  try {
    const query = `
      SELECT
        MAX(time_of_test_run + duration * interval '1 second') - MIN(time_of_test_run) AS duration
      FROM ${table}
      WHERE
        final_attempt = True
        AND batch_time = $1`;

    const { rows } = await pool.query(query, [batchTime]);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch UI test run duration for batchTime='${batchTime}'`,
    );
    throw error;
  }
}

/**
 * Get the official pass rate for the test run.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {Array<string>} suites - Optional array of test suites to filter by.
 * @param {Array<string>} products - Optional array of test products to filter by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the official pass rate.
 */
export async function getUITestOfficialPassRate(
  batchTime,
  suites = [],
  products = [],
) {
  try {
    let query = `
      SELECT
        COALESCE(ROUND((100.0 * CAST(count(*) FILTER(WHERE x.passed = True AND x.final_attempt = True AND y.is_whitelisted = True) AS NUMERIC) / NULLIF(CAST(count(*) FILTER(WHERE x.final_attempt = True AND y.is_whitelisted = True) AS NUMERIC), 0)), 2), 0) as official_pass_rate 
      FROM ${table} x
      LEFT JOIN ui_test_info y ON x.test_name = y.test_name
      WHERE 
        x.batch_time = $1`;

    const params = [batchTime];
    let paramIndex = 2;

    // Add suite filter if suites are provided
    if (suites && Array.isArray(suites) && suites.length > 0) {
      query += ` AND y.test_suite = ANY($${paramIndex})`;
      params.push(suites);
      paramIndex++;
    }

    // Add product filter if products are provided
    if (products && Array.isArray(products) && products.length > 0) {
      query += ` AND y.test_product = ANY($${paramIndex})`;
      params.push(products);
    }

    const { rows } = await pool.query(query, params);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch UI official pass rate for batchTime='${batchTime}', suites='${suites}', products='${products}'`,
    );
    throw error;
  }
}

/**
 * Get the percentage of failed tests in a batch that are marked as reviewed.
 * Denominator: all failed tests (passed = false) with final_attempt = true for the batch.
 * Numerator: those with mark_as_reviewed = true.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing reviewed_percentage.
 */
export async function getUITestRunReviewedPercentage(batchTime) {
  try {
    const query = `
      SELECT
        COALESCE(ROUND(100.0 *
          CAST(count(*) FILTER(WHERE x.mark_as_reviewed = True) AS NUMERIC)
          /
          NULLIF(CAST(count(*) AS NUMERIC), 0)
        , 2), 0) AS reviewed_percentage
      FROM ${table} x
      WHERE
        x.batch_time = $1
        AND x.passed = False
        AND x.final_attempt = True
    `;
    const { rows } = await pool.query(query, [batchTime]);
    return rows[0];
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch reviewed percentage for batchTime='${batchTime}'`,
    );
    throw error;
  }
}

/**
 * Update the R&D task for a UI test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} task - The R&D task to set for the test result.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateUITestRandDTask(testId, task) {
  try {
    const query = `UPDATE ${table} SET r_and_d_task = $1, r_and_d_task_status = NULL WHERE id = $2 RETURNING r_and_d_task`;
    const { rows } = await pool.query(query, [task, testId]);
    return rows[0] || null;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update r_and_d_task in the '${table}' table for testId='${testId}', task='${task}'`,
    );
    throw error;
  }
}

/**
 * Update the SDET task for a UI test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} task - The SDET task to set for the test result.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateUITestSdetTask(testId, task) {
  try {
    const query = `UPDATE ${table} SET sdet_task = $1, sdet_task_status = NULL WHERE id = $2 RETURNING sdet_task`;
    const { rows } = await pool.query(query, [task, testId]);
    return rows[0] || null;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update sdet_task in the '${table}' table for testId='${testId}', task='${task}'`,
    );
    throw error;
  }
}

/**
 * Check the previous test run for a duplicate failure (same failure method).
 * If found, copy assigned_to, root_cause, sdet_task, r_and_d_task, and notes
 * to the newly inserted test result for this incoming payload.
 * @param {Object|string} testResult - Parsed result JSON or raw JSON string.
 * @returns {Promise<boolean>} - True if metadata was copied, false otherwise.
 */
export async function checkForDuplicateFailure(testResult) {
  try {
    const resultJson = JSON.parse(testResult);

    const batchTime = resultJson['batchTime'];
    const testName = resultJson['testName'];
    const failedMethod = resultJson['failedMethod'];

    // Find previous matching failure for the same test/env/run type before current batch
    const findPrevQuery = `
      SELECT id, assigned_to, root_cause, sdet_task, r_and_d_task, notes, sdet_task_status, r_and_d_task_status
      FROM ${table}
      WHERE test_name = $1
        AND batch_time < $2::timestamp
        AND batch_time >= ($2::timestamp - INTERVAL '3 days')
        AND passed = false
        AND final_attempt = true
        AND failed_method = $3
      ORDER BY batch_time DESC
      LIMIT 1
    `;
    const duplicateFailure = await pool.query(findPrevQuery, [
      testName,
      batchTime,
      failedMethod,
    ]);
    if (!duplicateFailure.rows.length) {
      logInfo(
        LogCategory.PSQL,
        `No duplicate failure found for testName='${testName}', batchTime='${batchTime}', failedMethod='${failedMethod}'`,
      );
      return false;
    }

    const duplicateFailureData = duplicateFailure.rows[0];

    if (duplicateFailureData.root_cause === null) {
      logInfo(
        LogCategory.PSQL,
        `Duplicate failure has no root cause for testName='${testName}', batchTime='${batchTime}', failedMethod='${failedMethod}'`,
      );
      return false;
    }

    // Update the newly inserted row matching this incoming payload
    const updateQuery = `
      UPDATE ${table}
      SET assigned_to = $1,
          root_cause = $2,
          sdet_task = $3,
          r_and_d_task = $4,
          notes = NULLIF(TRIM($5), ''),
          sdet_task_status = $6,
          r_and_d_task_status = $7
      WHERE test_name = $8
      AND batch_time = $9::timestamp
      AND final_attempt = true
      RETURNING id
    `;
    const updated = await pool.query(updateQuery, [
      duplicateFailureData.assigned_to || null,
      duplicateFailureData.root_cause || null,
      duplicateFailureData.sdet_task || null,
      duplicateFailureData.r_and_d_task || null,
      duplicateFailureData.notes || null,
      duplicateFailureData.sdet_task_status || null,
      duplicateFailureData.r_and_d_task_status || null,
      testName,
      batchTime,
    ]);

    logInfo(
      LogCategory.PSQL,
      `Updated results: ${JSON.stringify(updated.rows)}`,
    );

    if (updated.rows.length) {
      logInfo(
        LogCategory.PSQL,
        `Copied duplicate failure metadata for testName='${testName}', batchTime='${batchTime}', failedMethod='${failedMethod}'`,
      );
      return true;
    } else {
      logError(
        LogCategory.PSQL,
        `Unable to find matching test to update duplicate failure metadata for testName='${testName}', batchTime='${batchTime}', failedMethod='${failedMethod}'`,
      );
      return false;
    }
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to check/copy duplicate UI failure metadata for testName='${testName}', batchTime='${batchTime}', failedMethod='${failedMethod}'`,
    );
    postToSlackDebugChannel(
      `[PSQL] Failed to check/copy duplicate UI failure metadata for testName='${testName}', batchTime='${batchTime}', failedMethod='${failedMethod}': ${error.message}`,
    );
    return false;
  }
}

/**
 * Bulk update multiple UI test results with selective field updates.
 * Only updates fields that have been changed (ignores 'no-change' values).
 * @param {Array<number>} testIds - Array of test IDs to update
 * @param {Object} updates - Object containing field updates
 * @param {string|null} updates.assigned_to - User to assign (null for unassigned)
 * @param {string|null} updates.root_cause - Root cause ('Unassigned' becomes null)
 * @param {string} updates.reviewed - Review status ('reviewed', 'not-reviewed', or 'no-change')
 * @param {string|null} updates.sdet_task - SDET task URL (null to clear)
 * @param {string|null} updates.r_and_d_task - R&D task URL (null to clear)
 * @param {string|null} updates.notes - Notes (null to clear)
 * @returns {Promise<Array<Object>>} - Array of updated test records
 */
export async function bulkUpdateUITestResults(testIds, updates) {
  try {
    if (!testIds || !Array.isArray(testIds) || testIds.length === 0) {
      throw new Error('testIds must be a non-empty array');
    }

    // Build dynamic update query based on provided fields
    const updateFields = [];
    const values = [];
    let paramIndex = 1;

    // Handle assigned_to
    if (
      updates.assigned_to !== undefined &&
      updates.assigned_to !== 'no-change'
    ) {
      updateFields.push(`assigned_to = $${paramIndex++}`);
      values.push(updates.assigned_to);
    }

    // Handle root_cause
    if (
      updates.root_cause !== undefined &&
      updates.root_cause !== 'no-change'
    ) {
      const rootCauseValue =
        updates.root_cause === 'Unassigned' ? null : updates.root_cause;
      updateFields.push(`root_cause = $${paramIndex++}`);
      values.push(rootCauseValue);
    }

    // Handle review status
    if (updates.reviewed !== undefined && updates.reviewed !== 'no-change') {
      const markAsReviewed = updates.reviewed === 'reviewed';
      updateFields.push(`mark_as_reviewed = $${paramIndex++}`);
      values.push(markAsReviewed);
    }

    // Handle sdet_task
    if (updates.sdet_task !== undefined && updates.sdet_task !== 'no-change') {
      updateFields.push(`sdet_task = $${paramIndex++}`);
      values.push(updates.sdet_task);
      // Clear task status when updating task
      updateFields.push(`sdet_task_status = NULL`);
    }

    // Handle r_and_d_task
    if (
      updates.r_and_d_task !== undefined &&
      updates.r_and_d_task !== 'no-change'
    ) {
      updateFields.push(`r_and_d_task = $${paramIndex++}`);
      values.push(updates.r_and_d_task);
      // Clear task status when updating task
      updateFields.push(`r_and_d_task_status = NULL`);
    }

    // Handle notes
    if (updates.notes !== undefined && updates.notes !== 'no-change') {
      updateFields.push(`notes = $${paramIndex++}`);
      values.push(updates.notes);
    }

    // If no fields to update, return empty array
    if (updateFields.length === 0) {
      return [];
    }

    // Create IN clause for test IDs
    const placeholders = testIds
      .map((_, index) => `$${paramIndex + index}`)
      .join(', ');
    values.push(...testIds);

    const query = `
      UPDATE ${table}
      SET ${updateFields.join(', ')}
      WHERE id IN (${placeholders})
      RETURNING *, batch_time::text as batch_time
    `;

    const { rows } = await pool.query(query, values);
    return rows;
  } catch (error) {
    logError(LogCategory.PSQL, `Failed to bulk update UI test results`);
    throw error;
  }
}

/**
 * Fetch distinct SDET and R&D tasks for the most recent test run (MAX batch_time).
 * @returns {Promise<{sdetTasks: string[], randdTasks: string[], batchTime: Date}>}
 */
export async function getDistinctUITasksForMostRecentRun() {
  try {
    // Get the most recent batch_time using text representation to avoid parsing issues
    // The pg library has trouble parsing timestamps, but text works
    const maxBatchTimeResult = await pool.query(
      `SELECT batch_time::text as batch_time_text
       FROM ui_test_results 
       WHERE batch_time IS NOT NULL 
       ORDER BY batch_time DESC 
       LIMIT 1`,
    );

    if (
      !maxBatchTimeResult.rows?.length ||
      !maxBatchTimeResult.rows[0]?.batch_time_text
    ) {
      logInfo(LogCategory.PSQL, `No batch_time found in ui_test_results table`);
      return { sdetTasks: [], randdTasks: [], batchTime: null };
    }

    const batchTimeText = maxBatchTimeResult.rows[0].batch_time_text;

    // Parse the text representation: "MM/DD/YYYY HH:mm:ss" -> Date object
    const parts = batchTimeText.match(
      /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/,
    );
    let batchTime;

    if (parts) {
      const [, month, day, year, hour, minute, second] = parts;
      const isoString = `${year}-${month}-${day}T${hour}:${minute}:${second}`;
      batchTime = new Date(isoString);
    } else {
      // Fallback: try parsing as-is (might be ISO format)
      batchTime = new Date(batchTimeText);
    }

    if (!batchTime || isNaN(batchTime.getTime())) {
      logError(LogCategory.PSQL, `Invalid batch_time value: ${batchTimeText}`);
      return { sdetTasks: [], randdTasks: [], batchTime: null };
    }

    logInfo(
      LogCategory.PSQL,
      `Found most recent batch_time: ${batchTime.toISOString()}`,
    );

    // Fetch distinct tasks for this batch_time
    const [sdetTasksResult, randdTasksResult] = await Promise.all([
      pool.query(
        `SELECT DISTINCT sdet_task 
         FROM ui_test_results 
         WHERE batch_time = $1 AND sdet_task IS NOT NULL AND TRIM(sdet_task) <> ''`,
        [batchTime],
      ),
      pool.query(
        `SELECT DISTINCT r_and_d_task 
         FROM ui_test_results 
         WHERE batch_time = $1 AND r_and_d_task IS NOT NULL AND TRIM(r_and_d_task) <> ''`,
        [batchTime],
      ),
    ]);

    const sdetTasks = sdetTasksResult.rows.map((row) => row.sdet_task);
    const randdTasks = randdTasksResult.rows.map((row) => row.r_and_d_task);

    logInfo(
      LogCategory.PSQL,
      `Found ${sdetTasks.length} SDET tasks and ${randdTasks.length} R&D tasks for batch_time ${batchTime.toISOString()}`,
    );

    return { sdetTasks, randdTasks, batchTime };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch distinct task IDs for most recent run`,
    );
    throw error;
  }
}

/**
 * Update task statuses for SDET and R&D tasks for a specific batch_time.
 * @param {{sdetStatuses: Map<string, string|null>, randdStatuses: Map<string, string|null>}} statuses
 * @param {Date} batchTime - Specific batch_time to update.
 * @returns {Promise<void>}
 */
export async function updateUITestTaskStatusesForBatchTime(
  { sdetStatuses, randdStatuses },
  batchTime,
) {
  const updates = [];

  for (const [task, status] of sdetStatuses.entries()) {
    updates.push(
      pool.query(
        `UPDATE ui_test_results SET sdet_task_status = $1 WHERE sdet_task = $2 AND batch_time = $3`,
        [status, task, batchTime],
      ),
    );
  }

  for (const [task, status] of randdStatuses.entries()) {
    updates.push(
      pool.query(
        `UPDATE ui_test_results SET r_and_d_task_status = $1 WHERE r_and_d_task = $2 AND batch_time = $3`,
        [status, task, batchTime],
      ),
    );
  }

  try {
    await Promise.all(updates);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update task statuses for batchTime='${batchTime?.toISOString?.() ?? batchTime}'`,
    );
    throw error;
  }
}

/**
 * Fetch failure history for a UI test in the last 30 days.
 * @param {string} testName - The name of the test to fetch history for.
 * @param {string} currentBatchTime - The current batch time to calculate the 30-day window from.
 * @param {boolean} showAllFailedMethods - If true, show all failed methods; if false, filter by failedMethod (default: false).
 * @param {boolean} showInitialAttempts - If true, show all attempts; if false, filter final_attempt = true (default: false).
 * @param {boolean} showPassingAttempts - If true, show all attempts including passing; if false, filter passed = false (default: false).
 * @param {boolean} showAllTypesOfRun - If true, show all types of run; if false, filter by typeOfRun (default: false).
 * @param {string} typeOfRun - The type of run to filter by (required if showAllTypesOfRun is false).
 * @param {string} failedMethod - The failed method to filter by (required if showAllFailedMethods is false).
 * @returns {Promise<Array>} - A promise that resolves to an array of historical failure records.
 */
export async function getUITestFailureHistory(
  testName,
  currentBatchTime,
  showAllFailedMethods = false,
  showInitialAttempts = false,
  showPassingAttempts = false,
  showAllTypesOfRun = false,
  typeOfRun = null,
  failedMethod = null,
) {
  try {
    let query = `
      SELECT 
        batch_time::text as batch_time,
        failed_method,
        failure_message,
        failure_screenshot,
        assigned_to,
        root_cause,
        sdet_task,
        r_and_d_task,
        notes,
        environment,
        expected_screenshot,
        test_log,
        url_at_time_of_failure,
        logged_in_user,
        final_attempt,
        passed
      FROM ${table}
      WHERE test_name = $1
    `;

    const params = [testName];
    let paramIndex = 2;

    // Conditionally add passed filter (apply when showPassingAttempts is false)
    // When showPassingAttempts is true, remove the filter to show all attempts including passing ones
    // Only filter by passed if showPassingAttempts is explicitly false
    if (showPassingAttempts === false) {
      query += ` AND passed = false`;
    }

    // Add batch_time filter
    query += ` AND batch_time >= ($${paramIndex}::timestamp - INTERVAL '100 days')`;
    params.push(currentBatchTime);
    paramIndex++;

    // Conditionally add final_attempt filter (apply when showInitialAttempts is false)
    // Only filter by final_attempt if showInitialAttempts is explicitly false
    if (showInitialAttempts === false) {
      query += ` AND final_attempt = true`;
    }

    // Conditionally add type_of_run filter (apply when showAllTypesOfRun is false)
    // Only filter by type_of_run if showAllTypesOfRun is explicitly false AND typeOfRun exists
    if (showAllTypesOfRun === false && typeOfRun) {
      query += ` AND type_of_run = $${paramIndex}`;
      params.push(typeOfRun);
      paramIndex++;
    }

    // Conditionally add failed_method filter (apply when showAllFailedMethods is false)
    // Only filter by failed_method if showAllFailedMethods is explicitly false AND failedMethod exists
    // When showAllFailedMethods is true, we want to show ALL failed methods, so we skip this filter
    const shouldFilterByFailedMethod =
      showAllFailedMethods === false &&
      failedMethod &&
      failedMethod.trim() !== '';
    if (shouldFilterByFailedMethod) {
      query += ` AND failed_method = $${paramIndex}`;
      params.push(failedMethod);
      paramIndex++;
    }

    query += `
      ORDER BY ${table}.batch_time DESC
    `;

    const { rows } = await pool.query(query, params);
    return rows;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch UI test failure history${Colors.Reset} from the '${table}' table for testName='${testName}', currentBatchTime='${currentBatchTime}'`,
      error,
    );
    throw error;
  }
}
