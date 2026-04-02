// ===================== Imports =====================
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import '../../styles/ui/failed-tests-table.css';
import '../../styles/shared/global.css';
import {
  extractTicketId,
  getTaskStatusColorClass,
} from '../../utils/taskUtils';
import LoadingOverlay from '../ui/LoadingOverlay';
import { FailSenseColumns } from '../shared/FailSenseColumns';

/** Same initials logic as UI failing tests (first + last name letter). */
function managerNameToInitials(name) {
  const parts = String(name).trim().split(/\s+/);
  const first = parts[0]?.[0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return `${first}${last}`.toUpperCase();
}

// ===================== Component =====================
const APIFailedTestsTable = ({
  batchTime,
  filteredData,
  loading,
  error,
  isFiltering,
  isBulkEditActive,
  onSelectionChange,
  selectedTestIds,
  failSenseByTestId = {},
}) => {
  // ========== State ==========
  const [copiedTestId, setCopiedTestId] = useState(null);

  // Use selectedTestIds prop directly, default to empty set if not provided
  const currentSelections = selectedTestIds || new Set();

  // Update select all state when selections or data change
  const selectAllChecked =
    currentSelections.size === filteredData.length && filteredData.length > 0;

  // ========== Selection Handlers ==========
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

  const getTestDetailsUrl = (testId) =>
    `/api-test-details?testId=${testId}&batchTime=${batchTime}`;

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
                  {test.testFileName && (
                    <div className='test-class-container'>
                      <span className='test-class' title={test.testFileName}>
                        {test.testFileName}
                      </span>
                      <button
                        className={`copy-test-class-btn ${copiedTestId === `${test.testId}-fileName` ? 'copied' : ''}`}
                        onClick={(e) =>
                          handleCopyTestName(
                            test.testFileName,
                            `${test.testId}-fileName`,
                            e,
                          )
                        }
                        title='Copy file name to clipboard'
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
                        {copiedTestId === `${test.testId}-fileName` && (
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
            {(test.failureMessage || test.endpoint) && (
              <div className='failure-section'>
                {test.failureMessage && (
                  <div className='failure-detail'>
                    <div className='failure-text-container'>
                      <span className='failure-text'>
                        {test.failureMessage}
                      </span>
                      <div className='failure-buttons'>
                        <button
                          className={`copy-failure-btn ${copiedTestId === `${test.testId}-failure` ? 'copied' : ''}`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleCopyTestName(
                              test.failureMessage,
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
                {test.endpoint && (
                  <div className='failure-detail'>
                    <div className='failure-text-container'>
                      <span className='failure-text'>
                        Endpoint: {test.endpoint}
                      </span>
                      <div className='failure-buttons'>
                        <button
                          className={`copy-failure-btn ${copiedTestId === `${test.testId}-endpoint` ? 'copied' : ''}`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleCopyTestName(
                              test.endpoint,
                              `${test.testId}-endpoint`,
                              e,
                            );
                          }}
                          title='Copy endpoint'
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
                          {copiedTestId === `${test.testId}-endpoint` && (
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
              {test.testLevel && (
                <span className='label secondary test-level'>
                  {test.testLevel}
                </span>
              )}
              {test.manager && (
                <span className='manager-initials' title={String(test.manager)}>
                  {managerNameToInitials(test.manager)}
                </span>
              )}
            </div>
          </div>
        </div>
      </Link>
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
          <p>Oops! Something went wrong while loading failing API tests.</p>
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
        <div className='loading-banner'>Loading API test results...</div>
      </div>
    );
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
                key={`${test.testId}-${test.timeOfTestRunEpoch}`}
                test={test}
                index={index}
              />
            ))}
          </div>
        </div>

        {filteredData.length === 0 && (
          <div className='callout secondary'>
            <p>No failed API tests were found in the selected test run.</p>
          </div>
        )}
      </div>
    </div>
  );
};

// ===================== Export =====================
export default APIFailedTestsTable;
