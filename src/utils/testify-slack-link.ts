/**
 * Public Testify base URL for links pasted into Slack (must be reachable by recipients).
 * Prefer TESTIFY_PUBLIC_URL; then FRONTEND_HOST (same as server CORS); then Entrata dev.
 */
export function getTestifyPublicOrigin(): string {
  const raw =
    process.env.TESTIFY_PUBLIC_URL?.trim() ||
    process.env.FRONTEND_HOST?.trim() ||
    'https://testify.develop.entrata.io';
  return raw.replace(/\/$/, '');
}

/**
 * Deep link to TAAP / UI 2.0 test details (`/ui/test`).
 */
/** Deep link to TAAP batch page (`/ui/batch`). */
export function testifyTaapBatchDeepLink(
  batchUid: string,
  typeOfRun?: string | null,
): string {
  const origin = getTestifyPublicOrigin();
  const u = new URL('/ui/batch', `${origin}/`);
  u.searchParams.set('batch_uid', batchUid);
  const tor = typeOfRun?.trim().toLowerCase();
  if (tor === 'eli+') {
    u.searchParams.set('type', 'eli+');
  }
  return u.toString();
}

export function testifyTaapTestDeepLink(
  batchUid: string,
  testUid: string,
  typeOfRun?: string | null,
): string {
  const origin = getTestifyPublicOrigin();
  const u = new URL('/ui/test', `${origin}/`);
  u.searchParams.set('batch_uid', batchUid);
  u.searchParams.set('test_uid', testUid);
  const tor = typeOfRun?.trim().toLowerCase();
  if (tor === 'eli+') {
    u.searchParams.set('type', 'eli+');
  }
  return u.toString();
}

/** Single Slack mrkdwn link — only “Open in Testify” is shown, and it is the hyperlink. */
export function slackMrkdwnOpenInTestifyLine(
  batchUid: string,
  testUid: string,
  typeOfRun?: string | null,
): string {
  const href = testifyTaapTestDeepLink(batchUid, testUid, typeOfRun);
  return `<${href}|Open in Testify>`;
}

/** Same link syntax for Slack `text` fallback (labeled link, no duplicate plain label). */
export function slackPlainOpenInTestifyLine(
  batchUid: string,
  testUid: string,
  typeOfRun?: string | null,
): string {
  const href = testifyTaapTestDeepLink(batchUid, testUid, typeOfRun);
  return `<${href}|Open in Testify>`;
}
