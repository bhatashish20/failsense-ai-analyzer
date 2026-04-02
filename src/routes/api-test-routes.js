import express from 'express';
import { io } from '../backend/main.js';
import {
  getAPIManagerToProductsMapping,
  getAPISuiteToProductsMapping,
  getDistinctAPITestProducts,
  getDistinctAPITestSuites,
} from '../crud/api-test-info.js';
// Importing necessary functions from the CRUD operations for API test results
import {
  bulkUpdateAPITestResults,
  getAPITestById,
  getAPITestResultUniqueBatchRuns,
  getAPITestRunDuration,
  getAPITestRunPassRate,
  getAPITestRunProgress,
  getAPITestRunReviewedPercentage,
  getAPITestsFailed,
  getAPITestsInRepo,
  getAPITestsPassed,
  getAPITestsRan,
  getFailedAPITestResults,
  updateAPITestAssignedTo,
  updateAPITestMarkAsReviewed,
  updateAPITestNotes,
  updateAPITestRandDTask,
  updateAPITestRootCause,
  updateAPITestSdetTask,
} from '../crud/api-test-results.js';
import { Permission } from '../shared/rbac.js';
import { authenticate, requirePermission } from '../utils/auth-middleware.js';

// Create a new router object
const router = express.Router();

/**
 * Route to get failed API test results based on batch time.
 * @route GET /getFailedAPITestResults
 * @param {string} req.query.batchTime - The batch time to filter results.
 * @returns {Object} 200 - An array of failed API test results.
 * @returns {Error} 400 - If batchTime is not provided.
 * @returns {Error} 500 - If there is a server error.
 */
router.get('/getFailedAPITestResults', authenticate, async (req, res) => {
  try {
    const { batchTime } = req.query;
    if (!batchTime) {
      // Return a 400 error if batchTime is not provided
      return res
        .status(400)
        .json({ error: 'API test:batchTime parameter is required' });
    }
    // Fetch the failed API test results for the given batch time
    const results = await getFailedAPITestResults(batchTime);
    // Return the results with a 200 status
    res.status(200).json(results);
  } catch (error) {
    // Return a 500 error if there is a server error
    res.status(500).json({
      error: 'Failed to fetch API test results',
      details: error.message,
    });
  }
});

/**
 * Route to get unique batch runs of API test results.
 * @route GET /getAPITestUniqueBatchRuns
 * @returns {Object} 200 - An array of unique batch runs.
 * @returns {Error} 500 - If there is a server error.
 */
router.get('/getAPITestUniqueBatchRuns', authenticate, async (req, res) => {
  try {
    // Fetch the unique batch runs of API test results
    const results = await getAPITestResultUniqueBatchRuns();
    // Return the results with a 200 status
    res.status(200).json(results);
  } catch (error) {
    // Return a 500 error if there is a server error
    res.status(500).json({
      error: 'Failed to fetch API test result unique batch runs',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPITestById/:testId
 * Fetch API test details by test ID.
 * @route GET /api-test-results/getAPITestById/:testId
 * @param {string} testId - The test ID (route parameter).
 * @returns {Object} 200 - Test details
 * @returns {Object} 400 - If testId is missing
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.get('/getAPITestById/:testId', authenticate, async (req, res) => {
  try {
    const { testId } = req.params;
    if (!testId) {
      return res
        .status(400)
        .json({ error: 'API test:testId parameter is required' });
    }
    const test = await getAPITestById(testId);

    if (!test) {
      return res.status(404).json({
        error: {
          message: `API test with Id '${testId}' not found.`,
          code: 'NOT_FOUND',
        },
      });
    }
    res.status(200).json(test);
  } catch (error) {
    res.status(500).json({
      message: 'Failed to fetch API test details',
      code: 'SERVER_ERROR',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPITestRunPassRate
 * Get pass rate of an API test run.
 * @route GET /api-test-results/getAPITestRunPassRate
 * @param {string} batchTime - The batch time (query parameter).
 * @returns {Object} 200 - Test run pass rate
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getAPITestRunPassRate', authenticate, async (req, res) => {
  try {
    const { batchTime } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'API test:batchTime parameter is required' });
    }
    const result = await getAPITestRunPassRate(batchTime);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch API test run pass rate',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPITestRunProgress
 * Get progress of an API test run.
 * @route GET /api-test-results/getAPITestRunProgress
 * @param {string} batchTime - The batch time (query parameter).
 * @param {string} typeOfRun - The type of run (query parameter).
 * @returns {Object} 200 - Test run progress
 * @returns {Object} 400 - If parameters are missing
 * @returns {Object} 500 - On server error
 */
router.get('/getAPITestRunProgress', authenticate, async (req, res) => {
  try {
    const { batchTime, typeOfRun } = req.query;
    if (!batchTime || !typeOfRun) {
      return res.status(400).json({
        error: 'API test:batchTime and typeOfRun parameters are required',
      });
    }
    const result = await getAPITestRunProgress(batchTime, typeOfRun);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch API test run progress',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPITestRunReviewedPercentage
 * Get the percent of failed tests in the batch marked as reviewed.
 * @route GET /api-test-results/getAPITestRunReviewedPercentage
 * @param {string} batchTime - The batch time (query parameter).
 * @returns {Object} 200 - Reviewed percentage
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get(
  '/getAPITestRunReviewedPercentage',
  authenticate,
  async (req, res) => {
    try {
      const { batchTime } = req.query;
      if (!batchTime) {
        return res
          .status(400)
          .json({ error: 'API test:batchTime parameter is required' });
      }
      const result = await getAPITestRunReviewedPercentage(batchTime);
      res.status(200).json(result);
    } catch (error) {
      res.status(500).json({
        error: 'Failed to fetch API reviewed percentage',
        details: error.message,
      });
    }
  },
);

/**
 * GET /api-test-results/getAPITestsInRepo
 * Get the total number of API tests in the repository.
 * @route GET /api-test-results/getAPITestsInRepo
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @param {string} typeOfRun - The type of run (query parameter).
 * @returns {Object} 200 - Tests in repo count
 * @returns {Object} 400 - If parameters are missing
 * @returns {Object} 500 - On server error
 */
router.get('/getAPITestsInRepo', authenticate, async (req, res) => {
  try {
    const { batchTime, typeOfRun } = req.query;
    if (!batchTime || !typeOfRun) {
      return res.status(400).json({
        error: 'API test:batchTime and typeOfRun parameters are required',
      });
    }
    const result = await getAPITestsInRepo(batchTime, typeOfRun);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch API tests in repo count',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPITestsRan
 * Get the total number of API tests that ran.
 * @route GET /api-test-results/getAPITestsRan
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @returns {Object} 200 - Tests ran count
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getAPITestsRan', authenticate, async (req, res) => {
  try {
    const { batchTime } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'API test:batchTime parameter is required' });
    }
    const result = await getAPITestsRan(batchTime);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch API tests ran count',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPITestsPassed
 * Get the total number of API tests that passed.
 * @route GET /api-test-results/getAPITestsPassed
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @returns {Object} 200 - Tests passed count
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getAPITestsPassed', authenticate, async (req, res) => {
  try {
    const { batchTime } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'API test:batchTime parameter is required' });
    }
    const result = await getAPITestsPassed(batchTime);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch API tests passed count',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPITestsFailed
 * Get the total number of API tests that failed.
 * @route GET /api-test-results/getAPITestsFailed
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @returns {Object} 200 - Tests failed count
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getAPITestsFailed', async (req, res) => {
  try {
    const { batchTime } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'API test:batchTime parameter is required' });
    }
    const result = await getAPITestsFailed(batchTime);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch API tests failed count',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPITestRunDuration
 * Get the API test run duration.
 * @route GET /api-test-results/getAPITestRunDuration
 * @param {string} batchTime - The batch time to filter test results (query parameter).
 * @returns {Object} 200 - Test run duration
 * @returns {Object} 400 - If batchTime is missing
 * @returns {Object} 500 - On server error
 */
router.get('/getAPITestRunDuration', authenticate, async (req, res) => {
  try {
    const { batchTime } = req.query;
    if (!batchTime) {
      return res
        .status(400)
        .json({ error: 'API test:batchTime parameter is required' });
    }
    const result = await getAPITestRunDuration(batchTime);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch API test run duration',
      details: error.message,
    });
  }
});

/**
 * PATCH /api-test-results/updateAPITestNotes
 * Update notes for an API test result.
 * @route PATCH /api-test-results/updateAPITestNotes
 * @param {string} testId - The test ID (request body).
 * @param {string} notes - The notes to update (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateAPITestNotes',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId, notes } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'API test:testId parameter is required' });
      }
      if (typeof notes !== 'string') {
        return res
          .status(400)
          .json({ error: 'API test:notes must be a string' });
      }
      // Update notes in DB
      const result = await updateAPITestNotes(testId, notes);
      if (!result) {
        return res
          .status(404)
          .json({ error: `API test with Id '${testId}' not found.` });
      }
      res.status(200).json({ message: 'API test:Notes updated successfully' });
    } catch (error) {
      res.status(500).json({
        error: 'API test:Failed to update notes',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /api-test-results/updateAPITestAssignedTo
 * Update assigned user for an API test result.
 * @route PATCH /api-test-results/updateAPITestAssignedTo
 * @param {string} testId - The test ID (request body).
 * @param {string|null} assigned_to - The user to assign (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateAPITestAssignedTo',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId, assigned_to } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'API test:testId parameter is required' });
      }
      if (typeof assigned_to !== 'string' && assigned_to !== null) {
        return res
          .status(400)
          .json({ error: 'API test:assigned_to must be a string or null' });
      }
      // Update assigned_to in DB
      const result = await updateAPITestAssignedTo(testId, assigned_to);
      if (!result) {
        return res
          .status(404)
          .json({ error: `API test with Id '${testId}' not found.` });
      }
      res
        .status(200)
        .json({ message: 'API test:Assigned user updated successfully' });

      // Emit specific event with updated data including batch_time
      io.emit('api-test-assigned-updated', {
        testId,
        assigned_to,
        batchTime: result.batch_time, // Include the batch time for filtering
      });
    } catch (error) {
      res.status(500).json({
        error: 'API test:Failed to update assigned user',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /api-test-results/updateAPITestRootCause
 * Update root cause for an API test result.
 * @route PATCH /api-test-results/updateAPITestRootCause
 * @param {string} testId - The test ID (request body).
 * @param {string} rootCause - The root cause to update (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateAPITestRootCause',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId, rootCause } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'API test:testId parameter is required' });
      }
      if (
        rootCause !== null &&
        (typeof rootCause !== 'string' || rootCause === '')
      ) {
        return res.status(400).json({
          error: 'API test:rootCause must be a non-empty string or null',
        });
      }
      // Update root cause in DB
      const result = await updateAPITestRootCause(testId, rootCause);
      if (!result) {
        return res
          .status(404)
          .json({ error: `API test with Id '${testId}' not found.` });
      }
      res
        .status(200)
        .json({ message: 'API test:Root cause updated successfully' });
    } catch (error) {
      res.status(500).json({
        error: 'API test:Failed to update root cause',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /api-test-results/updateAPITestMarkAsReviewed/:testId
 * Update mark_as_reviewed for an API test result.
 * @route PATCH /api-test-results/updateAPITestMarkAsReviewed/:testId
 * @param {string} testId - The test ID (route parameter).
 * @param {boolean} mark_as_reviewed - Mark as reviewed flag (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateAPITestMarkAsReviewed/:testId',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId } = req.params;
      const { mark_as_reviewed } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'API test:testId parameter is required' });
      }
      if (typeof mark_as_reviewed !== 'boolean') {
        return res
          .status(400)
          .json({ error: 'API test:mark_as_reviewed must be a boolean' });
      }
      // Update mark_as_reviewed in DB
      const result = await updateAPITestMarkAsReviewed(
        testId,
        mark_as_reviewed,
      );
      if (!result) {
        return res
          .status(404)
          .json({ error: `API test with Id '${testId}' not found.` });
      }
      res
        .status(200)
        .json({ message: 'API test:Mark as reviewed updated successfully' });
    } catch (error) {
      res.status(500).json({
        error: 'API test:Failed to update mark_as_reviewed',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /api-test-results/updateAPITestRandDTask/:testId
 * Update R&D task for an API test result.
 * @route PATCH /api-test-results/updateAPITestRandDTask/:testId
 * @param {string} testId - The test ID (route parameter).
 * @param {string|null} r_and_d_task - The R&D task to update (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateAPITestRandDTask/:testId',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId } = req.params;
      const { r_and_d_task } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'API test:testId parameter is required' });
      }
      if (typeof r_and_d_task !== 'string' && r_and_d_task !== null) {
        return res
          .status(400)
          .json({ error: 'API test:r_and_d_task must be a string or null' });
      }
      // Update r_and_d_task in DB
      const result = await updateAPITestRandDTask(testId, r_and_d_task);
      if (!result) {
        return res
          .status(404)
          .json({ error: `API test with Id '${testId}' not found.` });
      }
      res
        .status(200)
        .json({ message: 'API test:R&D task updated successfully' });
    } catch (error) {
      res.status(500).json({
        error: 'API test:Failed to update R&D task',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /api-test-results/updateAPITestSdetTask/:testId
 * Update SDET task for an API test result.
 * @route PATCH /api-test-results/updateAPITestSdetTask/:testId
 * @param {string} testId - The test ID (route parameter).
 * @param {string|null} sdet_task - The SDET task to update (request body).
 * @returns {Object} 200 - Success message
 * @returns {Object} 400 - If parameters are missing or invalid
 * @returns {Object} 404 - If test not found
 * @returns {Object} 500 - On server error
 */
router.patch(
  '/updateAPITestSdetTask/:testId',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testId } = req.params;
      const { sdet_task } = req.body;
      if (!testId) {
        return res
          .status(400)
          .json({ error: 'API test:testId parameter is required' });
      }
      if (typeof sdet_task !== 'string' && sdet_task !== null) {
        return res
          .status(400)
          .json({ error: 'API test:sdet_task must be a string or null' });
      }
      // Update sdet_task in DB
      const result = await updateAPITestSdetTask(testId, sdet_task);
      if (!result) {
        return res
          .status(404)
          .json({ error: `API test with Id '${testId}' not found.` });
      }
      res
        .status(200)
        .json({ message: 'API test:SDET task updated successfully' });
    } catch (error) {
      res.status(500).json({
        error: 'API test:Failed to update SDET task',
        details: error.message,
      });
    }
  },
);

/**
 * PATCH /api-test-results/bulkUpdate
 * Bulk update multiple API test results with selective field updates.
 * @route PATCH /api-test-results/bulkUpdate
 * @param {Array<string>} testIds - Array of test IDs to update
 * @param {Object} updates - Object containing fields to update
 * @returns {Object} Success message with count of updated records
 */
router.patch(
  '/bulkUpdate',
  requirePermission(Permission.TEST_RUNS_EDIT_DETAILS),
  async (req, res) => {
    try {
      const { testIds, updates } = req.body;

      // Validate input
      if (!testIds || !Array.isArray(testIds) || testIds.length === 0) {
        return res
          .status(400)
          .json({ error: 'testIds must be a non-empty array' });
      }

      if (!updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'updates must be an object' });
      }

      // Perform bulk update
      const updatedRecords = await bulkUpdateAPITestResults(testIds, updates);

      // Emit socket event for real-time updates
      io.emit('api-test-results-updated', {
        type: 'bulk-update',
        testIds,
        updates,
        count: updatedRecords.length,
      });

      res.json({
        message: `Successfully updated ${updatedRecords.length} API test result(s)`,
        updatedCount: updatedRecords.length,
        updatedRecords,
      });
    } catch (error) {
      console.error('Failed to bulk update API test results:', error);
      res.status(500).json({
        error: 'Failed to bulk update API test results',
        details: error.message,
      });
    }
  },
);

/**
 * GET /api-test-results/getDistinctAPITestSuites
 * Fetch distinct test suites from api_test_info.
 */
router.get('/getDistinctAPITestSuites', authenticate, async (req, res) => {
  try {
    const suites = await getDistinctAPITestSuites();
    res.status(200).json(suites);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch distinct API test suites',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getDistinctAPITestProducts
 * Fetch distinct test products from api_test_info.
 */
router.get('/getDistinctAPITestProducts', authenticate, async (req, res) => {
  try {
    const products = await getDistinctAPITestProducts();
    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch distinct API test products',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPISuiteToProductsMapping
 * Fetch suite-to-products mapping from api_test_info.
 */
router.get('/getAPISuiteToProductsMapping', authenticate, async (req, res) => {
  try {
    const mapping = await getAPISuiteToProductsMapping();
    res.status(200).json(mapping);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch API suite-to-products mapping',
      details: error.message,
    });
  }
});

/**
 * GET /api-test-results/getAPIManagerToProductsMapping
 * Fetch manager-to-products mapping for API tests (via products and managers tables).
 */
router.get(
  '/getAPIManagerToProductsMapping',
  authenticate,
  async (req, res) => {
    try {
      const mapping = await getAPIManagerToProductsMapping();
      res.status(200).json(mapping);
    } catch (error) {
      res.status(500).json({
        error: 'Failed to fetch API manager-to-products mapping',
        details: error.message,
      });
    }
  },
);

// Export the router to be used in other parts of the application
export default router;
