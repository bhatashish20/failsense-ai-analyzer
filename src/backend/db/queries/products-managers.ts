import { and, eq, ne, sql } from 'drizzle-orm';
import { LogCategory, logError } from '../../../utils/log-util.js';
import { db } from '../index.js';
import { managers, products } from '../schema.js';

export const PRODUCT_NAME_EXISTS_ERROR =
  'A product with this name already exists.';

/**
 * Returns true if a product exists with the given name (case-insensitive).
 * Optionally exclude a product by uid (for update flow).
 */
export async function productExistsByName(
  name: string,
  excludeProductUid?: string | null,
): Promise<boolean> {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const lowerName = trimmed.toLowerCase();
  const conditions = [sql`LOWER(${products.name}) = ${lowerName}`];
  if (excludeProductUid) {
    conditions.push(ne(products.uid, excludeProductUid));
  }
  const rows = await db
    .select({ uid: products.uid })
    .from(products)
    .where(and(...conditions))
    .limit(1);
  return rows.length > 0;
}

export interface ProductWithManager {
  productUid: string;
  productName: string;
  slug1: string | null;
  managerUid: string | null;
  managerName: string | null;
}

export interface ManagerRow {
  uid: string;
  name: string;
  slackMemberId: string | null;
}

/**
 * List all products with their associated manager (from products + managers tables).
 */
export async function getProductsWithManager(): Promise<ProductWithManager[]> {
  try {
    const rows = await db
      .select({
        productUid: products.uid,
        productName: products.name,
        slug1: products.slug1,
        managerUid: products.managerUid,
        managerName: managers.name,
      })
      .from(products)
      .leftJoin(managers, eq(products.managerUid, managers.uid))
      .orderBy(products.name);

    return rows.map((row) => ({
      productUid: row.productUid,
      productName: row.productName,
      slug1: row.slug1,
      managerUid: row.managerUid ?? null,
      managerName: row.managerName ?? null,
    }));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch products with manager: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * List all managers.
 */
export async function getManagers(): Promise<ManagerRow[]> {
  try {
    const rows = await db
      .select({
        uid: managers.uid,
        name: managers.name,
        slackMemberId: managers.slackMemberId,
      })
      .from(managers)
      .orderBy(managers.name);
    return rows;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to fetch managers: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Update a product's name (and derived slug1, slug2) and/or manager.
 * If productName is provided and non-empty, name and slugs are updated.
 */
export async function updateProduct(
  productUid: string,
  updates: { productName?: string; managerUid?: string | null },
): Promise<void> {
  try {
    const set: Record<string, string | null> = {};
    if (updates.managerUid !== undefined) {
      set.managerUid = updates.managerUid ?? null;
    }
    if (updates.productName != null && updates.productName.trim() !== '') {
      const name = updates.productName.trim();
      const exists = await productExistsByName(name, productUid);
      if (exists) {
        throw new Error(PRODUCT_NAME_EXISTS_ERROR);
      }
      const { slug1, slug2 } = generateSlugsFromProductName(name);
      set.name = name;
      set.slug1 = slug1 || null;
      set.slug2 = slug2 || null;
    }
    if (Object.keys(set).length === 0) return;
    await db.update(products).set(set).where(eq(products.uid, productUid));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to update product: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Delete a product by uid.
 */
export async function deleteProduct(productUid: string): Promise<void> {
  try {
    await db.delete(products).where(eq(products.uid, productUid));
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to delete product: ${(error as Error).message}`,
    );
    throw error;
  }
}

/**
 * Generate slug1 and slug2 from product name.
 * slug1: lowercase, spaces → hyphens, suffix "-product" (e.g. "Resident Pay Domestic" → "resident-pay-domestic-product")
 * slug2: lowercase, spaces → underscores, suffix "_product" (e.g. "Resident Pay Domestic" → "resident_pay_domestic_product")
 */
export function generateSlugsFromProductName(productName: string): {
  slug1: string;
  slug2: string;
} {
  const base = productName.trim().toLowerCase().replace(/\s+/g, ' ').trim();
  if (!base) {
    return { slug1: '', slug2: '' };
  }
  const slug1 = `${base.replace(/\s/g, '-')}-product`;
  const slug2 = `${base.replace(/\s/g, '_')}_product`;
  return { slug1, slug2 };
}

/**
 * Create a new product with optional manager assignment.
 * Auto-generates slug1 and slug2 from product name.
 */
export async function createProduct(
  productName: string,
  managerUid: string | null,
): Promise<ProductWithManager> {
  try {
    const name = productName.trim();
    if (!name) {
      throw new Error('Product name is required');
    }
    const exists = await productExistsByName(name);
    if (exists) {
      throw new Error(PRODUCT_NAME_EXISTS_ERROR);
    }
    const { slug1, slug2 } = generateSlugsFromProductName(name);
    const [inserted] = await db
      .insert(products)
      .values({
        name,
        slug1: slug1 || null,
        slug2: slug2 || null,
        managerUid: managerUid || null,
      })
      .returning({
        productUid: products.uid,
        productName: products.name,
        slug1: products.slug1,
        managerUid: products.managerUid,
      });

    if (!inserted) {
      throw new Error('Failed to create product');
    }

    const managerName =
      inserted.managerUid != null
        ? ((
            await db
              .select({ name: managers.name })
              .from(managers)
              .where(eq(managers.uid, inserted.managerUid))
          )[0]?.name ?? null)
        : null;

    return {
      productUid: inserted.productUid,
      productName: inserted.productName,
      slug1: inserted.slug1,
      managerUid: inserted.managerUid ?? null,
      managerName,
    };
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `Failed to create product: ${(error as Error).message}`,
    );
    throw error;
  }
}
