/**
 * In-memory registry: post UI [2.0] batch digest to Slack on an interval (24/7 until stopped).
 * Survives individual HTTP requests; clears on process restart.
 */
import { eq } from 'drizzle-orm';
import { LogCategory, logError, logInfo } from '../../utils/log-util.js';
import { testifyTaapBatchDeepLink } from '../../utils/testify-slack-link.js';
import { db } from '../db/index.js';
import { uiTestsSchemaTestBatches } from '../db/schema.js';
import {
  fetchUi20BatchDigestForSlack,
  formatUnreviewedFailedTestsTableSectionsForSlack,
  postUi20SlackBlockMessage,
  slackCodeInline,
  slackTruncate,
  TAAP_UI_20_TYPE_OF_RUN,
} from './ui20-batch-slack-shared.js';

const watched = new Map<string, true>();

const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;

function resolveWatchIntervalMs(): number {
  const raw = process.env.FAILSENSE_UI20_BATCH_SLACK_WATCH_MS?.trim();
  if (raw) {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 60_000) return Math.floor(n);
  }
  return DEFAULT_INTERVAL_MS;
}

function maxWatches(): number {
  const raw = process.env.FAILSENSE_UI20_BATCH_SLACK_WATCH_MAX?.trim();
  if (raw) {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 1) return Math.min(100, Math.floor(n));
  }
  return 20;
}

export function isUi20BatchSlackWatchFeatureEnabled(): boolean {
  return process.env.FAILSENSE_UI20_BATCH_SLACK_WATCH_ENABLED === 'true';
}

export function listUi20BatchSlackWatchBatchUids(): string[] {
  return [...watched.keys()];
}

async function loadUi20BatchMeta(batchUid: string): Promise<{
  environment: string | null;
  branch: string | null;
  typeOfRun: string | null;
} | null> {
  const rows = await db
    .select({
      environment: uiTestsSchemaTestBatches.environment,
      branch: uiTestsSchemaTestBatches.branch,
      typeOfRun: uiTestsSchemaTestBatches.typeOfRun,
    })
    .from(uiTestsSchemaTestBatches)
    .where(eq(uiTestsSchemaTestBatches.uid, batchUid))
    .limit(1);
  const b = rows[0];
  if (!b || b.typeOfRun !== TAAP_UI_20_TYPE_OF_RUN) return null;
  return {
    environment: b.environment ?? null,
    branch: b.branch ?? null,
    typeOfRun: b.typeOfRun ?? null,
  };
}

export async function postUi20BatchSlackWatchDigest(
  batchUid: string,
  batchMeta: {
    environment: string | null;
    branch: string | null;
    typeOfRun: string | null;
  },
): Promise<boolean> {
  try {
    const { statsLine, unreviewedDetails } =
      await fetchUi20BatchDigestForSlack(batchUid);
    const tableSections =
      formatUnreviewedFailedTestsTableSectionsForSlack(unreviewedDetails);
    const env = batchMeta.environment?.trim() || '—';
    const branch = batchMeta.branch?.trim() || '—';
    const batchUrl = testifyTaapBatchDeepLink(batchUid, batchMeta.typeOfRun);
    const intervalMin = Math.round(resolveWatchIntervalMs() / 60_000);
    const headLines = [
      `🔔 *UI [2.0] batch Slack digest* _(every ${intervalMin} min until stopped in Testify)_`,
      `*Environment:* \`${slackCodeInline(env)}\` · *Branch:* \`${slackCodeInline(branch)}\``,
      statsLine,
    ];
    if (unreviewedDetails.length === 0) {
      headLines.push('*Unreviewed failed tests:* 0');
    }
    headLines.push('', `<${batchUrl}|Open batch in Testify>`);
    let text = headLines.join('\n');
    if (text.length > 2900) {
      text = `${slackTruncate(text, 2880)}\n_(truncated — open Testify for full list)._`;
    }
    return await postUi20SlackBlockMessage(
      'UI [2.0] batch digest',
      text,
      slackTruncate(`UI 2.0 batch digest · ${batchUid.slice(0, 8)}…`, 300),
      tableSections,
    );
  } catch (e) {
    logError(
      LogCategory.APP,
      `Batch Slack watch digest failed: ${(e as Error).message}`,
    );
    return false;
  }
}

export async function registerUi20BatchSlackWatch(
  batchUid: string,
  options?: { postImmediately?: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isUi20BatchSlackWatchFeatureEnabled()) {
    return {
      ok: false,
      error:
        'Batch Slack watch is disabled on the server (FAILSENSE_UI20_BATCH_SLACK_WATCH_ENABLED).',
    };
  }
  const uid = batchUid.trim();
  if (!uid) {
    return { ok: false, error: 'batch_uid is required' };
  }

  const meta = await loadUi20BatchMeta(uid);
  if (!meta) {
    return {
      ok: false,
      error: 'Batch not found or not a UI [2.0] (entrata) batch.',
    };
  }
  const cap = maxWatches();
  if (watched.size >= cap && !watched.has(uid)) {
    return {
      ok: false,
      error: `At most ${cap} batch(es) can be watched at once.`,
    };
  }

  watched.set(uid, true);
  logInfo(LogCategory.APP, `UI 2.0 batch Slack watch registered: ${uid}`);

  const immediate = options?.postImmediately !== false;
  if (immediate) {
    void postUi20BatchSlackWatchDigest(uid, meta).catch((e) =>
      logError(
        LogCategory.APP,
        `Watch immediate Slack failed: ${(e as Error).message}`,
      ),
    );
  }
  return { ok: true };
}

export function unregisterUi20BatchSlackWatch(batchUid: string): boolean {
  const uid = batchUid.trim();
  const ok = watched.delete(uid);
  if (ok) {
    logInfo(LogCategory.APP, `UI 2.0 batch Slack watch removed: ${uid}`);
  }
  return ok;
}

async function runWatchTick(): Promise<void> {
  if (!isUi20BatchSlackWatchFeatureEnabled()) return;
  const uids = [...watched.keys()];
  for (const batchUid of uids) {
    const meta = await loadUi20BatchMeta(batchUid);
    if (!meta) {
      watched.delete(batchUid);
      logInfo(
        LogCategory.APP,
        `UI 2.0 batch Slack watch auto-removed (batch missing or not entrata): ${batchUid}`,
      );
      continue;
    }
    await postUi20BatchSlackWatchDigest(batchUid, meta).catch((e) =>
      logError(
        LogCategory.APP,
        `Watch tick Slack failed ${batchUid}: ${(e as Error).message}`,
      ),
    );
  }
}

let watchTimer: ReturnType<typeof setInterval> | undefined;

export function startUi20BatchSlackWatchScheduler(): void {
  if (!isUi20BatchSlackWatchFeatureEnabled()) {
    logInfo(
      LogCategory.CRON,
      'UI 2.0 batch Slack watch scheduler: disabled (set FAILSENSE_UI20_BATCH_SLACK_WATCH_ENABLED=true)',
    );
    return;
  }
  if (watchTimer) return;
  const ms = resolveWatchIntervalMs();
  watchTimer = setInterval(() => {
    void runWatchTick().catch((e) =>
      logError(
        LogCategory.CRON,
        `UI 2.0 batch Slack watch tick: ${(e as Error).message}`,
      ),
    );
  }, ms);
  logInfo(
    LogCategory.CRON,
    `UI 2.0 batch Slack watch scheduler started (interval ${ms}ms, max ${maxWatches()} batches)`,
  );
}
