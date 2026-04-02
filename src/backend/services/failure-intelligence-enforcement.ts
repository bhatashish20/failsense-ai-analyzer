/**
 * Failure Intelligence & Ownership Engine (FIOE)
 * Classifies failures, analyzes history, and triggers Slack + optional Jira actions.
 */

import axios, { isAxiosError } from 'axios';
import { eq } from 'drizzle-orm';
import { postToSlackTestResults } from '../../utils/http-tool.js';
import { LogCategory, logError, logInfo } from '../../utils/log-util.js';
import { slackManagerCcPlainLine } from '../../utils/slack-manager-cc.js';
import { slackMrkdwnOpenInTestifyLine } from '../../utils/testify-slack-link.js';
import { db } from '../db/index.js';
import {
  bulkUpdateTaapUiTestResults,
  getTaapEliPlusUiTestFailureHistory,
  getTaapUiFailedTests,
} from '../db/queries/ui-test-results-v2.js';
import {
  uiTestsSchemaTestBatches,
} from '../db/schema.js';

export type FioeDecisionCase =
  | 'repeated_neglect'
  | 'regression_after_fix'
  | 'unreviewed_escalation'
  | 'repeated_real_failure'
  | 'new_failure_ownership'
  | 'none';

export interface FioeDecision {
  test_name: string;
  test_result_uid: string;
  test_uid: string;
  classification: string;
  case: FioeDecisionCase;
  actions: string[];
  /** Message that would be posted to Slack (also populated in dry_run). */
  slack_preview?: string;
  jira_key?: string;
  /** Set in dry_run when the repeated-neglect path would create a Jira issue. */
  jira_dry_run?: {
    title: string;
    description_lines: string[];
  };
}

export interface FioeRunResult {
  summary: string;
  decisions: FioeDecision[];
  slack_notifications_sent: number;
  jira_tickets_created: string[];
  errors: string[];
  /** When true, no Slack or Jira side effects were performed. */
  dry_run: boolean;
}

const MS_24H = 24 * 60 * 60 * 1000;

function isNeglectCategory(rc: string | null | undefined): boolean {
  if (rc == null || rc === '') return false;
  const s = rc.toLowerCase();
  return (
    s.includes('slowness') ||
    s.includes('slow') ||
    s.includes('env') ||
    s.includes('environment') ||
    s.includes('flake') ||
    s.includes('flaky') ||
    s.includes('infra') ||
    s.includes('timeout')
  );
}

function isClosedJiraStatus(status: string | null | undefined): boolean {
  if (status == null || status === '') return false;
  const s = status.toLowerCase();
  return (
    s.includes('done') ||
    s.includes('closed') ||
    s.includes('resolved') ||
    s.includes('complete')
  );
}

function adfDescription(lines: string[]) {
  return {
    type: 'doc',
    version: 1,
    content: lines.map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line }],
    })),
  };
}

function resolveJiraBaseUrl(): string {
  const explicit = process.env.JIRA_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, '');
  const host = process.env.JIRA_SITE_HOST?.trim();
  if (host) return `https://${host.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  return 'https://entrata.atlassian.net';
}

/** Exported for FailSense AI and other automation. */
export async function createSdetJiraTask(params: {
  title: string;
  descriptionLines: string[];
}): Promise<{ key: string; browseUrl: string } | null> {
  const token = process.env.JIRA_API_TOKEN?.trim();
  const email = (
    process.env.JIRA_API_EMAIL ||
    process.env.JIRA_FIOE_API_EMAIL ||
    ''
  ).trim();
  const baseUrl = resolveJiraBaseUrl();
  const projectKey =
    process.env.JIRA_FAILURE_PROJECT_KEY?.trim() ||
    process.env.JIRA_FIOE_PROJECT_KEY ||
    'SDET';
  const issueTypeName =
    process.env.JIRA_FAILURE_ISSUE_TYPE?.trim() ||
    process.env.JIRA_FIOE_ISSUE_TYPE ||
    'Task';

  if (!token || !email) {
    logInfo(
      LogCategory.APP,
      'FIOE: Jira create skipped (missing JIRA_API_TOKEN or JIRA_API_EMAIL)',
    );
    return null;
  }

  const auth = Buffer.from(`${email}:${token}`).toString('base64');

  const fields: Record<string, unknown> = {
    project: { key: projectKey },
    summary: params.title.slice(0, 254),
    description: adfDescription(params.descriptionLines),
    issuetype: { name: issueTypeName },
  };

  const assigneeId = process.env.JIRA_FAILURE_ISSUE_ASSIGNEE_ACCOUNT_ID?.trim();
  if (assigneeId) {
    fields.assignee = { id: assigneeId };
  }

  const priorityId = process.env.JIRA_FAILURE_ISSUE_PRIORITY_ID?.trim();
  if (priorityId) {
    fields.priority = { id: priorityId };
  }

  const componentId = process.env.JIRA_FAILURE_ISSUE_COMPONENT_ID?.trim();
  if (componentId) {
    fields.components = [{ id: componentId }];
  }

  const productFieldKey = process.env.JIRA_FAILURE_ISSUE_PRODUCT_FIELD_KEY?.trim();
  const productOptionId =
    process.env.JIRA_FAILURE_ISSUE_PRODUCT_OPTION_ID?.trim();
  if (productFieldKey && productOptionId) {
    fields[productFieldKey] = { id: productOptionId };
  }

  try {
    const { data } = await axios.post(
      `${baseUrl.replace(/\/$/, '')}/rest/api/3/issue`,
      {
        fields,
      },
      {
        timeout: 20000,
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      },
    );
    const key = data?.key as string | undefined;
    if (!key) return null;
    const browseUrl = `${baseUrl.replace(/\/$/, '')}/browse/${key}`;
    return { key, browseUrl };
  } catch (err) {
    if (isAxiosError(err)) {
      const status = err.response?.status;
      const body =
        err.response?.data !== undefined ?
          JSON.stringify(err.response.data).slice(0, 800)
        : '';
      logError(
        LogCategory.APP,
        `FIOE: Jira create failed HTTP ${status ?? '—'} ${err.message}${body ? ` — ${body}` : ''}`,
      );
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      logError(LogCategory.APP, `FIOE: Jira create failed: ${msg}`);
    }
    return null;
  }
}

function modeString(values: (string | null)[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (v == null || v === '') continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestN = 0;
  for (const [k, n] of counts) {
    if (n > bestN) {
      best = k;
      bestN = n;
    }
  }
  return best;
}

function minutesSince(iso: string | null | undefined): number | null {
  if (iso == null || iso === '') return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return (Date.now() - t) / 60000;
}

type FailedRow = Awaited<ReturnType<typeof getTaapUiFailedTests>>[number];

function latestRowPerDuplicateTest(rows: FailedRow[]): FailedRow[] {
  const byTest = new Map<string, FailedRow>();
  for (const row of rows) {
    const tid = row.test_uid;
    const prev = byTest.get(tid);
    if (!prev) {
      byTest.set(tid, row);
      continue;
    }
    const prevEnd = prev.end_time ? new Date(prev.end_time).getTime() : 0;
    const curEnd = row.end_time ? new Date(row.end_time).getTime() : 0;
    if (curEnd >= prevEnd) byTest.set(tid, row);
  }
  return [...byTest.values()];
}

export async function runFailureIntelligenceEnforcement(
  batchUid: string,
  options?: {
    /** Failures still not reviewed after this many minutes trigger unreviewed escalation. */
    unreviewedThresholdMinutes?: number;
    /**
     * When true, computes decisions and previews only — no Slack or Jira calls.
     * If omitted, uses env FIOE_DRY_RUN === 'true'.
     */
    dryRun?: boolean;
    /**
     * When set (non-empty), only these `test_info.uid` values are processed
     * (e.g. current UI filters on the batch page). Omit for whole batch.
     */
    testUids?: string[];
  },
): Promise<FioeRunResult> {
  const dryRun =
    typeof options?.dryRun === 'boolean'
      ? options.dryRun
      : process.env.FIOE_DRY_RUN === 'true';

  const envThreshold = Number(process.env.FIOE_UNREVIEWED_THRESHOLD_MINUTES);
  const unreviewedThresholdMinutes =
    options?.unreviewedThresholdMinutes ??
    (Number.isFinite(envThreshold) && envThreshold >= 0 ? envThreshold : 30);

  const errors: string[] = [];
  const decisions: FioeDecision[] = [];
  let slackSent = 0;
  const jiraKeys: string[] = [];

  const batchRows = await db
    .select({
      startTime: uiTestsSchemaTestBatches.startTime,
      typeOfRun: uiTestsSchemaTestBatches.typeOfRun,
    })
    .from(uiTestsSchemaTestBatches)
    .where(eq(uiTestsSchemaTestBatches.uid, batchUid))
    .limit(1);

  const batch = batchRows[0];
  if (!batch?.startTime) {
    return {
      summary: 'Batch not found.',
      decisions: [],
      slack_notifications_sent: 0,
      jira_tickets_created: [],
      errors: ['Batch not found for given batch_uid'],
      dry_run: dryRun,
    };
  }

  const refBatchTime = batch.startTime;
  const typeOfRun = batch.typeOfRun ?? null;

  let failedRows: FailedRow[] = [];
  try {
    failedRows = await getTaapUiFailedTests(batchUid);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      summary: 'Failed to load failures.',
      decisions: [],
      slack_notifications_sent: 0,
      jira_tickets_created: [],
      errors: [msg],
      dry_run: dryRun,
    };
  }

  let rows = latestRowPerDuplicateTest(failedRows);

  const testUidsRaw = options?.testUids;
  const testUidsRequested = testUidsRaw !== undefined;
  const scopeUids =
    testUidsRaw?.filter(
      (u) => typeof u === 'string' && u.trim().length > 0,
    ) ?? [];

  if (testUidsRequested) {
    if (scopeUids.length === 0) {
      return {
        summary:
          'No tests in scope — test_uids was empty. Omit test_uids to run on the full batch.',
        decisions: [],
        slack_notifications_sent: 0,
        jira_tickets_created: [],
        errors: [],
        dry_run: dryRun,
      };
    }
    const allowed = new Set(scopeUids.map((u) => u.trim()));
    rows = rows.filter((r) => allowed.has(r.test_uid));
  }

  if (rows.length === 0) {
    const scopeHint = testUidsRequested ?
      ' No failures match the current test_uids (UI filters).'
    : '';
    return {
      summary: `No failed tests in this batch.${scopeHint}`,
      decisions: [],
      slack_notifications_sent: 0,
      jira_tickets_created: [],
      errors: [],
      dry_run: dryRun,
    };
  }

  for (const row of rows) {
    const testName = row.test_name;
    const resultUid = row.uid;
    const testUid = row.test_uid;

    let history: Awaited<
      ReturnType<typeof getTaapEliPlusUiTestFailureHistory>
    > = [];
    try {
      history = await getTaapEliPlusUiTestFailureHistory(
        testName,
        refBatchTime,
        true,
        typeOfRun,
        null,
      );
    } catch (e) {
      errors.push(
        `History for ${testName}: ${e instanceof Error ? e.message : String(e)}`,
      );
      continue;
    }

    const failedHistory = history.filter((h) => h.passed === false);
    const now = Date.now();
    const fail24h = failedHistory.filter((h) => {
      const t = new Date(h.batch_time).getTime();
      return !Number.isNaN(t) && t >= now - MS_24H;
    });
    const failureCount24h = fail24h.length;

    const lastReviewers = failedHistory
      .map((h) => h.assigned_to)
      .filter((x): x is string => !!x);
    const mostFrequentHandler = modeString(lastReviewers);
    const dominantRootInFailures = modeString(
      failedHistory.map((h) => h.root_cause),
    );

    const currentRc = row.root_cause;
    const neglectSignal =
      isNeglectCategory(currentRc) ||
      isNeglectCategory(dominantRootInFailures) ||
      (failureCount24h >= 2 &&
        failedHistory.some((h) => isNeglectCategory(h.root_cause)));

    let classification: string;
    if (failureCount24h >= 2) {
      classification = neglectSignal ? 'POSSIBLE_NEGLECT' : 'REAL_FAILURE';
    } else if (failureCount24h === 1) {
      classification = 'NEW_OR_SINGLE';
    } else {
      classification = 'INSUFFICIENT_SIGNAL';
    }

    const managerName = row.manager_name ?? '—';
    const suggestedOwner =
      mostFrequentHandler ||
      row.assigned_to ||
      managerName ||
      'Unassigned';

    const hadJiraBefore = failedHistory.some(
      (h) =>
        (h.sdet_task != null && h.sdet_task !== '') ||
        (h.r_and_d_task != null && h.r_and_d_task !== ''),
    );

    const sdetDone = isClosedJiraStatus(row.sdet_task_status ?? null);
    const randdDone = isClosedJiraStatus(row.r_and_d_task_status ?? null);
    const linkedTaskDone =
      (sdetDone && !!row.sdet_task) || (randdDone && !!row.r_and_d_task);

    let decisionCase: FioeDecisionCase = 'none';
    const actions: string[] = [];
    let slackBody = '';
    let jiraKey: string | undefined;
    let jiraDryRun: FioeDecision['jira_dry_run'];

    // Case 2: ticket closed but still failing (highest priority narrative)
    if (linkedTaskDone) {
      decisionCase = 'regression_after_fix';
      const assignee =
        row.assigned_to || mostFrequentHandler || suggestedOwner;
      actions.push('Notify original SDET / owner that the test still fails after a completed ticket.');
      slackBody =
        `*Regression after fix — FIOE*\n` +
        `Test: *${testName}*\n` +
        `Batch: \`${batchUid}\`\n` +
        `A linked Jira is in a *done/closed* status, but this test is still failing.\n` +
        `Last handled by: *${assignee}*\n` +
        `SDET task: ${row.sdet_task || '—'} (${row.sdet_task_status || '—'})\n` +
        `R&D task: ${row.r_and_d_task || '—'} (${row.r_and_d_task_status || '—'})\n` +
        `*Suggested action:* Re-check test stability and reopen or file a follow-up.`;
    }
    // Case 1: repeated neglect (env / slowness pattern)
    else if (failureCount24h >= 2 && neglectSignal) {
      decisionCase = 'repeated_neglect';
      actions.push('Assign to previous reviewer pattern; create SDET Jira for stability.');
      const lastReviewer = mostFrequentHandler || row.assigned_to || '—';
      const title = `[Auto] Repeated Failure — ${testName}`;
      const descLines = [
        `Failed ${failureCount24h} time(s) in the last 24h (matching runs).`,
        `Previously marked / dominant triage: ${dominantRootInFailures || currentRc || 'unknown'}.`,
        `Last reviewer / frequent handler: ${lastReviewer}.`,
        hadJiraBefore
          ? 'Jira was linked on prior failures.'
          : 'No prior SDET/R&D link in sampled history.',
        'Action: Investigate test stability and environment/slowness assumptions.',
        `Batch UID: ${batchUid}`,
        `Result UID: ${resultUid}`,
      ];
      if (dryRun) {
        jiraDryRun = { title, description_lines: descLines };
        actions.push(`[dry-run] Would create Jira: ${title}`);
      } else {
        const jira = await createSdetJiraTask({
          title,
          descriptionLines: descLines,
        });
        if (jira) {
          jiraKey = jira.key;
          jiraKeys.push(jira.key);
          actions.push(`Jira created: ${jira.browseUrl}`);
          try {
            const linked = await bulkUpdateTaapUiTestResults([resultUid], {
              sdet_task: jira.browseUrl,
            });
            if (linked.length === 0) {
              logInfo(
                LogCategory.PSQL,
                `FIOE: SDET Jira link not saved — no row for result_uid=${resultUid}`,
              );
              actions.push('Testify SDET field not updated (result not found)');
            }
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            logError(LogCategory.PSQL, `FIOE: save SDET task URL failed: ${msg}`);
            actions.push(`Testify SDET link failed: ${msg}`);
          }
        } else {
          actions.push(
            'Jira not created (configure credentials or check logs).',
          );
        }
      }
      slackBody =
        `*Repeated neglect (env/slowness) — FIOE*\n` +
        `Test: *${testName}*\n` +
        `Failed *${failureCount24h}* times in last 24h\n` +
        `Dominant root cause: *${dominantRootInFailures || currentRc || 'unknown'}*\n` +
        `Last reviewer: *${lastReviewer}*\n` +
        (dryRun
          ? `*Jira:* _(would create — dry run)_\n`
          : jiraKey
            ? `*Jira:* ${jiraKey}\n`
            : `*Jira:* (not created — see server env)\n`) +
        `*Action:* Investigate stability; ownership loops to prior reviewer.`;
    }
    // Unreviewed escalation
    else if (
      !row.mark_as_reviewed &&
      minutesSince(row.end_time) != null &&
      minutesSince(row.end_time)! >= unreviewedThresholdMinutes
    ) {
      decisionCase = 'unreviewed_escalation';
      const mins = Math.floor(minutesSince(row.end_time)!);
      const tier =
        mins >= 60 ? '60m+ (manager path)' : mins >= 30 ? '30m+ (team)' : '10m+ (owner)';
      actions.push(`Unreviewed for ~${mins}m — escalation tier: ${tier}`);
      slackBody =
        `*Unreviewed failure — FIOE*\n` +
        `Test: *${testName}*\n` +
        `Failed (latest attempt) and *not reviewed* for ~${mins} minutes.\n` +
        `Last handled by: *${row.assigned_to || mostFrequentHandler || '—'}*\n` +
        `Escalation hint: ≤10m owner, ≤30m team, ≤60m manager — current: *${tier}*\n` +
        `*Suggested action:* Review immediately.`;
    }
    // Repeated real failure (not neglect)
    else if (failureCount24h >= 2 && !neglectSignal) {
      decisionCase = 'repeated_real_failure';
      actions.push('Surface repeated real failure to owners via Slack.');
      slackBody =
        `*Repeated REAL failure — FIOE*\n` +
        `Test: *${testName}*\n` +
        `Failed *${failureCount24h}* times in last 24h\n` +
        `Classification: *REAL_FAILURE* (not env/slowness pattern)\n` +
        `Suggested owner: *${suggestedOwner}*\n` +
        `*Suggested action:* Triage as product/automation bug.`;
    }
    // New / single failure in window — light ownership nudge
    else if (failureCount24h === 1) {
      decisionCase = 'new_failure_ownership';
      actions.push('Assign using ownership heuristic (history + manager).');
      slackBody =
        `*New failure — FIOE ownership hint*\n` +
        `Test: *${testName}*\n` +
        `Suggested assignee: *${suggestedOwner}*\n` +
        `Had prior Jira in history: *${hadJiraBefore ? 'yes' : 'no'}*\n` +
        `*Suggested action:* Claim and triage.`;
    } else {
      decisionCase = 'none';
      actions.push(
        'No Slack/Jira action — patterns did not match escalation rules (see history overlap).',
      );
    }

    if (slackBody) {
      slackBody = `${slackBody}\n${slackMrkdwnOpenInTestifyLine(batchUid, testUid, typeOfRun)}`;
      const cc = slackManagerCcPlainLine(
        row.manager_name,
        row.manager_slack_member_id,
      );
      if (cc) slackBody = `${slackBody}\n${cc}`;
    }

    if (slackBody && !dryRun) {
      await postToSlackTestResults(slackBody);
      slackSent += 1;
    }

    if (slackBody && dryRun) {
      slackBody = `${slackBody}\n_(dry run — Slack not sent)_`;
    }

    decisions.push({
      test_name: testName,
      test_result_uid: resultUid,
      test_uid: testUid,
      classification,
      case: decisionCase,
      actions,
      slack_preview: slackBody || undefined,
      jira_key: jiraKey,
      jira_dry_run: jiraDryRun,
    });
  }

  const scopeNote = testUidsRequested ? ' (filtered scope)' : '';
  const summary =
    (dryRun ? '[dry-run] ' : '') +
    `FIOE processed ${decisions.length} failing test(s)${scopeNote}: ${decisions.map((d) => `${d.test_name} [${d.case}]`).join('; ') || 'none'}.`;

  logInfo(LogCategory.APP, summary);

  return {
    summary,
    decisions,
    slack_notifications_sent: slackSent,
    jira_tickets_created: jiraKeys,
    errors,
    dry_run: dryRun,
  };
}
