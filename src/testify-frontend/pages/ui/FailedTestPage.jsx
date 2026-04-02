// ===================== Imports =====================
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Permission } from '../../../shared/rbac.js';
import BulkEditForm from '../../components/shared/BulkEditForm';
import FailedTestsFilters from '../../components/ui/FailedTestsFilters';
import FailedTestsTable from '../../components/ui/FailedTestsTable';
import { useAuth } from '../../context/AuthContext';
import config from '../../endpoints';
import { buildFailureIntelligenceDigest } from '../../features/ui-v2/batch/buildFailureIntelligenceDigest';
import { FailureIntelligenceModal } from '../../features/ui-v2/batch/FailureIntelligenceModal';
import { Summary } from '../../features/ui-v2/batch/Summary';
import useFailedUITests from '../../hooks/useFailedUITests';
import MainLayout from '../../layout/MainLayout';
import '../../features/ui-v2/shared/select-mode.css';
import authenticatedFetch from '../../utils/authenticatedFetch';
import { mapLegacyFailingTestsSummaryToV2 } from '../../utils/mapLegacyFailingTestsSummaryToV2';
import '../../styles/ui/failed-tests-table.css';

// ===================== Component =====================
const FILTERS_COLLAPSE_STORAGE_KEY = 'failedTestsFiltersCollapsed';

const FailedTestPage = () => {
  const [searchParams] = useSearchParams();
  const batchTime = searchParams.get('batchTime');
  const { hasPermission } = useAuth();
  const canEdit = hasPermission(Permission.TEST_RUNS_EDIT_DETAILS);
  const [isFiltering, setIsFiltering] = useState(false);
  const [isBulkEditActive, setIsBulkEditActive] = useState(false);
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
  const [isFiltersCollapsed, setIsFiltersCollapsed] = useState(false);
  const [isDevMode, setIsDevMode] = useState(false);
  const persistFiltersCollapsed = (value) => {
    setIsFiltersCollapsed(value);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          FILTERS_COLLAPSE_STORAGE_KEY,
          value ? 'true' : 'false',
        );
      } catch (storageError) {
        console.warn(
          'Unable to persist filters collapse preference:',
          storageError,
        );
      }
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const storedPreference = window.localStorage.getItem(
        FILTERS_COLLAPSE_STORAGE_KEY,
      );
      if (storedPreference !== null) {
        setIsFiltersCollapsed(storedPreference === 'true');
      }
    } catch (storageError) {
      console.warn('Unable to read filters collapse preference:', storageError);
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        setIsDevMode((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const hasRestoredScroll = useRef(false);
  const {
    allTestData,
    filteredData,
    setFilteredData,
    summaryInfo,
    loading,
    error,
    fetchFailedTests,
  } = useFailedUITests(batchTime);

  const v2Summary = useMemo(
    () => mapLegacyFailingTestsSummaryToV2(summaryInfo),
    [summaryInfo],
  );

  useEffect(() => {
    setFailSenseByTestId({});
  }, [batchTime]);

  // Manage initial loading state to prevent flash of content
  useEffect(() => {
    if (!loading && allTestData) {
      // Data has loaded, turn off initial loading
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

    const stored = window.sessionStorage.getItem('failedTestsScroll');
    if (!stored) {
      hasRestoredScroll.current = true;
      setIsScrollRestored(true);
      return;
    }

    try {
      const {
        batchTime: storedBatchTime,
        positions,
        timestamp,
      } = JSON.parse(stored);
      if (
        storedBatchTime === batchTime &&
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

        // Restore specific container scroll positions if applicable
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
        'Unable to restore failed tests scroll position:',
        parseError,
      );
    } finally {
      hasRestoredScroll.current = true;
      setIsScrollRestored(true);
      window.sessionStorage.removeItem('failedTestsScroll');
    }
  }, [batchTime, isInitialLoading, loading]);

  // Handle test selection changes
  const handleSelectionChange = (newSelectedTests) => {
    setSelectedTestIds(newSelectedTests);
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
        config.endpoints.bulkUpdateUITestResults,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            testIds: Array.from(selectedTestIds),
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

      await response.json();

      // Show transient success message
      setSuccessMessage('Bulk Changes Applied Successfully');
      setTimeout(() => setSuccessMessage(''), 2000);

      // Immediately refetch latest data without showing loading spinner
      fetchFailedTests(false);

      // Clear selection and close form
      setSelectedTestIds(new Set());
      setIsBulkEditActive(false);
    } catch (error) {
      console.error('Bulk update error:', error);
      alert(`Failed to update tests: ${error.message}`);
    }
  };

  const handleBulkEditToggle = () => {
    setIsBulkEditActive((prev) => {
      const nextValue = !prev;
      if (nextValue && isFiltersCollapsed) {
        persistFiltersCollapsed(false);
      }
      return nextValue;
    });
  };

  const closeFailureIntelModal = () => {
    setFailureIntelModal({
      open: false,
      phase: 'idle',
      digest: null,
      error: null,
    });
  };

  const handleRunAiEnforcer = async () => {
    if (!batchTime || !canEdit) return;
    if (!filteredData || filteredData.length === 0) {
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
      const response = await authenticatedFetch(
        config.endpoints.failSenseLegacyUi,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch_time: batchTime, dry_run: true }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg =
          typeof data?.error === 'string'
            ? data.error
            : data?.details || response.statusText;
        throw new Error(msg || 'Run AI Enforcer failed');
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

  const toggleFiltersCollapsed = () => {
    if (isBulkEditActive) {
      return;
    }
    persistFiltersCollapsed(!isFiltersCollapsed);
  };

  // ========== Render ==========
  return (
    <MainLayout>
      <div className='test-results-container'>
        <div className='test-results-content'>
          <div className='taap-batch-ui-v2'>
            <Summary summaryInfo={v2Summary} />
            {isDevMode && (
              <div className='dev-mode-banner' role='status' aria-live='polite'>
                <span className='dev-mode-indicator'>Dev Mode Active</span>
                <span className='dev-mode-hint'>
                  Press ⌘/Ctrl + D to toggle
                </span>
              </div>
            )}
            {!loading && !isInitialLoading && isScrollRestored && (
              <div
                className={`filters-row-wrapper${isFiltersCollapsed && !isBulkEditActive ? ' collapsed' : ''}`}
              >
                {successMessage && (
                  <div className='bulk-success-message'>{successMessage}</div>
                )}
                <div className='select-mode-panel taap-batch-toolbar'>
                  <div className='taap-batch-toolbar-tabs'>
                    <button
                      type='button'
                      className={`select-mode-button${!isFiltersCollapsed ? ' active' : ''}`}
                      onClick={toggleFiltersCollapsed}
                      disabled={isBulkEditActive}
                      title={
                        isBulkEditActive
                          ? 'Exit bulk edit to change filters visibility'
                          : !isFiltersCollapsed
                            ? 'Hide filter dropdowns'
                            : 'Show filter dropdowns'
                      }
                    >
                      Filters
                    </button>
                    {canEdit && (
                      <button
                        type='button'
                        className={`select-mode-button${isBulkEditActive ? ' active' : ''}`}
                        onClick={handleBulkEditToggle}
                        title='Bulk edit selected failures'
                      >
                        Bulk Edit
                      </button>
                    )}
                  </div>
                  {canEdit && (
                    <div className='taap-batch-toolbar-actions'>
                      <button
                        type='button'
                        className='analyze-act-button'
                        onClick={handleRunAiEnforcer}
                        disabled={failSenseLoading || !batchTime}
                        title='Run AI Enforcer — analyze visible failures, spot patterns from history, and drive next actions (Slack/Jira per server config).'
                      >
                        {failSenseLoading
                          ? 'Run AI Enforcer…'
                          : '⚡ Run AI Enforcer'}
                      </button>
                    </div>
                  )}
                </div>
                {(!isFiltersCollapsed || isBulkEditActive) && (
                  <div
                    id='ui-filters-panel'
                    className={`filters-row${isBulkEditActive ? ' bulk-edit-active' : ''}`}
                  >
                    <div
                      className={`filters-right${isBulkEditActive ? ' dimmed' : ''}`}
                    >
                      {!isFiltersCollapsed && (
                        <FailedTestsFilters
                          allTestData={allTestData}
                          onDataFiltered={setFilteredData}
                          onFilteringStateChange={setIsFiltering}
                          onToggleCollapse={toggleFiltersCollapsed}
                          isCollapsed={isFiltersCollapsed}
                          disableToggle={isBulkEditActive}
                        />
                      )}
                    </div>
                    {isBulkEditActive && canEdit && (
                      <div className='inline-bulk-edit-wrapper'>
                        <BulkEditForm
                          onSave={handleBulkEditSave}
                          onCancel={() => {
                            setSelectedTestIds(new Set());
                            setIsBulkEditActive(false);
                          }}
                          selectedCount={selectedTestIds.size}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Table Section — outside .taap-batch-ui-v2 so v2 grid CSS does not alter legacy card layout */}
          <FailedTestsTable
            batchTime={batchTime}
            filteredData={filteredData}
            loading={loading || isInitialLoading || !isScrollRestored}
            error={error}
            isFiltering={isFiltering}
            isBulkEditActive={isBulkEditActive}
            onSelectionChange={handleSelectionChange}
            selectedTestIds={selectedTestIds}
            isDevMode={isDevMode}
            failSenseByTestId={failSenseByTestId}
          />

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

// ===================== Export =====================
export default FailedTestPage;
