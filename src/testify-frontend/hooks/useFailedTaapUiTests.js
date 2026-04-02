import { useCallback, useEffect, useRef, useState } from 'react';
import config from '../endpoints';
import socket from '../services/socket';
import authenticatedFetch from '../utils/authenticatedFetch';
import { formatDuration } from '../utils/formatDuration';
import { applyTaapBatchRowFilters } from '../utils/taapBatchRowFilters.js';

/**
 * Custom React hook for fetching and managing TAAP test failure data.
 * It fetches test results, summary information (progress, pass rate, reviewed percentage),
 * and handles real-time updates via WebSockets and automatic polling every 15 seconds.
 *
 * When filters are provided, summary stats are scoped to matching tests via the
 * backend's filtered getTestBatch endpoint.
 *
 * @param {string} batchUid - The batch UID used to filter and fetch test results.
 * @param {Object} [filters] - Optional filter state from FiltersContext (suite, product, etc.)
 * @returns {{
 *   allTestData: Array<Object>,
 *   filteredData: Array<Object>,
 *   setFilteredData: Function,
 *   summaryInfo: Object,
 *   loading: boolean,
 *   error: string,
 *   fetchFailedTests: Function,
 * }} An object containing test data, filtering functions, summary info, loading state, error.
 */
const useFailedTaapUiTests = (batchUid, filters) => {
  // State
  const [allTestData, setAllTestData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [summaryInfo, setSummaryInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isVisible, setIsVisible] = useState(!document.hidden);

  // Refs
  const pollingIntervalRef = useRef(null);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  // Polling configuration
  const pollingEnabled = true;
  const pollingInterval = 15000; // 15 seconds

  /**
   * Fetches failed TAAP tests and associated summary information.
   * Handles initial loading state and error reporting.
   *
   * @param {boolean} isInitialLoad - Indicates if this is the initial data fetch.
   */
  const fetchFailedTests = useCallback(
    async (isInitialLoad = true) => {
      try {
        // Only set loading state on initial load to prevent flickering on updates
        if (isInitialLoad) {
          setLoading(true);
        }

        const response = await authenticatedFetch(
          `${config.endpoints.taapUiTestResults}?batch_uid=${batchUid}`,
        );
        if (!response.ok) {
          let errorMsg = 'Failed to fetch test results';
          try {
            const errJson = await response.json();
            if (errJson.error) {
              errorMsg =
                typeof errJson.error === 'string'
                  ? errJson.error
                  : errJson.error.message || errorMsg;
            }
          } catch (jsonErr) {
            // ignore JSON parse errors
          }
          setError(errorMsg);
          return;
        }

        const data = await response.json();
        const IN_PROGRESS = new Set(['queued', 'dispatched', 'running']);

        const attemptStatus = (a) =>
          a && typeof a.status === 'string' ? a.status.toLowerCase() : '';

        const transformedData = data
          .map((test) => {
            const latest = test.attempts[0];
            if (!latest) return null;

            const latestStatus = attemptStatus(latest);

            const hasCompletedAttempt = test.attempts.some((a) => {
              const s = attemptStatus(a);
              return s === 'passed' || s === 'failed';
            });

            let effectiveStatus;
            if (latestStatus === 'passed') {
              effectiveStatus = 'passed';
            } else if (latestStatus === 'failed') {
              effectiveStatus = 'failed';
            } else if (IN_PROGRESS.has(latestStatus)) {
              if (!hasCompletedAttempt) {
                effectiveStatus = latestStatus;
              } else {
                const failedAttempt = test.attempts.find(
                  (a) => attemptStatus(a) === 'failed',
                );
                const passedAttempt = test.attempts.find(
                  (a) => attemptStatus(a) === 'passed',
                );
                if (failedAttempt) effectiveStatus = 'failed';
                else if (passedAttempt) effectiveStatus = 'passed';
                else effectiveStatus = latestStatus;
              }
            } else {
              return null;
            }

            const isRerunning =
              IN_PROGRESS.has(latestStatus) && hasCompletedAttempt;
            const displayAttempt = isRerunning
              ? effectiveStatus === 'failed'
                ? test.attempts.find((a) => attemptStatus(a) === 'failed')
                : test.attempts.find((a) => attemptStatus(a) === 'passed')
              : latest;

            if (!displayAttempt) return null;

            return {
              testId: displayAttempt.uid,
              testUid: test.test_uid,
              assigned: displayAttempt.assigned_to || '',
              rdTask: displayAttempt.r_and_d_task || '',
              rdTaskStatus: displayAttempt.r_and_d_task_status || '',
              sdetTask: displayAttempt.sdet_task || '',
              sdetTaskStatus: displayAttempt.sdet_task_status || '',
              rootCause: displayAttempt.root_cause || '',
              reviewed: !!displayAttempt.mark_as_reviewed,
              testName: test.test_name,
              description: test.description,
              suite: test.suite || '',
              component: test.component || '',
              product: test.product || '',
              path: test.path || '',
              manager: test.manager_name || '',
              failureSummary: displayAttempt.failure_summary || '',
              failureRootCause: displayAttempt.failure_root_cause || '',
              momenticUrl: displayAttempt.momentic_url || '',
              traceUrl: displayAttempt.trace_url || '',
              videoUrl: displayAttempt.video_url || '',
              notes: displayAttempt.notes || '',
              startTime: displayAttempt.start_time,
              endTime: displayAttempt.end_time,
              queuedTime: displayAttempt.queued_time,
              labels: test.labels || [],
              attemptCount: test.attempts.length,
              isRerunning,
              rerunStatus: isRerunning ? latestStatus : null,
              status: effectiveStatus,
              latestStatus,
            };
          })
          .filter(Boolean);

        setAllTestData(transformedData);

        // Match Filters' first paint: apply saved TAAP filters immediately so the table does not
        // briefly show all rows before Filters mounts (after scroll restore).
        if (isInitialLoad) {
          const ctx = filtersRef.current || {};
          const rawStatus = ctx.status;
          const statusForRows =
            rawStatus === undefined || rawStatus === null
              ? ['failed']
              : Array.isArray(rawStatus)
                ? rawStatus
                : typeof rawStatus === 'string' && rawStatus !== 'all'
                  ? [rawStatus]
                  : [];
          const filterInput = {
            status: statusForRows,
            suite: ctx.suite ?? [],
            product: ctx.product ?? [],
            assignedTo: ctx.assignedTo ?? [],
            manager: ctx.manager ?? [],
            label: ctx.label ?? [],
            rootCause: ctx.rootCause ?? [],
            reviewed: ctx.reviewed ?? [],
          };
          setFilteredData(
            applyTaapBatchRowFilters(transformedData, filterInput, new Map()),
          );
        }

        await fetchSummaryData();
      } catch (err) {
        console.error('TAAP test: Error fetching failed tests:', err);
        setError(err.message);
      } finally {
        if (isInitialLoad) {
          setLoading(false);
        }
      }
    },
    [batchUid],
  );

  /**
   * Fetches summary data for the batch from the consolidated getTestBatch endpoint.
   * Reads the current filters from filtersRef so polling and filter-change effects
   * always send the latest filter state without needing to recreate callbacks.
   */
  const fetchSummaryData = async () => {
    try {
      const f = filtersRef.current;
      const filterParts = [];
      if (f?.suite?.length)
        filterParts.push(`suite=${f.suite.map(encodeURIComponent).join(',')}`);
      if (f?.product?.length)
        filterParts.push(
          `product=${f.product.map(encodeURIComponent).join(',')}`,
        );
      if (f?.manager?.length)
        filterParts.push(
          `manager=${f.manager.map(encodeURIComponent).join(',')}`,
        );
      if (f?.label?.length)
        filterParts.push(`label=${f.label.map(encodeURIComponent).join(',')}`);
      if (f?.rootCause?.length)
        filterParts.push(
          `root_cause=${f.rootCause.map(encodeURIComponent).join(',')}`,
        );
      if (f?.assignedTo?.length)
        filterParts.push(
          `assigned_to=${f.assignedTo.map(encodeURIComponent).join(',')}`,
        );
      if (f?.reviewed?.length)
        filterParts.push(`reviewed=${f.reviewed.join(',')}`);
      const filterQuery = filterParts.length ? `&${filterParts.join('&')}` : '';

      const response = await authenticatedFetch(
        `${config.endpoints.taapUiTestBatch}?batch_uid=${batchUid}${filterQuery}`,
      );
      if (!response.ok) {
        console.warn('TAAP test: Failed to fetch test batch:', response.status);
        return;
      }

      const batch = await response.json();

      const testsInBatch = batch.test_count || 0;
      const testsQueued = batch.tests_queued || 0;
      const testsDispatched = batch.tests_dispatched || 0;
      const testsRunning = batch.tests_running || 0;
      const testsPassed = batch.tests_passed || 0;
      const testsFailed = batch.tests_failed || 0;
      const testsRan = batch.tests_ran || 0;
      const finishedPassed = batch.finished_passed || 0;
      const finishedFailed = batch.finished_failed || 0;
      const testsRerunning = batch.tests_rerunning || 0;
      const progressBar =
        testsInBatch > 0
          ? Math.min(Math.round((testsRan / testsInBatch) * 10000) / 100, 100)
          : 0;
      const officialPassRate =
        testsRan > 0
          ? Math.min(Math.round((finishedPassed / testsRan) * 10000) / 100, 100)
          : 0;
      const testRunDuration = batch.duration
        ? formatDuration(batch.duration)
        : 'N/A';

      const reviewedCount = batch.reviewed_count || 0;
      const assignedCount = batch.assigned_count || 0;
      const reviewedPercentage =
        testsFailed > 0
          ? Math.min(
              Math.round((reviewedCount / testsFailed) * 10000) / 100,
              100,
            )
          : 0;

      setSummaryInfo({
        batchStartTime: batch.start_time ?? null,
        environment: batch.environment || 'N/A',
        typeOfRun: batch.type_of_run || 'Unknown',
        branch: batch.branch || '',
        testsInBatch,
        testsQueued,
        testsDispatched,
        testsRunning,
        testsPassed,
        testsFailed,
        testsRan,
        finishedPassed,
        finishedFailed,
        testsRerunning,
        reviewedCount,
        assignedCount,
        reviewedPercentage,
        progressBar,
        officialPassRate,
        testRunDuration,
        batchEndTime: batch.batch_end_time || null,
      });
    } catch (error) {
      console.warn('TAAP test: Error fetching summary data:', error);
    }
  };

  // Effect for visibility detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = !document.hidden;
      console.log(
        `[TAAP Failing Tests] Tab visibility changed: ${visible ? 'visible' : 'hidden'}`,
      );
      setIsVisible(visible);

      // Immediately fetch data when tab becomes visible again
      if (visible && batchUid) {
        console.log(
          '[TAAP Failing Tests] Tab is visible again, fetching latest data...',
        );
        fetchFailedTests(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [batchUid, fetchFailedTests]);

  // Re-fetch summary when filters change (skip initial render since fetchFailedTests handles it)
  const filtersKey = JSON.stringify(filters || {});
  const prevFiltersKeyRef = useRef(filtersKey);

  useEffect(() => {
    if (prevFiltersKeyRef.current === filtersKey) return;
    prevFiltersKeyRef.current = filtersKey;
    if (batchUid) {
      fetchSummaryData();
    }
  }, [filtersKey, batchUid]);

  // Effect for data fetching and WebSocket setup
  useEffect(() => {
    // 1. Fetch on initial load
    if (batchUid) {
      fetchFailedTests();
    }

    // 2. WebSocket listener for TAAP test updates (e.g., bulk edit)
    socket.on('taap-test-updated', (payload) => {
      // Check if this event is for our current batch
      if (payload.batchUid === batchUid && payload.testUid) {
        console.log('[WS] TAAP test updated:', payload.testUid);

        // Helper to update a test with new values.
        // Use "key in payload" so that null/empty (Unassigned) is applied; only omit when key is absent.
        const updateTest = (test) =>
          String(test.testId) === String(payload.testUid)
            ? {
                ...test,
                assigned:
                  'assigned_to' in payload
                    ? (payload.assigned_to ?? '')
                    : test.assigned,
                rootCause:
                  'root_cause' in payload
                    ? (payload.root_cause ?? '')
                    : test.rootCause,
                reviewed:
                  'reviewed' in payload
                    ? (payload.reviewed ?? test.reviewed)
                    : test.reviewed,
                rdTask:
                  'r_and_d_task' in payload
                    ? (payload.r_and_d_task ?? test.rdTask)
                    : test.rdTask,
                sdetTask:
                  'sdet_task' in payload
                    ? (payload.sdet_task ?? test.sdetTask)
                    : test.sdetTask,
                notes:
                  'notes' in payload
                    ? (payload.notes ?? test.notes)
                    : test.notes,
              }
            : test;

        // Update both allTestData and filteredData
        setAllTestData((prevData) => prevData.map(updateTest));
        setFilteredData((prevData) => prevData.map(updateTest));
      }
    });

    // 3. Cleanup: remove the listeners when the component unmounts or batchUid changes
    return () => {
      console.log('[WS] TAAP Failing Tests - removing listeners...');
      socket.off('taap-test-updated');
    };
  }, [batchUid]);

  // Effect for polling setup
  useEffect(() => {
    // Only set up polling if enabled, we have a valid batchUid, and tab is visible
    if (pollingEnabled && batchUid && isVisible) {
      console.log(
        `[TAAP Failing Tests] Starting polling every ${pollingInterval}ms`,
      );

      // Clear any existing interval first
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }

      // Set up new polling interval
      pollingIntervalRef.current = setInterval(() => {
        console.log('[TAAP Failing Tests] Fetching updated data...');
        fetchFailedTests(false); // Don't show loading state during polling
      }, pollingInterval);
    } else if (
      pollingIntervalRef.current &&
      (!isVisible || !pollingEnabled || !batchUid)
    ) {
      // Clear interval if tab becomes hidden, polling is disabled, or batchUid changes
      console.log('[TAAP Failing Tests] Stopping polling');
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    // Cleanup function to clear interval when component unmounts or dependencies change
    return () => {
      if (pollingIntervalRef.current) {
        console.log(
          '[TAAP Failing Tests] Stopping and clearing polling interval',
        );
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [batchUid, pollingEnabled, isVisible, fetchFailedTests]);

  return {
    allTestData,
    filteredData,
    setFilteredData,
    summaryInfo,
    loading,
    error,
    fetchFailedTests,
  };
};

export default useFailedTaapUiTests;
