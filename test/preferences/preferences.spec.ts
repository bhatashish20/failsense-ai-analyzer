/**
 * E2E: preferences theme and display time zone (admin).
 * Mutates the shared admin user's preferences; keep this describe serial.
 *
 * Watch the browser: `npx playwright test test/preferences --headed`
 */
import { expect, type Page, test } from '@playwright/test';
import { loginAs } from '../helpers/auth';
import {
  assertIstMountainTooltipConsistent,
  ensureDisplayTimeZone,
  ensureThemeLight,
  expectResolvedThemeDark,
  expectTestRunsHubShowsKolkataZone,
  gotoPreferencesAndReady,
  KOLKATA_ZONE_TEXT,
  openApiFailingTestsFromTestRuns,
  openFirstApiTest,
  openFirstLegacyUiTest,
  openFirstUi20TestFromBatch,
  openLegacyUiFailingTestsFromTestRuns,
  openUi20BatchFromTestRuns,
  selectDisplayTimeZone,
  selectTheme,
} from '../helpers/preferenceE2e';
import { requireE2eRole } from '../helpers/requireE2eRole';

test.describe.configure({ mode: 'serial' });

test.describe('preferences (admin)', () => {
  test.beforeEach(async ({ page }) => {
    const creds = requireE2eRole('admin');
    await loginAs(page, creds.email, creds.password);
  });

  test('theme: ensure light, then dark across pages, then light', async ({
    page,
  }) => {
    await ensureThemeLight(page);
    await expectResolvedThemeDark(page, false);

    const patchDark = page.waitForResponse(
      (r) =>
        r.url().includes('/me/preferences') &&
        r.request().method() === 'POST' &&
        r.ok(),
    );
    await page.locator('#preferences-theme').selectOption('dark');
    await patchDark;
    await expectResolvedThemeDark(page, true);

    for (const path of ['/test-runs', '/scheduled-runs', '/preferences']) {
      await page.goto(path);
      await expectResolvedThemeDark(page, true);
    }

    await selectTheme(page, 'light');
    await expectResolvedThemeDark(page, false);

    for (const path of ['/test-runs', '/scheduled-runs', '/preferences']) {
      await page.goto(path);
      await expectResolvedThemeDark(page, false);
    }
  });

  test('time zone: Denver, then Kolkata across scheduled runs, test runs, UI 2.0, legacy UI, API', async ({
    page,
  }) => {
    await ensureDisplayTimeZone(page, 'America/Denver');
    await expect(page.locator('#preferences-tz')).toHaveValue('America/Denver');

    await selectDisplayTimeZone(page, 'Asia/Kolkata');
    await expect(page.locator('#preferences-tz')).toHaveValue('Asia/Kolkata');

    await assertScheduledRunsAndTooltip(page);
    await expectTestRunsHubShowsKolkataZone(page);

    await assertUi20BatchAndTest(page);
    await assertLegacyUiSurfaces(page);
    await assertApiSurfaces(page);

    await gotoPreferencesAndReady(page);
    await selectDisplayTimeZone(page, 'America/Denver');
    await expect(page.locator('#preferences-tz')).toHaveValue('America/Denver');
  });
});

async function assertScheduledRunsAndTooltip(page: Page) {
  await page.goto('/scheduled-runs');
  await expect(
    page.locator('.main-content').getByText(KOLKATA_ZONE_TEXT).first(),
  ).toBeVisible();

  const trigger = page.locator('.start-time-info-trigger').first();
  if ((await trigger.count()) === 0) {
    test.info().annotations.push({
      type: 'note',
      description:
        'No scheduled-run cron tooltip; IST/MST tooltip skipped (empty schedule data).',
    });
    return;
  }
  await trigger.hover();
  const tip = page.locator('[role="tooltip"]').first();
  await expect(tip).toBeVisible();
  const text = await tip.innerText();
  expect(text).toMatch(/IST:/);
  expect(text).toMatch(/MDT:|MST:/);
  assertIstMountainTooltipConsistent(text);
}

async function assertUi20BatchAndTest(page: Page) {
  await page.goto('/test-runs');
  await openUi20BatchFromTestRuns(page);
  await expect(
    page.locator('.test-summary .summary-value').getByText(KOLKATA_ZONE_TEXT),
  ).toBeVisible();

  const batchTrigger = page
    .locator('.test-summary .start-time-info-trigger')
    .first();
  if ((await batchTrigger.count()) > 0) {
    await batchTrigger.hover();
    const tip = page.locator('[role="tooltip"]').first();
    await expect(tip).toBeVisible();
    assertIstMountainTooltipConsistent(await tip.innerText());
  }

  await openFirstUi20TestFromBatch(page);
  await expect(page.locator('.test-details-meta-header')).toBeVisible();
}

async function assertLegacyUiSurfaces(page: Page) {
  await page.goto('/test-runs');
  await openLegacyUiFailingTestsFromTestRuns(page);
  await expect(
    page.locator('.main-content').getByText(KOLKATA_ZONE_TEXT).first(),
  ).toBeVisible();

  await openFirstLegacyUiTest(page);
  await expect(
    page.locator('.main-content').getByText(KOLKATA_ZONE_TEXT).first(),
  ).toBeVisible();
}

async function assertApiSurfaces(page: Page) {
  await page.goto('/test-runs');
  await openApiFailingTestsFromTestRuns(page);
  await expect(
    page.locator('.main-content').getByText(KOLKATA_ZONE_TEXT).first(),
  ).toBeVisible();

  await openFirstApiTest(page);
  await expect(
    page.locator('.main-content').getByText(KOLKATA_ZONE_TEXT).first(),
  ).toBeVisible();
}
