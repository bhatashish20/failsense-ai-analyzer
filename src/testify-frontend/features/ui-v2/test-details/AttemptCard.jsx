import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AssignmentPanel from '../../../components/shared/AssignmentPanel';
import { formatDuration } from '../../../utils/formatDuration.js';

const getAttemptStatus = (attempt) => {
  if (attempt.passed === true) return 'passed';
  if (attempt.passed === false) return 'failed';
  if (attempt.start_time) return 'running';
  if (attempt.dispatched_at) return 'dispatched';
  return 'queued';
};

const STATUS_LABELS = {
  queued: 'QUEUED',
  dispatched: 'DISPATCHED',
  running: 'RUNNING',
  passed: 'PASSED',
  failed: 'FAILED',
};

/**
 * Step progress for UI 2.0 tests (`total_steps` / `step_completed` from API).
 * Total comes from the test_results row only. No bar when total is blank; completed defaults null to 0.
 */
const AttemptStepProgress = ({ attempt }) => {
  const totalRaw = attempt.total_steps ?? attempt.totalSteps ?? null;
  if (totalRaw === null || totalRaw === '') {
    return null;
  }
  const total = Number(totalRaw);
  if (!Number.isFinite(total) || total <= 0) {
    return null;
  }

  const doneRaw = attempt.step_completed ?? attempt.stepCompleted ?? null;
  let completed = 0;
  if (doneRaw !== null && doneRaw !== '') {
    const n = Number(doneRaw);
    if (Number.isFinite(n)) {
      completed = n;
    }
  }
  const completedClamped = Math.min(total, Math.max(0, completed));
  const pct = Math.min(100, (completedClamped / total) * 100);
  const label = `${completedClamped} / ${total}`;

  return (
    <div
      className='attempt-step-progress'
      aria-label={`Test progress: ${label}`}
    >
      <div className='attempt-step-progress-track' role='presentation'>
        <div
          className='attempt-step-progress-fill'
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className='attempt-step-progress-label'>{label}</span>
    </div>
  );
};

export const AttemptCard = ({
  attempt,
  attemptNumber,
  canEdit,
  bulkUpdateEndpoint,
  navigate,
  batchTimeFromUrl,
  onUpdate,
  onOpenRootCause,
  formatMetaDate,
  formatMetaTime,
  getTraceUrl,
  defaultExpanded = true,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [tooltipPos, setTooltipPos] = useState(null);
  const timestampRef = useRef(null);
  const status = getAttemptStatus(attempt);
  const isFailed = status === 'failed';
  const traceUrl = getTraceUrl(attempt);

  const showTooltip = useCallback(() => {
    if (!timestampRef.current) return;
    const rect = timestampRef.current.getBoundingClientRect();
    setTooltipPos({
      top: rect.bottom + 6,
      right: window.innerWidth - rect.right,
    });
  }, []);

  const hideTooltip = useCallback(() => setTooltipPos(null), []);

  const fmt = (ts) =>
    ts ? `${formatMetaDate(ts)} ${formatMetaTime(ts)}` : null;
  const startStr = fmt(attempt.start_time);
  const endStr = fmt(attempt.end_time);
  const queuedStr = fmt(attempt.queued_time);
  const dispatchedStr = fmt(attempt.dispatched_at);
  const durationStr = attempt.duration
    ? formatDuration(attempt.duration)
    : null;

  const headerContent = (
    <>
      <div className='attempt-header-left'>
        <span className={`attempt-status-badge ${status}`}>
          {STATUS_LABELS[status]}
        </span>
        <span className='attempt-number'>Attempt {attemptNumber}</span>
        {traceUrl && (
          <a
            href={traceUrl}
            target='_blank'
            rel='noopener noreferrer'
            className='attempt-header-trace'
            title='Open trace in a new tab'
            onClick={(e) => e.stopPropagation()}
          >
            Open Trace
          </a>
        )}
      </div>
      {/* <div className='attempt-header-progress-slot'>
        <AttemptStepProgress attempt={attempt} />
      </div> */}
      <div className='attempt-header-right'>
        <span
          ref={timestampRef}
          className='attempt-run-summary'
          onMouseEnter={showTooltip}
          onMouseLeave={hideTooltip}
        >
          {startStr && endStr ? `${startStr} → ${endStr}` : startStr || '—'}
          {durationStr && (
            <span className='attempt-duration-badge'>({durationStr})</span>
          )}
        </span>
        <span
          className={`attempt-chevron ${expanded ? 'expanded' : ''}`}
          style={!isFailed ? { visibility: 'hidden' } : undefined}
        >
          <svg
            width='16'
            height='16'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
          >
            <polyline points='6 9 12 15 18 9'></polyline>
          </svg>
        </span>
      </div>
    </>
  );

  return (
    <>
      <div className={`attempt-card attempt-${status}`}>
        {isFailed ? (
          <button
            type='button'
            className='attempt-header'
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
          >
            {headerContent}
          </button>
        ) : (
          <div className='attempt-header attempt-header-static'>
            {headerContent}
          </div>
        )}

        {isFailed && expanded && (
          <div className='attempt-body'>
            <div className='attempt-failure-section'>
              <div className='failure-blocks'>
                <div className='failure-block failure-block-with-resources'>
                  <h6 className='failure-block-label'>Failure Message</h6>
                  <p className='lead'>{attempt.failure_summary || 'None'}</p>
                  {attempt.failure_root_cause && (
                    <div className='failure-buttons-cell attempt-rca-cell'>
                      <button
                        type='button'
                        className='button small secondary attempt-rca-btn'
                        onClick={onOpenRootCause}
                      >
                        View Root Cause Analysis
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className='attempt-assignment-full'>
              <AssignmentPanel
                details={attempt}
                onUpdate={onUpdate}
                canEdit={canEdit}
                bulkUpdateEndpoint={bulkUpdateEndpoint}
                navigate={navigate}
                batchTimeFromUrl={batchTimeFromUrl}
              />
            </div>
          </div>
        )}
      </div>

      {tooltipPos &&
        createPortal(
          <div
            className='attempt-timestamp-tooltip visible'
            style={{ top: tooltipPos.top, right: tooltipPos.right }}
          >
            {queuedStr && (
              <span className='tooltip-row'>
                <span className='tooltip-label'>Queued:</span> {queuedStr}
              </span>
            )}
            {dispatchedStr && (
              <span className='tooltip-row'>
                <span className='tooltip-label'>Dispatched:</span>{' '}
                {dispatchedStr}
              </span>
            )}
            {startStr && (
              <span className='tooltip-row'>
                <span className='tooltip-label'>Started:</span> {startStr}
              </span>
            )}
            {endStr && (
              <span className='tooltip-row'>
                <span className='tooltip-label'>Ended:</span> {endStr}
              </span>
            )}
            {durationStr && (
              <span className='tooltip-row'>
                <span className='tooltip-label'>Duration:</span> {durationStr}
              </span>
            )}
          </div>,
          document.body,
        )}
    </>
  );
};
