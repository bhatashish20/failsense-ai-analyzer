import express, { type Request, type Response } from 'express';
import { authenticate } from '../../utils/auth-middleware.js';
import { LogCategory, logError } from '../../utils/log-util.js';
import {
  getTaapUiDistinctLabels,
  getTaapUiDistinctProducts,
  getTaapUiDistinctSuites,
  getTaapUiManagerToProductsMapping,
} from '../db/queries/ui-test-info-v2.js';

/**
 * Express router for TAAP test info endpoints.
 * Handles fetching filter options (suites, products, labels) for TAAP tests.
 */
export const router = express.Router();

/**
 * GET /ui-tests/test-info/distinct-suites
 * Fetch distinct test suites from active tests.
 */
router.get(
  '/distinct-suites',
  authenticate,
  async (_req: Request, res: Response) => {
    try {
      const suites = await getTaapUiDistinctSuites();
      res.status(200).json(suites);
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `Failed to fetch distinct TAAP suites: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to fetch distinct suites',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * GET /ui-tests/test-info/distinct-products
 * Fetch distinct test products from active tests.
 */
router.get(
  '/distinct-products',
  authenticate,
  async (_req: Request, res: Response) => {
    try {
      const products = await getTaapUiDistinctProducts();
      res.status(200).json(products);
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `Failed to fetch distinct TAAP products: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to fetch distinct products',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * GET /ui-tests/test-info/distinct-labels
 * Fetch distinct labels from active tests (used for test level filter).
 */
router.get(
  '/distinct-labels',
  authenticate,
  async (_req: Request, res: Response) => {
    try {
      const labels = await getTaapUiDistinctLabels();
      res.status(200).json(labels);
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `Failed to fetch distinct TAAP labels: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to fetch distinct labels',
        details: (error as Error).message,
      });
    }
  },
);

/**
 * GET /ui-tests/test-info/manager-products
 * Fetch manager-to-products mapping for TAAP tests.
 */
router.get(
  '/manager-products',
  authenticate,
  async (_req: Request, res: Response) => {
    try {
      const mapping = await getTaapUiManagerToProductsMapping();
      res.status(200).json(mapping);
    } catch (error) {
      logError(
        LogCategory.PSQL,
        `Failed to fetch TAAP manager-to-products mapping: ${(error as Error).message}`,
      );
      res.status(500).json({
        error: 'Failed to fetch manager-to-products mapping',
        details: (error as Error).message,
      });
    }
  },
);
