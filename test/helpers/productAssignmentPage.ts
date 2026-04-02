import { expect, type Page } from '@playwright/test';

export const PRODUCT_ASSIGNMENT_PATH = '/settings/manage-product-assignment';

/**
 * Breadcrumb crumb when Product Assignment is active. Prefer this over URL-only
 * checks: the URL can match briefly before React redirects away on forbidden.
 */
export function productAssignmentBreadcrumb(page: Page) {
  return page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByText(/product assignment/i);
}

/**
 * Navigates to Product Assignment and waits until the route is stable (breadcrumb
 * visible), not only until the address bar matches.
 */
export async function gotoProductAssignmentPage(page: Page) {
  await page.goto(PRODUCT_ASSIGNMENT_PATH);
  await expect(productAssignmentBreadcrumb(page)).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/manage-product-assignment/);
}
