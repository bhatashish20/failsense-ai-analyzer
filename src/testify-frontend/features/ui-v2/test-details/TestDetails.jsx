// ===================== Imports =====================
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Permission } from '../../../../shared/rbac.js';
import TestHistoryModal from '../../../components/shared/TestHistoryModal';
import { useAuth } from '../../../context/AuthContext';
import { useUserPreferences } from '../../../context/UserPreferencesContext';
import config from '../../../endpoints';
import socket from '../../../services/socket.js';
import authenticatedFetch from '../../../utils/authenticatedFetch';
import { formatTimestampForDisplay } from '../../../utils/formatStartTimeWithTimezones';
import {
  getUiRandDCopyText,
  getUiSdetCopyText,
} from '../../../utils/testDetailsCopyText';
import { RerunConfirmModal } from '../shared/RerunConfirmModal';
import { AttemptCard } from './AttemptCard';
import '../../../styles/ui/test-details.css';
import './test-details.css';
import '../../../styles/ui/failed-tests-table.css';
import '../../../styles/shared/global.css';

// ===================== Component =====================
export const TestDetails = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const testUid = searchParams.get('test_uid');
  const batchUid = searchParams.get('batch_uid');
  const { hasPermission } = useAuth();
  const { preferences } = useUserPreferences();
  const displayTimeZone =
    preferences.displayTimeZone === undefined ||
    preferences.displayTimeZone === null
      ? null
      : preferences.displayTimeZone;
  const canEdit = hasPermission(Permission.TEST_RUNS_EDIT_DETAILS);

  const [allAttempts, setAllAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [testNameCopied, setTestNameCopied] = useState(false);
  const [detailsCopiedForSDET, setDetailsCopiedForSDET] = useState(false);
  const [detailsCopiedForRAndD, setDetailsCopiedForRAndD] = useState(false);
  const [descriptionCopied, setDescriptionCopied] = useState(false);
  const [pathCopied, setPathCopied] = useState(false);
  const [metaCopied, setMetaCopied] = useState(null);
  const [rootCauseModalAttemptIdx, setRootCauseModalAttemptIdx] =
    useState(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [showRerunConfirm, setShowRerunConfirm] = useState(false);
  const [batchEndTime, setBatchEndTime] = useState(null);
  const [isVisible, setIsVisible] = useState(!document.hidden);
  const pollingIntervalRef = useRef(null);

  const RERUN_WINDOW_MS =
    (Number(import.meta.env.VITE_RERUN_WINDOW_HOURS) || 12) * 60 * 60 * 1000;
  const POLLING_INTERVAL_MS = 15000;

  const rerunExpired = useMemo(() => {
    if (!batchEndTime) return false;
    return Date.now() - new Date(batchEndTime).getTime() > RERUN_WINDOW_MS;
  }, [batchEndTime]);

  const hasInProgressAttempt = useMemo(
    () => allAttempts.some((a) => a.passed === null || a.passed === undefined),
    [allAttempts],
  );

  const fetchDetails = useCallback(
    async (isInitialLoad = true) => {
      if (!testUid || !batchUid) return;
      try {
        if (isInitialLoad) {
          setLoading(true);
          setError(null);
        }
        const res = await authenticatedFetch(
          `${config.endpoints.taapUiTestDetails}?batch_uid=${encodeURIComponent(batchUid)}&test_uid=${encodeURIComponent(testUid)}`,
        );
        if (!res.ok) {
          let message = 'Failed to load test details';
          try {
            const data = await res.json();
            if (data.error) message = data.error;
          } catch (_) {}
          if (isInitialLoad) {
            setError(message);
            setAllAttempts([]);
          } else {
            console.warn('[TAAP Test Details] Polling fetch failed:', message);
          }
          return;
        }
        const data = await res.json();
        const attempts = Array.isArray(data) ? data : [data];
        setAllAttempts(attempts);
      } catch (err) {
        if (isInitialLoad) {
          setError(err.message || 'Failed to load test details');
          setAllAttempts([]);
        } else {
          console.warn('[TAAP Test Details] Polling fetch failed:', err);
        }
      } finally {
        if (isInitialLoad) {
          setLoading(false);
        }
      }
    },
    [batchUid, testUid],
  );

  useEffect(() => {
    if (testUid && batchUid) {
      fetchDetails(true);
      authenticatedFetch(
        `${config.endpoints.taapUiTestBatch}?batch_uid=${encodeURIComponent(batchUid)}`,
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((batch) => {
          if (batch?.batch_end_time) setBatchEndTime(batch.batch_end_time);
        })
        .catch(() => {});
    } else {
      setLoading(false);
    }
  }, [testUid, batchUid, fetchDetails]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = !document.hidden;
      console.log(
        `[TAAP Test Details] Tab visibility changed: ${visible ? 'visible' : 'hidden'}`,
      );
      setIsVisible(visible);
      if (visible && hasInProgressAttempt) {
        console.log(
          '[TAAP Test Details] Tab visible again with rerun in progress, fetching latest data...',
        );
        fetchDetails(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [fetchDetails, hasInProgressAttempt]);

  useEffect(() => {
    if (!testUid || !batchUid || !hasInProgressAttempt || !isVisible) {
      if (pollingIntervalRef.current) {
        console.log(
          '[TAAP Test Details] Stopping polling (no in-progress attempt or tab hidden)',
        );
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
      return;
    }

    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
    }

    console.log(
      `[TAAP Test Details] Starting rerun polling every ${POLLING_INTERVAL_MS}ms`,
    );
    pollingIntervalRef.current = setInterval(() => {
      console.log('[TAAP Test Details] Polling for rerun status update...');
      fetchDetails(false);
    }, POLLING_INTERVAL_MS);

    return () => {
      if (pollingIntervalRef.current) {
        console.log(
          '[TAAP Test Details] Stopping and clearing polling interval',
        );
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [batchUid, testUid, hasInProgressAttempt, isVisible, fetchDetails]);

  useEffect(() => {
    if (allAttempts.length === 0) return;

    const handleTaapTestUpdated = (payload) => {
      setAllAttempts((prev) =>
        prev.map((attempt) => {
          if (attempt.uid !== payload.testUid) return attempt;
          return {
            ...attempt,
            assigned_to:
              'assigned_to' in payload
                ? payload.assigned_to
                : attempt.assigned_to,
            root_cause:
              'root_cause' in payload ? payload.root_cause : attempt.root_cause,
            mark_as_reviewed:
              'reviewed' in payload
                ? payload.reviewed
                : attempt.mark_as_reviewed,
            r_and_d_task:
              'r_and_d_task' in payload
                ? payload.r_and_d_task
                : attempt.r_and_d_task,
            sdet_task:
              'sdet_task' in payload ? payload.sdet_task : attempt.sdet_task,
            notes: 'notes' in payload ? payload.notes : attempt.notes,
          };
        }),
      );
    };

    socket.on('taap-test-updated', handleTaapTestUpdated);
    return () => socket.off('taap-test-updated', handleTaapTestUpdated);
  }, [allAttempts.length]);

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && rootCauseModalAttemptIdx !== null)
        setRootCauseModalAttemptIdx(null);
    };
    if (rootCauseModalAttemptIdx !== null) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [rootCauseModalAttemptIdx]);

  const handleAttemptUpdate = (attemptIdx, partialUpdate) => {
    setAllAttempts((prev) =>
      prev.map((a, i) => (i === attemptIdx ? { ...a, ...partialUpdate } : a)),
    );
  };

  const handleCopyTestName = async () => {
    const name = allAttempts[0]?.test_name;
    if (!name) return;
    try {
      await navigator.clipboard.writeText(name);
      setTestNameCopied(true);
      setTimeout(() => setTestNameCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy test name:', err);
    }
  };

  const handleCopyTestFailureDetailsForSDET = async () => {
    const details = allAttempts[0];
    if (!details) return;
    try {
      const detailsText = getUiSdetCopyText(details, {
        taskTitlePrefix: 'Fix failing UI 2.0 test',
        typeOfRunDefault: 'TAAP',
      });
      await navigator.clipboard.writeText(detailsText);
      setDetailsCopiedForSDET(true);
      setTimeout(() => setDetailsCopiedForSDET(false), 1000);
    } catch (err) {
      console.error('Failed to copy details for SDET:', err);
    }
  };

  const handleCopyTestFailureDetailsForRAndD = async () => {
    const details = allAttempts[0];
    if (!details) return;
    try {
      const detailsText = getUiRandDCopyText(details);
      await navigator.clipboard.writeText(detailsText);
      setDetailsCopiedForRAndD(true);
      setTimeout(() => setDetailsCopiedForRAndD(false), 1000);
    } catch (err) {
      console.error('Failed to copy details for R&D:', err);
    }
  };

  const handleCopyText = async (text, setter) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleRerunSuccess = () => {
    setShowRerunConfirm(false);
    fetchDetails(false);
  };

  if (!testUid || !batchUid) {
    return (
      <div className='test-details-container'>
        <div className='callout warning'>
          <p>
            No test selected. Please open a test from the failing tests list.
          </p>
          <button
            type='button'
            className='button primary'
            onClick={() => navigate('/ui/batch')}
          >
            Go to Failing Tests
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className='loading-container'>
        <div className='loading-banner'>Loading TAAP test details...</div>
      </div>
    );
  }

  if (error || allAttempts.length === 0) {
    return (
      <div className='test-details-layout'>
        <div className='test-details-main'>
          <div className='error-message-box'>
            <span className='error-icon' role='img' aria-label='Error'>
              ⚠️
            </span>
            <div className='error-content'>
              <div className='error-title'>
                Oops! Something went wrong while loading test details.
              </div>
              <div className='error-details'>
                {error || 'No test result found.'}
              </div>
              <button
                className='retry-button'
                onClick={() => window.location.reload()}
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const shared = allAttempts[0];
  const formatMetaDate = (value) => {
    if (!value) return '—';
    const { date } = formatTimestampForDisplay(value, displayTimeZone);
    return date === 'N/A' ? '—' : date;
  };

  const formatMetaTime = (value) => {
    if (!value) return '—';
    const { time } = formatTimestampForDisplay(value, displayTimeZone);
    return time === 'N/A' ? '—' : time;
  };

  const testsBaseUrl =
    import.meta.env.VITE_TESTS_BASE_URL || 'http://localhost:58888';
  const canViewMomentic = hasPermission(Permission.TEST_RUNS_OPEN_MOMENTIC);
  const canRerunTests = hasPermission(Permission.TEST_RUNS_RERUN);

  const getMomenticUrl = (attempt) => {
    if (!attempt.path) return null;
    return `${testsBaseUrl}/tests/${attempt.path.split('/').map(encodeURIComponent).join('/')}`;
  };

  const traceBaseUrl =
    'https://entrata-taap.s3.us-east-1.amazonaws.com/index.html?zipUrl=https%3A%2F%2Fentrata-taap.s3.us-east-1.amazonaws.com%2F';

  const getTraceUrl = (attempt) => {
    const raw = attempt?.momentic_url;
    if (!raw || typeof raw !== 'string') return null;
    const marker = 's3://entrata-taap/';
    const markerIndex = raw.indexOf(marker);
    if (markerIndex === -1) return null;
    const remainder = raw.slice(markerIndex + marker.length);
    if (!remainder.startsWith('taap-momentic')) return null;
    return `${traceBaseUrl}${encodeURIComponent(remainder)}&detailedTraces=true`;
  };

  return (
    <>
      <div className='test-details-layout'>
        <div className='test-details-main'>
          {/* ===== Shared: Meta row + Rerun ===== */}
          <div className='test-details-meta-header'>
            <div className='test-details-meta-row'>
              <div>
                <span className='meta-label'>Type of Run</span>
                <span className='meta-value'>
                  {shared.type_of_run ?? 'TAAP'}
                </span>
              </div>
              <div>
                <span className='meta-label'>Environment</span>
                <span className='meta-value'>{shared.environment ?? '—'}</span>
              </div>
              <div>
                <span className='meta-label'>Branch</span>
                <span className='meta-value'>{shared.branch ?? '—'}</span>
              </div>
            </div>
            {canRerunTests && (
              <div className='rerun-btn-wrapper'>
                <button
                  type='button'
                  className='rerun-btn'
                  onClick={() => setShowRerunConfirm(true)}
                  disabled={hasInProgressAttempt || rerunExpired}
                >
                  Rerun
                </button>
                {hasInProgressAttempt && !rerunExpired && (
                  <span className='rerun-tooltip'>
                    An attempt is already running
                  </span>
                )}
                {rerunExpired && (
                  <span className='rerun-tooltip'>
                    Rerun window has expired
                  </span>
                )}
              </div>
            )}
          </div>

          {/* ===== Shared: Test name + action buttons ===== */}
          <div className='test-details-title'>
            <div className='callout test-title-modern'>
              <div className='media-object'>
                <div className='media-object-section main-section'>
                  <h6 className='title-label'>Test Name</h6>
                  <div className='test-name-display'>
                    <div className='test-name-inline-wrap'>
                      <span className='test-name'>
                        {shared.test_name || '—'}
                      </span>
                      <button
                        className='button tiny secondary copy-name-btn'
                        onClick={handleCopyTestName}
                        title='Copy test name to clipboard'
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
                        {testNameCopied && (
                          <span className='copy-feedback'>Copied!</span>
                        )}
                      </button>
                    </div>
                    <div className='action-btn-group'>
                      <button
                        type='button'
                        className='button tiny secondary action-btn'
                        onClick={() => setHistoryModalOpen(true)}
                        title='View failure history (last 100 days)'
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
                          <line x1='18' y1='20' x2='18' y2='10'></line>
                          <line x1='12' y1='20' x2='12' y2='4'></line>
                          <line x1='6' y1='20' x2='6' y2='14'></line>
                        </svg>
                        <span style={{ marginLeft: '4px' }}>History</span>
                      </button>
                      <button
                        className='button tiny secondary action-btn'
                        onClick={handleCopyTestFailureDetailsForSDET}
                        title='Copy failure details for SDET task'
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
                        <span style={{ marginLeft: '4px' }}>SDET</span>
                        {detailsCopiedForSDET && (
                          <span className='copy-feedback'>Copied!</span>
                        )}
                      </button>
                      <button
                        className='button tiny secondary action-btn'
                        onClick={handleCopyTestFailureDetailsForRAndD}
                        title='Copy failure details for R&D task'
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
                        <span style={{ marginLeft: '4px' }}>R&D</span>
                        {detailsCopiedForRAndD && (
                          <span className='copy-feedback'>Copied!</span>
                        )}
                      </button>
                      {canViewMomentic && getMomenticUrl(shared) && (
                        <a
                          href={getMomenticUrl(shared)}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='button tiny secondary action-btn momentic-btn'
                          title='Open this test in Momentic'
                        >
                          Open in Momentic
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ===== Two-column layout: Test Info (left) + Attempts (right) ===== */}
          <div className='test-details-columns'>
            {/* ===== Test Info Section (left column) ===== */}
            <div className='test-info-section'>
              <h5 className='test-info-section-title'>Test Info</h5>
              {shared.description && (
                <div className='test-info-row'>
                  <h6 className='test-info-label'>Description</h6>
                  <div className='test-info-value-row'>
                    <p className='test-info-value'>{shared.description}</p>
                    <button
                      type='button'
                      className='test-info-copy-btn'
                      onClick={() =>
                        handleCopyText(shared.description, setDescriptionCopied)
                      }
                      title='Copy description'
                    >
                      {descriptionCopied ? (
                        <span className='copy-feedback'>Copied!</span>
                      ) : (
                        <svg
                          width='13'
                          height='13'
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
                      )}
                    </button>
                  </div>
                </div>
              )}

              {shared.path && (
                <div className='test-info-row'>
                  <h6 className='test-info-label'>Test Path</h6>
                  <div className='test-info-value-row'>
                    <p className='test-info-value breakword'>{shared.path}</p>
                    <button
                      type='button'
                      className='test-info-copy-btn'
                      onClick={() => handleCopyText(shared.path, setPathCopied)}
                      title='Copy test path'
                    >
                      {pathCopied ? (
                        <span className='copy-feedback'>Copied!</span>
                      ) : (
                        <svg
                          width='13'
                          height='13'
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
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className='test-info-meta-row'>
                {shared.suite && (
                  <div className='test-info-meta-item'>
                    <h6 className='test-info-label'>Suite</h6>
                    <p className='test-info-value test-info-value-inline'>
                      {shared.suite}
                      <button
                        type='button'
                        className='test-info-copy-btn test-info-copy-inline'
                        onClick={() => {
                          handleCopyText(shared.suite, () => {});
                          setMetaCopied('suite');
                          setTimeout(() => setMetaCopied(null), 2000);
                        }}
                        title='Copy suite'
                      >
                        {metaCopied === 'suite' ? (
                          <span className='copy-feedback'>Copied!</span>
                        ) : (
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
                        )}
                      </button>
                    </p>
                  </div>
                )}
                {shared.component && (
                  <div className='test-info-meta-item'>
                    <h6 className='test-info-label'>Component</h6>
                    <p className='test-info-value test-info-value-inline'>
                      {shared.component}
                      <button
                        type='button'
                        className='test-info-copy-btn test-info-copy-inline'
                        onClick={() => {
                          handleCopyText(shared.component, () => {});
                          setMetaCopied('component');
                          setTimeout(() => setMetaCopied(null), 2000);
                        }}
                        title='Copy component'
                      >
                        {metaCopied === 'component' ? (
                          <span className='copy-feedback'>Copied!</span>
                        ) : (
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
                        )}
                      </button>
                    </p>
                  </div>
                )}
                {shared.product && (
                  <div className='test-info-meta-item'>
                    <h6 className='test-info-label'>Product</h6>
                    <p className='test-info-value test-info-value-inline'>
                      {shared.product}
                      <button
                        type='button'
                        className='test-info-copy-btn test-info-copy-inline'
                        onClick={() => {
                          handleCopyText(shared.product, () => {});
                          setMetaCopied('product');
                          setTimeout(() => setMetaCopied(null), 2000);
                        }}
                        title='Copy product'
                      >
                        {metaCopied === 'product' ? (
                          <span className='copy-feedback'>Copied!</span>
                        ) : (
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
                        )}
                      </button>
                    </p>
                  </div>
                )}
                <div className='test-info-meta-item'>
                  <h6 className='test-info-label'>Test Labels</h6>
                  <div className='test-info-labels-list'>
                    {Array.isArray(shared.labels) &&
                    shared.labels.length > 0 ? (
                      shared.labels.map((label) => (
                        <span key={label} className='label secondary'>
                          {label}
                        </span>
                      ))
                    ) : (
                      <span className='test-info-value'>None</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ===== Attempts Section ===== */}
            <div className='attempts-section'>
              <h5 className='attempts-section-title'>
                Attempts
                <span className='attempts-count'>{allAttempts.length}</span>
              </h5>

              {allAttempts.map((attempt, idx) => (
                <AttemptCard
                  key={attempt.uid}
                  attempt={attempt}
                  attemptNumber={allAttempts.length - idx}
                  canEdit={canEdit}
                  bulkUpdateEndpoint={config.endpoints.taapUiBulkUpdate}
                  navigate={navigate}
                  batchTimeFromUrl={searchParams.get('batch_uid')}
                  onUpdate={(partial) => handleAttemptUpdate(idx, partial)}
                  onOpenRootCause={() => setRootCauseModalAttemptIdx(idx)}
                  formatMetaDate={formatMetaDate}
                  formatMetaTime={formatMetaTime}
                  getTraceUrl={getTraceUrl}
                  defaultExpanded={idx === 0}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {rootCauseModalAttemptIdx !== null &&
        allAttempts[rootCauseModalAttemptIdx]?.failure_root_cause && (
          <div
            className='screenshot-modal-overlay root-cause-analysis-modal'
            style={{ left: 'var(--sidebar-width, 240px)' }}
            onClick={() => setRootCauseModalAttemptIdx(null)}
          >
            <div
              className='screenshot-modal-content root-cause-analysis-modal-content'
              onClick={(e) => e.stopPropagation()}
            >
              <div className='screenshot-modal-header'>
                <h4 className='screenshot-modal-title'>Root Cause Analysis</h4>
                <button
                  type='button'
                  className='screenshot-modal-close'
                  onClick={() => setRootCauseModalAttemptIdx(null)}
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
              <div className='screenshot-modal-body root-cause-analysis-modal-body'>
                <p className='modal-section-text root-cause-analysis-text'>
                  {allAttempts[rootCauseModalAttemptIdx].failure_root_cause}
                </p>
              </div>
            </div>
          </div>
        )}

      {showRerunConfirm && (
        <RerunConfirmModal
          batchUid={batchUid}
          testUids={[testUid]}
          onClose={() => setShowRerunConfirm(false)}
          onSuccess={handleRerunSuccess}
        />
      )}

      <TestHistoryModal
        isOpen={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        testName={shared?.test_name}
        currentBatchTime={shared?.start_time}
        typeOfRun={shared?.type_of_run}
        failedMethod={null}
        failureMessage={shared?.failure_summary ?? null}
        historyEndpoint={config.endpoints.taapUiTestFailureHistory}
      />
    </>
  );
};
