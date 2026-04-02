import { expect, type Page } from '@playwright/test';

/**
 * Waits until the test-runs hub finishes its initial fetch (loading banner gone) and
 * the Most Recent Runs block is present. Call after navigation to `/test-runs`.
 */
export async function waitForTestRunsHubLoaded(page: Page) {
  await expect(page.getByText('Loading test runs...')).not.toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Most Recent Runs' }),
  ).toBeVisible();
}
