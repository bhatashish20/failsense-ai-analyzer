import { expect, test } from '@playwright/test';
import { loginAs } from '../helpers/auth';
import { requireE2eRole } from '../helpers/requireE2eRole';

/** Role dropdown labels in Add User modal — order matches {@link ROLES} after permission filter. */
const ADD_USER_ROLE_LABELS_ADMIN = [
  'Admin',
  'Manager',
  'Tech lead',
  'SDET',
  'Guest',
] as const;

/** Manager may assign guest, SDET, tech lead only; order follows {@link ROLES}. */
const ADD_USER_ROLE_LABELS_MANAGER = ['Tech lead', 'SDET', 'Guest'] as const;

test.describe('users', () => {
  test.describe('admin', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('admin');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);

      const settingsNav = page.locator('a.nav-link[href="/settings"]');
      await expect(settingsNav).toBeVisible();
      await expect(settingsNav).not.toHaveClass('disabled');

      await settingsNav.click();
      await expect(page).toHaveURL(/\/settings/);

      await expect(page.getByRole('heading', { name: /^Users/ })).toBeVisible();

      await expect(page.getByText('Loading users...')).not.toBeVisible();

      await expect(
        page.getByRole('button', { name: 'Add User' }),
      ).toBeVisible();

      await page.getByRole('button', { name: 'Add User' }).click();
      const addModal = page.locator('.add-user-modal-content');
      await expect(
        addModal.getByRole('heading', { name: 'Add User' }),
      ).toBeVisible();
      const addRoleSelect = addModal.locator('label:has-text("Role") select');
      await expect(addRoleSelect).toBeVisible();
      await expect(addRoleSelect.locator('option')).toHaveText([
        ...ADD_USER_ROLE_LABELS_ADMIN,
      ]);
      await addModal.getByRole('button', { name: 'Cancel' }).click();
      await expect(addModal).toBeHidden();

      const firstDataRow = page
        .locator('tbody tr')
        .filter({ has: page.getByRole('button', { name: /^Edit user / }) })
        .first();
      await expect(firstDataRow).toBeVisible();
      await expect(
        firstDataRow.getByRole('button', { name: /^Edit user / }),
      ).toBeVisible();
      await expect(
        firstDataRow.getByRole('button', { name: /^Delete user / }),
      ).toBeVisible();

      await firstDataRow.getByRole('button', { name: /^Edit user / }).click();
      const editModal = page.locator('.add-user-modal-content');
      await expect(
        editModal.getByRole('heading', { name: 'Edit User' }),
      ).toBeVisible();
      await expect(
        editModal.locator('label:has-text("Role") select'),
      ).toBeVisible();
      await expect(
        editModal.locator('label:has-text("Role") option'),
      ).toHaveCount(ADD_USER_ROLE_LABELS_ADMIN.length);
      await editModal.getByRole('button', { name: 'Cancel' }).click();
      await expect(editModal).toBeHidden();
    });
  });

  test.describe('guest', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('guest');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);

      await expect(page.locator('a.nav-link[href="/settings"]')).toHaveCount(0);

      await page.goto('/settings');
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
    });
  });

  test.describe('sdet', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('sdet');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);

      const settingsNav = page.locator('a.nav-link[href="/settings"]');
      await expect(settingsNav).toBeVisible();
      await expect(settingsNav).not.toHaveClass('disabled');

      await settingsNav.click();
      await expect(page).toHaveURL(/\/settings/);

      await expect(page.getByRole('heading', { name: /^Users/ })).toBeVisible();

      await expect(page.getByText('Loading users...')).not.toBeVisible();

      await expect(page.getByRole('button', { name: 'Add User' })).toHaveCount(
        0,
      );
      await expect(
        page.getByRole('button', { name: /^Edit user / }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: /^Delete user / }),
      ).toHaveCount(0);
    });
  });

  test.describe('tech lead', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('tech_lead');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);

      const settingsNav = page.locator('a.nav-link[href="/settings"]');
      await expect(settingsNav).toBeVisible();
      await expect(settingsNav).not.toHaveClass('disabled');

      await settingsNav.click();
      await expect(page).toHaveURL(/\/settings/);

      await expect(page.getByRole('heading', { name: /^Users/ })).toBeVisible();

      await expect(page.getByText('Loading users...')).not.toBeVisible();

      await expect(page.getByRole('button', { name: 'Add User' })).toHaveCount(
        0,
      );
      await expect(
        page.getByRole('button', { name: /^Edit user / }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: /^Delete user / }),
      ).toHaveCount(0);
    });
  });

  test.describe('manager', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('manager');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);

      const settingsNav = page.locator('a.nav-link[href="/settings"]');
      await expect(settingsNav).toBeVisible();
      await expect(settingsNav).not.toHaveClass('disabled');

      await settingsNav.click();
      await expect(page).toHaveURL(/\/settings/);

      await expect(page.getByRole('heading', { name: /^Users/ })).toBeVisible();

      await expect(page.getByText('Loading users...')).not.toBeVisible();

      await expect(
        page.getByRole('button', { name: 'Add User' }),
      ).toBeVisible();

      await page.getByRole('button', { name: 'Add User' }).click();
      const addModal = page.locator('.add-user-modal-content');
      await expect(
        addModal.getByRole('heading', { name: 'Add User' }),
      ).toBeVisible();
      const addRoleSelect = addModal.locator('label:has-text("Role") select');
      await expect(addRoleSelect).toBeVisible();
      await expect(addRoleSelect.locator('option')).toHaveText([
        ...ADD_USER_ROLE_LABELS_MANAGER,
      ]);
      await addModal.getByRole('button', { name: 'Cancel' }).click();
      await expect(addModal).toBeHidden();

      const firstDataRow = page
        .locator('tbody tr')
        .filter({ has: page.getByRole('button', { name: /^Edit user / }) })
        .first();
      await expect(firstDataRow).toBeVisible();
      await expect(
        firstDataRow.getByRole('button', { name: /^Edit user / }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: /^Delete user / }),
      ).toHaveCount(0);

      await firstDataRow.getByRole('button', { name: /^Edit user / }).click();
      const editModal = page.locator('.add-user-modal-content');
      await expect(
        editModal.getByRole('heading', { name: 'Edit User' }),
      ).toBeVisible();
      await expect(
        editModal.locator('label:has-text("Role") select'),
      ).toBeVisible();
      await editModal.getByRole('button', { name: 'Cancel' }).click();
      await expect(editModal).toBeHidden();
    });
  });
});
