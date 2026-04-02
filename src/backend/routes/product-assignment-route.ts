import express, { type Request, type Response } from 'express';
import { Permission } from '../../shared/rbac.js';
import { requirePermission } from '../../utils/auth-middleware.js';
import { LogCategory, logError } from '../../utils/log-util.js';
import {
  createProduct,
  deleteProduct,
  getManagers,
  getProductsWithManager,
  PRODUCT_NAME_EXISTS_ERROR,
  updateProduct,
} from '../db/queries/products-managers.js';

/**
 * Product–manager assignment (permission-scoped).
 */
export const router = express.Router();

/**
 * GET /admin/product-assignment/products
 * List all products with their associated manager.
 */
router.get(
  '/products',
  requirePermission(Permission.PRODUCT_ASSIGNMENT_VIEW),
  async (_req: Request, res: Response) => {
    try {
      const list = await getProductsWithManager();
      res.status(200).json(list);
    } catch (error) {
      logError(
        LogCategory.APP,
        `Failed to list products with manager: ${(error as Error).message}`,
      );
      res.status(500).json({ error: 'Failed to fetch products' });
    }
  },
);

/**
 * GET /admin/product-assignment/managers
 * List all managers (for dropdown).
 */
router.get(
  '/managers',
  requirePermission(Permission.PRODUCT_ASSIGNMENT_VIEW),
  async (_req: Request, res: Response) => {
    try {
      const list = await getManagers();
      res.status(200).json(list);
    } catch (error) {
      logError(
        LogCategory.APP,
        `Failed to list managers: ${(error as Error).message}`,
      );
      res.status(500).json({ error: 'Failed to fetch managers' });
    }
  },
);

/**
 * POST /admin/product-assignment/products
 * Create a new product with optional manager. Body: { productName: string, managerUid?: string | null }
 */
router.post(
  '/products',
  requirePermission(Permission.PRODUCT_ASSIGNMENT_CREATE),
  async (req: Request, res: Response) => {
    try {
      const { productName, managerUid } = req.body ?? {};
      if (
        !productName ||
        typeof productName !== 'string' ||
        !productName.trim()
      ) {
        return res.status(400).json({ error: 'productName is required' });
      }
      const managerValue =
        managerUid === undefined || managerUid === null || managerUid === ''
          ? null
          : String(managerUid);
      const created = await createProduct(productName.trim(), managerValue);
      return res.status(201).json(created);
    } catch (error) {
      const message = (error as Error).message;
      if (message === PRODUCT_NAME_EXISTS_ERROR) {
        return res.status(409).json({ error: message });
      }
      logError(LogCategory.APP, `Failed to create product: ${message}`);
      res.status(500).json({ error: 'Failed to create product' });
    }
  },
);

/**
 * PATCH /admin/product-assignment/products/:productUid
 * Update a product. Body: { productName?: string, managerUid?: string | null }
 */
router.patch(
  '/products/:productUid',
  requirePermission(Permission.PRODUCT_ASSIGNMENT_UPDATE),
  async (req: Request, res: Response) => {
    try {
      const productUidParam = req.params.productUid;
      const productUid =
        typeof productUidParam === 'string'
          ? productUidParam
          : productUidParam?.[0];
      const { productName, managerUid } = req.body ?? {};
      if (!productUid) {
        return res.status(400).json({ error: 'productUid is required' });
      }
      const managerValue =
        managerUid === undefined || managerUid === null || managerUid === ''
          ? null
          : String(managerUid);
      const nameValue =
        productName != null && typeof productName === 'string'
          ? productName.trim()
          : undefined;
      await updateProduct(productUid, {
        productName: nameValue !== '' ? nameValue : undefined,
        managerUid: managerValue,
      });
      res.status(200).json({ updated: true });
    } catch (error) {
      const message = (error as Error).message;
      if (message === PRODUCT_NAME_EXISTS_ERROR) {
        return res.status(409).json({ error: message });
      }
      logError(LogCategory.APP, `Failed to update product: ${message}`);
      res.status(500).json({ error: 'Failed to update product' });
    }
  },
);

/**
 * DELETE /admin/product-assignment/products/:productUid
 */
router.delete(
  '/products/:productUid',
  requirePermission(Permission.PRODUCT_ASSIGNMENT_DELETE),
  async (req: Request, res: Response) => {
    try {
      const productUidParam = req.params.productUid;
      const productUid =
        typeof productUidParam === 'string'
          ? productUidParam
          : productUidParam?.[0];
      if (!productUid) {
        return res.status(400).json({ error: 'productUid is required' });
      }
      await deleteProduct(productUid);
      res.status(200).json({ deleted: true });
    } catch (error) {
      logError(
        LogCategory.APP,
        `Failed to delete product: ${(error as Error).message}`,
      );
      res.status(500).json({ error: 'Failed to delete product' });
    }
  },
);
