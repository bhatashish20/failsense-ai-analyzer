import { expect, type Page } from '@playwright/test';
import { DateTime } from 'luxon';

import { waitForTestRunsHubLoaded } from './testRunsHub';

/**
 * Luxon `offsetNameShort` for Asia/Kolkata may be `IST` or `GMT+5:30` (locale/ICU).
 * Avoid `\b(IST|GMT\+5:30)\b`: Playwright `getByText(regex)` matches per element; that
 * pattern yields zero nodes even when `innerText` matches (verified via MCP).
 */
export const KOLKATA_ZONE_TEXT = /(GMT\+5:30|\bIST\b)/;

export async function gotoPreferencesAndReady(page: Page) {
  await page.goto('/preferences');
  await expect(page.getByText('Loading preferences…')).not.toBeVisible();
  await expect(page.locator('#preferences-theme')).toBeVisible();
}

export async function waitForPreferencePatch(page: Page) {
  await page.waitForResponse(
    (r) =>
      r.url().includes('/me/preferences') &&
      r.request().method() === 'POST' &&
      r.ok(),
  );
}

export async function selectTheme(page: Page, value: 'light' | 'dark') {
  const patch = page.waitForResponse(
    (r) =>
      r.url().includes('/me/preferences') &&
      r.request().method() === 'POST' &&
      r.ok(),
  );
  await page.locator('#preferences-theme').selectOption(value);
  await patch;
}

export async function ensureThemeLight(page: Page) {
  await gotoPreferencesAndReady(page);
  const v = await page.locator('#preferences-theme').inputValue();
  if (v !== 'light') {
    await selectTheme(page, 'light');
  }
  await expect(page.locator('#preferences-theme')).toHaveValue('light');
}

export async function expectResolvedThemeDark(page: Page, dark: boolean) {
  await expect
    .poll(async () =>
      page
        .locator('html')
        .evaluate((el) => el.classList.contains('theme-dark')),
    )
    .toBe(dark);
}

export async function selectDisplayTimeZone(page: Page, zoneId: string) {
  const patch = page.waitForResponse(
    (r) =>
      r.url().includes('/me/preferences') &&
      r.request().method() === 'POST' &&
      r.ok(),
  );
  await page.locator('#preferences-tz').selectOption(zoneId);
  await patch;
}

export async function ensureDisplayTimeZone(page: Page, zoneId: string) {
  await gotoPreferencesAndReady(page);
  const v = await page.locator('#preferences-tz').inputValue();
  if (v !== zoneId) {
    await selectDisplayTimeZone(page, zoneId);
  }
  await expect(page.locator('#preferences-tz')).toHaveValue(zoneId);
}

/** Parses StartTimeInfoTooltip lines and asserts IST and MST/MDT refer to the same instant. */
export function assertIstMountainTooltipConsistent(tooltipPlainText: string) {
  const lines = tooltipPlainText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const istLine = lines.find((l) => l.startsWith('IST:'));
  const mountainLine = lines.find((l) => /^(MDT|MST):/.test(l));
  if (!istLine || !mountainLine) {
    throw new Error(
      `Expected IST and MST/MDT lines in tooltip, got: ${tooltipPlainText}`,
    );
  }
  const istMatch = istLine.match(
    /^IST:\s*(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2}:\d{2})/,
  );
  const mtnMatch = mountainLine.match(
    /^(MDT|MST):\s*(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2}:\d{2})/,
  );
  if (!istMatch || !mtnMatch) {
    throw new Error(
      `Could not parse tooltip lines: ${istLine} | ${mountainLine}`,
    );
  }
  const dtIst = DateTime.fromFormat(
    `${istMatch[1]} ${istMatch[2]}`,
    'MM/dd/yyyy HH:mm:ss',
    { zone: 'Asia/Kolkata' },
  );
  const dtMtn = DateTime.fromFormat(
    `${mtnMatch[2]} ${mtnMatch[3]}`,
    'MM/dd/yyyy HH:mm:ss',
    { zone: 'America/Denver' },
  );
  if (!dtIst.isValid || !dtMtn.isValid) {
    throw new Error('Invalid DateTime from tooltip');
  }
  expect(dtIst.toMillis()).toBe(dtMtn.toMillis());
}

export async function openUi20BatchFromTestRuns(page: Page) {
  await waitForTestRunsHubLoaded(page);
  const ui20Card = page
    .locator('a.most-recent-run-container')
    .filter({ has: page.getByRole('heading', { name: 'UI 2.0' }) });
  await expect(ui20Card).toBeVisible();
  await ui20Card.click();
  await page.waitForURL(/\/ui\/batch\?batch_uid=/);
  await expect(page.getByText('Loading test results...')).not.toBeVisible();
}

export async function openFirstUi20TestFromBatch(page: Page) {
  await page.locator('.test-row .test-card').first().click();
  await page.waitForURL(/\/ui\/test\?batch_uid=/);
  await expect(
    page.getByText('Loading TAAP test details...'),
  ).not.toBeVisible();
}

export async function openLegacyUiFailingTestsFromTestRuns(page: Page) {
  await waitForTestRunsHubLoaded(page);
  const card = page.locator('a.most-recent-run-container').filter({
    has: page.getByRole('heading', { name: 'UI', exact: true }),
  });
  await expect(card).toBeVisible();
  await card.click();
  await page.waitForURL(/\/ui-failing-tests\?batchTime=/);
  await expect(page.getByText('Loading test results...')).not.toBeVisible();
}

export async function openFirstLegacyUiTest(page: Page) {
  await page.locator('a.test-card').first().click();
  await page.waitForURL(/\/ui-test-details\?/);
  await expect(page.getByText('Loading test results...')).not.toBeVisible();
}

export async function openApiFailingTestsFromTestRuns(page: Page) {
  await waitForTestRunsHubLoaded(page);
  const card = page.locator('a.most-recent-run-container').filter({
    has: page.getByRole('heading', { name: 'API', exact: true }),
  });
  await expect(card).toBeVisible();
  await card.click();
  await page.waitForURL(/\/api-failing-tests\?batchTime=/);
  await expect(page.getByText('Loading test results...')).not.toBeVisible();
}

export async function openFirstApiTest(page: Page) {
  await page.locator('a.test-card').first().click();
  await page.waitForURL(/\/api-test-details\?/);
  await expect(page.getByText('Loading test results...')).not.toBeVisible();
}

/** Test Runs hub: wait for cards to render, then assert Kolkata zone label in main content. */
export async function expectTestRunsHubShowsKolkataZone(page: Page) {
  await page.goto('/test-runs');
  await waitForTestRunsHubLoaded(page);
  await expect(
    page.locator('.main-content').getByText(KOLKATA_ZONE_TEXT).first(),
  ).toBeVisible();
}
