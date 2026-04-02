import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Asserts {@link AssignmentPanel} (`components/shared/AssignmentPanel.jsx`):
 * - DEV / SDET: empty → primary button text `+ Add`; with ticket → `title="Edit"` (✎) + `title="Remove"` (✕)
 * - Notes: empty → `+ Add`; with text → `title="Edit"` + `title="Clear"` (✕)
 * Legacy UI / API test-details pages mirror this markup; UI 2.0 embeds the same panel under `.failure-actions`.
 */
export async function expectAssignmentPanelSections(actions: Locator) {
  await expect(actions).toBeVisible();

  const assignBlock = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'Assign failure to' });
  const rootBlock = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'Root Cause' });

  await expect(assignBlock.locator('.dropdown').first()).toHaveCSS(
    'opacity',
    '1',
  );
  await expect(rootBlock.locator('.dropdown').first()).toHaveCSS(
    'opacity',
    '1',
  );

  const devSection = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'DEV Jira Ticket' });
  const sdetSection = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'SDET Jira Ticket' });
  const notesSection = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'Notes' });

  const devAdd = devSection.getByRole('button', { name: '+ Add', exact: true });
  const devEdit = devSection.getByTitle('Edit');
  await expect(devAdd.or(devEdit)).toBeVisible();
  if (await devEdit.isVisible()) {
    await expect(devSection.getByTitle('Remove')).toBeVisible();
  }

  const sdetAdd = sdetSection.getByRole('button', {
    name: '+ Add',
    exact: true,
  });
  const sdetEdit = sdetSection.getByTitle('Edit');
  await expect(sdetAdd.or(sdetEdit)).toBeVisible();
  if (await sdetEdit.isVisible()) {
    await expect(sdetSection.getByTitle('Remove')).toBeVisible();
  }

  const notesAdd = notesSection.getByRole('button', {
    name: '+ Add',
    exact: true,
  });
  const notesEdit = notesSection.getByTitle('Edit');
  await expect(notesAdd.or(notesEdit)).toBeVisible();
  if (await notesEdit.isVisible()) {
    await expect(notesSection.getByTitle('Clear')).toBeVisible();
  }

  const reviewed = actions.getByRole('checkbox', { name: 'Mark As Reviewed' });
  await expect(reviewed).toBeVisible();
  await expect(reviewed).toBeEnabled();
}

export async function expectLegacyTestDetailsAssignmentPanel(
  page: Page,
  kind: 'ui' | 'api',
) {
  const loadingText =
    kind === 'ui'
      ? 'Loading UI test details...'
      : 'Loading API test details...';
  await expect(page.getByText(loadingText)).not.toBeVisible();
  await expectAssignmentPanelSections(page.locator('.failure-actions').first());
}

/** Guest (read-only): dropdowns at 0.6 opacity; no Jira/Notes actions or Reviewed checkbox. */
export async function expectGuestReadOnlyAssignmentPanel(actions: Locator) {
  await expect(actions).toBeVisible();

  const assignBlock = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'Assign failure to' });
  const rootBlock = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'Root Cause' });

  await expect(assignBlock.locator('.dropdown').first()).toHaveCSS(
    'opacity',
    '0.6',
  );
  await expect(rootBlock.locator('.dropdown').first()).toHaveCSS(
    'opacity',
    '0.6',
  );

  const devSection = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'DEV Jira Ticket' });
  const sdetSection = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'SDET Jira Ticket' });
  const notesSection = actions
    .locator('.sidebar-section')
    .filter({ hasText: 'Notes' });

  await expect(devSection.locator('button')).toHaveCount(0);
  await expect(sdetSection.locator('button')).toHaveCount(0);
  await expect(notesSection.locator('button')).toHaveCount(0);

  await expect(
    actions.getByRole('checkbox', { name: 'Mark As Reviewed' }),
  ).toHaveCount(0);
}

export async function expectGuestLegacyTestDetails(
  page: Page,
  kind: 'ui' | 'api',
) {
  const loadingText =
    kind === 'ui'
      ? 'Loading UI test details...'
      : 'Loading API test details...';
  await expect(page.getByText(loadingText)).not.toBeVisible();
  await expectGuestReadOnlyAssignmentPanel(
    page.locator('.failure-actions').first(),
  );
}
