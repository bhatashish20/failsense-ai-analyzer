import React from 'react';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import '../../styles/ui/failed-tests-summary.css';
import '../../styles/shared/test-runs-table.css';
import { formatTimestampForDisplayWithZone } from '../../utils/formatStartTimeWithTimezones';
import StartTimeInfoTooltip from './StartTimeInfoTooltip';

const FailedTestsSummary = ({ summaryInfo, isApi = false }) => {
  const { preferences } = useUserPreferences();
  const displayTimeZone =
    preferences.displayTimeZone === undefined ||
    preferences.displayTimeZone === null
      ? null
      : preferences.displayTimeZone;

  const getProgressBarColor = (progress) => {
    if (progress === 100) return 'linear-gradient(90deg, #10b981, #22c55e)'; // Subtle green gradient for 100%
    return 'linear-gradient(90deg, #fbbf24, #f59e0b)'; // Subtle yellow gradient for anything less than 100%
  };

  const getPassRateColor = (passRate) => {
    if (passRate >= 95) return 'var(--color-green-200)'; // Light green background
    return '#fee2e2'; // Light red background
  };

  const getPassRateBorderColor = (passRate) => {
    if (passRate >= 95) return 'var(--color-green-200)'; // Darker green border
    return '#fecaca'; // Darker red border
  };

  if (!summaryInfo) return null;

  const {
    batchStartTime,
    environment,
    track,
    testRunDuration,
    testsRan,
    testsPassed,
    testsFailed,
    testsInRepo,
    progressBar,
    passRate,
    officialPassRate,
    assignedCount,
    reviewedCount,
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

  const displayProgress = Math.round(safeProgress);

  const normalizedPassRate = (() => {
    const numericValue = Number(passRate ?? 0);
    return Number.isFinite(numericValue) ? numericValue : 0;
  })();

  const hasOfficialPassRate =
    officialPassRate !== null && officialPassRate !== undefined;
  const normalizedOfficialPassRate = (() => {
    const numericValue = Number(officialPassRate ?? 0);
    return Number.isFinite(numericValue) ? numericValue : 0;
  })();

  return (
    <div className='test-summary'>
      <div className='single-line-layout'>
        <div className='summary-row'>
          <div className='summary-item'>
            <span className='summary-label'>Date:</span>
            <span className='summary-value'>{date}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Start Time:</span>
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
            <span className='summary-label'>Env:</span>
            <span className='environment-badge'>{environment}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Type of Run:</span>
            <span className='track-badge'>{track}</span>
          </div>

          <div className='summary-item'>
            <span className='summary-label'>Tests in Repo:</span>
            <span className='summary-value'>{formatNumber(testsInRepo)}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Tests Ran:</span>
            <span className='summary-value'>{formatNumber(testsRan)}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Tests Passed:</span>
            <span className='summary-value'>{formatNumber(testsPassed)}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Tests Failed:</span>
            <span className='summary-value'>{formatNumber(testsFailed)}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Reviewed:</span>
            <span className='summary-value'>{formatNumber(reviewedCount)}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Assigned:</span>
            <span className='summary-value'>{formatNumber(assignedCount)}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Duration:</span>
            <span className='summary-value'>{testRunDuration || 'N/A'}</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>Progress:</span>
            <div className='progress-bar'>
              <div
                className='progress-fill'
                style={{
                  width: `${displayProgress}%`,
                  background: getProgressBarColor(displayProgress),
                }}
              ></div>
            </div>
            <span className='progress-text'>{displayProgress}%</span>
          </div>
          <div className='summary-item'>
            <span className='summary-label'>
              {isApi ? 'Official Pass Rate:' : 'Pass Rate:'}
            </span>
            <span
              className={`pass-rate pass-rate-badge${isApi ? ' official-pass-rate' : ''}`}
              style={
                isApi
                  ? {
                      backgroundColor: getPassRateColor(normalizedPassRate),
                      borderColor: getPassRateBorderColor(normalizedPassRate),
                    }
                  : undefined
              }
            >
              {normalizedPassRate.toFixed(2)}%
            </span>
          </div>
          {hasOfficialPassRate && (
            <div className='summary-item'>
              <span className='summary-label'>Official Pass Rate:</span>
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
          )}
        </div>
      </div>
    </div>
  );
};

export default FailedTestsSummary;
