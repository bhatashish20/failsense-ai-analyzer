import { useEffect, useId } from 'react';
import './failure-intelligence-modal.css';

function NetworkIcon({ className }) {
  return (
    <svg
      className={className}
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.75'
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden
    >
      <circle cx='12' cy='5' r='2.5' />
      <circle cx='5' cy='18' r='2.5' />
      <circle cx='19' cy='18' r='2.5' />
      <path d='M12 7.5v3M10.5 14l-4 2M13.5 14l4 2' />
    </svg>
  );
}

const WAVE_PERIOD = 96;

/** Seamless scrolling teal waves + glow (running state). */
function RunningWaveform({ className }) {
  const rid = useId().replace(/:/g, '');
  const glowA = `fi-wg-a-${rid}`;
  const glowB = `fi-wg-b-${rid}`;
  const gradA = `fi-wgr-a-${rid}`;
  const gradB = `fi-wgr-b-${rid}`;

  const pathPrimary =
    'M0 14 C16 4 32 24 48 14 S80 4 96 14';
  const pathSecondary =
    'M0 17 C16 7 32 27 48 17 S80 7 96 17';

  return (
    <div
      className={['fi-modal-wave-wrap', className].filter(Boolean).join(' ')}
      aria-hidden
    >
      <svg
        className='fi-modal-wave-svg'
        viewBox='0 0 96 28'
        preserveAspectRatio='xMidYMid meet'
      >
        <defs>
          <filter
            id={glowA}
            x='-40%'
            y='-40%'
            width='180%'
            height='180%'
          >
            <feGaussianBlur stdDeviation='1.15' result='b' />
            <feMerge>
              <feMergeNode in='b' />
              <feMergeNode in='SourceGraphic' />
            </feMerge>
          </filter>
          <filter
            id={glowB}
            x='-40%'
            y='-40%'
            width='180%'
            height='180%'
          >
            <feGaussianBlur stdDeviation='0.85' result='b2' />
            <feMerge>
              <feMergeNode in='b2' />
              <feMergeNode in='SourceGraphic' />
            </feMerge>
          </filter>
          <linearGradient id={gradA} x1='0' y1='0' x2='1' y2='0'>
            <stop offset='0%' stopColor='#0d9488' />
            <stop offset='45%' stopColor='#5eead4' />
            <stop offset='100%' stopColor='#2dd4bf' />
          </linearGradient>
          <linearGradient id={gradB} x1='1' y1='0' x2='0' y2='0'>
            <stop offset='0%' stopColor='#14b8a6' stopOpacity='0.35' />
            <stop offset='50%' stopColor='#99f6e4' stopOpacity='0.9' />
            <stop offset='100%' stopColor='#0f766e' stopOpacity='0.4' />
          </linearGradient>
        </defs>

        <g filter={`url(#${glowB})`} opacity='0.55'>
          <g>
            <animateTransform
              attributeName='transform'
              type='translate'
              from='0 0'
              to={`-${WAVE_PERIOD} 0`}
              dur='3.4s'
              repeatCount='indefinite'
            />
            <path
              d={pathSecondary}
              fill='none'
              stroke={`url(#${gradB})`}
              strokeWidth='1.5'
              strokeLinecap='round'
            />
            <path
              d={pathSecondary}
              fill='none'
              stroke={`url(#${gradB})`}
              strokeWidth='1.5'
              strokeLinecap='round'
              transform={`translate(${WAVE_PERIOD} 0)`}
            />
          </g>
        </g>

        <g filter={`url(#${glowA})`}>
          <g>
            <animateTransform
              attributeName='transform'
              type='translate'
              from='0 0'
              to={`-${WAVE_PERIOD} 0`}
              dur='2.35s'
              repeatCount='indefinite'
            />
            <path
              d={pathPrimary}
              fill='none'
              stroke={`url(#${gradA})`}
              strokeWidth='2.25'
              strokeLinecap='round'
            />
            <path
              d={pathPrimary}
              fill='none'
              stroke={`url(#${gradA})`}
              strokeWidth='2.25'
              strokeLinecap='round'
              transform={`translate(${WAVE_PERIOD} 0)`}
            />
          </g>
        </g>
      </svg>
    </div>
  );
}

/**
 * Full-screen overlay: running state (spinner) or digest after Run AI Enforcer.
 */
export function FailureIntelligenceModal({
  open,
  phase,
  digest,
  errorMessage,
  onClose,
}) {
  useEffect(() => {
    if (!open || phase !== 'running') return;
    const onKey = (e) => {
      if (e.key === 'Escape') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, phase]);

  useEffect(() => {
    if (!open || phase === 'running') return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, phase, onClose]);

  if (!open) return null;

  const running = phase === 'running';
  const errored = phase === 'error';
  const showDigest = phase === 'complete' && digest;

  return (
    <div
      className='fi-modal-overlay'
      role='presentation'
      onClick={running ? undefined : onClose}
    >
      <div
        className={`fi-modal${running ? ' fi-modal--running' : ''}`}
        role='dialog'
        aria-modal='true'
        aria-labelledby='fi-modal-title'
        aria-busy={running}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`fi-modal-head${running ? ' fi-modal-head--running' : ''}`}
        >
          {running ?
            <>
              <div className='fi-modal-running-main'>
                <div className='fi-modal-title-row'>
                  <NetworkIcon className='fi-modal-icon fi-modal-icon--running' />
                  <div className='fi-modal-titles'>
                    <h2 id='fi-modal-title' className='fi-modal-title'>
                      AI Enforcer Running...
                    </h2>
                    <p className='fi-modal-sub fi-modal-sub--running'>
                      Analyzing unreviewed failures and identifying root causes.
                    </p>
                  </div>
                </div>
                <RunningWaveform className='fi-modal-wave' />
              </div>
              <div className='fi-modal-running-foot' aria-hidden />
            </>
          : <>
              <div className='fi-modal-title-row'>
                <NetworkIcon className='fi-modal-icon' />
                <div className='fi-modal-titles'>
                  <h2 id='fi-modal-title' className='fi-modal-title'>
                    Run AI Enforcer
                  </h2>
                  <p className='fi-modal-sub'>
                    {errored ?
                      'Something went wrong.'
                    : 'Analysis complete. Summary below — detailed triage is on each test row.'}
                  </p>
                </div>
              </div>
            </>
          }
        </div>

        <div className='fi-modal-body'>
          {errored && errorMessage ? (
            <p className='fi-modal-err'>{errorMessage}</p>
          ) : null}
          {showDigest ? (
            <>
              <div className='fi-modal-digest'>
                <div className='fi-modal-section'>
                  <div className='fi-modal-section-rule'>
                    <span>Failsense analysis</span>
                  </div>
                  {digest.totalAnalyzed === 0 ? (
                    <p className='fi-modal-digest-v fi-modal-analysis-note'>
                      {digest.analysisNote}
                    </p>
                  ) : (
                    <>
                      <p className='fi-modal-total-line'>
                        Total Failures Analyzed: {digest.totalAnalyzed}
                      </p>
                      <ul className='fi-modal-class-list'>
                        <li>Product bugs: {digest.productBugs}</li>
                        <li>Data issues: {digest.dataIssues}</li>
                        <li>Flaky tests: {digest.flakyTests}</li>
                        <li>Test defects (automation): {digest.testDefects}</li>
                        <li>Environment issues: {digest.environmentIssues}</li>
                        <li>Performance / slowness: {digest.performanceIssues}</li>
                        <li>Needs triage (unknown): {digest.unknownTriage}</li>
                      </ul>
                    </>
                  )}
                </div>

                <div className='fi-modal-section'>
                  <div className='fi-modal-section-rule'>
                    <span>Action</span>
                  </div>
                  <p className='fi-modal-digest-v fi-modal-action-line'>
                    Slack (per analyzed failure):{' '}
                    {digest.slackNotificationsSent}
                  </p>
                  <p className='fi-modal-digest-v fi-modal-action-line'>
                    Jira Tickets Created: {digest.jiraTicketsCreated}
                  </p>
                </div>
              </div>
              {digest.warnings?.length ? (
                <div className='fi-modal-warn' role='alert'>
                  <div className='fi-modal-section-rule'>
                    <span>Jira / configuration</span>
                  </div>
                  <ul className='fi-modal-warn-list'>
                    {digest.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {digest.footnote ? (
                <p className='fi-modal-footnote'>{digest.footnote}</p>
              ) : null}
            </>
          ) : null}
        </div>

        {!running ? (
          <div className='fi-modal-actions'>
            <button type='button' className='fi-modal-ok' onClick={onClose}>
              OK
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
