/**
 * Shared Slack formatting + delivery for UI [2.0] (entrata) batch digests.
 */
import { postSlackIncomingWebhookJson } from '../../utils/http-tool.js';
import { LogCategory, logError } from '../../utils/log-util.js';
import {
  countTaapUiBatchUnreviewedFailedTests,
  getTaapUiBatchUnreviewedFailedTestDetails,
  getTestBatch,
  type TaapUiUnreviewedFailedTestDetail,
} from '../db/queries/ui-test-batches.js';

export type { TaapUiUnreviewedFailedTestDetail };

export const TAAP_UI_20_TYPE_OF_RUN = 'entrata';

export function slackTruncate(s: string, max: number): string {
  const t = s.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export function slackMrkdwnSafe(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function slackCodeInline(s: string): string {
  return slackMrkdwnSafe(s).replace(/`/g, "'");
}

/** Same webhook routing as per-test FailSense / kickoff. */
export async function postUi20SlackBlockMessage(
  headerPlain: string,
  mrkdwnBody: string,
  dedicatedFallbackText: string,
  additionalMrkdwnSections?: string[],
): Promise<boolean> {
  const dedicated = process.env.FAILSENSE_SLACK_WEBHOOK_URL?.trim();
  const useTestChannel =
    process.env.FAILSENSE_SLACK_USE_TEST_CHANNEL === 'true';
  const blocks: Record<string, unknown>[] = [
    {
      type: 'header',
      text: {
        type: 'plain_text',
        text: headerPlain,
        emoji: true,
      },
    },
    {
      type: 'section',
      text: { type: 'mrkdwn', text: mrkdwnBody },
    },
  ];
  for (const extra of additionalMrkdwnSections ?? []) {
    const t = extra.trim();
    if (t.length > 0) {
      blocks.push({
        type: 'section',
        text: { type: 'mrkdwn', text: slackTruncate(t, 2990) },
      });
    }
  }

  if (dedicated) {
    await postSlackIncomingWebhookJson(dedicated, {
      text: slackTruncate(dedicatedFallbackText, 300),
      blocks,
    });
    return true;
  }

  const url = useTestChannel
    ? process.env.TEST_RESULTS_CHANNEL_WEBHOOK_URL?.trim()
    : process.env.DEBUG_CHANNEL_WEBHOOK_URL?.trim();
  if (!url) {
    logError(
      LogCategory.APP,
      'UI 2.0 Slack skipped: set FAILSENSE_SLACK_WEBHOOK_URL or DEBUG/TEST_RESULTS channel URL',
    );
    return false;
  }

  await postSlackIncomingWebhookJson(url, {
    text: `[sdet-analytics] ${mrkdwnBody}`,
    blocks,
  });
  return true;
}

/**
 * Formats batch stats for Slack to match Testify Summary:
 * - "Passed / total" uses `test_count` (same as UI **Total**), not `tests_ran`.
 * - Pass rate uses `finished_passed / tests_ran` (same as UI **Pass rate**).
 */
function formatUi20BatchStatsLineForSlack(
  batch: NonNullable<Awaited<ReturnType<typeof getTestBatch>>>,
): string {
  const planned = batch.test_count ?? 0;
  const ran = batch.tests_ran ?? 0;
  const passed = batch.finished_passed ?? 0;
  const failed = batch.finished_failed ?? 0;
  const passRate =
    ran > 0 ? Math.min(Math.round((10000 * passed) / ran) / 100, 100) : 0;
  let line = `*Batch results:* ${passed}/${planned} passed, ${failed} failed · *Pass rate:* ${passRate}%`;
  if (planned !== ran && planned > 0 && ran > 0) {
    line += `\n_Pass rate uses ${ran} finished test(s); plan total is ${planned}._`;
  }
  return line;
}

/**
 * Batch pass/fail/pass-rate using the same `getTestBatch` logic as the Testify UI
 * (latest finished attempt per test — reruns do not inflate counts).
 */
export async function fetchUi20BatchStatsLines(
  batchUid: string,
): Promise<{ statsLine: string }> {
  let statsLine = '*Batch results:* (stats unavailable)';
  try {
    const batch = await getTestBatch(batchUid);
    if (!batch) return { statsLine };
    statsLine = formatUi20BatchStatsLineForSlack(batch);
  } catch {
    /* keep fallback */
  }
  return { statsLine };
}

/** Rows per monospace table chunk (Slack section ~3000 chars). */
const SLACK_UNREVIEWED_TABLE_ROWS_PER_SECTION = 12;
/** Cap rows sent in Slack; remainder summarized. */
const SLACK_UNREVIEWED_TABLE_MAX_ROWS = 48;

function slackTableCellPlain(
  s: string | null | undefined,
  maxLen: number,
): string {
  const raw = String(s ?? '—')
    .replace(/`/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  const t = raw.length === 0 ? '—' : raw;
  if (t.length <= maxLen) return t;
  return `${t.slice(0, Math.max(1, maxLen - 1))}…`;
}

function buildUnreviewedFailedTestsMonospaceTable(
  rows: TaapUiUnreviewedFailedTestDetail[],
): string {
  const w = {
    suite: 14,
    sub: 12,
    test: 28,
    assignee: 12,
    root: 12,
    mgr: 12,
  } as const;
  const sep = ' | ';
  const hdr = [
    'Suite'.padEnd(w.suite),
    'Sub-suite'.padEnd(w.sub),
    'Test'.padEnd(w.test),
    'Assignee'.padEnd(w.assignee),
    'Root cause'.padEnd(w.root),
    'Manager'.padEnd(w.mgr),
  ].join(sep);
  const rule = '-'.repeat(Math.min(120, hdr.length));
  const lines = [hdr, rule];
  for (const r of rows) {
    lines.push(
      [
        slackTableCellPlain(r.suite, w.suite).padEnd(w.suite),
        slackTableCellPlain(r.sub_suite, w.sub).padEnd(w.sub),
        slackTableCellPlain(r.test_name, w.test).padEnd(w.test),
        slackTableCellPlain(r.assignee, w.assignee).padEnd(w.assignee),
        slackTableCellPlain(r.root_cause, w.root).padEnd(w.root),
        slackTableCellPlain(r.manager_name, w.mgr).padEnd(w.mgr),
      ].join(sep),
    );
  }
  return lines.join('\n');
}

/**
 * Mrkdwn sections (code-block tables) for unreviewed failures. Empty when there are none.
 */
export function formatUnreviewedFailedTestsTableSectionsForSlack(
  details: TaapUiUnreviewedFailedTestDetail[],
): string[] {
  if (details.length === 0) return [];
  const total = details.length;
  const capped = details.slice(0, SLACK_UNREVIEWED_TABLE_MAX_ROWS);
  const omitted = total - capped.length;
  const sections: string[] = [];
  const numChunks = Math.ceil(
    capped.length / SLACK_UNREVIEWED_TABLE_ROWS_PER_SECTION,
  );
  for (let i = 0; i < numChunks; i++) {
    const start = i * SLACK_UNREVIEWED_TABLE_ROWS_PER_SECTION;
    const chunk = capped.slice(
      start,
      start + SLACK_UNREVIEWED_TABLE_ROWS_PER_SECTION,
    );
    const part = numChunks > 1 ? ` _(part ${i + 1}/${numChunks})_` : '';
    const table = buildUnreviewedFailedTestsMonospaceTable(chunk);
    sections.push(
      `*Unreviewed failed tests (${total})*${part}\n\`\`\`\n${table}\n\`\`\``,
    );
  }
  if (omitted > 0) {
    sections.push(
      `_${omitted} more unreviewed row(s) — open the batch in Testify for the full list._`,
    );
  }
  return sections;
}

/**
 * One DB round-trip for digest: batch stats + unreviewed-failed rows (suite, sub-suite, assignee, root cause, manager).
 */
export async function fetchUi20BatchDigestForSlack(batchUid: string): Promise<{
  statsLine: string;
  unreviewedDetails: TaapUiUnreviewedFailedTestDetail[];
}> {
  const [batch, unreviewedDetails] = await Promise.all([
    getTestBatch(batchUid),
    getTaapUiBatchUnreviewedFailedTestDetails(batchUid),
  ]);
  let statsLine = '*Batch results:* (stats unavailable)';
  if (batch) {
    statsLine = formatUi20BatchStatsLineForSlack(batch);
  }
  return { statsLine, unreviewedDetails };
}

/**
 * Count equals detail-query length (avoids mismatch with `finished_failed − reviewed_count`).
 */
export async function countUi20BatchUnreviewedFailures(
  batchUid: string,
): Promise<number> {
  return countTaapUiBatchUnreviewedFailedTests(batchUid);
}
