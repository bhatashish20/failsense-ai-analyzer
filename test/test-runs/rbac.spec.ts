import { expect, type Page, test } from '@playwright/test';
import {
  expectAssignmentPanelSections,
  expectGuestLegacyTestDetails,
  expectGuestReadOnlyAssignmentPanel,
  expectLegacyTestDetailsAssignmentPanel,
} from '../helpers/assignmentPanel';
import { loginAs } from '../helpers/auth';
import { requireE2eRole } from '../helpers/requireE2eRole';
import { waitForTestRunsHubLoaded } from '../helpers/testRunsHub';

async function runUi20FullPrivilegesFlow(
  page: Page,
  email: string,
  password: string,
) {
  await loginAs(page, email, password);
  await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
  await waitForTestRunsHubLoaded(page);

  const ui20Card = page
    .locator('a.most-recent-run-container')
    .filter({ has: page.getByRole('heading', { name: 'UI 2.0' }) });
  await expect(ui20Card).toBeVisible();
  await ui20Card.click();

  await page.waitForURL(/\/ui\/batch\?batch_uid=/);

  const bulkEditBtn = page.getByRole('button', { name: 'Bulk Edit' });
  const rerunModeBtn = page
    .locator('.select-mode-panel')
    .getByRole('button', { name: 'Rerun' });

  await expect(bulkEditBtn).toBeVisible();
  await expect(rerunModeBtn).toBeVisible();

  await bulkEditBtn.click();

  await expect(page.getByText('Assign To', { exact: true })).toBeVisible();
  await expect(page.locator('#notes')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Apply Bulk Changes' }),
  ).toBeVisible();
  await expect(
    page.locator('.test-row input.native-checkbox').first(),
  ).toBeVisible();

  await rerunModeBtn.click();

  await expect(
    page.getByRole('button', { name: 'Apply Bulk Changes' }),
  ).not.toBeVisible();
  await expect(page.getByText('Assign To', { exact: true })).not.toBeVisible();
  await expect(
    page.getByRole('button', { name: 'RERUN', exact: true }),
  ).toBeVisible();

  await page.locator('.test-row .test-card').first().click();
  await page.waitForURL(/\/ui\/test\?batch_uid=/);

  await expect(
    page.getByText('Loading TAAP test details...'),
  ).not.toBeVisible();

  await expect(
    page.locator('.test-details-layout').getByRole('button', { name: 'Rerun' }),
  ).toBeVisible();

  await expectAssignmentPanelSections(
    page.locator('.test-details-layout .failure-actions').first(),
  );

  await expect(
    page.getByRole('link', { name: 'Open in Momentic' }),
  ).toBeVisible();
}

test.describe('test runs', () => {
  test.describe('admin', () => {
    test('UI 2.0', async ({ page }) => {
      const creds = requireE2eRole('admin');
      await runUi20FullPrivilegesFlow(page, creds.email, creds.password);
    });

    test('legacy UI', async ({ page }) => {
      const creds = requireE2eRole('admin');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const uiLegacyCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'UI', exact: true }),
      });
      await expect(uiLegacyCard).toBeVisible();
      await uiLegacyCard.click();
      await page.waitForURL(/\/ui-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bulk Edit' }),
      ).toBeVisible();

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/ui-test-details\?/);
      await expectLegacyTestDetailsAssignmentPanel(page, 'ui');
    });

    test('API', async ({ page }) => {
      const creds = requireE2eRole('admin');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const apiCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'API', exact: true }),
      });
      await expect(
        apiCard,
        'Most Recent API card is omitted when there is no API batch run; seed or import at least one API run for E2E.',
      ).toBeVisible();
      await apiCard.click();
      await page.waitForURL(/\/api-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bulk Edit' }),
      ).toBeVisible();

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/api-test-details\?/);
      await expectLegacyTestDetailsAssignmentPanel(page, 'api');
    });
  });

  test.describe('guest', () => {
    test('UI 2.0', async ({ page }) => {
      const creds = requireE2eRole('guest');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const ui20Card = page
        .locator('a.most-recent-run-container')
        .filter({ has: page.getByRole('heading', { name: 'UI 2.0' }) });
      await expect(ui20Card).toBeVisible();
      await ui20Card.click();
      await page.waitForURL(/\/ui\/batch\?batch_uid=/);

      await expect(page.getByRole('button', { name: 'Bulk Edit' })).toHaveCount(
        0,
      );
      await expect(
        page
          .locator('.select-mode-panel')
          .getByRole('button', { name: 'Rerun', exact: true }),
      ).toHaveCount(0);

      await page.locator('.test-row .test-card').first().click();
      await page.waitForURL(/\/ui\/test\?batch_uid=/);

      await expect(
        page.getByText('Loading TAAP test details...'),
      ).not.toBeVisible();

      await expect(
        page
          .locator('.test-details-layout')
          .getByRole('button', { name: 'Rerun' }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('link', { name: 'Open in Momentic' }),
      ).toHaveCount(0);

      await expectGuestReadOnlyAssignmentPanel(
        page.locator('.test-details-layout .failure-actions').first(),
      );
    });

    test('legacy UI', async ({ page }) => {
      const creds = requireE2eRole('guest');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const uiLegacyCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'UI', exact: true }),
      });
      await expect(uiLegacyCard).toBeVisible();
      await uiLegacyCard.click();
      await page.waitForURL(/\/ui-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(page.getByRole('button', { name: 'Bulk Edit' })).toHaveCount(
        0,
      );

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/ui-test-details\?/);
      await expectGuestLegacyTestDetails(page, 'ui');
    });

    test('API', async ({ page }) => {
      const creds = requireE2eRole('guest');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const apiCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'API', exact: true }),
      });
      await expect(
        apiCard,
        'Most Recent API card is omitted when there is no API batch run; seed or import at least one API run for E2E.',
      ).toBeVisible();
      await apiCard.click();
      await page.waitForURL(/\/api-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(page.getByRole('button', { name: 'Bulk Edit' })).toHaveCount(
        0,
      );

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/api-test-details\?/);
      await expectGuestLegacyTestDetails(page, 'api');
    });
  });

  test.describe('sdet', () => {
    test('UI 2.0', async ({ page }) => {
      const creds = requireE2eRole('sdet');
      await runUi20FullPrivilegesFlow(page, creds.email, creds.password);
    });

    test('legacy UI', async ({ page }) => {
      const creds = requireE2eRole('sdet');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const uiLegacyCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'UI', exact: true }),
      });
      await expect(uiLegacyCard).toBeVisible();
      await uiLegacyCard.click();
      await page.waitForURL(/\/ui-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bulk Edit' }),
      ).toBeVisible();

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/ui-test-details\?/);
      await expectLegacyTestDetailsAssignmentPanel(page, 'ui');
    });

    test('API', async ({ page }) => {
      const creds = requireE2eRole('sdet');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const apiCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'API', exact: true }),
      });
      await expect(
        apiCard,
        'Most Recent API card is omitted when there is no API batch run; seed or import at least one API run for E2E.',
      ).toBeVisible();
      await apiCard.click();
      await page.waitForURL(/\/api-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bulk Edit' }),
      ).toBeVisible();

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/api-test-details\?/);
      await expectLegacyTestDetailsAssignmentPanel(page, 'api');
    });
  });

  test.describe('tech lead', () => {
    test('UI 2.0', async ({ page }) => {
      const creds = requireE2eRole('tech_lead');
      await runUi20FullPrivilegesFlow(page, creds.email, creds.password);
    });

    test('legacy UI', async ({ page }) => {
      const creds = requireE2eRole('tech_lead');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const uiLegacyCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'UI', exact: true }),
      });
      await expect(uiLegacyCard).toBeVisible();
      await uiLegacyCard.click();
      await page.waitForURL(/\/ui-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bulk Edit' }),
      ).toBeVisible();

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/ui-test-details\?/);
      await expectLegacyTestDetailsAssignmentPanel(page, 'ui');
    });

    test('API', async ({ page }) => {
      const creds = requireE2eRole('tech_lead');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const apiCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'API', exact: true }),
      });
      await expect(
        apiCard,
        'Most Recent API card is omitted when there is no API batch run; seed or import at least one API run for E2E.',
      ).toBeVisible();
      await apiCard.click();
      await page.waitForURL(/\/api-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bulk Edit' }),
      ).toBeVisible();

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/api-test-details\?/);
      await expectLegacyTestDetailsAssignmentPanel(page, 'api');
    });
  });

  test.describe('manager', () => {
    test('UI 2.0', async ({ page }) => {
      const creds = requireE2eRole('manager');
      await runUi20FullPrivilegesFlow(page, creds.email, creds.password);
    });

    test('legacy UI', async ({ page }) => {
      const creds = requireE2eRole('manager');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const uiLegacyCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'UI', exact: true }),
      });
      await expect(uiLegacyCard).toBeVisible();
      await uiLegacyCard.click();
      await page.waitForURL(/\/ui-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bulk Edit' }),
      ).toBeVisible();

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/ui-test-details\?/);
      await expectLegacyTestDetailsAssignmentPanel(page, 'ui');
    });

    test('API', async ({ page }) => {
      const creds = requireE2eRole('manager');
      await loginAs(page, creds.email, creds.password);
      await expect(page).toHaveURL(/\/test-runs(\/|$|\?)/);
      await waitForTestRunsHubLoaded(page);

      const apiCard = page.locator('a.most-recent-run-container').filter({
        has: page.getByRole('heading', { name: 'API', exact: true }),
      });
      await expect(
        apiCard,
        'Most Recent API card is omitted when there is no API batch run; seed or import at least one API run for E2E.',
      ).toBeVisible();
      await apiCard.click();
      await page.waitForURL(/\/api-failing-tests\?batchTime=/);

      await expect(page.getByText('Loading test results...')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bulk Edit' }),
      ).toBeVisible();

      await page.locator('a.test-card').first().click();
      await page.waitForURL(/\/api-test-details\?/);
      await expectLegacyTestDetailsAssignmentPanel(page, 'api');
    });
  });
});
