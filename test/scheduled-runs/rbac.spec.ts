import { expect, type Page, test } from '@playwright/test';
import { loginAs } from '../helpers/auth';
import { requireE2eRole } from '../helpers/requireE2eRole';

async function expectTechLeadOrManagerScheduledRuns(page: Page) {
  await page.goto('/scheduled-runs');
  await expect(page).toHaveURL(/\/scheduled-runs/);

  await expect(page.getByText('Loading scheduled runs...')).toHaveCount(0);

  await expect(page.getByRole('button', { name: 'Pause All' })).toBeVisible();

  await expect(page.locator('.sr-radio').first()).toBeVisible();

  const sectionTitles = ['UI 2.0', 'UI', 'API'] as const;
  for (const title of sectionTitles) {
    const section = page.locator('.sr-section').filter({
      has: page.getByRole('heading', { name: title, exact: true }),
    });
    await expect(section.getByRole('button', { name: 'Add Run' })).toHaveCount(
      0,
    );
    await expect(section.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(section.getByRole('button', { name: 'Delete' })).toHaveCount(
      0,
    );
    await expect(
      section.getByRole('button', { name: 'Run', exact: true }),
    ).toBeVisible();
  }
}

test.describe('scheduled runs', () => {
  test.describe('admin', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('admin');
      await loginAs(page, creds.email, creds.password);
      await page.goto('/scheduled-runs');
      await expect(page).toHaveURL(/\/scheduled-runs/);

      await expect(page.getByText('Loading scheduled runs...')).toHaveCount(0);

      await expect(
        page.getByRole('button', { name: 'Pause All' }),
      ).toBeVisible();

      const sectionTitles = ['UI 2.0', 'UI', 'API'] as const;
      for (const title of sectionTitles) {
        const section = page.locator('.sr-section').filter({
          has: page.getByRole('heading', { name: title, exact: true }),
        });
        await expect(
          section.getByRole('button', { name: 'Add Run' }),
        ).toBeVisible();
        await expect(
          section.getByRole('button', { name: 'Edit' }),
        ).toBeVisible();
        await expect(
          section.getByRole('button', { name: 'Delete' }),
        ).toBeVisible();
        await expect(
          section.getByRole('button', { name: 'Run', exact: true }),
        ).toBeVisible();
      }

      await expect(page.locator('.sr-radio').first()).toBeVisible();
    });
  });

  test.describe('guest', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('guest');
      await loginAs(page, creds.email, creds.password);
      await page.goto('/scheduled-runs');
      await expect(page).toHaveURL(/\/scheduled-runs/);

      await expect(page.getByText('Loading scheduled runs...')).toHaveCount(0);

      await expect(page.getByRole('button', { name: 'Pause All' })).toHaveCount(
        0,
      );
      await expect(page.locator('.sr-radio')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Add Run' })).toHaveCount(
        0,
      );
      await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Run', exact: true }),
      ).toHaveCount(0);
    });
  });

  test.describe('sdet', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('sdet');
      await loginAs(page, creds.email, creds.password);
      await page.goto('/scheduled-runs');
      await expect(page).toHaveURL(/\/scheduled-runs/);

      await expect(page.getByText('Loading scheduled runs...')).toHaveCount(0);

      await expect(page.getByRole('button', { name: 'Pause All' })).toHaveCount(
        0,
      );
      await expect(page.locator('.sr-radio')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Add Run' })).toHaveCount(
        0,
      );
      await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Run', exact: true }),
      ).toHaveCount(0);
    });
  });

  test.describe('tech lead', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('tech_lead');
      await loginAs(page, creds.email, creds.password);
      await expectTechLeadOrManagerScheduledRuns(page);
    });
  });

  test.describe('manager', () => {
    test('RBAC', async ({ page }) => {
      const creds = requireE2eRole('manager');
      await loginAs(page, creds.email, creds.password);
      await expectTechLeadOrManagerScheduledRuns(page);
    });
  });
});
