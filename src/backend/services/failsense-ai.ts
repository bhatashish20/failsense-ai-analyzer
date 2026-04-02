/**
 * FailSense AI — legacy paths: recurring + Jira/Slack; TAAP: LLM-only agent + Slack/Jira (no classification heuristic).
 */
import { eq } from 'drizzle-orm';
import {
  postSlackIncomingWebhookJson,
  postToSlackDebugChannel,
  postToSlackTestResults,
} from '../../utils/http-tool.js';
import { slackChatPostMessage } from '../../utils/slack-web-api.js';
import { LogCategory, logError, logInfo } from '../../utils/log-util.js';
import {
  slackManagerCcMrkdwnLine,
  slackManagerCcPlainLine,
} from '../../utils/slack-manager-cc.js';
import {
  slackMrkdwnOpenInTestifyLine,
  slackPlainOpenInTestifyLine,
} from '../../utils/testify-slack-link.js';
import { db } from '../db/index.js';
import {
  bulkUpdateTaapUiTestResults,
  getTaapEliPlusUiTestFailureHistory,
  getTaapUiFailedTests,
} from '../db/queries/ui-test-results-v2.js';
import { uiTestsSchemaTestBatches } from '../db/schema.js';
import { createSdetJiraTask } from './failure-intelligence-enforcement.js';
import {
  chatCompletionJson,
  isLlmConfigured,
  parseLlmJsonObject,
} from './llm-openai-compatible.js';
import {
  fetchTaapPlaywrightTraceDigest,
  isFailSenseTraceFetchEnabled,
  resolveTaapTraceZipHttpUrl,
} from './taap-trace-digest.js';
import { rerunTests } from './test-batch-trigger.js';
import {
  TAAP_UI_20_TYPE_OF_RUN,
  slackCodeInline,
  slackTruncate,
  slackMrkdwnSafe,
} from './ui20-batch-slack-shared.js';

export type FailSenseFailureType = 'Bug' | 'Test Issue' | 'Env Issue';
export type FailSenseOwner = 'Dev' | 'QA';
export type FailSenseAction = 'Create Jira' | 'Send Slack' | 'None';

export type FailSenseSource = 'taap' | 'legacy_ui' | 'api';

export type AgentClassification =
  | 'product_bug'
  | 'test_defect'
  | 'flaky_test'
  | 'environment_issue'
  | 'performance_issue'
  | 'data_issue'
  | 'unknown';

export type AgentPriority = 'high' | 'medium' | 'low';

/** TAAP test tier from labels (e.g. test-level-one → L1). */
export type TaapTestLevelCode = 'L1' | 'L2' | 'L3';

/** Slack-facing urgency from test level: L1 → Urgent, L2 → High, L3 → Medium. */
export type SlackBusinessUrgency = 'Urgent' | 'High' | 'Medium';

export type HistorySdetJiraReason =
  | 'prior_test_defect_with_jira'
  | 'prior_slowness';

export type HistorySdetJiraTrigger = {
  reason: HistorySdetJiraReason;
  /** Human summary for Jira / agent_actions */
  detail: string;
  prior_jira_keys: string[];
};

export interface FailSenseAnalysis {
  test_key: string;
  test_name: string;
  source: FailSenseSource;
  fail_count_recent: number;
  is_recurring_candidate: boolean;
  failure_type: FailSenseFailureType;
  owner: FailSenseOwner;
  action: FailSenseAction;
  /** Set after run: human-readable outcome */
  action_taken: string;
  /** TAAP simplified flow: one-line LLM summary for Slack / UI */
  ai_summary?: string;
  /** TAAP simplified flow: imperative next step from LLM */
  ai_next_step?: string;
  /** TAAP agent (UI 2.0): investigation + memory + actions */
  test_uid?: string;
  why_failed?: string;
  agent_classification?: AgentClassification;
  confidence?: number;
  pattern_memory?: string;
  fix_hint?: string;
  priority?: AgentPriority;
  suggested_team?: string;
  /** TAAP: L1–L3 from test labels when present. */
  test_level?: TaapTestLevelCode | null;
  /** Derived from test_level for Slack: Urgent / High / Medium. */
  slack_urgency?: SlackBusinessUrgency | null;
  /** Steps the agent took (Slack, Jira, rerun, …) */
  agent_actions?: string[];
  /** Product suite owner from product–manager assignment */
  suite_manager_name?: string | null;
  suite_manager_slack_member_id?: string | null;
  /** Prior triage signals that trigger an SDET Jira (see computeHistorySdetJiraTrigger). */
  history_sdet_jira_trigger?: HistorySdetJiraTrigger | null;
  /** Current result row SDET task field — skip auto Jira if already set. */
  current_sdet_task?: string | null;
  /** Current result row DEV (R&D) Jira field — skip auto SDET Jira if already set. */
  current_r_and_d_task?: string | null;
  /** Human triage `root_cause` on this result row (e.g. Test Defect). */
  current_root_cause?: string | null;
}

export interface FailSenseRunResult {
  source: FailSenseSource;
  batch_label: string;
  analyses: FailSenseAnalysis[];
  jira_keys_created: string[];
  /** Slack posts for individual investigations (matches `analyses.length` when each succeeds). */
  slack_sent: number;
  dry_run: boolean;
  errors: string[];
  /** Non-fatal config hints (e.g. missing Jira env). Shown in Run AI Enforcer modal. */
  warnings?: string[];
  raw_llm_batches?: number;
  /**
   * True when LLM_ENABLED + LLM_API_KEY + LLM_BASE_URL are set at run time.
   * TAAP (`source: taap`) uses the LLM only — no heuristic classification. Legacy UI/API paths may still use heuristics when the LLM is off.
   */
  llm_configured?: boolean;
}

const SYSTEM_PROMPT = `You are FailSense AI. Output ONLY valid JSON (no markdown).

The user will give failing tests that already qualify as *recurring* (same test failed 2+ times recently). For EACH test, decide exactly three fields:

1) failure_type: one of Bug | Test Issue | Env Issue
   - Bug = product/application defect
   - Test Issue = automation/test harness problem
   - Env Issue = environment, infra, stability

2) owner: Dev | QA
   - Dev = fix in application code
   - QA = fix or stabilize test/automation / env triage owned by QA

3) action: Create Jira | Send Slack | None
   - Create Jira = recurring and needs tracked engineering work (usually Bug or serious Test Issue)
   - Send Slack = needs visibility/attention but not a Jira yet
   - None = no outbound action

Output shape:
{"analyses":[{"test_key":"","test_name":"","failure_type":"Test Issue","owner":"QA","action":"Send Slack"}]}

Use test_key exactly as provided. Include every recurring test from the input.`;

interface CompactTestInput {
  test_key: string;
  test_name: string;
  source: FailSenseSource;
  failure_snippet: string;
  step_hint: string | null;
  /** Last 2–3 failed runs (compact) */
  last_runs_summary: string;
  last_reviewer: string | null;
  fail_count_recent: number;
  is_recurring_candidate: boolean;
  had_jira_before: boolean;
  prior_root_causes: string[];
}

const CHUNK_SIZE = 12;
const RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** FailSense triage (LLM, Jira, Slack) runs only for unreviewed / pending rows. */
function isFailSenseReviewEligible(
  markAsReviewed: boolean | null | undefined,
): boolean {
  return markAsReviewed !== true;
}

const TRIAGE_TEST_DEFECT = 'Test Defect';
const TRIAGE_SLOWNESS = 'Slowness';

function hasLinkedJiraValue(s: string | null | undefined): boolean {
  return s != null && String(s).trim().length > 0;
}

/**
 * FailSense only auto-creates an SDET Jira when neither ticket slot is filled
 * (SDET Jira = `sdet_task`, DEV Jira = `r_and_d_task` in UI).
 */
function taapAutoSdetJiraBlockedByExistingLinks(
  sdetTask: string | null | undefined,
  devRandDTask: string | null | undefined,
):
  | { blocked: true; message: string }
  | { blocked: false } {
  const hasSdet = hasLinkedJiraValue(sdetTask);
  const hasDev = hasLinkedJiraValue(devRandDTask);
  if (!hasSdet && !hasDev) return { blocked: false };
  const parts: string[] = [];
  if (hasDev) parts.push('DEV Jira');
  if (hasSdet) parts.push('SDET Jira');
  return {
    blocked: true,
    message: `${parts.join(' and ')} already linked — skipped new SDET task`,
  };
}

type TaapHistoryRow = Awaited<
  ReturnType<typeof getTaapEliPlusUiTestFailureHistory>
>[number];

/** Past failed runs (excluding the current result row) with Test Defect + any Jira, or Slowness triage. */
function computeHistorySdetJiraTrigger(
  history: TaapHistoryRow[],
  currentResultUid: string,
): HistorySdetJiraTrigger | null {
  for (const h of history) {
    if (h.result_uid === currentResultUid) continue;
    if (h.passed !== false) continue;
    const rc = (h.root_cause ?? '').trim();
    if (rc === TRIAGE_TEST_DEFECT) {
      const keys = [h.sdet_task, h.r_and_d_task]
        .filter(hasLinkedJiraValue)
        .map((x) => String(x).trim());
      if (keys.length > 0) {
        const uniq = [...new Set(keys)];
        return {
          reason: 'prior_test_defect_with_jira',
          detail: `Earlier failure ${h.batch_time}: triaged ${TRIAGE_TEST_DEFECT}; linked ${uniq.join(', ')}.`,
          prior_jira_keys: uniq,
        };
      }
    }
    if (rc === TRIAGE_SLOWNESS) {
      return {
        reason: 'prior_slowness',
        detail: `Earlier failure ${h.batch_time}: triaged ${TRIAGE_SLOWNESS}.`,
        prior_jira_keys: [],
      };
    }
  }
  return null;
}

function resolveDryRun(opts?: { dryRun?: boolean }): boolean {
  if (typeof opts?.dryRun === 'boolean') {
    return opts.dryRun;
  }
  const v = process.env.FAILSENSE_DRY_RUN?.trim().toLowerCase();
  if (v === 'false' || v === '0' || v === 'no') {
    return false;
  }
  if (v === 'true' || v === '1' || v === 'yes') {
    return true;
  }
  return true;
}

/**
 * Agent-classified + human "Test Defect" SDET Jira creation.
 * Accepts true / 1 / yes (trimmed, case-insensitive) so `.env` matches FAILSENSE_DRY_RUN behavior.
 */
function isFailSenseAgentCreateJiraEnabled(): boolean {
  const v =
    process.env.FAILSENSE_AGENT_CREATE_JIRA?.trim().replace(/^\uFEFF/, '') ??
    '';
  const s = v.toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

/** Why SDET Jira may be a no-op on a live TAAP run (surfaced in API + UI). */
function collectTaapJiraConfigWarnings(dryRun: boolean): string[] {
  if (dryRun) return [];
  const w: string[] = [];
  const token = process.env.JIRA_API_TOKEN?.trim();
  const email = (
    process.env.JIRA_API_EMAIL ||
    process.env.JIRA_FIOE_API_EMAIL ||
    ''
  ).trim();
  if (!token || !email) {
    w.push(
      'Jira: set JIRA_API_TOKEN and JIRA_API_EMAIL (or JIRA_FIOE_API_EMAIL) in `.env` or a root `.env.jira` (see `.env.jira.example`) — createSdetJiraTask will not run until both are non-empty.',
    );
  }
  if (!isFailSenseAgentCreateJiraEnabled()) {
    w.push(
      'Set FAILSENSE_AGENT_CREATE_JIRA=true (or 1 / yes) for agent-classified SDET tickets and for human triage "Test Defect" on the row (history-based Jira only needs FAILSENSE_HISTORY_SDET_JIRA + credentials).',
    );
  }
  return w;
}

function fingerprint(msg: string | null | undefined): string {
  if (msg == null || msg === '') return '';
  return msg.split('\n')[0].trim().slice(0, 160).toLowerCase();
}

function aggregateHistory(
  rows: Array<{
    batch_time?: string;
    failure_message?: string | null;
    failure_summary?: string | null;
    failed_method?: string | null;
    root_cause?: string | null;
    assigned_to?: string | null;
    passed?: boolean | null;
  }>,
  currentFp: string,
  refNow: number,
): {
  fail_count_recent: number;
  last_runs_summary: string;
  last_reviewer: string | null;
  fingerprint_hits: number;
  hadJiraPlaceholder: boolean;
  rootCauses: string[];
} {
  const failedRows = rows.filter((r) => r.passed !== true);
  let failRecent = 0;
  let fpHits = 0;
  const rootCauseSet = new Set<string>();

  for (const r of failedRows) {
    const t = r.batch_time ? new Date(r.batch_time).getTime() : NaN;
    if (!Number.isNaN(t) && refNow - t <= RECENT_WINDOW_MS) {
      failRecent += 1;
    }
    const msg = (r.failure_message ?? r.failure_summary ?? '') as string;
    const fp = fingerprint(msg);
    if (currentFp && fp && fp === currentFp) fpHits += 1;
    if (r.root_cause) rootCauseSet.add(String(r.root_cause));
  }

  const last3 = failedRows.slice(0, 3);
  const lines = last3.map((r, i) => {
    const t = r.batch_time ?? '';
    const fm = (r.failure_message ?? r.failure_summary ?? '').slice(0, 100);
    const who = r.assigned_to ?? '—';
    return `Run ${i + 1}: ${t} | reviewer: ${who} | ${fm}`;
  });

  const lastReviewer =
    failedRows.length > 0 ?
      (failedRows[0].assigned_to ?
        String(failedRows[0].assigned_to)
      : null)
    : null;

  return {
    fail_count_recent: failRecent,
    last_runs_summary: lines.join('\n') || 'No prior failures in window.',
    last_reviewer: lastReviewer,
    fingerprint_hits: fpHits,
    hadJiraPlaceholder: false,
    rootCauses: [...rootCauseSet].slice(0, 6),
  };
}

function normalizeLlmAnalysis(
  a: Record<string, unknown>,
  source: FailSenseSource,
  failCount: number,
  isRecurring: boolean,
): FailSenseAnalysis {
  const ft = String(a.failure_type ?? 'Test Issue');
  const ow = String(a.owner ?? 'QA');
  const ac = String(a.action ?? 'None');
  const validFt = new Set(['Bug', 'Test Issue', 'Env Issue']);
  const validOw = new Set(['Dev', 'QA']);
  const validAc = new Set(['Create Jira', 'Send Slack', 'None']);
  return {
    test_key: String(a.test_key ?? ''),
    test_name: String(a.test_name ?? ''),
    source,
    fail_count_recent: failCount,
    is_recurring_candidate: isRecurring,
    failure_type: (validFt.has(ft) ? ft : 'Test Issue') as FailSenseFailureType,
    owner: (validOw.has(ow) ? ow : 'QA') as FailSenseOwner,
    action: (validAc.has(ac) ? ac : 'None') as FailSenseAction,
    action_taken: '',
  };
}

function staticNonRecurring(
  t: CompactTestInput,
  dryRun: boolean,
): FailSenseAnalysis {
  return {
    test_key: t.test_key,
    test_name: t.test_name,
    source: t.source,
    fail_count_recent: t.fail_count_recent,
    is_recurring_candidate: false,
    failure_type: 'Test Issue',
    owner: 'QA',
    action: 'None',
    action_taken: dryRun ? '— (dry run)' : '—',
  };
}

function heuristicRecurring(t: CompactTestInput): FailSenseAnalysis {
  const env = t.prior_root_causes.some((r) => /env|infra|timeout|flake/i.test(r));
  const failure_type: FailSenseFailureType = env ? 'Env Issue' : 'Test Issue';
  const owner: FailSenseOwner = env ? 'QA' : 'QA';
  const action: FailSenseAction =
    t.fail_count_recent >= 4 ? 'Create Jira' : 'Send Slack';
  return {
    test_key: t.test_key,
    test_name: t.test_name,
    source: t.source,
    fail_count_recent: t.fail_count_recent,
    is_recurring_candidate: true,
    failure_type,
    owner,
    action,
    action_taken: '',
  };
}

async function runLlmOnChunk(
  chunk: CompactTestInput[],
): Promise<FailSenseAnalysis[]> {
  const slim = chunk.map((c) => ({
    test_key: c.test_key,
    test_name: c.test_name,
    failure_summary: c.failure_snippet.slice(0, 800),
    step_or_location: c.step_hint,
    last_2_to_3_runs: c.last_runs_summary,
    last_reviewer: c.last_reviewer,
    fail_count_recent: c.fail_count_recent,
    had_prior_jira: c.had_jira_before,
  }));
  const raw = await chatCompletionJson([
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Recurring failing tests (fail_count >= 2 recently):\n${JSON.stringify({ tests: slim })}`,
    },
  ]);
  const parsed = parseLlmJsonObject<{ analyses: Record<string, unknown>[] }>(
    raw,
  );
  const arr = Array.isArray(parsed.analyses) ? parsed.analyses : [];
  const source = chunk[0]?.source ?? 'taap';
  const byKey = new Map(chunk.map((c) => [c.test_key, c]));
  return arr.map((row) => {
    const key = String(row.test_key ?? '');
    const meta = byKey.get(key);
    return normalizeLlmAnalysis(
      row,
      source,
      meta?.fail_count_recent ?? 0,
      true,
    );
  });
}

async function runLlmRecurringSafe(
  recurring: CompactTestInput[],
): Promise<{ analyses: FailSenseAnalysis[]; batches: number }> {
  if (recurring.length === 0) {
    return { analyses: [], batches: 0 };
  }
  if (!isLlmConfigured()) {
    return {
      analyses: recurring.map((t) => heuristicRecurring(t)),
      batches: 0,
    };
  }
  try {
    const analyses: FailSenseAnalysis[] = [];
    let batches = 0;
    for (let i = 0; i < recurring.length; i += CHUNK_SIZE) {
      const chunk = recurring.slice(i, i + CHUNK_SIZE);
      const part = await runLlmOnChunk(chunk);
      analyses.push(...part);
      batches += 1;
    }
    const got = new Set(analyses.map((a) => a.test_key));
    for (const t of recurring) {
      if (!got.has(t.test_key)) {
        analyses.push(heuristicRecurring(t));
      }
    }
    return { analyses, batches };
  } catch (e) {
    logError(
      LogCategory.APP,
      `FailSense LLM error, heuristic recurring: ${(e as Error).message}`,
    );
    return {
      analyses: recurring.map((t) => heuristicRecurring(t)),
      batches: 0,
    };
  }
}

async function postFailSenseSlackForTest(
  a: FailSenseAnalysis,
  batchLabel: string,
  useTestChannel: boolean,
): Promise<void> {
  const poster = useTestChannel ? postToSlackTestResults : postToSlackDebugChannel;
  let body =
    `*FailSense — attention needed*\n` +
    `Test: *${a.test_name}* (${a.source})\n` +
    `Batch: \`${batchLabel}\`\n` +
    `Failure type: *${a.failure_type}* | Owner: *${a.owner}*\n` +
    `Fails (≈30d): ${a.fail_count_recent}\n` +
    `Recommended action: ${a.action}`;
  const cc = slackManagerCcPlainLine(
    a.suite_manager_name,
    a.suite_manager_slack_member_id,
  );
  if (cc) body = `${body}\n${cc}`;
  await poster(body.slice(0, 12000));
}

async function finalizeActions(
  analyses: FailSenseAnalysis[],
  batchLabel: string,
  dryRun: boolean,
  errors: string[],
): Promise<{ jiraKeys: string[]; slackSent: number }> {
  const jiraKeys: string[] = [];
  let slackSent = 0;
  const slackChannel = process.env.FAILSENSE_SLACK_USE_TEST_CHANNEL === 'true';

  for (const a of analyses) {
    if (!a.is_recurring_candidate) {
      continue;
    }
    if (dryRun) {
      if (a.action === 'Create Jira') {
        a.action_taken = 'Would create Jira (dry run)';
      } else if (a.action === 'Send Slack') {
        a.action_taken = 'Would send Slack (dry run)';
      } else {
        a.action_taken = '— (dry run)';
      }
      continue;
    }

    if (a.action === 'Create Jira') {
      try {
        const title = `[FailSense] ${a.failure_type} — ${a.test_name}`.slice(
          0,
          240,
        );
        const desc = [
          `Failure type: ${a.failure_type}`,
          `Owner: ${a.owner}`,
          `Recent fail count (≈30d): ${a.fail_count_recent}`,
          `Context: ${batchLabel}`,
          `Result key: ${a.test_key}`,
        ];
        const j = await createSdetJiraTask({
          title,
          descriptionLines: desc,
        });
        if (j) {
          jiraKeys.push(j.key);
          a.action_taken = `Jira ${j.key}`;
        } else {
          a.action_taken = 'Jira not created (check env)';
        }
      } catch (e) {
        errors.push(`jira ${a.test_name}: ${(e as Error).message}`);
        a.action_taken = 'Jira error';
      }
    } else if (a.action === 'Send Slack') {
      try {
        await postFailSenseSlackForTest(a, batchLabel, slackChannel);
        slackSent += 1;
        a.action_taken = 'Slack sent';
      } catch (e) {
        errors.push(`slack ${a.test_name}: ${(e as Error).message}`);
        a.action_taken = 'Slack error';
      }
    } else {
      a.action_taken = '—';
    }
  }

  return { jiraKeys, slackSent };
}

async function finalizeFailSense(
  inputs: CompactTestInput[],
  batchLabel: string,
  source: FailSenseSource,
  opts?: { dryRun?: boolean },
): Promise<FailSenseRunResult> {
  const dryRun = resolveDryRun(opts);
  const errors: string[] = [];

  if (inputs.length === 0) {
    return {
      source,
      batch_label: batchLabel,
      analyses: [],
      jira_keys_created: [],
      slack_sent: 0,
      dry_run: dryRun,
      errors: [],
      llm_configured: isLlmConfigured(),
    };
  }

  const recurring = inputs.filter((i) => i.is_recurring_candidate);
  const nonRecurring = inputs.filter((i) => !i.is_recurring_candidate);

  const staticPart = nonRecurring.map((t) => staticNonRecurring(t, dryRun));

  let llmBatches = 0;
  let recurringPart: FailSenseAnalysis[] = [];

  if (recurring.length > 0) {
    const r = await runLlmRecurringSafe(recurring);
    recurringPart = r.analyses;
    llmBatches = r.batches;
    if (!isLlmConfigured()) {
      errors.push('LLM not configured; heuristic mode for recurring tests.');
    }
  }

  const byKey = new Map<string, FailSenseAnalysis>();
  for (const x of staticPart) byKey.set(x.test_key, x);
  for (const x of recurringPart) byKey.set(x.test_key, x);

  const analyses: FailSenseAnalysis[] = inputs.map((i) => {
    const a = byKey.get(i.test_key);
    if (a) return a;
    return staticNonRecurring(i, dryRun);
  });

  const { jiraKeys, slackSent } = await finalizeActions(
    analyses,
    batchLabel,
    dryRun,
    errors,
  );

  logInfo(
    LogCategory.APP,
    `FailSense ${source} label=${batchLabel} tests=${analyses.length} recurring=${recurring.length} dryRun=${dryRun}`,
  );

  return {
    source,
    batch_label: batchLabel,
    analyses,
    jira_keys_created: jiraKeys,
    slack_sent: slackSent,
    dry_run: dryRun,
    errors,
    raw_llm_batches: llmBatches || undefined,
    llm_configured: isLlmConfigured(),
  };
}

function buildInputsFromFailedHist(
  failedHist: Array<{
    batch_time?: string;
    failure_message?: string | null;
    failure_summary?: string | null;
    failed_method?: string | null;
    root_cause?: string | null;
    assigned_to?: string | null;
    sdet_task?: string | null;
    r_and_d_task?: string | null;
    passed?: boolean | null;
  }>,
  ctx: {
    test_key: string;
    test_name: string;
    source: FailSenseSource;
    failure_snippet: string;
    step_hint: string | null;
  },
  refNow: number,
  currentFp: string,
): CompactTestInput {
  const hadJira = failedHist.some(
    (h) =>
      (h.sdet_task != null && String(h.sdet_task).trim() !== '') ||
      (h.r_and_d_task != null && String(h.r_and_d_task).trim() !== ''),
  );
  const agg = aggregateHistory(
    failedHist.map((h) => ({
      batch_time: h.batch_time,
      failure_message: h.failure_message ?? h.failure_summary,
      failure_summary: h.failure_summary,
      failed_method: h.failed_method,
      root_cause: h.root_cause,
      assigned_to: h.assigned_to,
      passed: h.passed,
    })),
    currentFp,
    refNow,
  );
  const isRecurring = agg.fail_count_recent >= 2;
  return {
    test_key: ctx.test_key,
    test_name: ctx.test_name,
    source: ctx.source,
    failure_snippet: ctx.failure_snippet,
    step_hint: ctx.step_hint,
    last_runs_summary: agg.last_runs_summary,
    last_reviewer: agg.last_reviewer,
    fail_count_recent: agg.fail_count_recent,
    is_recurring_candidate: isRecurring,
    had_jira_before: hadJira,
    prior_root_causes: agg.rootCauses,
  };
}

const AGENT_MEMORY_RUNS = 5;
const AGENT_LAST_FAILURES_DETAIL = 5;

/** TAAP UI 2.0 — Failure Investigation Agent (memory + classification + Slack + optional Jira/rerun). */
const TAAP_AGENT_SYSTEM = `You are the FailSense Failure Investigation Agent for TAAP/UI 2.0. Output ONLY valid JSON (no markdown).

Each input is an UNREVIEWED failing test. You receive:
- suite, product (for business impact)
- pattern_memory: factual string about recent pass/fail counts (trust it)
- run_memory: last ${AGENT_MEMORY_RUNS} runs, pass/fail, root_cause, short excerpt (temporal pattern)
- last_failures: newest FAILURES first with longer excerpts — treat as logs/stack/UI error text
- current_failure + step_hint
- trace_digest: optional text extracted from the run's Playwright/Momentic trace ZIP (same source as "Open Trace" in the UI). When non-empty, treat it as primary signal for what the browser/automation did: failed actions, page errors, console errors/warnings, recent Playwright API steps. Prefer it over short failure excerpts when they disagree.
- test_level: optional L1 | L2 | L3 from product coverage tiering — informational only; do NOT use tier to set priority. Priority must follow your failure analysis.

When run_memory or last_failures include a non-empty Testify **root_cause** (Bug, Test Defect, Environment Issue, Data Issue, Slowness, Intended Product Change), that reflects human triage: your **classification** MUST align with that label (Bug → product_bug, Test Defect → test_defect, etc.). Do not contradict a recorded human root cause from prior or current runs.

Infer WHY it failed, classify, estimate confidence, prioritize from that analysis, suggest a fix direction.
Your classification and narrative are the primary signal when no human root_cause is recorded.

### Context to use (all applicable)
- pattern_memory + run_memory: last ${AGENT_MEMORY_RUNS} runs — pass/fail trend
- last_failures (newest failures first) + current_failure: logs, stack traces, UI/API error text
- trace_digest when non-empty: primary signal for browser/automation steps vs short excerpts
- If older runs conflict with the **latest** failure, prefer **latest** behavior for root cause; use history for trend/flake signals only.

### Decision guidelines (evidence-based; pick exactly ONE classification token — do not guess)
- **test_defect** — Wrong locator, assertion mismatch, script/order/flow bug, or outdated test expectations (automation/test logic), not a product defect.
- **product_bug** — Application behaves incorrectly while the test is sound (real product defect / regression).
- **product_bug** (same token) — **Internal product changes**: failure is expected or explained by recent feature, API, or deployment changes (aligns with Testify "Intended Product Change"); say so clearly in why_failed/summary.
- **performance_issue** — Primary symptom is slowness, timeout, delayed response, or throttling (not merely "service unreachable").
- **data_issue** — Invalid, missing, or inconsistent test/domain data (fixtures, account/seed state, wrong payload for the scenario) — not "env is down".
- **environment_issue** — Infra, server/API unavailable, network to dependencies, CI/runtime misconfig — not bad data content.
- **flaky_test** — Intermittent automation: run_memory / pattern_memory shows mixed pass-fail or timing instability fits better than one stable cause.
- **unknown** — Insufficient evidence; do not invent a category.

Quick cues: locator/assertion/script error → test_defect | wrong app behavior + sound test → product_bug | post-deploy expected breakage → product_bug (say "internal change" in text) | timeout/slow as main signal → performance_issue | bad inputs/data state → data_issue | down/unreachable deps → environment_issue.

Rules:
- classification MUST be exactly one of: product_bug | test_defect | flaky_test | environment_issue | performance_issue | data_issue | unknown (these JSON tokens are required; do not output other strings).
- Choose the **most specific** token that fits trace_digest + excerpts + run_memory. Do **not** default to environment_issue when data_issue, flaky_test, product_bug, or test_defect fits.
- priority MUST follow classification: product_bug, data_issue, test_defect, environment_issue, or performance_issue → high (urgent); flaky_test → medium; unknown → your best judgment (high | medium | low from signals). Optional: low only for clearly trivial/cosmetic cases with strong evidence.
- confidence: integer 0–100 (how sure you are of classification + root cause narrative)
- owner: Dev or QA
- why_failed: 1–2 short, precise sentences (symptoms + mechanism; cite evidence, no filler)
- summary: ONE punchy line for Slack (max 200 chars)
- next_step: imperative what the team should do now
- fix_hint: one sentence a developer could act on (file/method ideas OK if text suggests it)
- suggested_team: short label e.g. "Backend", "QA Automation", "Platform"

Output shape:
{"analyses":[{"test_key":"","test_name":"","why_failed":"","classification":"unknown","confidence":70,"priority":"medium","summary":"","owner":"QA","next_step":"","fix_hint":"","suggested_team":"QA Automation"}]}

Use test_key exactly as provided. Include every test.`;

interface TaapAgentInput {
  test_key: string;
  test_uid: string;
  test_name: string;
  suite: string;
  product: string;
  last_failures: Array<{
    result_uid: string;
    batch_time: string;
    root_cause: string | null;
    failure_root_cause: string | null;
    assignee: string | null;
    failure_excerpt: string;
  }>;
  run_memory: Array<{
    result_uid: string;
    batch_time: string;
    passed: boolean;
    root_cause: string | null;
    excerpt: string;
  }>;
  pattern_memory: string;
  current_excerpt: string;
  step_hint: string | null;
  /** Playwright trace NDJSON digest from Momentic ZIP; null if unavailable. */
  trace_digest: string | null;
  /** L1–L3 from TAAP label names/slugs when present */
  test_level: TaapTestLevelCode | null;
  manager_name: string | null;
  manager_slack_member_id: string | null;
  history_sdet_jira_trigger: HistorySdetJiraTrigger | null;
  current_sdet_task: string | null;
  /** DEV (R&D) Jira URL/key on this row — blocks auto SDET ticket if set. */
  current_r_and_d_task: string | null;
  /** Human triage root cause on this failing result row. */
  current_root_cause: string | null;
}

/** Same slug keys as TestsTable.jsx (test level labels from DB). */
const TAAP_TIER_SLUG_TO_CODE: Record<string, TaapTestLevelCode> = {
  'test-level-one': 'L1',
  'test-level-two': 'L2',
  'test-level-three': 'L3',
};

function deriveTaapTestLevelFromLabels(
  labels: string[] | undefined,
): TaapTestLevelCode | null {
  if (!labels?.length) return null;
  for (const raw of labels) {
    const trimmed = String(raw).trim();
    const key = trimmed.toLowerCase();
    const fromTableSlug =
      TAAP_TIER_SLUG_TO_CODE[key] ?? TAAP_TIER_SLUG_TO_CODE[trimmed];
    if (fromTableSlug) return fromTableSlug;
    const s = key;
    const slug = s.replace(/\s+/g, '-');
    if (
      slug === 'one' ||
      slug === 'l1' ||
      slug === 'level-1' ||
      slug === 'level-one' ||
      s.includes('test level 1')
    ) {
      return 'L1';
    }
    if (
      slug === 'two' ||
      slug === 'l2' ||
      slug === 'level-2' ||
      slug === 'level-two' ||
      s.includes('test level 2')
    ) {
      return 'L2';
    }
    if (
      slug === 'three' ||
      slug === 'l3' ||
      slug === 'level-3' ||
      slug === 'level-three' ||
      s.includes('test level 3')
    ) {
      return 'L3';
    }
  }
  return null;
}

/**
 * Slack-facing urgency from agent classification (not test tier).
 * Bug/data defects → Urgent; flaky automation → Medium; env → High.
 */
function slackUrgencyFromAnalysis(
  cls: AgentClassification | undefined,
  pri: AgentPriority,
): SlackBusinessUrgency {
  if (cls === 'product_bug' || cls === 'data_issue' || cls === 'test_defect')
    return 'Urgent';
  if (cls === 'flaky_test') return 'Medium';
  if (cls === 'environment_issue' || cls === 'performance_issue') return 'High';
  if (pri === 'high') return 'High';
  if (pri === 'low') return 'Medium';
  return 'Medium';
}

/**
 * Keep priority consistent with triage: flaky stays medium; real bugs urgent (high).
 * Unknown preserves the agent/heuristic priority passed in.
 */
function alignPriorityWithAgentClassification(
  cls: AgentClassification,
  agentPri: AgentPriority,
): AgentPriority {
  if (cls === 'flaky_test') return 'medium';
  if (
    cls === 'product_bug' ||
    cls === 'data_issue' ||
    cls === 'test_defect'
  ) {
    return 'high';
  }
  if (cls === 'environment_issue' || cls === 'performance_issue') return 'high';
  return agentPri;
}

/** Testify UI root-cause dropdown (`src/data/root-causes.js`) → agent classification. */
function mapUiRootCauseLabelToAgentClassification(
  label: string | null | undefined,
): AgentClassification | null {
  const s = String(label ?? '').trim();
  if (!s || s === 'Unassigned' || s === '—') return null;
  const key = s.toLowerCase();
  if (key === 'bug' || key === 'product bug') return 'product_bug';
  if (key === 'test defect') return 'test_defect';
  if (key === 'environment issue') return 'environment_issue';
  if (key === 'data issue') return 'data_issue';
  if (key === 'slowness') return 'performance_issue';
  if (key === 'intended product change') return 'product_bug';
  return null;
}

function ownerForAgentClassification(cls: AgentClassification): FailSenseOwner {
  if (cls === 'product_bug' || cls === 'data_issue') return 'Dev';
  if (cls === 'test_defect' || cls === 'flaky_test') return 'QA';
  return 'QA';
}

/**
 * Prefer human triage: current row root_cause, else newest prior failed run (excluding this result)
 * with a mapped Testify root_cause label.
 */
function derivePriorHumanTriageClassification(
  meta: TaapAgentInput,
): { classification: AgentClassification; label: string } | null {
  const curLabel = meta.current_root_cause?.trim() ?? '';
  const fromCurrent = mapUiRootCauseLabelToAgentClassification(curLabel);
  if (fromCurrent) {
    return { classification: fromCurrent, label: curLabel || 'Triage' };
  }

  // DEV (R&D) Jira on the row but no Testify root cause → product workstream (matches "Bug" + DEV ticket flow).
  if (
    hasLinkedJiraValue(meta.current_r_and_d_task) &&
    (!curLabel || curLabel === 'Unassigned')
  ) {
    return { classification: 'product_bug', label: 'DEV Jira linked' };
  }

  for (const r of meta.run_memory) {
    if (r.passed) continue;
    if (r.result_uid === meta.test_key) continue;
    const lbl = r.root_cause?.trim();
    const m = mapUiRootCauseLabelToAgentClassification(lbl);
    if (m && lbl) return { classification: m, label: lbl };
  }
  for (const r of meta.last_failures) {
    if (r.result_uid === meta.test_key) continue;
    const lbl = r.root_cause?.trim();
    const m = mapUiRootCauseLabelToAgentClassification(lbl);
    if (m && lbl) return { classification: m, label: lbl };
  }
  return null;
}

/** After LLM: if Testify already has a human root cause on this or a prior failure, match classification. */
function applyPriorHumanTriageClassification(
  analysis: FailSenseAnalysis,
  meta: TaapAgentInput,
): FailSenseAnalysis {
  const human = derivePriorHumanTriageClassification(meta);
  if (!human) return analysis;
  if (analysis.agent_classification === human.classification) return analysis;
  const pri = alignPriorityWithAgentClassification(
    human.classification,
    analysis.priority ?? 'medium',
  );
  const hintPrefix = `[Classification aligned with prior triage: ${human.label}.]`;
  const rest = (analysis.fix_hint ?? '').trim();
  const fix_hint = [hintPrefix, rest].filter(Boolean).join(' ').slice(0, 400);
  return {
    ...analysis,
    agent_classification: human.classification,
    failure_type: classificationToFailureType(human.classification),
    owner: ownerForAgentClassification(human.classification),
    priority: pri,
    confidence: Math.max(analysis.confidence ?? 0, 88),
    fix_hint,
  };
}

function attachTaapTestLevelFields(
  a: FailSenseAnalysis,
  level: TaapTestLevelCode | null,
): FailSenseAnalysis {
  const pri = a.priority ?? 'medium';
  const urgency = slackUrgencyFromAnalysis(a.agent_classification, pri);
  return {
    ...a,
    test_level: level,
    slack_urgency: urgency,
  };
}

/** Re-apply after mergeTaapHistoryJiraIntoAnalyses so classification / urgency match human triage before Jira/Slack. */
function reapplyTaapHumanTriageAndUrgency(
  analyses: FailSenseAnalysis[],
  slimInputs: TaapAgentInput[],
): void {
  const byKey = new Map(slimInputs.map((m) => [m.test_key, m]));
  for (let i = 0; i < analyses.length; i++) {
    const meta = byKey.get(analyses[i].test_key);
    if (!meta) continue;
    const adjusted = applyPriorHumanTriageClassification(analyses[i], meta);
    analyses[i] = attachTaapTestLevelFields(adjusted, meta.test_level);
  }
}

function isFailSensePersistAiRootCauseEnabled(): boolean {
  const v =
    process.env.FAILSENSE_PERSIST_AI_ROOT_CAUSE?.trim().replace(/^\uFEFF/, '') ??
    '';
  const s = v.toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function mapAgentClassificationToUiRootCause(
  cls: AgentClassification | undefined,
): string | null {
  switch (cls) {
    case 'product_bug':
      return 'Bug';
    case 'test_defect':
      return 'Test Defect';
    case 'environment_issue':
      return 'Environment Issue';
    case 'data_issue':
      return 'Data Issue';
    case 'performance_issue':
      return 'Slowness';
    case 'flaky_test':
      return 'Test Defect';
    default:
      return null;
  }
}

async function persistTaapAiRootCausesIfEnabled(
  analyses: FailSenseAnalysis[],
  slimInputs: TaapAgentInput[],
  dryRun: boolean,
): Promise<void> {
  if (dryRun || !isFailSensePersistAiRootCauseEnabled()) return;
  const byKey = new Map(slimInputs.map((m) => [m.test_key, m]));
  for (const a of analyses) {
    const meta = byKey.get(a.test_key);
    if (!meta) continue;
    const rc = (meta.current_root_cause ?? '').trim();
    if (rc && rc !== 'Unassigned') continue;
    const label = mapAgentClassificationToUiRootCause(a.agent_classification);
    if (!label) continue;
    try {
      await bulkUpdateTaapUiTestResults([a.test_key], { root_cause: label });
      logInfo(
        LogCategory.APP,
        `FailSense: persisted AI root_cause="${label}" for result ${a.test_key}`,
      );
    } catch (e) {
      logError(
        LogCategory.APP,
        `FailSense: persist AI root_cause failed: ${(e as Error).message}`,
      );
    }
  }
}

function buildPatternMemory(
  run_memory: TaapAgentInput['run_memory'],
): string {
  const slice = run_memory.slice(0, AGENT_MEMORY_RUNS);
  const failN = slice.filter((r) => !r.passed).length;
  const passN = slice.filter((r) => r.passed).length;
  const total = slice.length;
  if (total === 0) return 'Insufficient run history in window.';
  let hint = '';
  if (failN >= 3 && passN >= 1)
    hint = ' Intermittent pass/fail → consider flaky_test or env.';
  else if (failN === total) hint = ' All sampled runs failed → regression or persistent blocker.';
  else if (passN >= failN * 2 && failN >= 1)
    hint = ' Mostly passing with occasional fails → possible flake or data timing.';
  return `Memory: ${failN} failed / ${passN} passed in last ${total} runs.${hint}`;
}

function normalizeAgentClassification(raw: string): AgentClassification {
  const s = raw.toLowerCase().replace(/[\s-]+/g, '_');
  if (s.includes('flaky')) return 'flaky_test';
  if (
    (s.includes('internal') &&
      s.includes('product') &&
      (s.includes('change') || s.includes('changes'))) ||
    (s.includes('intended') && s.includes('product')) ||
    s === 'ipc' ||
    s.includes('intended_product_change')
  ) {
    return 'product_bug';
  }
  if (
    s.includes('test_defect') ||
    (s.includes('test') && s.includes('defect')) ||
    (s.includes('automation') && (s.includes('defect') || s.includes('bug')))
  ) {
    return 'test_defect';
  }
  if (
    s === 'performance_issue' ||
    s.includes('performance') ||
    s.includes('slowness') ||
    s.includes('slow') ||
    s.includes('latency')
  ) {
    return 'performance_issue';
  }
  if (s.includes('environment') || s.includes('env') || s.includes('infra'))
    return 'environment_issue';
  if (s.includes('data')) return 'data_issue';
  if (s.includes('product') || s.includes('bug') || s === 'application')
    return 'product_bug';
  return 'unknown';
}

function normalizeAgentPriority(raw: string): AgentPriority {
  const s = raw.toLowerCase();
  if (s.includes('urgent') || s.includes('high')) return 'high';
  if (s.includes('low')) return 'low';
  return 'medium';
}

function classificationToFailureType(
  c: AgentClassification,
): FailSenseFailureType {
  if (c === 'product_bug') return 'Bug';
  if (c === 'environment_issue' || c === 'performance_issue') return 'Env Issue';
  if (c === 'test_defect') return 'Test Issue';
  return 'Test Issue';
}

/** Defaults when merging LLM JSON into `FailSenseAnalysis` — no regex/heuristic classification. */
function llmOnlyTaapShell(meta: TaapAgentInput): FailSenseAnalysis {
  return {
    test_key: meta.test_key,
    test_uid: meta.test_uid,
    test_name: meta.test_name,
    source: 'taap',
    fail_count_recent: meta.last_failures.length,
    is_recurring_candidate: true,
    failure_type: 'Test Issue',
    owner: 'QA',
    action: 'Send Slack',
    ai_summary: '',
    ai_next_step: '',
    why_failed: '',
    agent_classification: 'unknown',
    confidence: 0,
    pattern_memory: meta.pattern_memory,
    fix_hint: '',
    priority: 'medium',
    suggested_team: '',
    action_taken: '',
    agent_actions: [],
    suite_manager_name: meta.manager_name ?? null,
    suite_manager_slack_member_id: meta.manager_slack_member_id ?? null,
  };
}

function mapLlmRowToTaapAnalysis(
  row: Record<string, unknown>,
  meta: TaapAgentInput,
  fallback: FailSenseAnalysis,
): FailSenseAnalysis {
  const key = String(row.test_key ?? meta.test_key);
  const cls = normalizeAgentClassification(
    String(row.classification ?? 'unknown'),
  );
  let pri = normalizeAgentPriority(String(row.priority ?? 'medium'));
  pri = alignPriorityWithAgentClassification(cls, pri);
  const confRaw = Number(row.confidence);
  const conf = Number.isFinite(confRaw)
    ? Math.min(100, Math.max(0, Math.round(confRaw)))
    : fallback.confidence ?? 60;
  const ownerRaw = String(row.owner ?? fallback.owner);
  const owner: FailSenseOwner = ownerRaw === 'Dev' ? 'Dev' : 'QA';
  return {
    ...fallback,
    test_key: key,
    test_uid: meta.test_uid,
    test_name: String(row.test_name ?? meta.test_name),
    failure_type: classificationToFailureType(cls),
    owner,
    ai_summary:
      String(row.summary ?? '').trim().slice(0, 240) ||
      fallback.ai_summary ||
      '',
    ai_next_step:
      String(row.next_step ?? '').trim().slice(0, 280) ||
      fallback.ai_next_step ||
      '',
    why_failed:
      String(row.why_failed ?? '').trim().slice(0, 400) ||
      fallback.why_failed ||
      '',
    agent_classification: cls,
    confidence: conf,
    pattern_memory: meta.pattern_memory,
    fix_hint:
      String(row.fix_hint ?? '').trim().slice(0, 400) ||
      fallback.fix_hint ||
      '',
    priority: pri,
    suggested_team:
      String(row.suggested_team ?? '').trim().slice(0, 80) ||
      fallback.suggested_team ||
      '',
    action_taken: '',
    agent_actions: [],
    suite_manager_name: fallback.suite_manager_name ?? meta.manager_name ?? null,
    suite_manager_slack_member_id:
      fallback.suite_manager_slack_member_id ??
      meta.manager_slack_member_id ??
      null,
  };
}

async function runLlmTaapAgentChunk(
  chunk: TaapAgentInput[],
): Promise<FailSenseAnalysis[]> {
  if (chunk.length === 0) return [];
  if (!isLlmConfigured()) {
    throw new Error(
      'TAAP FailSense requires an LLM: set LLM_ENABLED=true, LLM_API_KEY, and LLM_BASE_URL.',
    );
  }
  const slim = chunk.map((c) => ({
    test_key: c.test_key,
    test_name: c.test_name,
    suite: c.suite,
    product: c.product,
    pattern_memory: c.pattern_memory,
    run_memory: c.run_memory.map(
      ({ batch_time, passed, root_cause, excerpt }) => ({
        batch_time,
        passed,
        root_cause,
        excerpt,
      }),
    ),
    current_failure: c.current_excerpt.slice(0, 1200),
    step_hint: c.step_hint,
    trace_digest: c.trace_digest ?
      c.trace_digest.slice(0, 3600)
    : null,
    test_level: c.test_level,
    last_failures: c.last_failures.map((r, i) => ({
      run: i + 1,
      batch_time: r.batch_time,
      root_cause: r.root_cause ?? '—',
      failure_root_cause: r.failure_root_cause ?? '—',
      assignee: r.assignee ?? '—',
      failure_excerpt: r.failure_excerpt.slice(0, 900),
    })),
  }));
  const raw = await chatCompletionJson([
    { role: 'system', content: TAAP_AGENT_SYSTEM },
    {
      role: 'user',
      content: `Investigate each test. Input:\n${JSON.stringify({ tests: slim })}`,
    },
  ]);
  const parsed = parseLlmJsonObject<{ analyses: Record<string, unknown>[] }>(
    raw,
  );
  const arr = Array.isArray(parsed.analyses) ? parsed.analyses : [];
  const byKey = new Map(chunk.map((c) => [c.test_key, c]));
  const out: FailSenseAnalysis[] = [];
  const got = new Set<string>();
  for (const row of arr) {
    const key = String(row.test_key ?? '');
    const meta = byKey.get(key);
    if (!meta) continue;
    const fb = llmOnlyTaapShell(meta);
    const mapped = mapLlmRowToTaapAnalysis(row, meta, fb);
    const adjusted = applyPriorHumanTriageClassification(mapped, meta);
    out.push(attachTaapTestLevelFields(adjusted, meta.test_level));
    got.add(key);
  }
  const missing = chunk.filter((t) => !got.has(t.test_key));
  if (missing.length > 0) {
    const names = missing.map((t) => t.test_name).join(', ');
    throw new Error(
      `LLM response omitted ${missing.length} test(s) (${names}). JSON must include one analyses[] entry per test_key.`,
    );
  }
  return out;
}

const SLACK_MRKDWN_MAX = 2800;

function classificationTitle(cls: string | undefined): string {
  if (!cls) return 'Investigating';
  return cls
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** Thread-only: Jira / rerun / errors — omit meta lines about Slack delivery. */
function slackFormatAutomationBullets(
  actions: string[] | undefined,
): string | null {
  if (!actions?.length) return null;
  const omit = (s: string) =>
    s === 'Slack sent' ||
    s.toLowerCase().startsWith('slack notification posted');
  const lines = actions.filter((x) => !omit(x));
  if (!lines.length) return null;
  return lines
    .map((l) => {
      const t = slackTruncate(l, 420);
      if (/<https?:\/\//.test(t)) return `• ${t}`;
      return `• ${slackMrkdwnSafe(t)}`;
    })
    .join('\n');
}

const TAAP_SLACK_PARENT_HEADER = 'Unreviewed Failure Detected';

/** Channel notification: compact so the workspace stays readable; details go in a thread when using the bot API. */
function buildTaapAgentSlackParentPayload(
  a: FailSenseAnalysis,
  batchLabel: string,
  batchTypeOfRun?: string | null,
): { text: string; blocks: Record<string, unknown>[] } {
  const pri = a.priority ?? 'medium';
  const priLabel =
    pri === 'high' ? 'High'
    : pri === 'low' ? 'Low'
    : 'Medium';
  const bus =
    a.slack_urgency ??
    slackUrgencyFromAnalysis(a.agent_classification, pri);
  const headerPriEmoji =
    bus === 'Urgent' ? '🚨'
    : bus === 'High' ? '⚠️'
    : '▫️';
  const clsLabel = classificationTitle(a.agent_classification);
  const summaryShort = slackMrkdwnSafe(
    slackTruncate(a.ai_summary || a.test_name, 200),
  );
  const testNameSafe = slackCodeInline(slackTruncate(a.test_name, 180));
  const batchSafe = slackCodeInline(batchLabel);
  const confStr =
    a.confidence != null && Number.isFinite(a.confidence) ?
      `${a.confidence}%`
    : '—';

  const openLine =
    a.test_uid ?
      slackMrkdwnOpenInTestifyLine(batchLabel, a.test_uid, batchTypeOfRun)
    : '—';

  const fallbackText = slackTruncate(
    `${TAAP_SLACK_PARENT_HEADER} · ${a.test_name} · ${clsLabel} (${confStr})`,
    300,
  );

  const blocks: Record<string, unknown>[] = [
    {
      type: 'header',
      text: {
        type: 'plain_text',
        text: TAAP_SLACK_PARENT_HEADER,
        emoji: true,
      },
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text:
          `*Test:* \`${testNameSafe}\`\n` +
          `*Summary:* ${summaryShort}\n` +
          `${headerPriEmoji} *${slackMrkdwnSafe(bus)}* · ${slackMrkdwnSafe(clsLabel)} · ${slackMrkdwnSafe(confStr)} conf. · *Priority:* ${slackMrkdwnSafe(priLabel)}`,
      },
    },
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `*Batch* · \`${batchSafe}\` · ${openLine}`,
        },
      ],
    },
  ];

  return { text: fallbackText, blocks };
}

/** Full triage body for a thread reply (or appended below the parent when using webhooks only). */
function buildTaapAgentSlackThreadPayload(
  a: FailSenseAnalysis,
  batchLabel: string,
  batchTypeOfRun?: string | null,
): { text: string; blocks: Record<string, unknown>[] } {
  const pri = a.priority ?? 'medium';
  const priLabel =
    pri === 'high' ? 'High'
    : pri === 'low' ? 'Low'
    : 'Medium';
  const level = a.test_level ?? null;
  const bus =
    a.slack_urgency ??
    slackUrgencyFromAnalysis(a.agent_classification, pri);
  const headerPriEmoji =
    bus === 'Urgent' ? '🚨'
    : bus === 'High' ? '⚠️'
    : '▫️';
  const tierMrkdwn = level
    ? `*Coverage tier*\n\`${slackCodeInline(level)}\` _(L1–L3 — informational)_`
    : `*Coverage tier*\n—`;
  const clsLabel = classificationTitle(a.agent_classification);
  const summary = slackMrkdwnSafe(
    slackTruncate(a.ai_summary || a.test_name, 400),
  );
  const testNameSafe = slackCodeInline(slackTruncate(a.test_name, 220));
  const batchSafe = slackCodeInline(batchLabel);
  const team = slackMrkdwnSafe(
    slackTruncate(String(a.suggested_team ?? a.owner ?? '—'), 120),
  );
  const suiteMgr =
    typeof a.suite_manager_name === 'string' &&
    a.suite_manager_name.trim() !== '' ?
      slackMrkdwnSafe(slackTruncate(a.suite_manager_name.trim(), 120))
    : '—';
  const confStr =
    a.confidence != null && Number.isFinite(a.confidence) ?
      `${a.confidence}%`
    : '—';

  const businessUrgencyMrkdwn =
    `*Investigation urgency*\n${headerPriEmoji} *${slackMrkdwnSafe(bus)}*\n*Agent priority* · ${slackMrkdwnSafe(priLabel)}`;

  const fallbackText = slackTruncate(
    `FailSense details: ${a.test_name} · ${clsLabel}`,
    240,
  );

  const blocks: Record<string, unknown>[] = [
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: '_Full investigation detail, automation (Jira/rerun), and links are in this thread._',
        },
      ],
    },
    { type: 'divider' },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Executive summary*\n${summary}`,
      },
    },
    {
      type: 'section',
      fields: [
        {
          type: 'mrkdwn',
          text: `*Test*\n\`${testNameSafe}\``,
        },
        {
          type: 'mrkdwn',
          text: `*Batch UID*\n\`${batchSafe}\``,
        },
      ],
    },
    {
      type: 'section',
      fields: [
        {
          type: 'mrkdwn',
          text: businessUrgencyMrkdwn,
        },
        { type: 'mrkdwn', text: `*Classification*\n${clsLabel}` },
        { type: 'mrkdwn', text: `*Confidence*\n${confStr}` },
        { type: 'mrkdwn', text: `*Suggested owner*\n${team}` },
        { type: 'mrkdwn', text: `*Suite manager*\n${suiteMgr}` },
        { type: 'mrkdwn', text: tierMrkdwn },
      ],
    },
  ];

  if (a.why_failed) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Why it failed*\n${slackMrkdwnSafe(slackTruncate(a.why_failed, SLACK_MRKDWN_MAX))}`,
      },
    });
  }

  if (a.pattern_memory) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Run memory / pattern*\n${slackMrkdwnSafe(slackTruncate(a.pattern_memory, 1200))}`,
      },
    });
  }

  if (a.fix_hint) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Developer direction*\n${slackMrkdwnSafe(slackTruncate(a.fix_hint, 1200))}`,
      },
    });
  }

  if (a.ai_next_step) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Next step*\n${slackMrkdwnSafe(slackTruncate(a.ai_next_step, 800))}`,
      },
    });
  }

  const automationMd = slackFormatAutomationBullets(a.agent_actions);
  if (automationMd) {
    blocks.push({ type: 'divider' });
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Automation & tickets*\n${automationMd}`,
      },
    });
  }

  if (a.test_uid) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: slackMrkdwnOpenInTestifyLine(
          batchLabel,
          a.test_uid,
          batchTypeOfRun,
        ),
      },
    });
  }

  const ccMrkdwn = slackManagerCcMrkdwnLine(
    a.suite_manager_name,
    a.suite_manager_slack_member_id,
  );
  if (ccMrkdwn) {
    blocks.push({
      type: 'context',
      elements: [{ type: 'mrkdwn', text: ccMrkdwn }],
    });
  }

  return { text: fallbackText, blocks };
}

/**
 * Threaded FailSense posts need Slack Web API (bot token + channel). Incoming webhooks
 * cannot reply in a thread because they do not return a parent `ts`.
 *
 * Token: FAILSENSE_SLACK_BOT_TOKEN, else SLACK_BOT_TOKEN.
 * Channel: FAILSENSE_SLACK_CHANNEL_ID, else FAILSENSE_SLACK_CHANNEL, else SLACK_CHANNEL_ID.
 * Accepts channel ID (C…), `#name`, or bare `name` (normalized to `#name`).
 */
function resolveTaapSlackThreadingTarget():
  | { token: string; channel: string }
  | null {
  const token =
    process.env.FAILSENSE_SLACK_BOT_TOKEN?.trim() ||
    process.env.SLACK_BOT_TOKEN?.trim() ||
    '';
  const rawChannel =
    process.env.FAILSENSE_SLACK_CHANNEL_ID?.trim() ||
    process.env.FAILSENSE_SLACK_CHANNEL?.trim() ||
    process.env.SLACK_CHANNEL_ID?.trim() ||
    '';
  if (!token || !rawChannel) return null;
  let channel = rawChannel;
  const looksLikeChannelId = /^[CG][A-Z0-9]{6,}$/i.test(channel);
  if (!looksLikeChannelId && !channel.startsWith('#')) {
    channel = `#${channel}`;
  }
  return { token, channel };
}

let loggedTaapSlackWebhookFallbackHint = false;

function mergeTaapWebhookPayload(
  parent: { text: string; blocks: Record<string, unknown>[] },
  thread: { text: string; blocks: Record<string, unknown>[] },
  analysis: FailSenseAnalysis,
  batchLabel: string,
  batchTypeOfRun?: string | null,
): { text: string; blocks: Record<string, unknown>[] } {
  const ccPlain = slackManagerCcPlainLine(
    analysis.suite_manager_name,
    analysis.suite_manager_slack_member_id,
  );
  const openPlain =
    analysis.test_uid ?
      slackPlainOpenInTestifyLine(batchLabel, analysis.test_uid, batchTypeOfRun)
    : '';
  const tail = [parent.text, openPlain, ccPlain].filter(Boolean).join('\n');
  const mergedBlocks = [...parent.blocks, ...thread.blocks].slice(0, 50);

  return { text: slackTruncate(tail, 400), blocks: mergedBlocks };
}

/** Write Jira browse URL to `test_results.sdet_task` so the batch UI shows the ticket. */
async function persistTaapSdetJiraLink(params: {
  resultUid: string;
  browseUrl: string;
  testName: string;
  errors: string[];
  agentActions?: string[];
}): Promise<void> {
  const { resultUid, browseUrl, testName, errors, agentActions } = params;
  try {
    const updated = await bulkUpdateTaapUiTestResults([resultUid], {
      sdet_task: browseUrl,
    });
    if (updated.length === 0) {
      logInfo(
        LogCategory.PSQL,
        `persistTaapSdetJiraLink: no row updated for result_uid=${resultUid} (${testName})`,
      );
      errors.push(
        `${testName}: Jira created but SDET link was not saved (result not found)`,
      );
      agentActions?.push('Testify SDET field not updated');
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logError(LogCategory.PSQL, `persistTaapSdetJiraLink failed: ${msg}`);
    errors.push(`${testName}: Failed to save SDET task to Testify — ${msg}`);
    agentActions?.push('Testify SDET link save failed');
  }
}

function mergeTaapHistoryJiraIntoAnalyses(
  analyses: FailSenseAnalysis[],
  inputs: TaapAgentInput[],
): void {
  const byKey = new Map(inputs.map((i) => [i.test_key, i]));
  for (const a of analyses) {
    const meta = byKey.get(a.test_key);
    if (!meta) continue;
    a.history_sdet_jira_trigger = meta.history_sdet_jira_trigger;
    a.current_sdet_task = meta.current_sdet_task ?? null;
    a.current_r_and_d_task = meta.current_r_and_d_task ?? null;
    a.current_root_cause = meta.current_root_cause ?? null;
  }
}

async function postTaapFailSenseSlack(
  a: FailSenseAnalysis,
  batchLabel: string,
  useTestChannel: boolean,
  batchTypeOfRun?: string | null,
): Promise<void> {
  const parent = buildTaapAgentSlackParentPayload(a, batchLabel, batchTypeOfRun);
  const thread = buildTaapAgentSlackThreadPayload(a, batchLabel, batchTypeOfRun);
  const botTarget = resolveTaapSlackThreadingTarget();

  if (botTarget) {
    const parentPost = await slackChatPostMessage({
      token: botTarget.token,
      channel: botTarget.channel,
      text: parent.text,
      blocks: parent.blocks,
    });
    if (parentPost.ok === false) {
      throw new Error(`Slack chat.postMessage (parent): ${parentPost.error}`);
    }
    const threadPost = await slackChatPostMessage({
      token: botTarget.token,
      channel: botTarget.channel,
      text: thread.text,
      blocks: thread.blocks,
      thread_ts: parentPost.ts,
    });
    if (threadPost.ok === false) {
      logError(
        LogCategory.APP,
        `FailSense Slack thread reply failed (${threadPost.error}); parent message posted.`,
      );
    }
    return;
  }

  if (!loggedTaapSlackWebhookFallbackHint) {
    loggedTaapSlackWebhookFallbackHint = true;
    logInfo(
      LogCategory.APP,
      'FailSense TAAP Slack: no bot token + channel — using incoming webhook (single long message). Add FAILSENSE_SLACK_BOT_TOKEN + FAILSENSE_SLACK_CHANNEL (or CHANNEL_ID) to post triage in a thread.',
    );
  }

  const payload = mergeTaapWebhookPayload(
    parent,
    thread,
    a,
    batchLabel,
    batchTypeOfRun,
  );
  const dedicated = process.env.FAILSENSE_SLACK_WEBHOOK_URL?.trim();
  if (dedicated) {
    await postSlackIncomingWebhookJson(dedicated, payload);
    return;
  }
  const url =
    useTestChannel ?
      process.env.TEST_RESULTS_CHANNEL_WEBHOOK_URL?.trim()
    : process.env.DEBUG_CHANNEL_WEBHOOK_URL?.trim();
  if (!url) {
    throw new Error(
      'Slack not configured: set FAILSENSE_SLACK_BOT_TOKEN + FAILSENSE_SLACK_CHANNEL_ID for threaded posts, or set FAILSENSE_SLACK_WEBHOOK_URL / DEBUG / TEST_RESULTS webhook URL',
    );
  }
  await postSlackIncomingWebhookJson(url, {
    ...payload,
    text: `[sdet-analytics] ${payload.text}`,
  });
}

/**
 * Strict SDET auto-Jira policy: create only for **Test Defect** or **Flaky Test**
 * (`test_defect` / `flaky_test`). No other `agent_classification` may auto-open SDET Jira.
 * (Human row triage "Test Defect" is handled separately in finalizeTaapAgent.)
 */
function shouldCreateTaapSdetJiraForAgentClassification(
  cls: AgentClassification | undefined,
): boolean {
  return cls === 'test_defect' || cls === 'flaky_test';
}

async function finalizeTaapAgent(
  batchUid: string,
  analyses: FailSenseAnalysis[],
  dryRun: boolean,
  errors: string[],
  batchTypeOfRun?: string | null,
): Promise<{ slackSent: number; jiraKeys: string[] }> {
  const agentJiraEnabled = isFailSenseAgentCreateJiraEnabled();
  const historySdetJiraEnabled =
    (process.env.FAILSENSE_HISTORY_SDET_JIRA ?? 'true').trim().toLowerCase() !==
      'false';
  const retryEnabled = process.env.FAILSENSE_AGENT_AUTO_RETRY_FLAKE === 'true';
  const useTestChannel = process.env.FAILSENSE_SLACK_USE_TEST_CHANNEL === 'true';
  let slackSent = 0;
  const jiraKeys: string[] = [];

  for (const a of analyses) {
    a.agent_actions = [];
    if (dryRun) {
      a.agent_actions.push(
        'Dry run — no Slack, Jira, or rerun.',
        agentJiraEnabled ?
          'Live: SDET Jira only when classification is test_defect or flaky_test (and links allow), or when human triage is Test Defect.'
        : 'Live: classification-based SDET task off (FAILSENSE_AGENT_CREATE_JIRA).',
        historySdetJiraEnabled ?
          'Live: history-based SDET Jira only when classification is test_defect or flaky_test (same strict rule).'
        : 'Live: history-based SDET task off (FAILSENSE_HISTORY_SDET_JIRA=false).',
        retryEnabled ?
          'Live: flaky reruns enabled.'
        : 'Live: flaky reruns off.',
      );
      a.action_taken = 'Dry run';
      continue;
    }

    const jiraCandidate =
      agentJiraEnabled &&
      shouldCreateTaapSdetJiraForAgentClassification(a.agent_classification);

    /** True after any automatic SDET issue was created this row (avoids duplicate creates). */
    let sdetJiraCreated = false;
    if (jiraCandidate) {
      const linkBlock = taapAutoSdetJiraBlockedByExistingLinks(
        a.current_sdet_task,
        a.current_r_and_d_task,
      );
      if (linkBlock.blocked) {
        a.agent_actions.push(linkBlock.message);
      } else {
        try {
          const title = `[FailSense Agent] ${a.test_name}`.slice(0, 220);
          const descLines = [
            a.why_failed || a.ai_summary || '',
            `Classification: ${a.agent_classification} (${a.confidence ?? 0}%)`,
            `Pattern: ${a.pattern_memory || '—'}`,
            `Fix hint: ${a.fix_hint || '—'}`,
            `Batch: ${batchUid} | Result: ${a.test_key}`,
          ];
          const j = await createSdetJiraTask({
            title,
            descriptionLines: descLines,
          });
          if (j) {
            jiraKeys.push(j.key);
            sdetJiraCreated = true;
            a.agent_actions.push(
              `SDET task: <${j.browseUrl}|${slackMrkdwnSafe(j.key)}>`,
            );
            a.current_sdet_task = j.browseUrl;
            await persistTaapSdetJiraLink({
              resultUid: a.test_key,
              browseUrl: j.browseUrl,
              testName: a.test_name,
              errors,
              agentActions: a.agent_actions,
            });
          } else {
            a.agent_actions.push(
              'SDET task not created (check Jira credentials)',
            );
          }
        } catch (e) {
          errors.push(`jira ${a.test_name}: ${(e as Error).message}`);
          a.agent_actions.push('SDET task creation failed (see server logs)');
        }
      }
    }

    const historyTrig = a.history_sdet_jira_trigger;
    const linkStateForHistory = taapAutoSdetJiraBlockedByExistingLinks(
      a.current_sdet_task,
      a.current_r_and_d_task,
    );
    if (
      historySdetJiraEnabled &&
      !sdetJiraCreated &&
      historyTrig &&
      shouldCreateTaapSdetJiraForAgentClassification(a.agent_classification)
    ) {
      if (!linkStateForHistory.blocked) {
        try {
          const title =
            `[FailSense / SDET] ${a.test_name} (${historyTrig.reason})`.slice(
              0,
              220,
            );
          const descLines = [
            'Automated follow-up: prior triage pattern matched.',
            historyTrig.detail,
            a.why_failed || a.ai_summary || '',
            `Pattern: ${a.pattern_memory || '—'}`,
            `Fix hint: ${a.fix_hint || '—'}`,
            `Batch: ${batchUid} | Result: ${a.test_key}`,
          ];
          const j = await createSdetJiraTask({
            title,
            descriptionLines: descLines,
          });
          if (j) {
            jiraKeys.push(j.key);
            sdetJiraCreated = true;
            a.agent_actions.push(
              `SDET follow-up: <${j.browseUrl}|${slackMrkdwnSafe(j.key)}> (history rule)`,
            );
            a.current_sdet_task = j.browseUrl;
            await persistTaapSdetJiraLink({
              resultUid: a.test_key,
              browseUrl: j.browseUrl,
              testName: a.test_name,
              errors,
              agentActions: a.agent_actions,
            });
          } else {
            a.agent_actions.push(
              'SDET follow-up task not created (check Jira credentials)',
            );
          }
        } catch (e) {
          errors.push(
            `jira history-sdet ${a.test_name}: ${(e as Error).message}`,
          );
          a.agent_actions.push('SDET history-rule task failed (see server logs)');
        }
      } else {
        a.agent_actions.push(
          `${linkStateForHistory.message} (history-based SDET rule)`,
        );
      }
    }

    const humanTestDefectTriage =
      agentJiraEnabled &&
      !sdetJiraCreated &&
      !taapAutoSdetJiraBlockedByExistingLinks(
        a.current_sdet_task,
        a.current_r_and_d_task,
      ).blocked &&
      a.current_root_cause?.trim() === TRIAGE_TEST_DEFECT;
    if (humanTestDefectTriage) {
      try {
        const title =
          `[FailSense / SDET] ${a.test_name} (human triage: ${TRIAGE_TEST_DEFECT})`.slice(
            0,
            220,
          );
        const descLines = [
          `Human triage: ${TRIAGE_TEST_DEFECT} on this result row.`,
          `Agent view: classification ${a.agent_classification} (${a.confidence ?? 0}% conf.)`,
          a.why_failed || a.ai_summary || '',
          `Pattern: ${a.pattern_memory || '—'}`,
          `Fix hint: ${a.fix_hint || '—'}`,
          `Batch: ${batchUid} | Result: ${a.test_key}`,
        ];
        const j = await createSdetJiraTask({
          title,
          descriptionLines: descLines,
        });
        if (j) {
          jiraKeys.push(j.key);
          sdetJiraCreated = true;
          a.agent_actions.push(
            `SDET task: <${j.browseUrl}|${slackMrkdwnSafe(j.key)}> (human triage: ${TRIAGE_TEST_DEFECT})`,
          );
          a.current_sdet_task = j.browseUrl;
          await persistTaapSdetJiraLink({
            resultUid: a.test_key,
            browseUrl: j.browseUrl,
            testName: a.test_name,
            errors,
            agentActions: a.agent_actions,
          });
        } else {
          a.agent_actions.push(
            'SDET task not created for human Test Defect triage (check Jira credentials)',
          );
        }
      } catch (e) {
        errors.push(
          `jira human-triage ${a.test_name}: ${(e as Error).message}`,
        );
        a.agent_actions.push(
          'SDET task (human triage) failed (see server logs)',
        );
      }
    }

    if (
      retryEnabled &&
      a.agent_classification === 'flaky_test' &&
      (a.confidence ?? 0) >= 65 &&
      a.test_uid
    ) {
      try {
        await rerunTests({ batchUid, testUids: [a.test_uid] });
        a.agent_actions.push('Batch rerun queued (flaky signal)');
      } catch (e) {
        a.agent_actions.push(
          `Rerun not queued: ${(e as Error).message}`,
        );
      }
    }

    let slackOk = false;
    try {
      await postTaapFailSenseSlack(a, batchUid, useTestChannel, batchTypeOfRun);
      slackSent += 1;
      slackOk = true;
    } catch (e) {
      const msg = (e as Error).message;
      errors.push(`slack ${a.test_name}: ${msg}`);
      a.agent_actions.push(`Slack delivery failed: ${slackTruncate(msg, 200)}`);
    }

    a.action_taken = [
      ...a.agent_actions,
      slackOk ? 'Slack notified' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  return { slackSent, jiraKeys };
}

export async function runFailSenseTaap(
  batchUid: string,
  opts?: { dryRun?: boolean; testUids?: string[] },
): Promise<FailSenseRunResult> {
  const dryRun = resolveDryRun(opts);
  const llmConfigured = isLlmConfigured();
  const batchRows = await db
    .select({
      startTime: uiTestsSchemaTestBatches.startTime,
      typeOfRun: uiTestsSchemaTestBatches.typeOfRun,
      environment: uiTestsSchemaTestBatches.environment,
      branch: uiTestsSchemaTestBatches.branch,
    })
    .from(uiTestsSchemaTestBatches)
    .where(eq(uiTestsSchemaTestBatches.uid, batchUid))
    .limit(1);
  const batch = batchRows[0];
  if (!batch?.startTime) {
    return {
      source: 'taap',
      batch_label: batchUid,
      analyses: [],
      jira_keys_created: [],
      slack_sent: 0,
      dry_run: dryRun,
      errors: ['Batch not found'],
      llm_configured: llmConfigured,
    };
  }
  const typeOfRun = batch.typeOfRun ?? null;
  const refTime = batch.startTime;

  let failed = await getTaapUiFailedTests(batchUid);
  const byTest = new Map<string, (typeof failed)[0]>();
  for (const row of failed) {
    const prev = byTest.get(row.test_uid);
    if (
      !prev ||
      new Date(row.end_time ?? 0).getTime() >=
        new Date(prev.end_time ?? 0).getTime()
    ) {
      byTest.set(row.test_uid, row);
    }
  }
  failed = [...byTest.values()];

  const testUidsRaw = opts?.testUids;
  const testUidsRequested = testUidsRaw !== undefined;
  const scopeUids =
    testUidsRaw?.filter(
      (u) => typeof u === 'string' && u.trim().length > 0,
    ) ?? [];

  if (testUidsRequested) {
    if (scopeUids.length === 0) {
      return {
        source: 'taap',
        batch_label: batchUid,
        analyses: [],
        jira_keys_created: [],
        slack_sent: 0,
        dry_run: dryRun,
        errors: [
          'No tests in scope — test_uids was empty. Omit test_uids for the full batch.',
        ],
        llm_configured: llmConfigured,
      };
    }
    const allowed = new Set(scopeUids.map((u) => u.trim()));
    failed = failed.filter((r) => allowed.has(r.test_uid));
  }

  const eligibleFailed = failed.filter((r) =>
    isFailSenseReviewEligible(r.mark_as_reviewed),
  );
  const skippedReviewed = failed.length - eligibleFailed.length;

  if (eligibleFailed.length === 0) {
    const errorsOut: string[] = [];
    if (skippedReviewed > 0) {
      errorsOut.unshift(
        `Skipped ${skippedReviewed} already-reviewed failure(s) (FailSense only runs on unreviewed / pending).`,
      );
    }
    return {
      source: 'taap',
      batch_label: batchUid,
      analyses: [],
      jira_keys_created: [],
      slack_sent: 0,
      dry_run: dryRun,
      errors: errorsOut,
      llm_configured: llmConfigured,
    };
  }

  const errs: string[] = [];
  const slimInputs: TaapAgentInput[] = [];

  for (const row of eligibleFailed) {
    const testName = row.test_name;
    let history: Awaited<
      ReturnType<typeof getTaapEliPlusUiTestFailureHistory>
    > = [];
    try {
      history = await getTaapEliPlusUiTestFailureHistory(
        testName,
        refTime,
        true,
        typeOfRun,
        null,
      );
    } catch (e) {
      errs.push(
        `history ${testName}: ${e instanceof Error ? e.message : String(e)}`,
      );
      continue;
    }
    const failedHist = history.filter((h) => h.passed === false);
    const lastFailSlice =
      failedHist.length > 0 ?
        failedHist.slice(0, AGENT_LAST_FAILURES_DETAIL)
      : [
          {
            result_uid: row.uid,
            batch_time: String(row.end_time ?? refTime),
            failure_message: row.failure_summary ?? null,
            failure_root_cause: row.failure_root_cause ?? null,
            root_cause: row.root_cause ?? null,
            assigned_to: row.assigned_to ?? null,
            passed: false as const,
          },
        ];
    const run_memory = history.slice(0, AGENT_MEMORY_RUNS).map((h) => ({
      result_uid: h.result_uid,
      batch_time: h.batch_time,
      passed: h.passed === true,
      root_cause: h.root_cause ?? null,
      excerpt: (h.failure_message ?? '').slice(0, 450),
    }));
    const pattern_memory = buildPatternMemory(run_memory);
    const stepHint =
      row.step_completed != null && row.total_steps != null ?
        `step ${row.step_completed}/${row.total_steps}`
      : null;
    let traceDigest: string | null = null;
    if (isFailSenseTraceFetchEnabled()) {
      const zipUrl = resolveTaapTraceZipHttpUrl(
        row.momentic_url,
        row.trace_url,
      );
      if (zipUrl) {
        const d = await fetchTaapPlaywrightTraceDigest(zipUrl);
        traceDigest = d.length > 0 ? d : null;
      }
    }
    const testLevel = deriveTaapTestLevelFromLabels(row.labels);
    slimInputs.push({
      test_key: row.uid,
      test_uid: row.test_uid,
      test_name: testName,
      suite: row.suite ?? '',
      product: row.product ?? '',
      last_failures: lastFailSlice.map((r) => ({
        result_uid: r.result_uid,
        batch_time: r.batch_time,
        root_cause: r.root_cause ?? null,
        failure_root_cause: r.failure_root_cause ?? null,
        assignee: r.assigned_to ?? null,
        failure_excerpt: (r.failure_message ?? '').slice(0, 1200),
      })),
      run_memory,
      pattern_memory,
      current_excerpt: (row.failure_summary ?? '').slice(0, 4000),
      step_hint: stepHint,
      trace_digest: traceDigest,
      test_level: testLevel,
      manager_name: row.manager_name ?? null,
      manager_slack_member_id: row.manager_slack_member_id ?? null,
      history_sdet_jira_trigger: computeHistorySdetJiraTrigger(
        history,
        row.uid,
      ),
      current_sdet_task: row.sdet_task ?? null,
      current_r_and_d_task: row.r_and_d_task ?? null,
      current_root_cause: row.root_cause ?? null,
    });
  }

  if (slimInputs.length === 0) {
    return {
      source: 'taap',
      batch_label: batchUid,
      analyses: [],
      jira_keys_created: [],
      slack_sent: 0,
      dry_run: dryRun,
      errors: errs,
      llm_configured: llmConfigured,
    };
  }

  if (!isLlmConfigured()) {
    const errorsOut: string[] = [
      'TAAP FailSense requires an LLM: set LLM_ENABLED=true, LLM_API_KEY, and LLM_BASE_URL.',
      ...errs,
    ];
    if (skippedReviewed > 0) {
      errorsOut.unshift(
        `Skipped ${skippedReviewed} already-reviewed failure(s) (FailSense only runs on unreviewed / pending).`,
      );
    }
    return {
      source: 'taap',
      batch_label: batchUid,
      analyses: [],
      jira_keys_created: [],
      slack_sent: 0,
      dry_run: dryRun,
      errors: errorsOut,
      llm_configured: false,
    };
  }

  const analyses: FailSenseAnalysis[] = [];
  let llmBatches = 0;
  try {
    for (let i = 0; i < slimInputs.length; i += CHUNK_SIZE) {
      const chunk = slimInputs.slice(i, i + CHUNK_SIZE);
      const part = await runLlmTaapAgentChunk(chunk);
      analyses.push(...part);
      llmBatches += 1;
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logError(LogCategory.APP, `FailSense TAAP LLM-only run failed: ${msg}`);
    const errorsOut: string[] = [...errs, msg];
    if (skippedReviewed > 0) {
      errorsOut.unshift(
        `Skipped ${skippedReviewed} already-reviewed failure(s) (FailSense only runs on unreviewed / pending).`,
      );
    }
    return {
      source: 'taap',
      batch_label: batchUid,
      analyses: [],
      jira_keys_created: [],
      slack_sent: 0,
      dry_run: dryRun,
      errors: errorsOut,
      llm_configured: true,
    };
  }

  mergeTaapHistoryJiraIntoAnalyses(analyses, slimInputs);
  reapplyTaapHumanTriageAndUrgency(analyses, slimInputs);

  const errors: string[] = [...errs];
  if (skippedReviewed > 0) {
    errors.unshift(
      `Skipped ${skippedReviewed} already-reviewed failure(s) (FailSense only runs on unreviewed / pending).`,
    );
  }

  const { slackSent, jiraKeys } = await finalizeTaapAgent(
    batchUid,
    analyses,
    dryRun,
    errors,
    typeOfRun,
  );

  await persistTaapAiRootCausesIfEnabled(analyses, slimInputs, dryRun);

  logInfo(
    LogCategory.APP,
    `FailSense TAAP agent: batch=${batchUid} tests=${analyses.length} slack=${slackSent} jira=${jiraKeys.length} dryRun=${dryRun} llmConfigured=${llmConfigured} llmChunks=${llmBatches}`,
  );

  const warnings = collectTaapJiraConfigWarnings(dryRun);
  if (
    !dryRun &&
    jiraKeys.length === 0 &&
    analyses.length > 0 &&
    warnings.length > 0
  ) {
    logInfo(
      LogCategory.APP,
      `FailSense TAAP: no Jira keys created — ${warnings.join(' | ')}`,
    );
  }

  return {
    source: 'taap',
    batch_label: batchUid,
    analyses,
    jira_keys_created: jiraKeys,
    slack_sent: slackSent,
    dry_run: dryRun,
    errors,
    warnings: warnings.length > 0 ? warnings : undefined,
    raw_llm_batches: llmBatches || undefined,
    llm_configured: llmConfigured,
  };
}

export async function runFailSenseLegacyUi(
  batchTime: string,
  opts?: { dryRun?: boolean },
): Promise<FailSenseRunResult> {
  const refNow = Date.now();
  const { getFailedUITestResults, getUITestFailureHistory } = await import(
    '../../crud/ui-test-results.js'
  );
  const failed = await getFailedUITestResults(batchTime);
  const byName = new Map<string, (typeof failed)[0]>();
  for (const row of failed) {
    const key = row.test_name;
    const prev = byName.get(key);
    if (!prev || Number(row.id) > Number(prev.id)) {
      byName.set(key, row);
    }
  }
  const rows = [...byName.values()];
  const errs: string[] = [];
  const inputs: CompactTestInput[] = [];
  let skippedReviewed = 0;

  for (const row of rows) {
    if (!isFailSenseReviewEligible(row.mark_as_reviewed)) {
      skippedReviewed += 1;
      continue;
    }
    const testName = row.test_name as string;
    const typeOfRun = row.type_of_run ?? null;
    const fp = fingerprint(row.failure_message ?? '');
    let history: Awaited<ReturnType<typeof getUITestFailureHistory>> = [];
    try {
      history = await getUITestFailureHistory(
        testName,
        batchTime,
        true,
        false,
        false,
        false,
        typeOfRun,
        null,
      );
    } catch (e) {
      errs.push(
        `history ${testName}: ${e instanceof Error ? e.message : String(e)}`,
      );
      continue;
    }
    const failedHist = history.filter((h) => h.passed === false);
    inputs.push(
      buildInputsFromFailedHist(
        failedHist.map((h) => ({
          batch_time: h.batch_time,
          failure_message: h.failure_message,
          root_cause: h.root_cause,
          failed_method: h.failed_method,
          assigned_to: h.assigned_to,
          sdet_task: h.sdet_task,
          r_and_d_task: h.r_and_d_task,
          passed: h.passed,
        })),
        {
          test_key: String(row.id),
          test_name: testName,
          source: 'legacy_ui',
          failure_snippet: (row.failure_message ?? '').slice(0, 2000),
          step_hint: row.failed_method ?
            String(row.failed_method).slice(0, 200)
          : null,
        },
        refNow,
        fp,
      ),
    );
  }

  const result = await finalizeFailSense(inputs, batchTime, 'legacy_ui', opts);
  if (skippedReviewed > 0) {
    result.errors.unshift(
      `Skipped ${skippedReviewed} already-reviewed failure(s) (FailSense only runs on unreviewed / pending).`,
    );
  }
  result.errors.unshift(...errs);
  return result;
}

export async function runFailSenseApi(
  batchTime: string,
  opts?: { dryRun?: boolean },
): Promise<FailSenseRunResult> {
  const refNow = Date.now();
  const { getFailedAPITestResults, getAPITestFailureHistory } = await import(
    '../../crud/api-test-results.js'
  );
  const failed = await getFailedAPITestResults(batchTime);
  const byName = new Map<string, (typeof failed)[0]>();
  for (const row of failed) {
    const key = row.test_name;
    const prev = byName.get(key);
    if (!prev || Number(row.id) > Number(prev.id)) {
      byName.set(key, row);
    }
  }
  const rows = [...byName.values()];
  const errs: string[] = [];
  const inputs: CompactTestInput[] = [];
  let skippedReviewed = 0;

  for (const row of rows) {
    if (!isFailSenseReviewEligible(row.mark_as_reviewed)) {
      skippedReviewed += 1;
      continue;
    }
    const testName = row.test_name as string;
    const typeOfRun = row.type_of_run ?? null;
    const fp = fingerprint(row.failure_message ?? '');
    let history: Awaited<ReturnType<typeof getAPITestFailureHistory>> = [];
    try {
      history = await getAPITestFailureHistory(testName, batchTime, typeOfRun);
    } catch (e) {
      errs.push(
        `history ${testName}: ${e instanceof Error ? e.message : String(e)}`,
      );
      continue;
    }
    const failedHist = history.filter((h) => h.passed === false);
    const stepHint = row.endpoint ?
      `endpoint: ${row.endpoint}`.slice(0, 200)
    : null;
    inputs.push(
      buildInputsFromFailedHist(
        failedHist.map((h) => ({
          batch_time: h.batch_time,
          failure_message: h.failure_message,
          root_cause: h.root_cause,
          assigned_to: h.assigned_to,
          sdet_task: h.sdet_task,
          r_and_d_task: h.r_and_d_task,
          passed: h.passed,
        })),
        {
          test_key: String(row.id),
          test_name: testName,
          source: 'api',
          failure_snippet: (row.failure_message ?? '').slice(0, 2000),
          step_hint: stepHint,
        },
        refNow,
        fp,
      ),
    );
  }

  const result = await finalizeFailSense(inputs, batchTime, 'api', opts);
  if (skippedReviewed > 0) {
    result.errors.unshift(
      `Skipped ${skippedReviewed} already-reviewed failure(s) (FailSense only runs on unreviewed / pending).`,
    );
  }
  result.errors.unshift(...errs);
  return result;
}
