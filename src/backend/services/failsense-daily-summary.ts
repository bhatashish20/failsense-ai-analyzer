/**
 * Optional 9:00 (configurable TZ) Slack digest: TAAP failures in last 24h.
 */
import { sql } from 'drizzle-orm';
import { postToSlackTestResults } from '../../utils/http-tool.js';
import { LogCategory, logError, logInfo } from '../../utils/log-util.js';
import { db } from '../db/index.js';

let lastSentCalendarDay = '';

async function sendDailyFailSenseSummary(): Promise<void> {
  const q = await db.execute(sql`
    SELECT
      COUNT(*)::text AS fail_count,
      COUNT(*) FILTER (
        WHERE COALESCE(mark_as_reviewed, false) = false
      )::text AS unreviewed
    FROM ui_tests.test_results
    WHERE passed = false
      AND end_time IS NOT NULL
      AND end_time >= NOW() - INTERVAL '24 hours'
  `);

  const row = q.rows[0] as { fail_count?: string; unreviewed?: string };
  const total = Number(row?.fail_count ?? 0);
  const unreviewed = Number(row?.unreviewed ?? 0);

  const msg =
    `*FailSense — daily summary (TAAP failures, last 24h)*\n` +
    `Total failed attempts recorded: *${total}*\n` +
    `Unreviewed: *${unreviewed}*\n` +
    `_Critical count uses FailSense runs on batches; open batch pages and run FailSense AI for full triage._`;

  await postToSlackTestResults(msg);
  logInfo(LogCategory.APP, `FailSense daily summary sent (fails=${total})`);
}

/** Call once from main.ts when FAILSENSE_DAILY_SUMMARY_ENABLED=true */
export function startFailSenseDailySummaryScheduler(): void {
  if (process.env.FAILSENSE_DAILY_SUMMARY_ENABLED !== 'true') {
    return;
  }

  const tz = process.env.FAILSENSE_DAILY_SUMMARY_TZ || 'UTC';
  const hourTarget = Number(process.env.FAILSENSE_DAILY_SUMMARY_HOUR ?? '9');
  if (!Number.isFinite(hourTarget) || hourTarget < 0 || hourTarget > 23) {
    logError(
      LogCategory.APP,
      'FAILSENSE_DAILY_SUMMARY_HOUR must be 0–23; daily summary disabled',
    );
    return;
  }

  logInfo(
    LogCategory.APP,
    `FailSense daily summary scheduler: ${hourTarget}:00 ${tz} (checks every minute)`,
  );

  setInterval(() => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      hour12: false,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(now);

    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '-1');
    const day = [
      parts.find((p) => p.type === 'year')?.value,
      parts.find((p) => p.type === 'month')?.value,
      parts.find((p) => p.type === 'day')?.value,
    ].join('-');

    if (hour !== hourTarget || day === lastSentCalendarDay) {
      return;
    }

    lastSentCalendarDay = day;
    sendDailyFailSenseSummary().catch((e) => {
      logError(
        LogCategory.APP,
        `FailSense daily summary failed: ${(e as Error).message}`,
      );
      lastSentCalendarDay = '';
    });
  }, 60_000);
}
