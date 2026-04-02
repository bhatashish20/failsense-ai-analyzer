/**
 * Format suite-manager "CC" lines for Slack (incoming webhooks).
 * With a Slack member ID, uses <@U…> so the manager gets notified.
 * Otherwise falls back to the manager display name (plain or mrkdwn).
 */

const SLACK_MEMBER_ID_RE = /^[UW][A-Z0-9]{6,}$/i;

function escapeSlackMrkdwn(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function normalizedManagerName(
  managerName: string | null | undefined,
): string | null {
  const t = typeof managerName === 'string' ? managerName.trim() : '';
  if (!t || t === '—') return null;
  return t;
}

/**
 * Plain-text / legacy webhook `text` field (supports <@USER_ID> mentions).
 */
export function slackManagerCcPlainLine(
  managerName: string | null | undefined,
  slackMemberId: string | null | undefined,
): string {
  const id = typeof slackMemberId === 'string' ? slackMemberId.trim() : '';
  const name = normalizedManagerName(managerName);
  if (id && SLACK_MEMBER_ID_RE.test(id)) {
    return `CC (suite manager): <@${id}>`;
  }
  if (name) {
    return `CC (suite manager): ${name}`;
  }
  return '';
}

/**
 * Block Kit mrkdwn (mention must not be HTML-escaped inside brackets).
 */
export function slackManagerCcMrkdwnLine(
  managerName: string | null | undefined,
  slackMemberId: string | null | undefined,
): string {
  const id = typeof slackMemberId === 'string' ? slackMemberId.trim() : '';
  const name = normalizedManagerName(managerName);
  if (id && SLACK_MEMBER_ID_RE.test(id)) {
    return `CC (suite manager): <@${id}>`;
  }
  if (name) {
    return `CC (suite manager): *${escapeSlackMrkdwn(name)}*`;
  }
  return '';
}
