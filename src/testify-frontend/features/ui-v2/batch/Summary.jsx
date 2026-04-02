import React from 'react';
import StartTimeInfoTooltip from '../../../components/shared/StartTimeInfoTooltip';
import { useUserPreferences } from '../../../context/UserPreferencesContext';
import '../../../styles/ui/failed-tests-summary.css';
import '../../../styles/shared/test-runs-table.css';
import { formatTimestampForDisplayWithZone } from '../../../utils/formatStartTimeWithTimezones';
import './summary.css';

export const Summary = ({ summaryInfo }) => {
  const { preferences } = useUserPreferences();
  const displayTimeZone =
    preferences.displayTimeZone === undefined ||
    preferences.displayTimeZone === null
      ? null
      : preferences.displayTimeZone;
  const getProgressBarColor = (progress) => {
    if (progress === 100)
      return 'linear-gradient(90deg, var(--color-green-300), var(--color-green-300))';
    return 'var(--color-yellow-gradient)';
  };

  const getPassRateColor = (passRate) => {
    if (passRate >= 95) return 'var(--color-green-100)';
    return 'var(--color-red-100)';
  };

  const getPassRateBorderColor = (passRate) => {
    if (passRate >= 95) return 'var(--color-green-200)';
    return 'var(--color-red-200)';
  };

  const getReviewedRateColor = (pct) => {
    if (pct >= 100) return 'var(--color-green-100)';
    return 'var(--color-red-100)';
  };

  const getReviewedRateBorderColor = (pct) => {
    if (pct >= 100) return 'var(--color-green-200)';
    return 'var(--color-red-200)';
  };

  if (!summaryInfo) return null;

  const {
    batchStartTime,
    environment,
    typeOfRun,
    branch,
    testsInBatch,
    testsQueued,
    testsDispatched,
    testsRunning,
    testsPassed,
    testsFailed,
    testsRerunning,
    reviewedCount,
    reviewedPercentage,
    assignedCount,
    progressBar,
    officialPassRate,
    testRunDuration,
  } = summaryInfo;

  const { date, time, zoneLabel } = formatTimestampForDisplayWithZone(
    batchStartTime,
    displayTimeZone,
  );

  const formatNumber = (value) => {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return '0';
    return numericValue.toLocaleString();
  };

  const safeProgress = (() => {
    const numericValue = Number(progressBar ?? 0);
    if (!Number.isFinite(numericValue)) return 0;
    return Math.min(Math.max(numericValue, 0), 100);
  })();

  const displayProgress = Math.floor(safeProgress);

  const normalizedOfficialPassRate = (() => {
    const numericValue = Number(officialPassRate ?? 0);
    return Number.isFinite(numericValue) ? numericValue : 0;
  })();

  const testsFailedNum = Number(testsFailed ?? 0);
  const isReviewedRateNotApplicable =
    !Number.isFinite(testsFailedNum) || testsFailedNum === 0;

  const normalizedReviewedPercentage = (() => {
    const numericValue = Number(reviewedPercentage ?? 0);
    return Number.isFinite(numericValue) ? numericValue : 0;
  })();

  const reviewedRateLabelClass =
    !isReviewedRateNotApplicable && normalizedReviewedPercentage < 100
      ? 'reviewed-warning'
      : '';

  const pipelineItems = [
    { label: 'Queued', value: testsQueued },
    { label: 'Dispatched', value: testsDispatched },
    { label: 'Running', value: testsRunning },
    { label: 'Rerunning', value: testsRerunning },
  ];

  return (
    <div className='test-summary'>
      <div className='summary-groups'>
        <div className='summary-group'>
          <span className='summary-group-label'>Run Details</span>
          <div className='summary-group-items'>
            <div className='summary-item'>
              <span className='summary-label'>Date</span>
              <span className='summary-value'>{date}</span>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Start</span>
              <span className='summary-value start-time-value-with-tooltip'>
                {time === 'N/A' ? 'N/A' : `${time} ${zoneLabel}`}
                {batchStartTime && time !== 'N/A' ? (
                  <StartTimeInfoTooltip
                    utcTimestamp={batchStartTime}
                    className='start-time-inline-tooltip'
                  />
                ) : null}
              </span>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Duration</span>
              <span className='summary-value'>{testRunDuration || 'N/A'}</span>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Env</span>
              <span className='environment-badge'>{environment}</span>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Type</span>
              <span className='track-badge'>{typeOfRun}</span>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Branch</span>
              <span className='summary-value' title={branch}>
                {branch || 'N/A'}
              </span>
            </div>
          </div>
        </div>

        <div className='summary-divider' />

        <div className='summary-group'>
          <span className='summary-group-label'>Test Counts</span>
          <div className='summary-group-items'>
            <div className='summary-item'>
              <span className='summary-label'>Total</span>
              <span className='summary-value'>
                {formatNumber(testsInBatch)}
              </span>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Passed</span>
              <span className='summary-value'>{formatNumber(testsPassed)}</span>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Failed</span>
              <span className='summary-value'>{formatNumber(testsFailed)}</span>
            </div>
            {pipelineItems.map((item) => (
              <div className='summary-item' key={item.label}>
                <span className='summary-label'>{item.label}</span>
                <span
                  className={`summary-value${
                    item.label === 'Rerunning' || item.label === 'Running'
                      ? ' count-rerunning'
                      : ''
                  }`}
                >
                  {formatNumber(item.value)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className='summary-divider' />

        <div className='summary-group'>
          <span className='summary-group-label'>Status</span>
          <div className='summary-group-items'>
            <div className='summary-item'>
              <span className='summary-label'>Progress</span>
              <div className='progress-inline'>
                <div className='progress-bar'>
                  <div
                    className='progress-fill'
                    style={{
                      width: `${displayProgress}%`,
                      background: getProgressBarColor(displayProgress),
                    }}
                  />
                </div>
                <span className='progress-text'>{displayProgress}%</span>
              </div>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Pass Rate</span>
              <span
                className='pass-rate pass-rate-badge official-pass-rate'
                style={{
                  backgroundColor: getPassRateColor(normalizedOfficialPassRate),
                  borderColor: getPassRateBorderColor(
                    normalizedOfficialPassRate,
                  ),
                }}
              >
                {normalizedOfficialPassRate.toFixed(2)}%
              </span>
            </div>
            <div className='summary-item'>
              <span className={`summary-label ${reviewedRateLabelClass}`}>
                % Reviewed
              </span>
              {isReviewedRateNotApplicable ? (
                <span className='summary-value'>N/A</span>
              ) : (
                <span
                  className='pass-rate pass-rate-badge official-pass-rate reviewed-rate-badge'
                  style={{
                    backgroundColor: getReviewedRateColor(
                      normalizedReviewedPercentage,
                    ),
                    borderColor: getReviewedRateBorderColor(
                      normalizedReviewedPercentage,
                    ),
                  }}
                >
                  {normalizedReviewedPercentage.toFixed(2)}%
                </span>
              )}
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Reviewed</span>
              <span className='summary-value'>
                {formatNumber(reviewedCount)}
              </span>
            </div>
            <div className='summary-item'>
              <span className='summary-label'>Assigned</span>
              <span className='summary-value'>
                {formatNumber(assignedCount)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
