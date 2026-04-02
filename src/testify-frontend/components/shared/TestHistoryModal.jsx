// ===================== Imports =====================
import React, { useCallback, useEffect, useState } from 'react';
import '../../styles/shared/test-history-modal.css';
import config from '../../endpoints';
import authenticatedFetch from '../../utils/authenticatedFetch';
import { formatUtcForDisplay } from '../../utils/formatStartTimeWithTimezones';

// ===================== Component =====================
/**
 * Shared modal that displays failure history for a UI test (last 100 days).
 * Works with both legacy UI test results and TAAP/ELI+ test results.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen - Whether the modal is open
 * @param {() => void} props.onClose - Callback when modal is closed
 * @param {string} [props.testName] - Test name to fetch history for
 * @param {string} [props.currentBatchTime] - Reference time (batch_time or start_time) for "last 100 days" window
 * @param {string} [props.typeOfRun] - Type of run filter (e.g. TAAP, ELI+)
 * @param {string} [props.failedMethod] - Failed method filter (legacy UI only)
 * @param {string} [props.failureMessage] - Current failure message; when set (TAAP/ELI+), by default only same-message history is shown; "Show All Failures" shows all.
 * @param {string} [props.historyEndpoint] - Optional API base URL for history. If not set, uses legacy uiTestFailureHistory.
 */
const TestHistoryModal = ({
  isOpen,
  onClose,
  testName,
  currentBatchTime,
  typeOfRun,
  failedMethod,
  failureMessage,
  historyEndpoint,
}) => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showAllFailedMethods, setShowAllFailedMethods] = useState(false);
  const [showInitialAttempts, setShowInitialAttempts] = useState(false);
  const [showPassingAttempts, setShowPassingAttempts] = useState(false);
  const [showAllTypesOfRun, setShowAllTypesOfRun] = useState(false);
  const [rootCausePopupRecord, setRootCausePopupRecord] = useState(null);

  const baseUrl = historyEndpoint ?? config.endpoints.uiTestFailureHistory;

  const fetchHistory = useCallback(async () => {
    if (!isOpen || !testName || !currentBatchTime) {
      return;
    }

    setLoading(true);
    setError(null);
    const startTime = Date.now();
    const MIN_LOADING_TIME = 300; // Minimum loading time in milliseconds

    try {
      const params = new URLSearchParams({
        currentBatchTime: currentBatchTime,
        showAllFailedMethods: showAllFailedMethods.toString(),
      });
      // Legacy UI only; TAAP/ELI+ do not use these
      if (!historyEndpoint) {
        params.set('showInitialAttempts', showInitialAttempts.toString());
        params.set('showPassingAttempts', showPassingAttempts.toString());
        params.set('showAllTypesOfRun', showAllTypesOfRun.toString());
      }

      if (historyEndpoint) {
        if (typeOfRun) params.append('typeOfRun', typeOfRun);
      } else if (!showAllTypesOfRun && typeOfRun) {
        params.append('typeOfRun', typeOfRun);
      }

      if (!showAllFailedMethods && failedMethod) {
        params.append('failedMethod', failedMethod);
      }

      // TAAP/ELI+: filter by same failure message when "Show All Failures" is unchecked
      if (failureMessage != null && failureMessage.trim() !== '') {
        params.append('failureMessage', failureMessage.trim());
      }

      const url = `${baseUrl}/${encodeURIComponent(testName)}?${params.toString()}`;
      const res = await authenticatedFetch(url);

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const message =
          errorData.error ||
          errorData.details ||
          'Failed to fetch test history';
        throw new Error(message);
      }

      const data = await res.json();

      const elapsedTime = Date.now() - startTime;
      const remainingTime = Math.max(0, MIN_LOADING_TIME - elapsedTime);
      if (remainingTime > 0) {
        await new Promise((resolve) => setTimeout(resolve, remainingTime));
      }

      setHistory(data);
    } catch (err) {
      const elapsedTime = Date.now() - startTime;
      const remainingTime = Math.max(0, MIN_LOADING_TIME - elapsedTime);
      if (remainingTime > 0) {
        await new Promise((resolve) => setTimeout(resolve, remainingTime));
      }
      const message = err.message || 'Failed to load test history';
      setError(message);
      console.error('Error fetching test history:', err);
    } finally {
      setLoading(false);
    }
  }, [
    isOpen,
    testName,
    currentBatchTime,
    baseUrl,
    showAllFailedMethods,
    showInitialAttempts,
    showPassingAttempts,
    showAllTypesOfRun,
    typeOfRun,
    failedMethod,
    failureMessage,
  ]);

  useEffect(() => {
    if (isOpen && testName && currentBatchTime) {
      fetchHistory();
    } else {
      setHistory([]);
      setError(null);
      setShowAllFailedMethods(false);
      setShowInitialAttempts(false);
      setShowPassingAttempts(false);
      setShowAllTypesOfRun(false);
      setRootCausePopupRecord(null);
    }
  }, [
    isOpen,
    testName,
    currentBatchTime,
    showAllFailedMethods,
    showInitialAttempts,
    showPassingAttempts,
    showAllTypesOfRun,
    typeOfRun,
    failedMethod,
    fetchHistory,
  ]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape' && isOpen) {
        if (rootCausePopupRecord) {
          setRootCausePopupRecord(null);
        } else {
          onClose();
        }
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose, rootCausePopupRecord]);

  if (!isOpen) return null;

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const { date, time } = formatUtcForDisplay(dateString);
    if (date === 'N/A' && time === 'N/A') return 'N/A';
    return `${date} ${time}`;
  };

  const truncateText = (text, maxLength = 50) => {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  };

  const handleShowAllFailedMethodsChange = (checked) => {
    setShowAllFailedMethods(checked);
    if (!checked) {
      setShowPassingAttempts(false);
    }
  };

  return (
    <div className='test-history-modal-overlay' onClick={onClose}>
      <div
        className={`test-history-modal-content${historyEndpoint ? ' test-history-modal-content--ui2' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className='test-history-modal-header'>
          <div className='test-history-modal-header-left'>
            <h4 className='test-history-modal-title'>
              Test History (Last 100 Days)
            </h4>
            <div className='test-history-modal-filters'>
              <label className='test-history-filter-checkbox'>
                <input
                  type='checkbox'
                  checked={showAllFailedMethods}
                  onChange={(e) =>
                    handleShowAllFailedMethodsChange(e.target.checked)
                  }
                />
                <span>
                  {historyEndpoint
                    ? 'Show All Records'
                    : 'Show All Failed Methods'}
                </span>
              </label>
              {showAllFailedMethods && !historyEndpoint && (
                <label className='test-history-filter-checkbox'>
                  <input
                    type='checkbox'
                    checked={showPassingAttempts}
                    onChange={(e) => setShowPassingAttempts(e.target.checked)}
                  />
                  <span>Show Passing Attempts</span>
                </label>
              )}
              {!historyEndpoint && (
                <label className='test-history-filter-checkbox'>
                  <input
                    type='checkbox'
                    checked={showInitialAttempts}
                    onChange={(e) => setShowInitialAttempts(e.target.checked)}
                  />
                  <span>Show Initial Attempts</span>
                </label>
              )}
              {!historyEndpoint && (
                <label className='test-history-filter-checkbox'>
                  <input
                    type='checkbox'
                    checked={showAllTypesOfRun}
                    onChange={(e) => setShowAllTypesOfRun(e.target.checked)}
                    disabled={!typeOfRun}
                  />
                  <span>Show All Types Of Run</span>
                </label>
              )}
            </div>
          </div>
          <button
            className='test-history-modal-close'
            onClick={onClose}
            aria-label='Close modal'
            disabled={loading}
          >
            <svg
              width='20'
              height='20'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='2'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <line x1='18' y1='6' x2='6' y2='18'></line>
              <line x1='6' y1='6' x2='18' y2='18'></line>
            </svg>
          </button>
        </div>
        <div className='test-history-modal-body'>
          {loading && (
            <div className='test-history-loading-overlay'>
              <div className='test-history-loading'>
                <div className='loading-spinner'></div>
                <p>Loading test history...</p>
              </div>
            </div>
          )}
          {error && (
            <div className='test-history-error'>
              <span className='error-icon' role='img' aria-label='Error'>
                ⚠️
              </span>
              <p>{error}</p>
            </div>
          )}

          {!loading && !error && history.length === 0 && (
            <div className='test-history-empty'>
              <p>
                No failure history found for this test in the last 100 days.
              </p>
            </div>
          )}

          {!error && history.length > 0 && (
            <div className='test-history-table-container'>
              <table className='test-history-table'>
                <thead>
                  <tr>
                    <th>Batch Time</th>
                    {historyEndpoint && <th>Branch</th>}
                    <th>Environment</th>
                    {!historyEndpoint && <th>Failed Method</th>}
                    <th>Failure Message</th>
                    <th>Assigned To</th>
                    <th>Root Cause</th>
                    <th>SDET Task</th>
                    <th>R&D Task</th>
                    <th>Notes</th>
                    {!historyEndpoint && <th>Final Attempt</th>}
                    <th>Resources</th>
                    <th className='test-history-status-header'>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((record, index) => (
                    <tr key={index}>
                      <td className='test-history-cell'>
                        {formatDate(record.batch_time)}
                      </td>
                      {historyEndpoint && (
                        <td className='test-history-cell'>
                          {record.branch || ''}
                        </td>
                      )}
                      <td className='test-history-cell'>
                        {record.environment || ''}
                      </td>
                      {!historyEndpoint && (
                        <td className='test-history-cell'>
                          {record.failed_method || ''}
                        </td>
                      )}
                      <td
                        className='test-history-cell failure-message'
                        title={
                          record.failure_message ??
                          (historyEndpoint && record.passed === false
                            ? 'None'
                            : '')
                        }
                      >
                        {historyEndpoint &&
                        record.passed === false &&
                        (record.failure_message == null ||
                          record.failure_message.trim() === '')
                          ? 'None'
                          : truncateText(record.failure_message, 100)}
                      </td>
                      <td className='test-history-cell'>
                        {record.assigned_to || 'Unassigned'}
                      </td>
                      <td className='test-history-cell'>
                        {record.root_cause || 'Unassigned'}
                      </td>
                      <td className='test-history-cell'>
                        {record.sdet_task ? (
                          <a
                            href={record.sdet_task}
                            target='_blank'
                            rel='noopener noreferrer'
                            className='test-history-link'
                          >
                            View
                          </a>
                        ) : (
                          ''
                        )}
                      </td>
                      <td className='test-history-cell'>
                        {record.r_and_d_task ? (
                          <a
                            href={record.r_and_d_task}
                            target='_blank'
                            rel='noopener noreferrer'
                            className='test-history-link'
                          >
                            View
                          </a>
                        ) : (
                          ''
                        )}
                      </td>
                      <td
                        className='test-history-cell test-history-notes-cell'
                        title={record.notes}
                      >
                        {record.notes || ''}
                      </td>
                      {!historyEndpoint && (
                        <td className='test-history-cell'>
                          {record.final_attempt ? 'Yes' : 'No'}
                        </td>
                      )}
                      <td className='test-history-cell resources-cell'>
                        <div className='test-history-resources'>
                          {historyEndpoint ? (
                            <>
                              {record.trace_url ? (
                                <a
                                  href={record.trace_url}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className='test-history-resource-link'
                                  title='Open Trace'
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
                                    <path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'></path>
                                    <path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'></path>
                                  </svg>
                                </a>
                              ) : (
                                <span
                                  className='test-history-resource-na'
                                  title='Trace'
                                >
                                  N/A
                                </span>
                              )}
                              <button
                                type='button'
                                className='test-history-resource-link test-history-root-cause-btn'
                                onClick={() => setRootCausePopupRecord(record)}
                                title='Root Cause Analysis'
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
                                  <circle cx='11' cy='11' r='8'></circle>
                                  <line
                                    x1='21'
                                    y1='21'
                                    x2='16.65'
                                    y2='16.65'
                                  ></line>
                                </svg>
                              </button>
                            </>
                          ) : (
                            <>
                              {record.failure_screenshot ? (
                                <a
                                  href={record.failure_screenshot}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className='test-history-resource-link'
                                  title='Failure Screenshot'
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
                                    <path d='M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z'></path>
                                    <circle cx='12' cy='13' r='4'></circle>
                                  </svg>
                                </a>
                              ) : (
                                <span
                                  className='test-history-resource-na'
                                  title='Failure Screenshot'
                                >
                                  N/A
                                </span>
                              )}
                              {record.expected_screenshot ? (
                                <a
                                  href={record.expected_screenshot}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className='test-history-resource-link'
                                  title='Expected Screenshot'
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
                                    <rect
                                      x='3'
                                      y='3'
                                      width='18'
                                      height='18'
                                      rx='2'
                                      ry='2'
                                    ></rect>
                                    <circle cx='8.5' cy='8.5' r='1.5'></circle>
                                    <polyline points='21 15 16 10 5 21'></polyline>
                                  </svg>
                                </a>
                              ) : (
                                <span
                                  className='test-history-resource-na'
                                  title='Expected Screenshot'
                                >
                                  N/A
                                </span>
                              )}
                              {record.test_log ? (
                                <a
                                  href={record.test_log}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className='test-history-resource-link'
                                  title='Test Log'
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
                                    <path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'></path>
                                    <polyline points='14 2 14 8 20 8'></polyline>
                                    <line x1='16' y1='13' x2='8' y2='13'></line>
                                    <line x1='16' y1='17' x2='8' y2='17'></line>
                                    <polyline points='10 9 9 9 8 9'></polyline>
                                  </svg>
                                </a>
                              ) : (
                                <span
                                  className='test-history-resource-na'
                                  title='Test Log'
                                >
                                  N/A
                                </span>
                              )}
                              {record.url_at_time_of_failure ? (
                                <a
                                  href={record.url_at_time_of_failure}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  className='test-history-resource-link'
                                  title='URL at Failure'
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
                                    <path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'></path>
                                    <path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'></path>
                                  </svg>
                                </a>
                              ) : (
                                <span
                                  className='test-history-resource-na'
                                  title='URL at Failure'
                                >
                                  N/A
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                      <td className='test-history-cell test-history-status-cell'>
                        <div className='test-history-status-cell-inner'>
                          {record.passed === true ? (
                            <span
                              className='test-history-status-icon test-history-status-pass'
                              title='Passed'
                              role='img'
                              aria-label='Passed'
                            >
                              <svg
                                width='16'
                                height='16'
                                viewBox='0 0 16 16'
                                fill='none'
                              >
                                <path
                                  d='M13.5 4.5L6 12L2.5 8.5'
                                  stroke='currentColor'
                                  strokeWidth='2'
                                  strokeLinecap='round'
                                  strokeLinejoin='round'
                                />
                              </svg>
                            </span>
                          ) : (
                            <span
                              className='test-history-status-icon test-history-status-fail'
                              title='Failed'
                              role='img'
                              aria-label='Failed'
                            >
                              <svg
                                width='16'
                                height='16'
                                viewBox='0 0 16 16'
                                fill='none'
                              >
                                <path
                                  d='M12 4L4 12M4 4l8 8'
                                  stroke='currentColor'
                                  strokeWidth='2'
                                  strokeLinecap='round'
                                  strokeLinejoin='round'
                                />
                              </svg>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {rootCausePopupRecord && (
            <div
              className='test-history-root-cause-overlay'
              onClick={() => setRootCausePopupRecord(null)}
              role='dialog'
              aria-modal='true'
              aria-labelledby='test-history-rca-title'
            >
              <div
                className='test-history-root-cause-popup'
                onClick={(e) => e.stopPropagation()}
              >
                <div className='test-history-root-cause-popup-header'>
                  <h4
                    id='test-history-rca-title'
                    className='test-history-root-cause-popup-title'
                  >
                    Root Cause Analysis
                  </h4>
                  <button
                    type='button'
                    className='test-history-modal-close'
                    onClick={() => setRootCausePopupRecord(null)}
                    aria-label='Close'
                  >
                    <svg
                      width='20'
                      height='20'
                      viewBox='0 0 24 24'
                      fill='none'
                      stroke='currentColor'
                      strokeWidth='2'
                      strokeLinecap='round'
                      strokeLinejoin='round'
                    >
                      <line x1='18' y1='6' x2='6' y2='18'></line>
                      <line x1='6' y1='6' x2='18' y2='18'></line>
                    </svg>
                  </button>
                </div>
                <div className='test-history-root-cause-popup-body'>
                  {rootCausePopupRecord.failure_root_cause ? (
                    <p className='test-history-root-cause-text'>
                      {rootCausePopupRecord.failure_root_cause}
                    </p>
                  ) : (
                    <p className='test-history-root-cause-empty'>
                      No Root Cause Analysis available for this run.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TestHistoryModal;
