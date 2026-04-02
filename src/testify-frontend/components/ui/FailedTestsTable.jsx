// ===================== Imports =====================
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import '../../styles/ui/failed-tests-table.css';
import '../../styles/shared/global.css';
import {
  extractTicketId,
  getTaskStatusColorClass,
} from '../../utils/taskUtils';
import LoadingOverlay from './LoadingOverlay';
import { FailSenseColumns } from '../shared/FailSenseColumns';

// ===================== Component =====================
const FailedTestsTable = ({
  batchTime,
  filteredData,
  loading,
  error,
  isFiltering,
  isBulkEditActive,
  onSelectionChange,
  selectedTestIds,
  isDevMode = false,
  failSenseByTestId = {},
}) => {
  // ========== State ==========
  const [copiedTestId, setCopiedTestId] = useState(null);
  const [copiedTestClassId, setCopiedTestClassId] = useState(null);
  const [screenshotModal, setScreenshotModal] = useState({
    isOpen: false,
    imageUrl: '',
    testName: '',
  });
  const [hoveredTestName, setHoveredTestName] = useState(null);
  const [devCopiedTestId, setDevCopiedTestId] = useState(null);

  // Use selectedTestIds prop directly, default to empty set if not provided
  const currentSelections = selectedTestIds || new Set();

  // Update select all state when selections or data change
  const selectAllChecked =
    currentSelections.size === filteredData.length && filteredData.length > 0;

  // ========== Handlers ==========
  const handleCopyTestName = async (testName, testId, e) => {
    e.preventDefault();
    e.stopPropagation(); // Prevent card click and link navigation
    try {
      await navigator.clipboard.writeText(testName);
      setCopiedTestId(testId);
      setTimeout(() => setCopiedTestId(null), 2000);
    } catch (err) {
      console.error('Failed to copy test name:', err);
    }
  };

  const handleCopyTestClass = async (testClass, testId, e) => {
    e.preventDefault();
    e.stopPropagation(); // Prevent card click and link navigation
    try {
      await navigator.clipboard.writeText(testClass);
      setCopiedTestClassId(testId);
      setTimeout(() => setCopiedTestClassId(null), 2000);
    } catch (err) {
      console.error('Failed to copy test class:', err);
    }
  };

  const handleDevModeNameClick = async (testName, uniqueId) => {
    setHoveredTestName((prev) => (prev === uniqueId ? null : uniqueId));

    if (!testName) {
      return;
    }

    try {
      await navigator.clipboard.writeText(testName);
      setDevCopiedTestId(uniqueId);
      setTimeout(() => {
        setDevCopiedTestId((current) =>
          current === uniqueId ? null : current,
        );
      }, 2000);
    } catch (err) {
      console.error('Failed to copy test name:', err);
    }
  };

  const handleScreenshotClick = (imageUrl, testName, e) => {
    e.preventDefault(); // Avoid navigating the card link
    e.stopPropagation(); // Prevent card click
    setScreenshotModal({ isOpen: true, imageUrl, testName });
  };

  const handleCloseModal = () => {
    setScreenshotModal({ isOpen: false, imageUrl: '', testName: '' });
  };

  // Handle escape key to close modal
  useEffect(() => {
    const handleEscapeKey = (event) => {
      if (event.key === 'Escape' && screenshotModal.isOpen) {
        handleCloseModal();
      }
    };

    if (screenshotModal.isOpen) {
      document.addEventListener('keydown', handleEscapeKey);
      // Prevent body scroll when modal is open
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.removeEventListener('keydown', handleEscapeKey);
      document.body.style.overflow = 'unset';
    };
  }, [screenshotModal.isOpen]);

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

  const getTestDetailsUrl = (testId) =>
    `/ui-test-details?testId=${testId}&batchTime=${batchTime}`;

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
        batchTime,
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
          'failedTestsScroll',
          JSON.stringify(scrollState),
        );
      } catch (storageError) {
        console.warn(
          'Unable to store failed tests scroll position:',
          storageError,
        );
      }
    }
  };

  // ========== Helper Components ==========
  const StatusIcon = ({ status, reviewed }) => {
    if (reviewed) {
      return (
        <div className='status-icon success'>
          <svg width='16' height='16' viewBox='0 0 16 16' fill='none'>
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
    return <div className='status-icon pending'></div>;
  };

  const TestCard = ({ test, index }) => (
    <div className='test-row'>
      {isBulkEditActive && (
        <div className='checkbox-section'>
          <label className='checkbox-wrapper'>
            <input
              type='checkbox'
              checked={currentSelections.has(test.testId)}
              onChange={() => handleTestSelect(test.testId)}
              className='checkbox-input'
            />
            <span className='checkbox-custom'></span>
          </label>
        </div>
      )}
      <Link
        to={getTestDetailsUrl(test.testId)}
        className='test-card'
        onClick={saveScrollPosition}
      >
        {/* Header Row */}
        <div className='card-header'>
          <div className='header-left'>
            <div className='row-number-section'>
              <span className='row-number'>{index + 1}</span>
            </div>
            <div className='status-section'>
              <StatusIcon status={test.status} reviewed={test.reviewed} />
            </div>
            <div className='test-name-section'>
              <div className='test-name-container'>
                <h4 className='test-name' title={test.testName}>
                  {test.testName}
                </h4>
                <button
                  className={`copy-test-name-btn ${copiedTestId === test.testId ? 'copied' : ''}`}
                  onClick={(e) =>
                    handleCopyTestName(test.testName, test.testId, e)
                  }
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
                {/* Basic test info row */}
                <div className='test-info-row'>
                  <span
                    className='assigned-user'
                    title={test.assigned || 'Unassigned'}
                  >
                    {test.assigned || 'Unassigned'}
                  </span>
                  {test.test_class && (
                    <div className='test-class-container'>
                      <span className='test-class' title={test.test_class}>
                        {test.test_class}
                      </span>
                      <button
                        className={`copy-test-class-btn ${copiedTestClassId === test.testId ? 'copied' : ''}`}
                        onClick={(e) =>
                          handleCopyTestClass(test.test_class, test.testId, e)
                        }
                        title='Copy test class to clipboard'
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
                        {copiedTestClassId === test.testId && (
                          <span className='copy-feedback'>Copied!</span>
                        )}
                      </button>
                    </div>
                  )}
                  <span className='test-suite'>• {test.testSuite}</span>
                  <span className='test-product'>• {test.testProduct}</span>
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
                        className={`button tiny secondary task-link ${getTaskStatusColorClass(test.status)}`}
                        title={test.status || 'R&D Task'}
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
                        className={`button tiny secondary task-link ${getTaskStatusColorClass(test.sdetStatus)}`}
                        title={test.sdetStatus || 'SDET Task'}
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

          {/* Failure Information Section - Center */}
          <div className='header-center'>
            {(test.failure_message ||
              test.failed_method_class ||
              test.failed_method) && (
              <div className='failure-section'>
                {test.failure_message && (
                  <div className='failure-detail'>
                    <div
                      className={`failure-text-container ${test.failureScreenshot ? 'clickable' : ''}`}
                      onClick={
                        test.failureScreenshot
                          ? (e) =>
                              handleScreenshotClick(
                                test.failureScreenshot,
                                test.testName,
                                e,
                              )
                          : undefined
                      }
                      title={
                        test.failureScreenshot
                          ? 'Click to view failure screenshot'
                          : undefined
                      }
                    >
                      <span className='failure-text'>
                        {test.failure_message}
                      </span>
                      <div className='failure-buttons'>
                        <button
                          className={`copy-failure-btn ${copiedTestId === `${test.testId}-failure` ? 'copied' : ''}`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleCopyTestName(
                              test.failure_message,
                              `${test.testId}-failure`,
                              e,
                            );
                          }}
                          title='Copy failure message'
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
                  </div>
                )}
                {(test.failed_method_class || test.failed_method) && (
                  <div className='failure-detail'>
                    <div className='failure-text-container'>
                      <span className='failure-text'>
                        {test.failed_method_class && test.failed_method
                          ? `${test.failed_method_class}.${test.failed_method}`
                          : test.failed_method_class || test.failed_method}
                      </span>
                      <div className='failure-buttons'>
                        <button
                          className={`copy-failure-btn ${copiedTestId === `${test.testId}-method` ? 'copied' : ''}`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleCopyTestName(
                              test.failed_method_class && test.failed_method
                                ? `${test.failed_method_class}.${test.failed_method}`
                                : test.failed_method_class ||
                                    test.failed_method,
                              `${test.testId}-method`,
                              e,
                            );
                          }}
                          title='Copy failed method'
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
                          {copiedTestId === `${test.testId}-method` && (
                            <span className='copy-feedback'>Copied!</span>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className='header-right'>
            <div className='header-right-content'>
              <span className='label secondary test-level'>
                {test.testLevel}
              </span>
              {test.manager && (
                <span className='manager-initials' title={String(test.manager)}>
                  {(() => {
                    const parts = String(test.manager).trim().split(/\s+/);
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
      </Link>
    </div>
  );

  const renderDevMode = () => {
    const devList = Array.isArray(filteredData) ? filteredData : [];

    return (
      <div className='grid-container failed-tests-container dev-mode-active'>
        <div className='dev-mode-container'>
          <div className='dev-mode-header'>
            <span className='dev-mode-title'>UI Failing Tests · Text View</span>
            <span className='dev-mode-meta'>Total: {devList.length}</span>
            {isFiltering && (
              <span className='dev-mode-meta filtering'>Filtering…</span>
            )}
          </div>

          {devList.length === 0 && (
            <div className='dev-mode-empty'>
              No failed UI tests were found in the selected test run.
            </div>
          )}

          {devList.map((test, index) => {
            const runTimestamp =
              test.timeOfTestRun ??
              test.time_of_test_run ??
              test.testRunTime ??
              'unknown';
            const rootCause =
              test.rootCause ?? test.root_cause ?? 'Unclassified';
            const failureMessage = test.failure_message ?? test.failureMessage;
            const failureScreenshot =
              test.failureScreenshot ?? test.failure_screenshot;
            const failedMethodClass =
              test.failed_method_class ?? test.failedMethodClass;
            const failedMethod = test.failed_method ?? test.failedMethod;
            const testUniqueId = test.testId ?? `${index}-${runTimestamp}`;

            const gridFields = [
              {
                key: 'Suite',
                value: test.testSuite || 'n/a',
                tone: 'accent',
                size: 'compact',
              },
              {
                key: 'Product',
                value: test.testProduct || 'n/a',
                tone: 'accent',
                size: 'compact',
              },
              {
                key: '',
                value:
                  rootCause === 'Environment Issue'
                    ? 'Env Issue'
                    : rootCause === 'Intended Product Change'
                      ? 'IPC'
                      : rootCause,
                tone: 'highlight',
                size: 'compact',
              },
              {
                key: 'Method',
                value:
                  failedMethodClass && failedMethod
                    ? `${failedMethodClass}.${failedMethod}`
                    : failedMethodClass || failedMethod || '—',
                tone: failedMethodClass || failedMethod ? 'accent' : undefined,
                size: 'wide',
              },
              failureMessage
                ? {
                    key: 'Failure',
                    value: failureMessage,
                    tone: 'muted',
                    multiline: true,
                    size: 'wide',
                    onClick: failureScreenshot
                      ? (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleScreenshotClick(
                            failureScreenshot,
                            test.testName || 'Failed Test',
                            e,
                          );
                        }
                      : undefined,
                  }
                : null,
            ].filter(Boolean);

            return (
              <div
                key={`${test.testId ?? index}-${runTimestamp}`}
                className='dev-mode-line'
              >
                <div className='dev-mode-row dev-mode-header-row'>
                  <span className='dev-index'>[{index + 1}]</span>
                  <button
                    type='button'
                    className={`dev-name-trigger${hoveredTestName === testUniqueId ? ' active' : ''}${devCopiedTestId === testUniqueId ? ' copied' : ''}`}
                    onClick={() =>
                      handleDevModeNameClick(test.testName, testUniqueId)
                    }
                    onMouseEnter={() => setHoveredTestName(testUniqueId)}
                    onMouseLeave={() =>
                      setHoveredTestName((prev) =>
                        prev === testUniqueId ? null : prev,
                      )
                    }
                    aria-label={`Copy test name for item ${index + 1}`}
                    title='Copy test name'
                  >
                    T
                    {devCopiedTestId === testUniqueId && (
                      <span className='copy-feedback'>Copied!</span>
                    )}
                  </button>
                  {hoveredTestName === testUniqueId && (
                    <span className='dev-name-tooltip'>
                      {test.testName || 'Unnamed Test'}
                    </span>
                  )}
                </div>

                <div className='dev-mode-grid'>
                  {gridFields.map(
                    (
                      { key, value, tone, isLink, multiline, size, onClick },
                      fieldIndex,
                    ) => {
                      const displayValue = value ?? 'n/a';
                      const valueClasses = ['dev-value'];
                      if (tone) valueClasses.push(tone);
                      if (isLink) valueClasses.push('dev-link');
                      if (multiline) valueClasses.push('multiline');
                      if (onClick) valueClasses.push('actionable');

                      const content =
                        isLink && displayValue !== '—' ? (
                          <a
                            href={displayValue}
                            target='_blank'
                            rel='noopener noreferrer'
                          >
                            {displayValue}
                          </a>
                        ) : onClick ? (
                          <button
                            type='button'
                            className='dev-inline-button'
                            onClick={onClick}
                            title='View failure screenshot'
                          >
                            {displayValue}
                          </button>
                        ) : (
                          displayValue
                        );

                      return (
                        <div
                          className={`dev-grid-field${multiline ? ' multiline-field' : ''}${size ? ` size-${size}` : ''}`}
                          key={`${key}-${fieldIndex}`}
                        >
                          <span className='dev-key'>{key}</span>
                          <span className={valueClasses.join(' ')}>
                            {content}
                          </span>
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            );
          })}

          {renderScreenshotModal()}
        </div>
      </div>
    );
  };

  const renderScreenshotModal = () =>
    screenshotModal.isOpen && (
      <div className='screenshot-modal-overlay'>
        <div className='screenshot-modal-content'>
          <div className='screenshot-modal-header'>
            <h4 className='screenshot-modal-title'>
              Failure Screenshot - {screenshotModal.testName}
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
          <div className='screenshot-modal-body'>
            <img
              src={screenshotModal.imageUrl}
              alt={`Failure screenshot for ${screenshotModal.testName}`}
              className='screenshot-modal-image'
              onError={(e) => {
                e.target.style.display = 'none';
                e.target.nextSibling.style.display = 'block';
              }}
            />
            <div
              className='screenshot-error-message'
              style={{ display: 'none' }}
            >
              Failed to load screenshot
            </div>
          </div>
        </div>
      </div>
    );

  // ========== Render ==========
  if (!batchTime) {
    return (
      <div className='grid-container failed-tests-container'>
        <div className='callout warning'>
          <p>
            Oops! No matching batch time was found. Please check your selection.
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

  if (isDevMode) {
    return renderDevMode();
  }

  return (
    <div className='grid-container failed-tests-container'>
      {/* Failed Tests Cards */}
      <div className='failed-tests-section'>
        <div className='cards-wrapper'>
          {isBulkEditActive && (
            <div className='select-all-section'>
              <label className='checkbox-wrapper'>
                <input
                  type='checkbox'
                  checked={selectAllChecked}
                  onChange={handleSelectAll}
                  className='checkbox-input'
                />
                <span className='checkbox-custom'></span>
              </label>
              <span className='select-all-label'>Select All</span>
            </div>
          )}
          {isFiltering && <LoadingOverlay />}
          <div className='test-cards-container'>
            {filteredData.map((test, index) => (
              <TestCard
                key={`${test.testId}-${test.timeOfTestRun}`}
                test={test}
                index={index}
              />
            ))}
          </div>
        </div>

        {filteredData.length === 0 && (
          <div className='callout secondary'>
            <p>No failed UI tests were found in the selected test run.</p>
          </div>
        )}
      </div>

      {renderScreenshotModal()}
    </div>
  );
};

// ===================== Export =====================
export default FailedTestsTable;
