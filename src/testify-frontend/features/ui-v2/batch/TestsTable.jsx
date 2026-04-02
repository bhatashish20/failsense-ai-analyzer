import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../../../styles/ui/failed-tests-table.css';
import '../shared/select-mode.css';
import '../../../styles/shared/global.css';
import './tests-table.css';
import LoadingOverlay from '../../../components/ui/LoadingOverlay';
import { FailSenseColumns } from '../../../components/shared/FailSenseColumns';
import {
  extractTicketId,
  getTaskStatusColorClass,
} from '../../../utils/taskUtils';

/**
 * TestsTable displays a table of failed TAAP tests.
 *
 * Columns: row # | reviewed | test name + meta | root cause + tasks | failure summary,
 * attempt count, test level (L1–L3), manager initials (click opens test details).
 */
export const TestsTable = ({
  batchUid,
  filteredData,
  loading,
  error,
  isFiltering,
  isBulkEditActive,
  onSelectionChange,
  selectedTestIds,
  typeParam,
  failSenseByTestId = {},
}) => {
  const navigate = useNavigate();
  const [copiedTestId, setCopiedTestId] = useState(null);
  const [rootCauseModal, setRootCauseModal] = useState({
    isOpen: false,
    rootCause: '',
    testName: '',
    summary: '',
  });

  // Use selectedTestIds prop directly, default to empty set if not provided
  const currentSelections = selectedTestIds || new Set();

  // Update select all state when selections or data change
  const selectAllChecked =
    currentSelections.size === filteredData.length && filteredData.length > 0;

  // Handle copying text to clipboard
  const handleCopyText = async (text, testId, e) => {
    e.preventDefault();
    e.stopPropagation(); // Prevent card click and link navigation
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTestId(testId);
      setTimeout(() => setCopiedTestId(null), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  // Handle opening the failure root cause modal
  const handleFailureSummaryClick = (test, e) => {
    e.preventDefault(); // Avoid navigating the card link
    e.stopPropagation();
    setRootCauseModal({
      isOpen: true,
      rootCause: test.failureRootCause || 'No root cause details available.',
      testName: test.testName,
      summary: test.failureSummary,
    });
  };

  // Handle closing the modal
  const handleCloseModal = () => {
    setRootCauseModal({
      isOpen: false,
      rootCause: '',
      testName: '',
      summary: '',
    });
  };

  // Handle escape key to close modal
  useEffect(() => {
    const handleEscapeKey = (event) => {
      if (event.key === 'Escape' && rootCauseModal.isOpen) {
        handleCloseModal();
      }
    };

    if (rootCauseModal.isOpen) {
      document.addEventListener('keydown', handleEscapeKey);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.removeEventListener('keydown', handleEscapeKey);
      document.body.style.overflow = 'unset';
    };
  }, [rootCauseModal.isOpen]);

  // Handle test selection
  const handleTestSelect = (testId) => {
    const newSelected = new Set(currentSelections);
    if (newSelected.has(testId)) {
      newSelected.delete(testId);
    } else {
      newSelected.add(testId);
    }
    if (onSelectionChange) {
      onSelectionChange(newSelected);
    }
  };

  // Handle select all
  const handleSelectAll = () => {
    let newSelected;
    if (selectAllChecked) {
      newSelected = new Set();
    } else {
      newSelected = new Set(filteredData.map((test) => test.testId));
    }
    if (onSelectionChange) {
      onSelectionChange(newSelected);
    }
  };

  const getTestDetailsUrl = (testUid) => {
    const base = `/ui/test?batch_uid=${encodeURIComponent(batchUid)}&test_uid=${testUid}`;
    return typeParam ? `${base}&type=${encodeURIComponent(typeParam)}` : base;
  };

  const openTestDetailsInNewTab = (testUid) => {
    const path = getTestDetailsUrl(testUid);
    const url = `${window.location.origin}${path}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleTestCardClick = (e, testUid) => {
    if (e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey) {
      e.preventDefault();
      openTestDetailsInNewTab(testUid);
      return;
    }
    saveScrollPosition();
    navigate(getTestDetailsUrl(testUid));
  };

  const handleTestCardAuxClick = (e, testUid) => {
    if (e.button !== 1) return;
    e.preventDefault();
    openTestDetailsInNewTab(testUid);
  };

  const saveScrollPosition = () => {
    if (
      typeof window !== 'undefined' &&
      typeof window.sessionStorage !== 'undefined'
    ) {
      const mainContent = document.querySelector('.main-content');
      const testResultsContainer = document.querySelector(
        '.test-results-container',
      );

      const scrollState = {
        batchUid,
        positions: {
          window:
            window.pageYOffset ||
            window.scrollY ||
            document.documentElement.scrollTop ||
            document.body.scrollTop ||
            0,
          main: mainContent ? mainContent.scrollTop : null,
          testResults: testResultsContainer
            ? testResultsContainer.scrollTop
            : null,
        },
        timestamp: Date.now(),
      };
      try {
        window.sessionStorage.setItem(
          'taapFailedTestsScroll',
          JSON.stringify(scrollState),
        );
      } catch (storageError) {
        console.warn(
          'Unable to store TAAP failed tests scroll position:',
          storageError,
        );
      }
    }
  };

  // Status icon component
  const StatusIcon = ({ reviewed }) => {
    if (reviewed) {
      return (
        <div
          className='status-icon success'
          title='Reviewed'
          aria-label='Reviewed'
        >
          <svg
            width='16'
            height='16'
            viewBox='0 0 16 16'
            fill='none'
            aria-hidden='true'
          >
            <path
              d='M13.5 4.5L6 12L2.5 8.5'
              stroke='currentColor'
              strokeWidth='2'
              strokeLinecap='round'
              strokeLinejoin='round'
            />
          </svg>
        </div>
      );
    }
    return (
      <div
        className='status-icon pending'
        title='Not reviewed'
        aria-label='Not reviewed'
      />
    );
  };

  const getTestRowStatusClass = (test) => {
    if (test.isRerunning) return ' rerunning';
    if (test.status === 'queued' || test.status === 'dispatched')
      return ' status-strip-pending';
    if (test.status === 'running') return ' status-strip-running';
    if (test.status === 'passed') return ' status-strip-passed';
    if (test.status === 'failed') return ' status-strip-failed';
    return '';
  };

  // Test card component
  const TestCard = ({ test, rowIndex }) => (
    <div className={`test-row${getTestRowStatusClass(test)}`}>
      {isBulkEditActive && (
        <div className='checkbox-section'>
          <input
            type='checkbox'
            checked={currentSelections.has(test.testId)}
            onChange={() => handleTestSelect(test.testId)}
            className='native-checkbox'
          />
        </div>
      )}
      <div
        role='link'
        tabIndex={0}
        className='test-card'
        onClick={(e) => handleTestCardClick(e, test.testUid)}
        onAuxClick={(e) => handleTestCardAuxClick(e, test.testUid)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (e.metaKey || e.ctrlKey || e.shiftKey) {
              openTestDetailsInNewTab(test.testUid);
              return;
            }
            saveScrollPosition();
            navigate(getTestDetailsUrl(test.testUid));
          }
        }}
      >
        {/* Header Row */}
        <div className='card-header'>
          <div className='row-number-section' aria-hidden='true'>
            <span className='row-number'>{rowIndex}</span>
          </div>
          <div className='status-section'>
            <StatusIcon reviewed={test.reviewed} />
          </div>
          <div className='header-left'>
            <div className='test-name-section'>
              <div className='test-name-container'>
                <h4 className='test-name' title={test.testName}>
                  {test.testName}
                </h4>
                <button
                  className={`copy-test-name-btn ${copiedTestId === test.testId ? 'copied' : ''}`}
                  onClick={(e) => handleCopyText(test.testName, test.testId, e)}
                  title='Copy test name'
                >
                  <svg
                    width='14'
                    height='14'
                    viewBox='0 0 24 24'
                    fill='none'
                    stroke='currentColor'
                    strokeWidth='2'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  >
                    <rect
                      x='9'
                      y='9'
                      width='13'
                      height='13'
                      rx='2'
                      ry='2'
                    ></rect>
                    <path d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'></path>
                  </svg>
                  {copiedTestId === test.testId && (
                    <span className='copy-feedback'>Copied!</span>
                  )}
                </button>
              </div>
              <div className='test-meta'>
                <div className='test-info-row'>
                  <span
                    className='assigned-user'
                    title={test.assigned || 'Unassigned'}
                  >
                    {test.assigned || 'Unassigned'}
                  </span>
                  {test.suite && (
                    <span className='test-suite'>• {test.suite}</span>
                  )}
                  {test.product && (
                    <span className='test-product'>• {test.product}</span>
                  )}
                </div>
                {failSenseByTestId != null &&
                failSenseByTestId[String(test.testId)] != null ?
                  <FailSenseColumns
                    testId={test.testId}
                    overlay={failSenseByTestId}
                    humanRootCause={test.rootCause}
                  />
                : null}
              </div>
            </div>
          </div>

          {/* Root Cause and Tasks Section - Middle */}
          <div className='header-root-cause'>
            {(test.rootCause || test.rdTask || test.sdetTask) && (
              <div className='root-cause-section'>
                {test.rootCause && (
                  <h5 className='root-cause-title' title={test.rootCause}>
                    {test.rootCause === 'Environment Issue'
                      ? 'Env Issue'
                      : test.rootCause === 'Intended Product Change'
                        ? 'IPC'
                        : test.rootCause}
                  </h5>
                )}
                {(test.rdTask || test.sdetTask) && (
                  <div className='task-links-center'>
                    {test.rdTask && (
                      <a
                        href={test.rdTask}
                        target='_blank'
                        rel='noopener noreferrer'
                        className={`button tiny secondary task-link ${getTaskStatusColorClass(test.rdTaskStatus)}`}
                        title={test.rdTaskStatus || 'R&D Task'}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {extractTicketId(test.rdTask) || 'R&D'}
                      </a>
                    )}
                    {test.sdetTask && (
                      <a
                        href={test.sdetTask}
                        target='_blank'
                        rel='noopener noreferrer'
                        className={`button tiny secondary task-link ${getTaskStatusColorClass(test.sdetTaskStatus)}`}
                        title={test.sdetTaskStatus || 'SDET Task'}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {extractTicketId(test.sdetTask) || 'SDET'}
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Failure + attempts + level/manager share one grid track (reviewed is left of test name on card-header) */}
          <div className='header-failure-labels'>
            <div className='header-center'>
              {test.status === 'failed' && (
                <div className='failure-section'>
                  <div className='failure-detail'>
                    {test.failureSummary ? (
                      <div
                        className='failure-text-container clickable'
                        onClick={(e) => handleFailureSummaryClick(test, e)}
                        title='Click to view failure root cause details'
                      >
                        <span className='failure-text'>
                          {test.failureSummary}
                        </span>
                        <div className='failure-buttons'>
                          <button
                            className={`copy-failure-btn ${copiedTestId === `${test.testId}-failure` ? 'copied' : ''}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleCopyText(
                                test.failureSummary,
                                `${test.testId}-failure`,
                                e,
                              );
                            }}
                            title='Copy failure summary'
                          >
                            <svg
                              width='12'
                              height='12'
                              viewBox='0 0 24 24'
                              fill='none'
                              stroke='currentColor'
                              strokeWidth='2'
                              strokeLinecap='round'
                              strokeLinejoin='round'
                            >
                              <rect
                                x='9'
                                y='9'
                                width='13'
                                height='13'
                                rx='2'
                                ry='2'
                              ></rect>
                              <path d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'></path>
                            </svg>
                            {copiedTestId === `${test.testId}-failure` && (
                              <span className='copy-feedback'>Copied!</span>
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className='failure-text-container'>
                        <span
                          className='failure-text'
                          style={{
                            color: 'var(--text-secondary)',
                            fontStyle: 'italic',
                          }}
                        >
                          Test Summary Not Available
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className='header-attempt-count'>
              <span
                className='attempt-count'
                title={`${test.attemptCount} ${test.attemptCount === 1 ? 'attempt' : 'attempts'}`}
              >
                {test.attemptCount}
              </span>
            </div>

            <div className='header-right'>
              <div className='header-right-content'>
                {/* Test level only (from test_labels + labels): One/test-level-one → L1, Two → L2, Three → L3 */}
                {(() => {
                  const testLevelMap = {
                    'test-level-one': 'L1',
                    'test-level-two': 'L2',
                    'test-level-three': 'L3',
                  };
                  const labels = test.labels || [];
                  const levelLabel = labels.find(
                    (l) =>
                      testLevelMap[l] != null ||
                      testLevelMap[l?.toLowerCase?.()] != null,
                  );
                  const displayLevel =
                    levelLabel != null
                      ? (testLevelMap[levelLabel] ??
                        testLevelMap[levelLabel?.toLowerCase?.()] ??
                        levelLabel)
                      : null;
                  return displayLevel ? (
                    <span
                      className='label secondary test-level'
                      title={levelLabel}
                    >
                      {displayLevel}
                    </span>
                  ) : null;
                })()}
                {/* Manager (from product → managers; hook sets test.manager from API manager_name) */}
                {test.manager && (
                  <span
                    className='manager-initials'
                    title={String(test.manager)}
                  >
                    {(() => {
                      const name = String(test.manager).trim();
                      const parts = name.split(/\s+/).filter(Boolean);
                      const first = parts[0]?.[0] || '';
                      const last =
                        parts.length > 1 ? parts[parts.length - 1][0] : '';
                      return `${first}${last}`.toUpperCase();
                    })()}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // Root cause modal component
  const RootCauseModal = () =>
    rootCauseModal.isOpen && (
      <div
        className='screenshot-modal-overlay'
        style={{ left: 'var(--sidebar-width, 240px)' }}
      >
        <div className='screenshot-modal-content'>
          <div className='screenshot-modal-header'>
            <h4 className='screenshot-modal-title'>
              Failure Details: {rootCauseModal.testName}
            </h4>
            <button
              className='screenshot-modal-close'
              onClick={handleCloseModal}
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
          <div
            className='screenshot-modal-body'
            style={{
              display: 'block',
              padding: '1.5rem',
              maxHeight: '70vh',
              overflowY: 'auto',
              width: '100%',
              minWidth: '500px',
            }}
          >
            {rootCauseModal.summary && (
              <div className='modal-section'>
                <h5 className='modal-section-label'>Failure Summary</h5>
                <p className='modal-section-text'>{rootCauseModal.summary}</p>
              </div>
            )}
            <div className='modal-section'>
              <h5 className='modal-section-label'>Root Cause Analysis</h5>
              <p className='modal-section-text'>{rootCauseModal.rootCause}</p>
            </div>
          </div>
        </div>
      </div>
    );

  // Render error state
  if (!batchUid) {
    return (
      <div className='grid-container failed-tests-container'>
        <div className='callout warning'>
          <p>
            Oops! No matching batch UID was found. Please check your selection.
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className='grid-container failed-tests-container'>
        <div className='callout alert'>
          <p>Oops! Something went wrong while loading failing tests.</p>
          <p>
            <strong>Details:</strong>{' '}
            {error ||
              'Please try again or contact support if the problem persists.'}
          </p>
          <button
            className='button primary'
            onClick={() => window.location.reload()}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className='loading-container'>
        <div className='loading-banner'>Loading test results...</div>
      </div>
    );
  }

  return (
    <div className='grid-container failed-tests-container'>
      <div className='failed-tests-section'>
        <div className='cards-wrapper'>
          {isBulkEditActive && (
            <div className='select-all-section'>
              <input
                type='checkbox'
                checked={selectAllChecked}
                onChange={handleSelectAll}
                className='native-checkbox'
              />
              <span className='select-all-label'>Select All</span>
              {currentSelections.size > 0 && (
                <span className='selection-count-inline'>
                  {currentSelections.size}{' '}
                  {currentSelections.size === 1 ? 'test' : 'tests'} selected
                </span>
              )}
            </div>
          )}
          {isFiltering && <LoadingOverlay />}
          <div className='test-cards-container'>
            {filteredData.map((test, index) => (
              <TestCard
                key={`${test.testId}-${test.startTime}`}
                test={test}
                rowIndex={index + 1}
              />
            ))}
          </div>
        </div>

        {filteredData.length === 0 && (
          <div className='callout secondary'>
            <p>No tests match the current filters.</p>
          </div>
        )}
      </div>

      <RootCauseModal />
    </div>
  );
};
