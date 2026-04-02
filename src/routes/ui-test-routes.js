import express from 'express';
import { io } from '../backend/main.js';
import {
  getDistinctTestProducts,
  getDistinctTestSuites,
  getManagerToProductsMapping,
  getSuiteToProductsMapping,
} from '../crud/ui-test-info.js';
import {
  bulkUpdateUITestResults,
  getFailedUITestResults,
  getUITestById,
  getUITestFailureHistory,
  getUITestOfficialPassRate,
  getUITestResultUniqueBatchRuns,
  getUITestRunDuration,
  getUITestRunPassRate,
  getUITestRunProgress,
  getUITestRunReviewedPercentage,
  getUITestsFailed,
  getUITestsInRepo,
  getUITestsPassed,
  getUITestsRan,
  updateUITestAssignedTo,
  updateUITestMarkAsReviewed,
  updateUITestNotes,
  updateUITestRandDTask,
  updateUITestRootCause,
  updateUITestSdetTask,
} from '../crud/ui-test-results.js';
import { Permission } from '../shared/rbac.js';
import { authenticate, requirePermission } from '../utils/auth-middleware.js';

/**
 * Express router for UI test result related endpoints.
 * Handles fetching, updating, and managing UI test results and their metadata.
 * @module routes/ui-test-routes
 */
const router = express.Router();

/**
 * Helper function to parse comma-separated filter parameters into arrays.
 * @param {string} param - Comma-separated string from query parameters (e.g., "suite1,suite2,suite3").
 * @returns {Array<string>} - Parsed and trimmed array of values, or empty array if none provided.
 */
function parseFilterParam(param) {
  if (!param || typeof param !== 'string' || param.trim() === '') {
    return [];
  }

  return param
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/**
 * GET /ui-test-results/getUITestFailures
 * Fetch failed test results by batch time.
 * @route GET /ui-test-results/getUITestFailures
 * @param {string} batchTime - The batch time to filter failed test results (query parameter).
 * @returns {Array<Object>} 200 - List of failed test results
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestFailures', authenticate, async (req, res) => {
  try {
    const { batchTime } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'UI test:batchTime parameter is required' });
    }
    const results = await getFailedUITestResults(batchTime);
    res.status(200).json(results);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch UI test results',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestBatchRuns
 * Fetch unique batch times with environment and type of run.
 * @route GET /ui-test-results/getUITestBatchRuns
 * @returns {Array<Object>} 200 - List of unique batch runs
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestBatchRuns', authenticate, async (req, res) => {
  try {
    const results = await getUITestResultUniqueBatchRuns();
    res.status(200).json(results);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch UI test result unique batch runs',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestById/:testId
 * Fetch test details by test ID.
 * @route GET /ui-test-results/getUITestById/:testId
 * @param {string} testId - The test ID (route parameter).
 * @returns {Object} 200 - Test details
 * @returns {Object} 400 - If testId is missing
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestById/:testId', authenticate, async (req, res) => {
  try {
    const { testId } = req.params;
    if (!testId) {
      return res
        .status(400)
        .json({ error: 'UI test:testId parameter is required' });
    }
    const test = await getUITestById(testId);

    if (!test) {
      return res.status(404).json({
        error: {
          message: `Test with Id '${testId}' not found.`,
          code: 'NOT_FOUND',
        },
      });
    }
    res.status(200).json(test);
  } catch (error) {
    res.status(500).json({
      message: 'Failed to fetch UI test details',
      code: 'SERVER_ERROR',
      details: error.message,
    });
  }
});

/**
 * PATCH /ui-test-results/updateUITestNotes/:testId
 * Update notes for a test result.
 * @route PATCH /ui-test-results/updateUITestNotes/:testId
 * @param {string} testId - The test ID (route parameter).
 * @param {string} notes - The notes to update (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateUITestNotes/:testId',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId } = req.params;
      const { notes } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'UI test:testId parameter is required' });
      }
      if (typeof notes !== 'string') {
        return res
          .status(400)
          .json({ error: 'UI test:notes must be a string' });
      }
      // Update notes in DB
      const result = await updateUITestNotes(testId, notes);
      if (!result) {
        return res
          .status(404)
          .json({ error: `UI test with Id '${testId}' not found.` });
      }
      res.status(200).json({ message: 'UI test:Notes updated successfully' });
    } catch (error) {
      res.status(500).json({
        error: 'UI test:Failed to update notes',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /ui-test-results/updateUITestAssignedTo
 * Update assigned user for a test result.
 * @route PATCH /ui-test-results/updateUITestAssignedTo
 * @param {string} testId - The test ID (request body).
 * @param {string|null} assigned_to - The user to assign (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateUITestAssignedTo',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId, assigned_to } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'UI test:testId parameter is required' });
      }
      if (typeof assigned_to !== 'string' && assigned_to !== null) {
        return res
          .status(400)
          .json({ error: 'UI test:assigned_to must be a string or null' });
      }
      // Update assigned_to in DB
      const result = await updateUITestAssignedTo(testId, assigned_to);
      if (!result) {
        return res
          .status(404)
          .json({ error: `UI test with Id '${testId}' not found.` });
      }
      res
        .status(200)
        .json({ message: 'UI test:Assigned user updated successfully' });

      // Emit specific event with updated data including batch_time
      io.emit('ui-test-assigned-updated', {
        testId,
        assigned_to,
        batchTime: result.batch_time, // Include the batch time for filtering
      });
    } catch (error) {
      res.status(500).json({
        error: 'UI test:Failed to update assigned user',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /ui-test-results/updateUITestRootCause
 * Update root cause for a test result.
 * @route PATCH /ui-test-results/updateUITestRootCause
 * @param {string} testId - The test ID (request body).
 * @param {string} rootCause - The root cause to update (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateUITestRootCause',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId, rootCause } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'UI test:testId parameter is required' });
      }
      if (
        rootCause !== null &&
        (typeof rootCause !== 'string' || rootCause === '')
      ) {
        return res.status(400).json({
          error: 'UI test:rootCause must be a non-empty string or null',
        });
      }
      // Update root cause in DB
      const result = await updateUITestRootCause(testId, rootCause);
      if (!result) {
        return res
          .status(404)
          .json({ error: `UI test with Id '${testId}' not found.` });
      }
      res
        .status(200)
        .json({ message: 'UI test:Root cause updated successfully' });
    } catch (error) {
      res.status(500).json({
        error: 'UI test:Failed to update root cause',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /ui-test-results/updateUITestMarkAsReviewed/:testId
 * Update mark_as_reviewed for a test result.
 * @route PATCH /ui-test-results/updateUITestMarkAsReviewed/:testId
 * @param {string} testId - The test ID (route parameter).
 * @param {boolean} mark_as_reviewed - Mark as reviewed flag (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateUITestMarkAsReviewed/:testId',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId } = req.params;
      const { mark_as_reviewed } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'UI test:testId parameter is required' });
      }
      if (typeof mark_as_reviewed !== 'boolean') {
        return res
          .status(400)
          .json({ error: 'UI test:mark_as_reviewed must be a boolean' });
      }
      // Update mark_as_reviewed in DB
      const result = await updateUITestMarkAsReviewed(testId, mark_as_reviewed);
      if (!result) {
        return res
          .status(404)
          .json({ error: `UI test with Id '${testId}' not found.` });
      }
      res
        .status(200)
        .json({ message: 'UI test:Mark as reviewed updated successfully' });
    } catch (error) {
      res.status(500).json({
        error: 'UI test:Failed to update mark_as_reviewed',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /ui-test-results/updateUITestRandDTask/:testId
 * Update R&D task for a test result.
 * @route PATCH /ui-test-results/updateUITestRandDTask/:testId
 * @param {string} testId - The test ID (route parameter).
 * @param {string|null} r_and_d_task - The R&D task to update (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateUITestRandDTask/:testId',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId } = req.params;
      const { r_and_d_task } = req.body;
      if (!testId) {
        return res.status(400).json({ error: 'testId parameter is required' });
      }
      if (typeof r_and_d_task !== 'string' && r_and_d_task !== null) {
        return res
          .status(400)
          .json({ error: 'r_and_d_task must be a string or null' });
      }
      // Update r_and_d_task in DB
      const result = await updateUITestRandDTask(testId, r_and_d_task);
      if (!result) {
        return res
          .status(404)
          .json({ error: `UI test with Id '${testId}' not found.` });
      }
      res.status(200).json({ message: 'R&D task updated successfully' });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'Failed to update R&D task', details: error.message });
    }
  },
);

/**
 * PATCH /ui-test-results/updateUITestSdetTask/:testId
 * Update SDET task for a test result.
 * @route PATCH /ui-test-results/updateUITestSdetTask/:testId
 * @param {string} testId - The test ID (route parameter).
 * @param {string|null} sdet_task - The SDET task to update (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateUITestSdetTask/:testId',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId } = req.params;
      const { sdet_task } = req.body;
      if (!testId) {
        return res.status(400).json({ error: 'testId parameter is required' });
      }
      if (typeof sdet_task !== 'string' && sdet_task !== null) {
        return res
          .status(400)
          .json({ error: 'sdet_task must be a string or null' });
      }
      // Update sdet_task in DB
      const result = await updateUITestSdetTask(testId, sdet_task);
      if (!result) {
        return res
          .status(404)
          .json({ error: `UI test with Id '${testId}' not found.` });
      }
      res.status(200).json({ message: 'SDET task updated successfully' });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'Failed to update SDET task', details: error.message });
    }
  },
);

/**
 * GET /ui-test-results/getUITestRunProgress
 * Get progress of a test run.
 * @route GET /ui-test-results/getUITestRunProgress
 * @param {string} batchTime - The batch time (query parameter).
 * @param {string} typeOfRun - The type of run (query parameter).
 * @param {string} suites - Optional comma-separated list of test suites to filter by (query parameter).
 * @param {string} products - Optional comma-separated list of test products to filter by (query parameter).
 * @returns {Object} 200 - Test run progress
 * @returns {Object} 400 - If parameters are missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestRunProgress', authenticate, async (req, res) => {
  try {
    const { batchTime, typeOfRun, suites, products } = req.query;
    if (!batchTime || !typeOfRun) {
      return res.status(400).json({
        error: 'UI test:batchTime and typeOfRun parameters are required',
      });
    }

    const suitesArray = parseFilterParam(suites);
    const productsArray = parseFilterParam(products);

    const result = await getUITestRunProgress(
      batchTime,
      typeOfRun,
      suitesArray,
      productsArray,
    );
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'UI test:Failed to fetch test run progress',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestRunPassRate
 * Get pass rate of a test run.
 * @route GET /ui-test-results/getUITestRunPassRate
 * @param {string} batchTime - The batch time (query parameter).
 * @param {string} suites - Optional comma-separated list of test suites to filter by (query parameter).
 * @param {string} products - Optional comma-separated list of test products to filter by (query parameter).
 * @returns {Object} 200 - Test run pass rate
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestRunPassRate', authenticate, async (req, res) => {
  try {
    const { batchTime, suites, products } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'UI test:batchTime parameter is required' });
    }

    const suitesArray = parseFilterParam(suites);
    const productsArray = parseFilterParam(products);

    const result = await getUITestRunPassRate(
      batchTime,
      suitesArray,
      productsArray,
    );
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'UI test:Failed to fetch test run pass rate',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestRunReviewedPercentage
 * Get the percent of failed tests in the batch marked as reviewed.
 * @route GET /ui-test-results/getUITestRunReviewedPercentage
 * @param {string} batchTime - The batch time (query parameter).
 * @returns {Object} 200 - Reviewed percentage
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get(
  '/getUITestRunReviewedPercentage',
  authenticate,
  async (req, res) => {
    try {
      const { batchTime } = req.query;
      if (!batchTime) {
        return res
          .status(400)
          .json({ error: 'UI test:batchTime parameter is required' });
      }
      const result = await getUITestRunReviewedPercentage(batchTime);
      res.status(200).json(result);
    } catch (error) {
      res.status(500).json({
        error: 'Failed to fetch UI reviewed percentage',
        details: error.message,
      });
    }
  },
);

/**
 * GET /ui-test-results/getUITestsInRepo
 * Get the total number of tests in the repository.
 * @route GET /ui-test-results/getUITestsInRepo
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @param {string} typeOfRun - The type of run (query parameter).
 * @param {string} suites - Optional comma-separated list of test suites to filter by (query parameter).
 * @param {string} products - Optional comma-separated list of test products to filter by (query parameter).
 * @returns {Object} 200 - Tests in repo count
 * @returns {Object} 400 - If parameters are missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestsInRepo', authenticate, async (req, res) => {
  try {
    const { batchTime, typeOfRun, suites, products } = req.query;
    if (!batchTime || !typeOfRun) {
      return res.status(400).json({
        error: 'UI test:batchTime and typeOfRun parameters are required',
      });
    }

    const suitesArray = parseFilterParam(suites);
    const productsArray = parseFilterParam(products);

    const result = await getUITestsInRepo(
      batchTime,
      typeOfRun,
      suitesArray,
      productsArray,
    );
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch UI tests in repo count',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestsRan
 * Get the total number of tests that ran.
 * @route GET /ui-test-results/getUITestsRan
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @param {string} suites - Optional comma-separated list of test suites to filter by (query parameter).
 * @param {string} products - Optional comma-separated list of test products to filter by (query parameter).
 * @returns {Object} 200 - Tests ran count
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestsRan', authenticate, async (req, res) => {
  try {
    const { batchTime, suites, products } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'UI test:batchTime parameter is required' });
    }

    const suitesArray = parseFilterParam(suites);
    const productsArray = parseFilterParam(products);

    const result = await getUITestsRan(batchTime, suitesArray, productsArray);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch UI tests ran count',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestsPassed
 * Get the total number of tests that passed.
 * @route GET /ui-test-results/getUITestsPassed
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @param {string} suites - Optional comma-separated list of test suites to filter by (query parameter).
 * @param {string} products - Optional comma-separated list of test products to filter by (query parameter).
 * @returns {Object} 200 - Tests passed count
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestsPassed', authenticate, async (req, res) => {
  try {
    const { batchTime, suites, products } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'UI test:batchTime parameter is required' });
    }

    const suitesArray = parseFilterParam(suites);
    const productsArray = parseFilterParam(products);

    const result = await getUITestsPassed(
      batchTime,
      suitesArray,
      productsArray,
    );
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch UI tests passed count',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestsFailed
 * Fetch the count of failed tests for a given batch time with optional suite and product filters.
 * @route GET /ui-test-results/getUITestsFailed
 * @param {string} batchTime - The batch time to filter test results (query parameter, required).
 * @param {string} suites - Comma-separated list of test suites to filter by (query parameter, optional).
 * @param {string} products - Comma-separated list of test products to filter by (query parameter, optional).
 * @returns {Object} 200 - Object containing the total count of failed tests
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestsFailed', authenticate, async (req, res) => {
  try {
    const { batchTime, suites, products } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'UI test:batchTime parameter is required' });
    }

    const suitesArray = parseFilterParam(suites);
    const productsArray = parseFilterParam(products);

    const result = await getUITestsFailed(
      batchTime,
      suitesArray,
      productsArray,
    );
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch UI tests failed count',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestRunDuration
 * Get the test run duration (always returns total duration, not filtered).
 * @route GET /ui-test-results/getUITestRunDuration
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @returns {Object} 200 - Test run duration
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestRunDuration', authenticate, async (req, res) => {
  try {
    const { batchTime } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'UI test:batchTime parameter is required' });
    }

    const result = await getUITestRunDuration(batchTime);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch UI test run duration',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestOfficialPassRate
 * Get the official pass rate for the test run.
 * @route GET /ui-test-results/getUITestOfficialPassRate
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @param {string} suites - Optional comma-separated list of test suites to filter by (query parameter).
 * @param {string} products - Optional comma-separated list of test products to filter by (query parameter).
 * @returns {Object} 200 - Official pass rate
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getUITestOfficialPassRate', authenticate, async (req, res) => {
  try {
    const { batchTime, suites, products } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'UI test:batchTime parameter is required' });
    }

    // Parse suites parameter if provided (comma-separated string to array)
    let suitesArray = [];
    if (suites) {
      if (typeof suites === 'string' && suites.trim() !== '') {
        suitesArray = suites
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
      } else if (Array.isArray(suites)) {
        suitesArray = suites
          .map((s) => String(s).trim())
          .filter((s) => s.length > 0);
      }
    }

    // Parse products parameter if provided (comma-separated string to array)
    let productsArray = [];
    if (products) {
      if (typeof products === 'string' && products.trim() !== '') {
        productsArray = products
          .split(',')
          .map((p) => p.trim())
          .filter((p) => p.length > 0);
      } else if (Array.isArray(products)) {
        productsArray = products
          .map((p) => String(p).trim())
          .filter((p) => p.length > 0);
      }
    }

    const result = await getUITestOfficialPassRate(
      batchTime,
      suitesArray,
      productsArray,
    );
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch UI test official pass rate',
      details: error.message,
    });
  }
});

/**
 * PATCH /ui-test-results/bulkUpdate
 * Bulk update multiple UI test results with selective field updates.
 * @route PATCH /ui-test-results/bulkUpdate
 * @param {Array<number>} testIds - Array of test IDs to update (request body)
 * @param {Object} updates - Object containing field updates (request body)
 * @param {string|null} updates.assigned_to - User to assign (null for unassigned)
 * @param {string|null} updates.root_cause - Root cause ('Unassigned' becomes null)
 * @param {string} updates.reviewed - Review status ('reviewed', 'not-reviewed', or 'no-change')
 * @param {string|null} updates.sdet_task - SDET task URL (null to clear)
 * @param {string|null} updates.r_and_d_task - R&D task URL (null to clear)
 * @param {string|null} updates.notes - Notes (null to clear)
 * @returns {Object} 200 - Success message with count of updated records
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/bulkUpdate',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testIds, updates } = req.body;

      // Validate required parameters
      if (!testIds || !Array.isArray(testIds) || testIds.length === 0) {
        return res
          .status(400)
          .json({ error: 'testIds must be a non-empty array' });
      }

      if (!updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'updates must be an object' });
      }

      // Validate testIds are numbers
      if (!testIds.every((id) => typeof id === 'number' && id > 0)) {
        return res
          .status(400)
          .json({ error: 'All testIds must be positive numbers' });
      }

      // Perform bulk update
      const updatedRecords = await bulkUpdateUITestResults(testIds, updates);

      // Emit socket events for each updated record to trigger real-time updates
      updatedRecords.forEach((record) => {
        io.emit('ui-test-assigned-updated', {
          testId: String(record.id),
          assigned_to: record.assigned_to,
          batchTime: record.batch_time,
        });
      });

      res.status(200).json({
        message: `Successfully updated ${updatedRecords.length} UI test records`,
        updatedCount: updatedRecords.length,
        updatedRecords: updatedRecords,
      });
    } catch (error) {
      console.error('Failed to bulk update UI test results:', error);
      res.status(500).json({
        error: 'Failed to bulk update UI test results',
        details: error.message,
      });
    }
  },
);

/**
 * GET /ui-test-results/getDistinctTestSuites
 * Fetch distinct test suites from ui_test_info table.
 * @route GET /ui-test-results/getDistinctTestSuites
 * @returns {Array<string>} 200 - Array of unique test suite names
 * @returns {Object} 500 - On server error
 */
router.get('/getDistinctTestSuites', authenticate, async (req, res) => {
  try {
    const suites = await getDistinctTestSuites();
    res.status(200).json(suites);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch distinct UI test suites',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getDistinctTestProducts
 * Fetch distinct test products from ui_test_info table.
 * @route GET /ui-test-results/getDistinctTestProducts
 * @returns {Array<string>} 200 - Array of unique test product names
 * @returns {Object} 500 - On server error
 */
router.get('/getDistinctTestProducts', authenticate, async (req, res) => {
  try {
    const products = await getDistinctTestProducts();
    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch distinct UI test products',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getSuiteToProductsMapping
 * Fetch suite-to-products mapping from ui_test_info table.
 * Returns all suite-product relationships from the test repository.
 * @route GET /ui-test-results/getSuiteToProductsMapping
 * @returns {Object} 200 - Object mapping suites to arrays of products
 * @returns {Object} 500 - On server error
 */
router.get('/getSuiteToProductsMapping', authenticate, async (req, res) => {
  try {
    const mapping = await getSuiteToProductsMapping();
    res.status(200).json(mapping);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch suite-to-products mapping',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getManagerToProductsMapping
 * Fetch manager-to-products mapping from ui_test_info table.
 * Returns all manager-product relationships based on the manager_name field.
 * @route GET /ui-test-results/getManagerToProductsMapping
 * @returns {Object} 200 - Object mapping managers to arrays of products
 * @returns {Object} 500 - On server error
 */
router.get('/getManagerToProductsMapping', async (_, res) => {
  try {
    const mapping = await getManagerToProductsMapping();
    res.status(200).json(mapping);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch manager-to-products mapping',
      details: error.message,
    });
  }
});

/**
 * GET /ui-test-results/getUITestFailureHistory/:testName
 * Fetch failure history for a UI test in the last 30 days.
 * @route GET /ui-test-results/getUITestFailureHistory/:testName
 * @param {string} testName - The test name (route parameter).
 * @param {string} currentBatchTime - The current batch time to calculate the 30-day window from (query parameter).
 * @returns {Array<Object>} 200 - List of historical failure records
 * @returns {Object} 400 - If parameters are missing
 * @returns {Object} 500 - On server error
 */
router.get(
  '/getUITestFailureHistory/:testName',
  authenticate,
  async (req, res) => {
    try {
      const { testName } = req.params;
      const {
        currentBatchTime,
        showAllFailedMethods,
        showInitialAttempts,
        showPassingAttempts,
        showAllTypesOfRun,
        typeOfRun,
        failedMethod,
      } = req.query;

      if (!testName) {
        return res
          .status(400)
          .json({ error: 'UI test:testName parameter is required' });
      }

      if (!currentBatchTime) {
        return res.status(400).json({
          error: 'UI test:currentBatchTime query parameter is required',
        });
      }

      // Convert string query parameters to boolean values
      // Explicitly check for 'true' string to ensure correct boolean conversion
      const showAllFailed = showAllFailedMethods === 'true';
      const showInitial = showInitialAttempts === 'true';
      const showPassing = showPassingAttempts === 'true';
      const showAllTypes = showAllTypesOfRun === 'true';

      const results = await getUITestFailureHistory(
        testName,
        currentBatchTime,
        showAllFailed,
        showInitial,
        showPassing,
        showAllTypes,
        typeOfRun,
        failedMethod,
      );
      res.status(200).json(results);
    } catch (error) {
      res.status(500).json({
        error: 'Failed to fetch UI test failure history',
        details: error.message,
      });
    }
  },
);

/**
 * The Express router for UI test result endpoints.
 * @type {import('express').Router}
 */
export default router;
