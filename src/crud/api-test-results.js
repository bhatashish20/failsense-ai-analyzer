import pg from 'pg';
import { Colors } from '../utils/colors.js';
import { postToSlackDebugChannel } from '../utils/http-tool.js';
import { LogCategory, logError, logInfo } from '../utils/log-util.js';

const { Pool } = pg;

const table = 'api_test_results';

const pool = new Pool({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

/**
 * Inserts the given testResult object into the 'api_test_results' table.
 * @param {*} testResult the object which is being inserted.
 */
export async function insertAPITestResult(testResult) {
  try {
    // Replace single quotes with double single quotes, so that they can be inserted into the DB.
    testResult = testResult.replace(/'/g, "''");

    const json = JSON.parse(testResult);

    const query = `INSERT INTO ${table} (
      batch_time,
      environment,
      type_of_run,
      test_file_name,
      test_name,
      time_of_test_run,
      time_of_test_run_epoch,
      duration,
      passed,
      final_attempt,
      failure_message,
      endpoint,
      request_payload,
      response_status_code,
      response_body
      )
      VALUES (
        '${json['batchTime']}',
        '${json['environment']}',
        '${json['typeOfRun']}',
        '${json['testFileName']}',
        '${json['testName']}',
        '${json['timeOfTestRun']}',
        '${json['timeOfTestRunEpoch']}',
        ${json['duration']},
        ${json['passed']},
        ${json['finalAttempt']},
        '${json['failureMessage']}',
        '${json['endpoint']}',
        '${json['requestPayload']}',
        ${json['responseStatusCode']},
        '${json['responseBody']}'
      )`;

    pool.query(query, (error, results) => {
      if (error) {
        // This will catch any errors from this asynchronous call.
        console.error(
          ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to insert record${Colors.Reset} into the '${table}' table: '${testResult}'`,
          error,
        );
        postToSlackDebugChannel(
          `[PSQL] Failed to insert a record into the '${table}' table: ${error.message}`,
        );
      } else {
        for (const row of results.rows) {
          console.log(row);
        }

        console.log(
          ` ${Colors.Purple}[PSQL]${Colors.Reset} Inserted record into the '${table}' table: '${testResult}'`,
        );
      }
    });
  } catch (error) {
    // This will catch any errors from synchronous code in this function.
    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to insert record${Colors.Reset} into the '${table}' table: '${testResult}'`,
      error,
    );
    postToSlackDebugChannel(
      `[PSQL] Failed to insert a record into the '${table}' table: ${error.message}`,
    );
  }
}

/**
 * Fetch failed API test results for a given batch time.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Array>} - A promise that resolves to an array of failed test result records.
 */
/**
 * Failure history for FailSense / analytics (last 100 days, final failed attempts).
 * @param {string} testName
 * @param {string} referenceBatchTime - ISO or DB timestamp string; window ends here
 * @param {string|null} typeOfRun - optional filter
 */
export async function getAPITestFailureHistory(
  testName,
  referenceBatchTime,
  typeOfRun = null,
) {
  try {
    const params = [testName, referenceBatchTime];
    let typeClause = '';
    if (typeOfRun) {
      typeClause = ' AND type_of_run = $3';
      params.push(typeOfRun);
    }
    const query = `
      SELECT 
        batch_time::text AS batch_time,
        failure_message,
        endpoint,
        assigned_to,
        root_cause,
        sdet_task,
        r_and_d_task,
        mark_as_reviewed,
        passed
      FROM ${table}
      WHERE test_name = $1
        AND passed = false
        AND final_attempt = true
        AND batch_time >= ($2::timestamp - INTERVAL '100 days')
        ${typeClause}
      ORDER BY batch_time DESC
      LIMIT 200
    `;
    const { rows } = await pool.query(query, params);
    return rows;
  } catch (error) {
    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}getAPITestFailureHistory failed${Colors.Reset}`,
      error,
    );
    return [];
  }
}

export async function getFailedAPITestResults(batchTime) {
  try {
    const query = `
      SELECT 
        r.id,
        r.batch_time::text as batch_time,
        r.environment,
        r.type_of_run,
        r.test_file_name,
        r.test_name,
        r.time_of_test_run::text as time_of_test_run,
        r.time_of_test_run_epoch::text as time_of_test_run_epoch,
        r.duration,
        r.failure_message,
        r.endpoint,
        r.request_payload,
        r.response_status_code,
        r.response_body,
        r.assigned_to,
        m.name AS manager,
        r.r_and_d_task,
        r.r_and_d_task_status,
        r.sdet_task,
        r.sdet_task_status,
        r.mark_as_reviewed,
        r.root_cause,
        r.notes,
        i.test_level,
        i.suite,
        i.product
      FROM ${table} r
      LEFT JOIN api_test_info i ON r.test_name = i.test_name
      LEFT JOIN products p ON i.product IS NOT NULL AND i.product = p.slug_2
      LEFT JOIN managers m ON p.manager_uid = m.uid
      WHERE r.batch_time = $1 
        AND r.passed = false 
        AND r.final_attempt = true
      ORDER BY r.time_of_test_run_epoch ASC
    `;
    const { rows } = await pool.query(query, [batchTime]);
    return rows;
  } catch (error) {
    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch failed API test results${Colors.Reset} for batch time: ${batchTime}`,
      error,
    );
    return [];
  }
}

/**
 * Fetch all unique batch times from the 'api_test_results' table.
 * @returns {Promise<Array>} - A promise that resolves to an array of unique batch times.
 */
export async function getAPITestResultUniqueBatchRuns() {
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
      ) sub;             
    `;
    const { rows } = await pool.query(query);
    return rows;
  } catch (error) {
    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch unique API batch runs${Colors.Reset} from the '${table}' table`,
      error,
    );
    return [];
  }
}

/**
 * Fetch API test result by ID.
 * @param {number} testId - The ID of the test record to fetch.
 * @returns {Promise<Object|null>} - A promise that resolves to the test record, or null if not found.
 */
export async function getAPITestById(testId) {
  try {
    const query = `
      SELECT
        r.id,
        r.batch_time::text as batch_time,
        r.environment,
        r.type_of_run,
        r.test_file_name,
        r.test_name,
        r.time_of_test_run::text as time_of_test_run,
        r.duration,
        r.passed,
        r.final_attempt,
        r.failure_message,
        r.endpoint,
        r.request_payload,
        r.response_status_code,
        r.response_body,
        r.assigned_to,
        r.root_cause,
        r.mark_as_reviewed,
        r.sdet_task,
        r.sdet_task_status,
        r.r_and_d_task,
        r.r_and_d_task_status,
        r.notes,
        i.test_level,
        i.test_description,
        i.suite,
        i.component,
        i.product
      FROM ${table} r
      LEFT JOIN api_test_info i ON r.test_name = i.test_name
      WHERE r.id = $1
    `;
    const { rows } = await pool.query(query, [testId]);
    return rows[0] || null;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API test by ID${Colors.Reset} from the '${table}' table for testId='${testId}'`,
      error,
    );
    throw error;
  }
}

/**
 * Get the pass rate of an API test run as a percentage of passed tests.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the pass rate.
 */
export async function getAPITestRunPassRate(batchTime) {
  try {
    const query = `
      SELECT
        ROUND((100.0 * CAST(count(*) FILTER(WHERE x.passed = True AND x.final_attempt = True) AS NUMERIC) / CAST(count(*) FILTER(WHERE x.final_attempt = True) AS NUMERIC)), 2) as pass_rate 
      FROM ${table} x
      WHERE 
        x.batch_time = $1
    `;
    const { rows } = await pool.query(query, [batchTime]);
    return rows[0];
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API test run pass rate${Colors.Reset} for batchTime='${batchTime}'`,
      error,
    );
    throw error;
  }
}

/**
 * Get the total number of API tests in the repository.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {string} typeOfRun - The type of run (e.g., 'production-official-run').
 * @returns {Promise<Object>} - A promise that resolves to an object containing the tests count.
 */
export async function getAPITestsInRepo(batchTime, typeOfRun) {
  try {
    const query = `
      SELECT
        SUM(
          CASE
            WHEN $2 != 'production-official-run' THEN 1
            WHEN $2 = 'production-official-run' AND runs_in_production = True THEN 1
            ELSE 0
          END
        )
      FROM api_test_info
      WHERE
        is_ignored IS FALSE
        AND created_at AT TIME ZONE 'UTC' < $1::timestamp
    `;
    const { rows } = await pool.query(query, [batchTime, typeOfRun]);
    return rows[0];
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API tests in repo${Colors.Reset} for batchTime='${batchTime}', typeOfRun='${typeOfRun}'`,
      error,
    );
    throw error;
  }
}

/**
 * Get the total number of API tests that ran.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the tests ran count.
 */
export async function getAPITestsRan(batchTime) {
  try {
    const query = `
      SELECT count(*) as total
      FROM ${table} 
      WHERE
      batch_time = $1
      AND final_attempt = True;
    `;
    const { rows } = await pool.query(query, [batchTime]);
    return rows[0];
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API tests ran${Colors.Reset} for batchTime='${batchTime}'`,
      error,
    );
    throw error;
  }
}

/**
 * Get the total number of API tests that passed.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the tests passed count.
 */
export async function getAPITestsPassed(batchTime) {
  try {
    const query = `
      SELECT count(*) as total
      FROM ${table}
      WHERE
        passed = True
        AND final_attempt = True
        AND batch_time = $1
    `;
    const { rows } = await pool.query(query, [batchTime]);
    return rows[0];
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API tests passed${Colors.Reset} for batchTime='${batchTime}'`,
      error,
    );
    throw error;
  }
}

/**
 * Get the total number of API tests that failed.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the tests failed count.
 */
export async function getAPITestsFailed(batchTime) {
  try {
    const query = `
      SELECT count(*) as total
      FROM ${table}
      WHERE
        passed = False
        AND final_attempt = True
        AND batch_time = $1
    `;
    const { rows } = await pool.query(query, [batchTime]);
    return rows[0];
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API tests failed${Colors.Reset} for batchTime='${batchTime}'`,
      error,
    );
    throw error;
  }
}

/**
 * Get the API test run duration.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the test run duration.
 */
export async function getAPITestRunDuration(batchTime) {
  try {
    const query = `
      SELECT
        MAX(time_of_test_run + duration * interval '1 second') - MIN(time_of_test_run) AS duration
      FROM ${table}
      WHERE
        final_attempt = True
        AND batch_time = $1
    `;
    const { rows } = await pool.query(query, [batchTime]);
    return rows[0];
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API test run duration${Colors.Reset} for batchTime='${batchTime}'`,
      error,
    );
    throw error;
  }
}

/**
 * Get the progress of an API test run as a percentage of completed tests.
 * Mirrors the UI progress calculation: denominator is the number of eligible tests
 * from api_test_info (not ignored and created before the batch), and for
 * 'production-official-run' only counts tests flagged as runs_in_production.
 * @param {string} batchTime - The batch time to filter test results by.
 * @param {string} typeOfRun - The type of run (e.g., 'production-official-run').
 * @returns {Promise<Object>} - A promise that resolves to an object containing the progress percentage.
 */
export async function getAPITestRunProgress(batchTime, typeOfRun) {
  try {
    const query = `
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
          FROM api_test_info
          WHERE
            is_ignored IS FALSE
            AND created_at AT TIME ZONE 'UTC' < $1::timestamp)
           as decimal)) as progress_percentage
      FROM ${table} x
      LEFT JOIN api_test_info y ON x.test_name = y.test_name
      WHERE
        x.final_attempt = True
        AND x.batch_time = $1
    `;
    const { rows } = await pool.query(query, [batchTime, typeOfRun]);
    return rows[0];
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API test run progress${Colors.Reset} for batchTime='${batchTime}', typeOfRun='${typeOfRun}'`,
      error,
    );
    throw error;
  }
}

/**
 * Get the percentage of failed API tests in a batch that are marked as reviewed.
 * Denominator: all failed tests (passed = false) with final_attempt = true for the batch.
 * Numerator: those with mark_as_reviewed = true.
 * @param {string} batchTime - The batch time to filter test results by.
 * @returns {Promise<Object>} - A promise that resolves to an object containing reviewed_percentage.
 */
export async function getAPITestRunReviewedPercentage(batchTime) {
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
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to fetch API reviewed percentage${Colors.Reset} for batchTime='${batchTime}'`,
      error,
    );
    throw error;
  }
}

/**
 * Update the notes for an API test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} notes - The notes to set for the test result.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateAPITestNotes(testId, notes) {
  try {
    const query = `UPDATE ${table} SET notes = $1 WHERE id = $2 RETURNING notes`;
    const { rows } = await pool.query(query, [notes, testId]);
    return rows[0] || null;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to update notes${Colors.Reset} in the '${table}' table for testId='${testId}'`,
      error,
    );
    throw error;
  }
}

/**
 * Update the assigned user for an API test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} assignedTo - The user to assign the test result to.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateAPITestAssignedTo(testId, assignedTo) {
  try {
    const query = `UPDATE ${table} SET assigned_to = $1 WHERE id = $2 RETURNING *, batch_time::text as batch_time`;
    const { rows } = await pool.query(query, [assignedTo, testId]);
    return rows[0] || null;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to update assigned_to${Colors.Reset} in the '${table}' table for testId='${testId}', assignedTo='${assignedTo}'`,
      error,
    );
    throw error;
  }
}

/**
 * Update the root cause for an API test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} rootCause - The root cause to set for the test result.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateAPITestRootCause(testId, rootCause) {
  try {
    const query = `UPDATE ${table} SET root_cause = $1 WHERE id = $2 RETURNING *`;
    const { rows } = await pool.query(query, [rootCause, testId]);
    return rows[0] || null;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to update root cause${Colors.Reset} in the '${table}' table for testId='${testId}', rootCause='${rootCause}'`,
      error,
    );
    throw error;
  }
}

/**
 * Update the mark_as_reviewed flag for an API test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {boolean} markAsReviewed - The value to set for mark_as_reviewed.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateAPITestMarkAsReviewed(testId, markAsReviewed) {
  try {
    const query = `UPDATE ${table} SET mark_as_reviewed = $1 WHERE id = $2 RETURNING *`;
    const { rows } = await pool.query(query, [markAsReviewed, testId]);
    return rows[0] || null;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to update mark_as_reviewed${Colors.Reset} in the '${table}' table for testId='${testId}', markAsReviewed='${markAsReviewed}'`,
      error,
    );
    throw error;
  }
}

/**
 * Update the R&D task for an API test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} task - The R&D task to set for the test result.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateAPITestRandDTask(testId, task) {
  try {
    const query = `UPDATE ${table} SET r_and_d_task = $1, r_and_d_task_status = NULL WHERE id = $2 RETURNING r_and_d_task`;
    const { rows } = await pool.query(query, [task, testId]);
    return rows[0] || null;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to update r_and_d_task${Colors.Reset} in the '${table}' table for testId='${testId}', task='${task}'`,
      error,
    );
    throw error;
  }
}

/**
 * Update the SDET task for an API test result by its test ID.
 * @param {number} testId - The ID of the test record to update.
 * @param {string} task - The SDET task to set for the test result.
 * @returns {Promise<Object|null>} - A promise that resolves to the updated test record, or null if not found.
 */
export async function updateAPITestSdetTask(testId, task) {
  try {
    const query = `UPDATE ${table} SET sdet_task = $1, sdet_task_status = NULL WHERE id = $2 RETURNING sdet_task`;
    const { rows } = await pool.query(query, [task, testId]);
    return rows[0] || null;
  } catch (error) {
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to update sdet_task${Colors.Reset} in the '${table}' table for testId='${testId}', task='${task}'`,
      error,
    );
    throw error;
  }
}

/**
 * Check the previous test run for a duplicate failure (same failure message).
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
    const failureMessage = resultJson['failureMessage'];

    // Find previous matching failure for the same test before current batch
    const findPrevQuery = `
      SELECT id, assigned_to, root_cause, sdet_task, r_and_d_task, notes, sdet_task_status, r_and_d_task_status
      FROM ${table}
      WHERE test_name = $1
        AND batch_time < $2::timestamp
        AND batch_time >= ($2::timestamp - INTERVAL '3 days')
        AND passed = false
        AND final_attempt = true
        AND failure_message = $3
      ORDER BY batch_time DESC
      LIMIT 1
    `;
    const duplicateFailure = await pool.query(findPrevQuery, [
      testName,
      batchTime,
      failureMessage,
    ]);
    if (!duplicateFailure.rows.length) {
      console.log(
        ` ${Colors.Purple}[PSQL]${Colors.Reset} No duplicate API failure found for testName='${testName}', batchTime='${batchTime}', failureMessage='${failureMessage}'`,
      );
      return false;
    }

    const duplicateFailureData = duplicateFailure.rows[0];

    if (duplicateFailureData.root_cause === null) {
      console.log(
        ` ${Colors.Purple}[PSQL]${Colors.Reset} Duplicate API failure has no root cause for testName='${testName}', batchTime='${batchTime}', failureMessage='${failureMessage}'`,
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

    if (updated.rows.length) {
      console.log(
        ` ${Colors.Purple}[PSQL]${Colors.Reset} Copied duplicate API failure metadata for testName='${testName}', batchTime='${batchTime}', failureMessage='${failureMessage}'`,
      );
      return true;
    }

    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Unable to find matching API test to update duplicate failure metadata${Colors.Reset} for testName='${testName}', batchTime='${batchTime}', failureMessage='${failureMessage}'`,
    );
    return false;
  } catch (error) {
    console.error(
      ` ${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to check/copy duplicate API failure metadata${Colors.Reset} for testName='${testName}', batchTime='${batchTime}', failureMessage='${failureMessage}'`,
      error,
    );
    postToSlack(
      `[PSQL] Failed to check/copy duplicate API failure metadata for testName='${testName}', batchTime='${batchTime}', failureMessage='${failureMessage}': ${error.message}`,
    );
    return false;
  }
}

/**
 * Bulk update multiple API test results with selective field updates.
 * Only updates fields that are provided and not set to 'no-change'.
 *
 * @param {Array<string>} testIds - Array of test IDs to update
 * @param {Object} updates - Object containing fields to update
 * @param {string} [updates.assigned_to] - User to assign tests to
 * @param {string} [updates.root_cause] - Root cause to set
 * @param {string} [updates.reviewed] - Review status ('reviewed' or 'not-reviewed')
 * @param {string} [updates.sdet_task] - SDET task URL
 * @param {string} [updates.r_and_d_task] - R&D task URL
 * @param {string} [updates.notes] - Notes to add
 * @returns {Promise<Array>} Array of updated test records
 */
export async function bulkUpdateAPITestResults(testIds, updates) {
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
    console.error(
      `${Colors.Purple}[PSQL]${Colors.Reset} ${Colors.Red}Failed to bulk update API test results${Colors.Reset}`,
      error,
    );
    throw error;
  }
}

/**
 * Fetch distinct SDET and R&D tasks for the most recent API test run (MAX batch_time).
 * Returns batchTimeRaw (exact DB text) for use in updates to avoid timestamp format mismatch.
 * @returns {Promise<{sdetTasks: string[], randdTasks: string[], batchTime: Date|null, batchTimeRaw: string|null}>}
 */
export async function getDistinctAPITasksForMostRecentRun() {
  try {
    const maxBatchTimeResult = await pool.query(
      `SELECT batch_time::text as batch_time_text
       FROM api_test_results
       WHERE batch_time IS NOT NULL
       ORDER BY batch_time DESC
       LIMIT 1`,
    );

    if (
      !maxBatchTimeResult.rows?.length ||
      !maxBatchTimeResult.rows[0]?.batch_time_text
    ) {
      logInfo(
        LogCategory.PSQL,
        `No batch_time found in api_test_results table`,
      );
      return {
        sdetTasks: [],
        randdTasks: [],
        batchTime: null,
        batchTimeRaw: null,
      };
    }

    const batchTimeRaw = maxBatchTimeResult.rows[0].batch_time_text;

    logInfo(
      LogCategory.PSQL,
      `Found most recent API batch_time: ${batchTimeRaw}`,
    );

    const [sdetTasksResult, randdTasksResult] = await Promise.all([
      pool.query(
        `SELECT DISTINCT sdet_task
         FROM api_test_results
         WHERE batch_time::text = $1 AND sdet_task IS NOT NULL AND TRIM(sdet_task) <> ''`,
        [batchTimeRaw],
      ),
      pool.query(
        `SELECT DISTINCT r_and_d_task
         FROM api_test_results
         WHERE batch_time::text = $1 AND r_and_d_task IS NOT NULL AND TRIM(r_and_d_task) <> ''`,
        [batchTimeRaw],
      ),
    ]);

    const sdetTasks = sdetTasksResult.rows.map((row) => row.sdet_task);
    const randdTasks = randdTasksResult.rows.map((row) => row.r_and_d_task);

    logInfo(
      LogCategory.PSQL,
      `Found ${sdetTasks.length} SDET tasks and ${randdTasks.length} R&D tasks for API batch_time ${batchTimeRaw}`,
    );

    return { sdetTasks, randdTasks, batchTime: batchTimeRaw, batchTimeRaw };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch distinct API task IDs for most recent run`,
    );
    throw error;
  }
}

/**
 * Update task statuses for SDET and R&D tasks for a specific API batch_time.
 * Uses batch_time::text = $3 so the value matches exactly what we read (avoids Date/timestamp mismatch).
 * @param {{sdetStatuses: Map<string, string|null>, randdStatuses: Map<string, string|null>}} statuses
 * @param {string|Date} batchTime - batch_time as returned from getDistinct (use batchTimeRaw string for reliable match).
 * @returns {Promise<void>}
 */
export async function updateAPITestTaskStatusesForBatchTime(
  { sdetStatuses, randdStatuses },
  batchTime,
) {
  const batchTimeParam =
    typeof batchTime === 'string'
      ? batchTime
      : (batchTime?.toISOString?.() ?? batchTime);
  const updates = [];

  for (const [task, status] of sdetStatuses.entries()) {
    updates.push(
      pool.query(
        `UPDATE api_test_results SET sdet_task_status = $1 WHERE sdet_task = $2 AND batch_time::text = $3`,
        [status, task, batchTimeParam],
      ),
    );
  }

  for (const [task, status] of randdStatuses.entries()) {
    updates.push(
      pool.query(
        `UPDATE api_test_results SET r_and_d_task_status = $1 WHERE r_and_d_task = $2 AND batch_time::text = $3`,
        [status, task, batchTimeParam],
      ),
    );
  }

  try {
    await Promise.all(updates);
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update API task statuses for batchTime='${batchTimeParam}'`,
    );
    throw error;
  }
}
