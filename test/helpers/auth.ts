import type { Page } from '@playwright/test';

/**
 * Logs in via the home login form. Expects default post-login redirect to /test-runs.
 */
export async function loginAs(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  await page.goto('/');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input.login-password-input').fill(password);
  await page.getByRole('button', { name: 'Log In' }).click();
  await page.waitForURL(/\/test-runs(\/|$|\?)/);
}
