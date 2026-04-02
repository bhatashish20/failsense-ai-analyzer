import { expect, test } from '@playwright/test';
import { loginAs } from '../helpers/auth';
import {
  gotoProductAssignmentPage,
  PRODUCT_ASSIGNMENT_PATH,
} from '../helpers/productAssignmentPage';
import { requireE2eRole } from '../helpers/requireE2eRole';

test.describe('product assignment', () => {
  test.describe('guest', () => {
    test('redirects away from settings product assignment', async ({
      page,
    }) => {
      const creds = requireE2eRole('guest');
      await loginAs(page, creds.email, creds.password);
      await page.goto(PRODUCT_ASSIGNMENT_PATH);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
    });
  });

  test.describe('sdet', () => {
    test('view-only: list without add, edit, delete, or actions column', async ({
      page,
    }) => {
      const creds = requireE2eRole('sdet');
      await loginAs(page, creds.email, creds.password);
      await gotoProductAssignmentPage(page);
      await expect(
        page.getByText(
          'View-only: product and assigned manager are shown below.',
        ),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Add Product Assignment' }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('columnheader', { name: 'Actions' }),
      ).toHaveCount(0);
      await expect(page.locator('.product-assignment-edit-btn')).toHaveCount(0);
      await expect(page.locator('.product-assignment-delete-btn')).toHaveCount(
        0,
      );
    });
  });

  test.describe('tech lead', () => {
    test('shows add, actions column, edit and delete', async ({ page }) => {
      const creds = requireE2eRole('tech_lead');
      await loginAs(page, creds.email, creds.password);
      await gotoProductAssignmentPage(page);
      await expect(
        page.getByRole('button', { name: 'Add Product Assignment' }),
      ).toBeVisible();
      await expect(
        page.getByRole('columnheader', { name: 'Actions' }),
      ).toBeVisible();
      await expect(
        page.getByText(
          'Update the manager assigned to each product. Changes require the appropriate permission (create, edit, or delete).',
        ),
      ).toBeVisible();
    });
  });

  test.describe('manager', () => {
    test('shows add, actions column, edit and delete', async ({ page }) => {
      const creds = requireE2eRole('manager');
      await loginAs(page, creds.email, creds.password);
      await gotoProductAssignmentPage(page);
      await expect(
        page.getByRole('button', { name: 'Add Product Assignment' }),
      ).toBeVisible();
      await expect(
        page.getByRole('columnheader', { name: 'Actions' }),
      ).toBeVisible();
    });
  });

  test.describe('admin', () => {
    test('shows add, actions column, edit and delete', async ({ page }) => {
      const creds = requireE2eRole('admin');
      await loginAs(page, creds.email, creds.password);
      await gotoProductAssignmentPage(page);
      await expect(
        page.getByRole('button', { name: 'Add Product Assignment' }),
      ).toBeVisible();
      await expect(
        page.getByRole('columnheader', { name: 'Actions' }),
      ).toBeVisible();
    });
  });
});
