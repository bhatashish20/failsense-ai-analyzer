import React from 'react';

function classificationLabel(c) {
  if (!c) return null;
  const map = {
    product_bug: 'Product bug',
    test_defect: 'Test defect',
    flaky_test: 'Flaky test',
    environment_issue: 'Environment',
    performance_issue: 'Performance / slowness',
    data_issue: 'Data',
    unknown: 'Unknown',
  };
  return map[c] || c.replace(/_/g, ' ');
}

/** Match backend `mapUiRootCauseLabelToAgentClassification` for row-level triage badge. */
function uiRootCauseToAgentClass(label) {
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

/**
 * TAAP (UI 2.0) agent card + legacy 3-column fallback for other surfaces.
 */
export function FailSenseColumns({ testId, overlay, humanRootCause }) {
  const o = overlay?.[String(testId)];
  const summary = o?.aiSummary ?? o?.failureType ?? '—';
  const nextStep = o?.aiNextStep ?? '—';
  const outcome =
    o?.actionTaken && o.actionTaken !== '—' ? o.actionTaken : null;
  const isAgent =
    o?.agentClassification ||
    o?.priority ||
    o?.whyFailed ||
    o?.confidence != null ||
    o?.testLevel ||
    o?.slackUrgency;

  if (isAgent) {
    const pri = o?.priority ?? 'medium';
    const humanCls = uiRootCauseToAgentClass(humanRootCause);
    const effectiveAgentCls = humanCls ?? o?.agentClassification;
    const cls = classificationLabel(effectiveAgentCls);
    const conf =
      o?.confidence != null && o?.confidence !== '' ? `${o.confidence}%` : '—';
    const urg = o?.slackUrgency;
    /** Slack + card: urgency from classification (bug→Urgent, flaky→Medium), not L1–L3 tier. */
    const urgencyClass =
      urg === 'Urgent' ? 'high'
      : urg === 'High' ? 'high'
      : 'medium';
    const triageNote =
      humanCls &&
      o?.agentClassification &&
      humanCls !== o.agentClassification ?
        `Row triage: ${String(humanRootCause).trim()}. AI classification differed — card shows triage.`
      : null;
    const primaryBadgeText =
      urg ?
        `${urg}${o.testLevel ? ` · ${o.testLevel}` : ''}`
      : pri === 'high'
        ? 'High impact'
        : pri === 'low'
          ? 'Lower impact'
          : 'Medium';
    return (
      <div className='fail-sense-agent' aria-label='FailSense investigation agent'>
        <div className='fail-sense-agent-top'>
          <span
            className={`fail-sense-pri fail-sense-pri-${urg ? urgencyClass : pri}`}
            data-priority={urg ? urgencyClass : pri}
            title={
              urg ?
                `Investigation urgency (agent): ${urg}. L1–L3 is coverage tier only.`
              : 'Agent priority (keyword / LLM).'
            }
          >
            {primaryBadgeText}
          </span>
          {cls ?
            <span className='fail-sense-tag' title={triageNote || undefined}>
              {cls}
            </span>
          : null}
          <span className='fail-sense-conf'>{conf} confidence</span>
        </div>
        <p className='fail-sense-agent-line fail-sense-agent-summary'>{summary}</p>
        {o?.whyFailed ?
          <p className='fail-sense-agent-line'>
            <span className='fail-sense-k'>Why</span>{' '}
            {o.whyFailed}
          </p>
        : null}
        {o?.patternMemory ?
          <p className='fail-sense-agent-line fail-sense-agent-muted'>
            <span className='fail-sense-k'>Pattern</span>{' '}
            {o.patternMemory}
          </p>
        : null}
        {o?.fixHint ?
          <p className='fail-sense-agent-line'>
            <span className='fail-sense-k'>Fix direction</span>{' '}
            {o.fixHint}
          </p>
        : null}
        <div className='fail-sense-agent-foot'>
          <span className='fail-sense-k'>Owner</span> {o?.suggestedTeam || o?.owner || '—'}
          <span className='fail-sense-dot'>·</span>
          <span className='fail-sense-k'>Next</span> {nextStep}
          {outcome ?
            <>
              <span className='fail-sense-dot'>·</span>
              <span className='fail-sense-outcome'>{outcome}</span>
            </>
          : null}
        </div>
      </div>
    );
  }

  return (
    <div className='fail-sense-columns' aria-label='FailSense AI triage'>
      <div className='fail-sense-cell fail-sense-cell-summary'>
        <span className='fail-sense-h'>AI summary</span>
        <span className='fail-sense-v'>{summary}</span>
      </div>
      <div className='fail-sense-cell'>
        <span className='fail-sense-h'>Owner</span>
        <span className='fail-sense-v'>{o?.owner ?? '—'}</span>
      </div>
      <div className='fail-sense-cell'>
        <span className='fail-sense-h'>Next step</span>
        <span className='fail-sense-v'>
          {nextStep}
          {outcome ?
            <span className='fail-sense-outcome'> · {outcome}</span>
          : null}
        </span>
      </div>
    </div>
  );
}
