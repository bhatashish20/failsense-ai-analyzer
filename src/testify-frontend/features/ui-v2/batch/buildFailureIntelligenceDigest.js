/**
 * Builds the Run AI Enforcer modal digest (Failsense analysis / Action).
 * `analysisNote` is only set when there are zero analyses (empty / error hint).
 *
 * Classification counts use the same effective triage as the row UI: Testify
 * `current_root_cause` and DEV Jira when root is empty, then `agent_classification`.
 *
 * @param {object} data - FailSense API response body
 * @returns {{
 *   totalAnalyzed: number,
 *   productBugs: number,
 *   dataIssues: number,
 *   flakyTests: number,
 *   testDefects: number,
 *   environmentIssues: number,
 *   performanceIssues: number,
 *   unknownTriage: number,
 *   otherClassifications: number,
 *   slackNotificationsSent: number,
 *   jiraTicketsCreated: number,
 *   dryRun: boolean,
 *   analysisNote: string | null,
 *   footnote: string | null,
 *   warnings: string[],
 * }}
 */
function hasLinkedJiraField(v) {
  return String(v ?? '').trim().length > 0;
}

/** Align with backend `mapUiRootCauseLabelToAgentClassification`. */
function mapUiRootCauseToAgentClass(label) {
  if (label == null || label === '') return null;
  const key = String(label).trim().toLowerCase();
  if (!key || key === 'unassigned' || key === '—') return null;
  if (key === 'bug' || key === 'product bug') return 'product_bug';
  if (key === 'test defect') return 'test_defect';
  if (key === 'environment issue' || key === 'env issue') {
    return 'environment_issue';
  }
  if (key === 'data issue') return 'data_issue';
  if (key === 'slowness') return 'performance_issue';
  if (key === 'intended product change') return 'product_bug';
  return null;
}

function effectiveClassificationForDigest(a) {
  const human = mapUiRootCauseToAgentClass(a.current_root_cause);
  if (human) return human;
  const cur = String(a.current_root_cause ?? '').trim();
  if (
    hasLinkedJiraField(a.current_r_and_d_task) &&
    (!cur || cur === 'Unassigned')
  ) {
    return 'product_bug';
  }
  if (a.agent_classification) return a.agent_classification;
  if (a.agentClassification) return a.agentClassification;
  const ft = String(a.failure_type || '')
    .toLowerCase()
    .replace(/\s+/g, '_');
  if (ft.includes('data')) return 'data_issue';
  if (ft.includes('flaky')) return 'flaky_test';
  if (ft.includes('product') && ft.includes('bug')) return 'product_bug';
  if (ft.includes('bug')) return 'product_bug';
  if (ft.includes('env')) return 'environment_issue';
  if (ft.includes('slow') || ft.includes('performance')) {
    return 'performance_issue';
  }
  if (ft.includes('test') && ft.includes('issue') && !ft.includes('data')) {
    return 'test_defect';
  }
  return 'unknown';
}

export function buildFailureIntelligenceDigest(data) {
  const analyses = data?.analyses || [];
  const n = analyses.length;
  const slackPerInvestigation = data?.slack_sent ?? 0;
  const jiraN = Array.isArray(data?.jira_keys_created)
    ? data.jira_keys_created.length
    : 0;
  const dryRun = Boolean(data?.dry_run);
  const warnings = Array.isArray(data?.warnings)
    ? data.warnings.filter((x) => typeof x === 'string' && x.trim())
    : [];

  const footnote = data?.llm_configured
    ? `LLM triage (${data.raw_llm_batches ?? 0} request chunk${(data.raw_llm_batches ?? 0) === 1 ? '' : 's'}).`
    : 'Heuristic triage (LLM not configured on server).';

  const countBucket = () => {
    let d = 0;
    let f = 0;
    let b = 0;
    let td = 0;
    let env = 0;
    let perf = 0;
    let unk = 0;
    for (const a of analyses) {
      const k = effectiveClassificationForDigest(a);
      if (k === 'data_issue') d++;
      else if (k === 'flaky_test') f++;
      else if (k === 'product_bug') b++;
      else if (k === 'test_defect') td++;
      else if (k === 'environment_issue') env++;
      else if (k === 'performance_issue') perf++;
      else unk++;
    }
    return { d, f, b, td, env, perf, unk };
  };

  if (n === 0) {
    return {
      totalAnalyzed: 0,
      productBugs: 0,
      dataIssues: 0,
      flakyTests: 0,
      testDefects: 0,
      environmentIssues: 0,
      performanceIssues: 0,
      unknownTriage: 0,
      otherClassifications: 0,
      slackNotificationsSent: slackPerInvestigation,
      jiraTicketsCreated: jiraN,
      dryRun,
      analysisNote:
        (data?.errors || []).filter(Boolean).join(' ') ||
        'No investigations returned. Adjust filters or confirm failures are eligible (e.g. not all reviewed).',
      footnote: dryRun
        ? `${footnote} Dry run — no live Slack/Jira sends.`
        : footnote,
      warnings,
    };
  }

  const { d, f, b, td, env, perf, unk } = countBucket();
  const otherClassifications = td + env + perf + unk;

  let footnoteOut = footnote;
  if (dryRun) {
    footnoteOut = `${footnote} Dry run — Slack/Jira counts may be simulated.`;
  }

  return {
    totalAnalyzed: n,
    productBugs: b,
    dataIssues: d,
    flakyTests: f,
    testDefects: td,
    environmentIssues: env,
    performanceIssues: perf,
    unknownTriage: unk,
    otherClassifications,
    slackNotificationsSent: slackPerInvestigation,
    jiraTicketsCreated: jiraN,
    dryRun,
    analysisNote: null,
    footnote: footnoteOut,
    warnings,
  };
}
