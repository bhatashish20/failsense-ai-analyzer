import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Permission } from '../../../../shared/rbac.js';
import BulkEditForm from '../../../components/shared/BulkEditForm';
import { useAuth } from '../../../context/AuthContext';
import { useFilters } from '../../../context/FiltersContext';
import config from '../../../endpoints';
import useFailedTaapUiTests from '../../../hooks/useFailedTaapUiTests';
import MainLayout from '../../../layout/MainLayout';
import authenticatedFetch from '../../../utils/authenticatedFetch';
import { RerunConfirmModal } from '../shared/RerunConfirmModal';
import { buildFailureIntelligenceDigest } from './buildFailureIntelligenceDigest';
import { FailureIntelligenceModal } from './FailureIntelligenceModal';
import { Filters } from './Filters';
import { Summary } from './Summary';
import { TestsTable } from './TestsTable';
import '../../../styles/ui/failed-tests-table.css';
import '../shared/select-mode.css';
import './ai-enforcer-confirm.css';

function AutoAlertsBellIcon({ className }) {
  return (
    <svg
      className={className}
      viewBox='0 0 24 24'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      aria-hidden
    >
      <path
        d='M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
      <path
        d='M10.29 21a1.94 1.94 0 0 0 3.42 0'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
    </svg>
  );
}

/**
 * TestBatchPage displays the failed tests for a TAAP batch.
 *
 * Features:
 * - Summary section with batch metadata and statistics
 * - Filters for Suite, Product, Assigned To, Test Level, Root Cause, Reviewed
 * - Bulk Edit functionality
 * - Table of failed tests with failure details modal
 */
export const TestBatchPage = () => {
  const [searchParams] = useSearchParams();
  const batchUid = searchParams.get('batch_uid');
  const typeParam = searchParams.get('type');
  const isEliPlusBatch =
    String(typeParam || '')
      .toLowerCase()
      .replace(/%2b/gi, '+') === 'eli+';
  const { hasPermission } = useAuth();
  const { taapFilters } = useFilters();
  const canEdit = hasPermission(Permission.TEST_RUNS_EDIT_DETAILS);
  const canRerunTests = hasPermission(Permission.TEST_RUNS_RERUN);
  const [isFiltering, setIsFiltering] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [showBulkEditForm, setShowBulkEditForm] = useState(false);
  const [showRerunSection, setShowRerunSection] = useState(false);
  const [showRerunConfirmModal, setShowRerunConfirmModal] = useState(false);
  const [selectedTestIds, setSelectedTestIds] = useState(new Set());
  const [successMessage, setSuccessMessage] = useState('');
  const [failSenseLoading, setFailSenseLoading] = useState(false);
  const [failSenseByTestId, setFailSenseByTestId] = useState({});
  const [failureIntelModal, setFailureIntelModal] = useState({
    open: false,
    phase: 'idle',
    digest: null,
    error: null,
  });
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isScrollRestored, setIsScrollRestored] = useState(false);
  const [batchSlackWatchServerOn, setBatchSlackWatchServerOn] =
    useState(false);
  const [batchSlackWatchActive, setBatchSlackWatchActive] = useState(false);
  const [batchSlackWatchLoading, setBatchSlackWatchLoading] = useState(false);
  const [showAiEnforcerConfirm, setShowAiEnforcerConfirm] = useState(false);

  const hasRestoredScroll = useRef(false);

  const RERUN_WINDOW_MS =
    (Number(import.meta.env.VITE_RERUN_WINDOW_HOURS) || 12) * 60 * 60 * 1000;

  const {
    allTestData,
    filteredData,
    setFilteredData,
    summaryInfo,
    loading,
    error,
    fetchFailedTests,
  } = useFailedTaapUiTests(batchUid, taapFilters);

  useEffect(() => {
    setFailSenseByTestId({});
  }, [batchUid]);

  useEffect(() => {
    let cancelled = false;
    if (!batchUid || !canEdit || isEliPlusBatch) {
      setBatchSlackWatchServerOn(false);
      setBatchSlackWatchActive(false);
      return undefined;
    }
    (async () => {
      try {
        const res = await authenticatedFetch(
          config.endpoints.failSenseTaapBatchSlackWatch,
        );
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        setBatchSlackWatchServerOn(Boolean(data.enabled));
        const uids = Array.isArray(data.batch_uids) ? data.batch_uids : [];
        setBatchSlackWatchActive(uids.includes(batchUid));
      } catch {
        if (!cancelled) {
          setBatchSlackWatchServerOn(false);
          setBatchSlackWatchActive(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batchUid, canEdit, isEliPlusBatch]);

  const rerunExpired = useMemo(() => {
    if (!summaryInfo?.batchEndTime) return false;
    return (
      Date.now() - new Date(summaryInfo.batchEndTime).getTime() >
      RERUN_WINDOW_MS
    );
  }, [summaryInfo?.batchEndTime]);

  // Manage initial loading state to prevent flash of content
  useEffect(() => {
    if (!loading && allTestData) {
      setIsInitialLoading(false);
    }
  }, [loading, allTestData]);

  // Restore scroll position when returning to this page
  useEffect(() => {
    if (hasRestoredScroll.current) {
      return;
    }

    if (
      typeof window === 'undefined' ||
      typeof window.sessionStorage === 'undefined'
    ) {
      return;
    }

    if (loading || isInitialLoading) {
      return;
    }

    const stored = window.sessionStorage.getItem('taapFailedTestsScroll');
    if (!stored) {
      hasRestoredScroll.current = true;
      setIsScrollRestored(true);
      return;
    }

    try {
      const {
        batchUid: storedBatchUid,
        positions,
        timestamp,
      } = JSON.parse(stored);
      if (
        storedBatchUid === batchUid &&
        positions &&
        typeof positions === 'object'
      ) {
        // Prevent restoring stale data when user navigated after a long time
        if (timestamp && Date.now() - Number(timestamp) > 1000 * 60 * 30) {
          throw new Error('Stored scroll position expired');
        }

        const mainContent = document.querySelector('.main-content');
        const testResultsContainer = document.querySelector(
          '.test-results-container',
        );

        if (testResultsContainer && typeof positions.testResults === 'number') {
          testResultsContainer.scrollTop = positions.testResults;
        }

        if (mainContent && typeof positions.main === 'number') {
          mainContent.scrollTop = positions.main;
        }

        requestAnimationFrame(() => {
          if (typeof positions.window === 'number') {
            window.scrollTo(0, positions.window);
          }
        });
      }
    } catch (parseError) {
      console.warn(
        'Unable to restore TAAP failed tests scroll position:',
        parseError,
      );
    } finally {
      hasRestoredScroll.current = true;
      setIsScrollRestored(true);
      window.sessionStorage.removeItem('taapFailedTestsScroll');
    }
  }, [batchUid, isInitialLoading, loading]);

  // Handle test selection changes
  const handleSelectionChange = (newSelectedTests) => {
    setSelectedTestIds(newSelectedTests);
  };

  const handleFiltersClick = () => {
    setShowFilters((prev) => !prev);
  };

  const handleBulkEditClick = () => {
    setShowBulkEditForm((prev) => {
      const opening = !prev;
      if (opening) {
        setShowRerunSection(false);
        setIsSelectMode(true);
      } else {
        setSelectedTestIds(new Set());
        setIsSelectMode(false);
      }
      return opening;
    });
  };

  const handleRerunClick = () => {
    setShowRerunSection((prev) => {
      const opening = !prev;
      if (opening) {
        setShowBulkEditForm(false);
        setIsSelectMode(true);
      } else {
        setSelectedTestIds(new Set());
        setIsSelectMode(false);
      }
      return opening;
    });
  };

  const handleRerunSuccess = () => {
    setShowRerunConfirmModal(false);
    setSelectedTestIds(new Set());
    setShowRerunSection(false);
    setIsSelectMode(false);
    fetchFailedTests(false);
  };

  const getFilteredTestUids = () => [
    ...new Set(
      (filteredData || [])
        .map((t) => t.testUid)
        .filter((u) => u != null && String(u).trim() !== ''),
    ),
  ];

  const closeFailureIntelModal = () => {
    setFailureIntelModal({
      open: false,
      phase: 'idle',
      digest: null,
      error: null,
    });
  };

  /** Opens confirmation before Run AI Enforcer (Jira / analysis disclosure). */
  const handleRunAiEnforcerClick = () => {
    if (!batchUid || failSenseLoading) return;
    const testUids = getFilteredTestUids();
    if (testUids.length === 0) {
      alert(
        'No failing tests in the current view. Adjust filters or open a batch with failures.',
      );
      return;
    }
    setShowAiEnforcerConfirm(true);
  };

  const handleAiEnforcerConfirmNo = () => {
    setShowAiEnforcerConfirm(false);
  };

  const handleAiEnforcerConfirmYes = () => {
    setShowAiEnforcerConfirm(false);
    void executeRunAiEnforcer();
  };

  /** Run AI Enforcer: failure intelligence (memory, classify, Slack/Jira per env) scoped to visible rows. */
  const executeRunAiEnforcer = async () => {
    if (!batchUid) return;
    const testUids = getFilteredTestUids();
    if (testUids.length === 0) {
      alert(
        'No failing tests in the current view. Adjust filters or open a batch with failures.',
      );
      return;
    }
    setFailureIntelModal({
      open: true,
      phase: 'running',
      digest: null,
      error: null,
    });
    setFailSenseLoading(true);
    try {
      const fsRes = await authenticatedFetch(config.endpoints.failSenseTaap, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_uid: batchUid,
          test_uids: testUids,
          /** Explicit live run: Slack + Jira per server env (Jira requires credentials + toggles). Omitting dry_run defaulted to dry mode when FAILSENSE_DRY_RUN was unset. */
          dry_run: false,
        }),
      });
      const data = await fsRes.json().catch(() => ({}));
      if (!fsRes.ok) {
        const msg =
          typeof data?.error === 'string'
            ? data.error
            : data?.details || fsRes.statusText;
        throw new Error(msg || 'Run AI Enforcer request failed');
      }

      const map = {};
      for (const a of data.analyses || []) {
        map[String(a.test_key)] = {
          aiSummary: a.ai_summary,
          aiNextStep: a.ai_next_step,
          failureType: a.failure_type,
          owner: a.owner,
          actionTaken: a.action_taken || '—',
          whyFailed: a.why_failed,
          agentClassification: a.agent_classification,
          confidence: a.confidence,
          patternMemory: a.pattern_memory,
          fixHint: a.fix_hint,
          priority: a.priority,
          suggestedTeam: a.suggested_team,
          agentActions: a.agent_actions,
          testLevel: a.test_level,
          slackUrgency: a.slack_urgency,
        };
      }
      setFailSenseByTestId(map);

      const digest = buildFailureIntelligenceDigest(data);
      setFailureIntelModal({
        open: true,
        phase: 'complete',
        digest,
        error: null,
      });

      const n = data.analyses?.length ?? 0;
      setSuccessMessage(
        `Run AI Enforcer finished: ${n} investigation${n === 1 ? '' : 's'}. Open any row for full agent output.`,
      );
      setTimeout(() => setSuccessMessage(''), 12000);
    } catch (err) {
      console.error('Run AI Enforcer error:', err);
      setFailureIntelModal({
        open: true,
        phase: 'error',
        digest: null,
        error: err?.message || 'Run AI Enforcer failed',
      });
    } finally {
      setFailSenseLoading(false);
    }
  };

  useEffect(() => {
    if (!showAiEnforcerConfirm) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowAiEnforcerConfirm(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAiEnforcerConfirm]);

  const handleToggleBatchSlackWatch = async () => {
    if (!batchUid || batchSlackWatchLoading) return;
    setBatchSlackWatchLoading(true);
    try {
      if (batchSlackWatchActive) {
        const res = await authenticatedFetch(
          config.endpoints.failSenseTaapBatchSlackWatchStop,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ batch_uid: batchUid }),
          },
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || res.statusText);
        }
        setBatchSlackWatchActive(false);
        setSuccessMessage('Batch Slack digest stopped for this batch.');
      } else {
        const res = await authenticatedFetch(
          config.endpoints.failSenseTaapBatchSlackWatch,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ batch_uid: batchUid }),
          },
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || res.statusText);
        }
        setBatchSlackWatchActive(true);
        setBatchSlackWatchServerOn(true);
        setSuccessMessage(
          'Batch Slack digest on: one message now, then every 5 min until you turn it off.',
        );
      }
      setTimeout(() => setSuccessMessage(''), 10000);
    } catch (err) {
      console.error('Batch Slack watch toggle:', err);
      alert(err?.message || 'Could not update batch Slack digest.');
    } finally {
      setBatchSlackWatchLoading(false);
    }
  };

  // Handle bulk edit save
  const handleBulkEditSave = async (formData) => {
    try {
      if (selectedTestIds.size === 0) {
        alert('Please select at least one test to update.');
        return;
      }

      // Prepare updates object, filtering out 'no-change' values
      const updates = {};

      // Map frontend field names to backend field names
      if (formData.assigned_to !== 'no-change') {
        updates.assigned_to =
          formData.assigned_to === '' || formData.assigned_to === 'Unassigned'
            ? null
            : formData.assigned_to;
      }
      if (formData.root_cause !== 'no-change') {
        updates.root_cause = formData.root_cause;
      }
      if (formData.reviewed !== 'no-change') {
        updates.reviewed = formData.reviewed;
      }
      if (formData.devJiraTicket !== 'no-change') {
        updates.r_and_d_task =
          formData.devJiraTicket === '' ? null : formData.devJiraTicket;
      }
      if (formData.sdetJiraTicket !== 'no-change') {
        updates.sdet_task =
          formData.sdetJiraTicket === '' ? null : formData.sdetJiraTicket;
      }
      if (formData.notes !== 'no-change') {
        updates.notes = formData.notes === '' ? null : formData.notes;
      }

      if (Object.keys(updates).length === 0) {
        alert('Please make at least one change to update.');
        return;
      }

      const response = await authenticatedFetch(
        config.endpoints.taapUiBulkUpdate,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            testUids: Array.from(selectedTestIds),
            updates: updates,
          }),
        },
      );

      if (!response.ok) {
        let message = 'Failed to update tests';
        try {
          const contentType = response.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const errorData = await response.json();
            message = errorData.error || JSON.stringify(errorData);
          } else {
            const text = await response.text();
            if (text) message = text;
          }
        } catch (_) {
          // ignore parsing errors and use default message
        }
        throw new Error(message);
      }

      // Show transient success message
      setSuccessMessage('Bulk Changes Applied Successfully');
      setTimeout(() => setSuccessMessage(''), 2000);

      // Immediately refetch latest data without showing loading spinner
      fetchFailedTests(false);

      setSelectedTestIds(new Set());
      setShowBulkEditForm(false);
    } catch (error) {
      console.error('Bulk update error:', error);
      alert('Failed to update tests: ' + error.message);
    }
  };

  return (
    <MainLayout>
      {/* taap-batch-ui-v2 scopes ui-v2-only CSS (tests-table, summary, select-mode); legacy /ui-failing-tests shares .failed-tests-container */}
      <div className='test-results-container taap-batch-ui-v2'>
        <div className='test-results-content'>
          {/* Summary Section */}
          <Summary summaryInfo={summaryInfo} />

          {/* Action Panel + Filters / Bulk Edit Section */}
          {!loading && !isInitialLoading && isScrollRestored && (
            <div className='filters-row-wrapper'>
              {successMessage && (
                <div className='bulk-success-message'>{successMessage}</div>
              )}
              <div className='select-mode-panel taap-batch-toolbar'>
                <div className='taap-batch-toolbar-tabs'>
                  <button
                    type='button'
                    className={`select-mode-button${showFilters ? ' active' : ''}`}
                    onClick={handleFiltersClick}
                  >
                    Filters
                  </button>
                  {canEdit && (
                    <button
                      type='button'
                      className={`select-mode-button${showBulkEditForm ? ' active' : ''}`}
                      onClick={handleBulkEditClick}
                    >
                      Bulk Edit
                    </button>
                  )}
                </div>
                <div className='taap-batch-toolbar-actions'>
                  {canEdit && (
                    <button
                      type='button'
                      className='analyze-act-button'
                      onClick={handleRunAiEnforcerClick}
                      disabled={failSenseLoading || !batchUid}
                      title='Run AI Enforcer — analyze visible failures, spot patterns from history, and drive next actions (Slack/Jira per server config).'
                    >
                      {failSenseLoading
                        ? 'Run AI Enforcer…'
                        : '⚡ Run AI Enforcer'}
                    </button>
                  )}
                  {canEdit && !isEliPlusBatch && (
                    <div
                      className={`auto-alerts-toggle-wrap${batchSlackWatchActive ? ' auto-alerts-toggle-wrap--on' : ''}${batchSlackWatchLoading ? ' auto-alerts-toggle-wrap--loading' : ''}${!batchSlackWatchServerOn ? ' auto-alerts-toggle-wrap--server-off' : ''}`}
                    >
                      <div className='auto-alerts-leading'>
                        <span
                          className={`auto-alerts-bell-wrap${batchSlackWatchActive ? ' auto-alerts-bell-wrap--active' : ''}`}
                        >
                          <AutoAlertsBellIcon className='auto-alerts-bell' />
                        </span>
                        <div className='auto-alerts-copy'>
                          <span className='auto-alerts-toggle-label'>
                            Auto Alerts
                          </span>
                          <span className='auto-alerts-sublabel'>
                            {!batchSlackWatchServerOn ?
                              'Not available on server'
                            : batchSlackWatchLoading ?
                              'Updating…'
                            : batchSlackWatchActive ?
                              'Slack · every 5 minutes'
                            : 'Off — tap to start'}
                          </span>
                        </div>
                      </div>
                      <button
                        type='button'
                        role='switch'
                        aria-checked={batchSlackWatchActive}
                        aria-busy={batchSlackWatchLoading}
                        aria-label={
                          batchSlackWatchActive ?
                            'Turn off Auto Alerts'
                          : 'Turn on Auto Alerts'
                        }
                        className={`auto-alerts-switch${batchSlackWatchActive ? ' auto-alerts-switch--on' : ''}`}
                        onClick={handleToggleBatchSlackWatch}
                        disabled={
                          batchSlackWatchLoading ||
                          !batchUid ||
                          !batchSlackWatchServerOn
                        }
                        title={
                          !batchSlackWatchServerOn ?
                            'Enable FAILSENSE_UI20_BATCH_SLACK_WATCH_ENABLED=true on the server, then restart.'
                          : batchSlackWatchActive ?
                            'Stop repeating this batch summary to Slack every 5 minutes.'
                          : 'Post this batch summary to Slack now, then every 5 minutes until stopped (survives page close; server restart clears watches).'
                        }
                      >
                        <span className='auto-alerts-switch-track'>
                          <span className='auto-alerts-switch-thumb' />
                        </span>
                      </button>
                    </div>
                  )}
                  {canRerunTests && (
                    <div className='rerun-btn-wrapper'>
                      <button
                        type='button'
                        className={`select-mode-button${showRerunSection ? ' active' : ''}`}
                        onClick={handleRerunClick}
                        disabled={rerunExpired}
                      >
                        Rerun
                      </button>
                      {rerunExpired && (
                        <span className='rerun-tooltip'>
                          Rerun window has expired
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              {showFilters && (
                <Filters
                  allTestData={allTestData}
                  onDataFiltered={setFilteredData}
                  onFilteringStateChange={setIsFiltering}
                />
              )}
              {showBulkEditForm && (
                <div className='inline-bulk-edit-wrapper'>
                  <BulkEditForm
                    onSave={handleBulkEditSave}
                    onCancel={() => setShowBulkEditForm(false)}
                    selectedCount={selectedTestIds.size}
                  />
                </div>
              )}
              {showRerunSection && (
                <div className='inline-rerun-wrapper'>
                  <div className='inline-rerun-content'>
                    <p
                      className='rerun-section-count'
                      style={{ fontWeight: 400 }}
                    >
                      When a test is rerun, the most recent result will be
                      shown. If it passes, the pass rate will update. If it
                      fails, the error information will update.
                    </p>
                    <div className='rerun-section-actions'>
                      <p className='rerun-section-count'>
                        {selectedTestIds.size}{' '}
                        {selectedTestIds.size === 1 ? 'test' : 'tests'} selected
                      </p>
                      <button
                        type='button'
                        className='rerun-confirm-btn'
                        disabled={selectedTestIds.size === 0}
                        onClick={() => setShowRerunConfirmModal(true)}
                      >
                        RERUN
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Table Section */}
          <TestsTable
            batchUid={batchUid}
            filteredData={filteredData}
            loading={loading || isInitialLoading || !isScrollRestored}
            error={error}
            isFiltering={isFiltering}
            isBulkEditActive={isSelectMode}
            onSelectionChange={handleSelectionChange}
            selectedTestIds={selectedTestIds}
            typeParam={typeParam}
            failSenseByTestId={failSenseByTestId}
          />

          {/* Rerun Confirmation Modal */}
          {showRerunConfirmModal && (
            <RerunConfirmModal
              batchUid={batchUid}
              testUids={filteredData
                .filter((t) => selectedTestIds.has(t.testId))
                .map((t) => t.testUid)}
              onClose={() => setShowRerunConfirmModal(false)}
              onSuccess={handleRerunSuccess}
            />
          )}

          {showAiEnforcerConfirm ?
            <div
              className='aie-confirm-overlay'
              role='presentation'
              onClick={handleAiEnforcerConfirmNo}
            >
              <div
                className='aie-confirm-card'
                role='dialog'
                aria-modal='true'
                aria-labelledby='aie-confirm-title'
                onClick={(e) => e.stopPropagation()}
              >
                <div className='aie-confirm-header'>
                  <div className='aie-confirm-header-main'>
                    <span className='aie-confirm-icons' aria-hidden>
                      <svg
                        className='aie-confirm-robot'
                        viewBox='0 0 24 24'
                        fill='none'
                        xmlns='http://www.w3.org/2000/svg'
                      >
                        <path
                          d='M9 3v2M15 3v2M12 17v3M8 21h8'
                          stroke='currentColor'
                          strokeWidth='1.75'
                          strokeLinecap='round'
                        />
                        <rect
                          x='5'
                          y='6'
                          width='14'
                          height='12'
                          rx='3'
                          stroke='currentColor'
                          strokeWidth='1.75'
                        />
                        <circle cx='9.5' cy='11' r='1.25' fill='currentColor' />
                        <circle cx='14.5' cy='11' r='1.25' fill='currentColor' />
                        <path
                          d='M10 14.5h4'
                          stroke='currentColor'
                          strokeWidth='1.5'
                          strokeLinecap='round'
                        />
                      </svg>
                      <span className='aie-confirm-warn-triangle'>⚠</span>
                    </span>
                    <h2 id='aie-confirm-title' className='aie-confirm-title'>
                      AI Triage Will Analyze Unreviewed Failures
                    </h2>
                  </div>
                  <button
                    type='button'
                    className='aie-confirm-close'
                    onClick={handleAiEnforcerConfirmNo}
                    aria-label='Close'
                  >
                    ×
                  </button>
                </div>
                <div className='aie-confirm-body'>
                  <p className='aie-confirm-desc'>
                    This action will review pending failures and may
                    automatically <strong>create Jira</strong> tickets for product
                    defects or flaky tests.
                  </p>
                  <p className='aie-confirm-prompt'>
                    Do you want to proceed?
                  </p>
                </div>
                <div className='aie-confirm-actions'>
                  <button
                    type='button'
                    className='aie-confirm-btn aie-confirm-btn--cancel'
                    onClick={handleAiEnforcerConfirmNo}
                  >
                    Cancel
                  </button>
                  <button
                    type='button'
                    className='aie-confirm-btn aie-confirm-btn--primary'
                    onClick={handleAiEnforcerConfirmYes}
                  >
                    Run Triage
                  </button>
                </div>
              </div>
            </div>
          : null}

          <FailureIntelligenceModal
            open={failureIntelModal.open}
            phase={failureIntelModal.phase}
            digest={failureIntelModal.digest}
            errorMessage={failureIntelModal.error}
            onClose={closeFailureIntelModal}
          />
        </div>
      </div>
    </MainLayout>
  );
};
