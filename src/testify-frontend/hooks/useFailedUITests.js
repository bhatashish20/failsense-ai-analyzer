import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFilters } from '../context/FiltersContext';
import config from '../endpoints';
import socket from '../services/socket';
import authenticatedFetch from '../utils/authenticatedFetch';
import { formatDuration } from '../utils/formatDuration';

/**
 * Custom React hook for fetching and managing UI test failure data.
 * It fetches test results, summary information (progress, pass rate, reviewed percentage),
 * and handles real-time updates via WebSockets and automatic polling every 15 seconds.
 *
 * @param {string} batchTime - The batch time used to filter and fetch test results.
 * @returns {{
 *   allTestData: Array<Object>,
 *   filteredData: Array<Object>,
 *   setFilteredData: Function,
 *   summaryInfo: Object,
 *   loading: boolean,
 *   error: string,
 * }} An object containing test data, filtering functions, summary info, loading state, error.
 */
const useFailedUITests = (batchTime) => {
  // State
  const [allTestData, setAllTestData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [summaryInfo, setSummaryInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isVisible, setIsVisible] = useState(!document.hidden);

  // Get filters from context
  const { savedFilters } = useFilters();

  // Create a stable string representation of the suite filter for dependency tracking
  const suiteFilterKey = useMemo(() => {
    const suites = savedFilters?.testSuite || [];
    const key = suites.length > 0 ? suites.slice().sort().join(',') : '';
    return key;
  }, [savedFilters?.testSuite?.length, savedFilters?.testSuite?.join(',')]);

  // Create a stable string representation of the product filter for dependency tracking
  const productFilterKey = useMemo(() => {
    const products = savedFilters?.testProduct || [];
    const key = products.length > 0 ? products.slice().sort().join(',') : '';
    return key;
  }, [savedFilters?.testProduct?.length, savedFilters?.testProduct?.join(',')]);

  // Combined filter key for tracking when either filter changes
  const combinedFilterKey = useMemo(() => {
    return `${suiteFilterKey}|${productFilterKey}`;
  }, [suiteFilterKey, productFilterKey]);

  // Build filter parameters for API calls (memoized to avoid recalculation)
  const filterParams = useMemo(() => {
    const suiteParam = suiteFilterKey
      ? `&suites=${encodeURIComponent(suiteFilterKey)}`
      : '';
    const productParam = productFilterKey
      ? `&products=${encodeURIComponent(productFilterKey)}`
      : '';
    return `${suiteParam}${productParam}`;
  }, [suiteFilterKey, productFilterKey]);

  // Refs
  const pollingIntervalRef = useRef(null);

  // Polling configuration
  const pollingEnabled = true;
  const pollingInterval = 15000; // 15 seconds

  // Helper function to build metric URLs
  const buildMetricUrls = useCallback(
    (typeOfRun) => {
      return {
        testsInRepoUrl: `${config.endpoints.uiTestsInRepo}?batchTime=${encodeURIComponent(batchTime)}&typeOfRun=${encodeURIComponent(typeOfRun)}${filterParams}`,
        testsRanUrl: `${config.endpoints.uiTestsRan}?batchTime=${encodeURIComponent(batchTime)}${filterParams}`,
        testsPassedUrl: `${config.endpoints.uiTestsPassed}?batchTime=${encodeURIComponent(batchTime)}${filterParams}`,
        testsFailedUrl: `${config.endpoints.uiTestsFailed}?batchTime=${encodeURIComponent(batchTime)}${filterParams}`,
        progressUrl: `${config.endpoints.uiTestRunProgress}?batchTime=${encodeURIComponent(batchTime)}&typeOfRun=${encodeURIComponent(typeOfRun)}${filterParams}`,
        passRateUrl: `${config.endpoints.uiTestRunPassRate}?batchTime=${encodeURIComponent(batchTime)}${filterParams}`,
        testRunDurationUrl: `${config.endpoints.uiTestRunDuration}?batchTime=${encodeURIComponent(batchTime)}`, // No filters - always shows total duration
        officialPassRateUrl: `${config.endpoints.uiTestOfficialPassRate}?batchTime=${encodeURIComponent(batchTime)}${filterParams}`,
      };
    },
    [batchTime, filterParams],
  );

  // Separate function to update filtered metrics when suite or product filter changes
  const updateFilteredMetrics = async () => {
    if (!allTestData || allTestData.length === 0) {
      return; // No data yet, wait for initial fetch
    }

    try {
      const firstRecord = allTestData[0];
      if (!firstRecord) return;

      // Filter allTestData based on current suite and product filters
      let filteredTests = allTestData;
      const suiteFilters = savedFilters?.testSuite || [];
      const productFilters = savedFilters?.testProduct || [];

      if (suiteFilters.length > 0) {
        filteredTests = filteredTests.filter((test) =>
          suiteFilters.includes(test.testSuite),
        );
      }
      if (productFilters.length > 0) {
        filteredTests = filteredTests.filter((test) =>
          productFilters.includes(test.testProduct),
        );
      }

      // Calculate assigned and reviewed counts from filtered data
      const assignedCount = filteredTests.filter(
        (test) => test.assigned && test.assigned.trim() !== '',
      ).length;
      const reviewedCount = filteredTests.filter(
        (test) => test.reviewed,
      ).length;

      console.log(
        `[UI Failing Tests] Updated counts based on filters - Assigned: ${assignedCount}, Reviewed: ${reviewedCount}, Total filtered tests: ${filteredTests.length}`,
      );

      // Build all metric URLs using helper function
      const {
        testsInRepoUrl,
        testsRanUrl,
        testsPassedUrl,
        testsFailedUrl,
        progressUrl,
        passRateUrl,
        officialPassRateUrl,
        // testRunDurationUrl excluded - duration stays constant regardless of filters
      } = buildMetricUrls(firstRecord.type_of_run);

      const [
        testsInRepoResponse,
        testsRanResponse,
        testsPassedResponse,
        testsFailedResponse,
        progressResponse,
        passRateResponse,
        officialPassRateResponse,
      ] = await Promise.all([
        authenticatedFetch(testsInRepoUrl),
        authenticatedFetch(testsRanUrl),
        authenticatedFetch(testsPassedUrl),
        authenticatedFetch(testsFailedUrl),
        authenticatedFetch(progressUrl),
        authenticatedFetch(passRateUrl),
        authenticatedFetch(officialPassRateUrl),
        // testRunDuration not fetched - it's set once on initial load
      ]);

      const updates = {
        assignedCount, // Update with filtered count
        reviewedCount, // Update with filtered count
      };

      if (testsInRepoResponse.ok) {
        const testsInRepoData = await testsInRepoResponse.json();
        updates.testsInRepo = parseInt(testsInRepoData.sum) || 0;
      }

      if (testsRanResponse.ok) {
        const testsRanData = await testsRanResponse.json();
        updates.testsRan = parseInt(testsRanData.total) || 0;
      }

      if (testsPassedResponse.ok) {
        const testsPassedData = await testsPassedResponse.json();
        updates.testsPassed = parseInt(testsPassedData.total) || 0;
      }

      if (testsFailedResponse.ok) {
        const testsFailedData = await testsFailedResponse.json();
        updates.testsFailed = parseInt(testsFailedData.total) || 0;
      }

      if (progressResponse.ok) {
        const progressData = await progressResponse.json();
        updates.progressBar = Math.min(
          parseInt(progressData.progress_percentage) || 0,
          100,
        );
      }

      if (passRateResponse.ok) {
        const passRateData = await passRateResponse.json();
        updates.passRate = Math.min(
          parseFloat(passRateData.pass_rate) || 0,
          100,
        );
      }

      // Note: testRunDuration is NOT updated here - it represents total test run duration
      // and should remain constant regardless of filters. It's only set during initial load.

      if (officialPassRateResponse.ok) {
        const officialPassRateData = await officialPassRateResponse.json();
        updates.officialPassRate = Math.min(
          parseFloat(officialPassRateData.official_pass_rate) || 0,
          100,
        );
      }

      // Update all filtered metrics in summaryInfo
      if (Object.keys(updates).length > 0) {
        setSummaryInfo((prev) => (prev ? { ...prev, ...updates } : prev));
      }
    } catch (error) {
      console.warn('UI test: Error updating filtered metrics:', error);
    }
  };
  // Core data fetching logic
  /**
   * Fetches failed UI tests and associated summary information.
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
          `${config.endpoints.uiTestFailures}?batchTime=${batchTime}`,
        );
        if (!response.ok) {
          let errorMsg = 'Failed to fetch UI test results';
          let details = '';
          try {
            const errJson = await response.json();
            if (typeof errJson === 'object') {
              if (errJson.error) {
                if (typeof errJson.error === 'string') {
                  errorMsg = errJson.error;
                } else if (
                  typeof errJson.error === 'object' &&
                  errJson.error.message
                ) {
                  errorMsg = errJson.error.message;
                  if (errJson.error.code) {
                    details = `Code: ${errJson.error.code}`;
                  }
                }
              }
              if (errJson.details) {
                details = `Details: ${errJson.details}`;
              }
            }
          } catch (jsonErr) {
            // ignore JSON parse errors
          }
          setError(details ? `${errorMsg}\n${details}` : errorMsg);
          return;
        }
        const data = await response.json();
        // Transform the data to match our component's expected format
        const transformedData = data.map((test, index) => {
          // Transform test level from "One", "Two", "Three" to "L1", "L2", "L3"
          const testLevelMap = {
            One: 'L1',
            Two: 'L2',
            Three: 'L3',
          };
          const transformedTestLevel =
            testLevelMap[test.test_level] || test.test_level;

          return {
            indexId: index + 1,
            testId: test.id,
            assigned: test.assigned_to || '',
            manager: test.manager || '',
            rdTask: test.r_and_d_task || '',
            status: test.r_and_d_task_status || '',
            sdetTask: test.sdet_task || '',
            sdetStatus: test.sdet_task_status || '',
            rootCause: test.root_cause || '',
            reviewed: !!test.mark_as_reviewed, // Use real reviewed status from backend
            testSuite: test.test_suite,
            testProduct: test.test_product,
            testName: test.test_name,
            testLevel: transformedTestLevel,
            environment: test.environment,
            type_of_run: test.type_of_run, // Include type_of_run for filter metric updates
            timeOfTestRun: test.time_of_test_run,
            duration: test.duration,
            failureScreenshot: test.failure_screenshot,
            testLog: test.test_log,
            urlAtTimeOfFailure: test.url_at_time_of_failure,
            failure_message: test.failure_message || '', // Add failure message
            failed_method_class: test.failed_method_class || '', // Add failed method class
            failed_method: test.failed_method || '', // Add failed method
            test_class: test.test_class || '', // Add test class
          };
        });

        // Backend returns sorted by time_of_test_run DESC; trust server order
        setAllTestData(transformedData);

        // On initial load, always set filtered data to all data
        if (isInitialLoad) {
          setFilteredData(transformedData);
        }
        // When polling, we don't update filteredData directly
        // The FailedTestsFilters component will react to the change in allTestData
        // and re-apply any active filters

        // Always fetch summary info, even when there are no failures
        // Get type_of_run and environment from first record if available, otherwise fetch from batch runs
        const firstRecord = data.length > 0 ? data[0] : null;
        let typeOfRun = firstRecord?.type_of_run || null;
        let environment = firstRecord?.environment || null;

        // If we don't have type_of_run or environment (no failures), fetch from batch runs endpoint
        if (!typeOfRun || !environment) {
          try {
            const batchRunsResponse = await authenticatedFetch(
              config.endpoints.uiBatchRunsEndpoint,
            );
            if (batchRunsResponse.ok) {
              const batchRuns = await batchRunsResponse.json();
              const matchingBatch = batchRuns.find(
                (run) => run.batch_time === batchTime,
              );
              if (matchingBatch) {
                typeOfRun = matchingBatch.type_of_run || 'Unknown';
                environment = matchingBatch.environment || 'N/A';
              }
            }
          } catch (err) {
            console.warn(
              'UI test:Failed to fetch batch runs for environment/type_of_run:',
              err,
            );
          }
        }

        // Fallback to 'Unknown' if still not found
        typeOfRun = typeOfRun || 'Unknown';
        environment = environment || 'N/A';

        // Fetch test run metrics data
        let progressPercentage = 0;
        let passRatePercentage = 0;
        let testsInRepo = 0;
        let testsRan = 0;
        let testsPassed = 0;
        let testsFailed = 0;
        let testRunDuration = 'N/A';
        let officialPassRate = 0;

        try {
          // Build all metric URLs using helper function
          const {
            testsInRepoUrl,
            testsRanUrl,
            testsPassedUrl,
            testsFailedUrl,
            progressUrl,
            passRateUrl,
            testRunDurationUrl,
            officialPassRateUrl,
          } = buildMetricUrls(typeOfRun);

          const [
            progressResponse,
            passRateResponse,
            testsInRepoResponse,
            testsRanResponse,
            testsPassedResponse,
            testsFailedResponse,
            testRunDurationResponse,
            officialPassRateResponse,
          ] = await Promise.all([
            authenticatedFetch(progressUrl),
            authenticatedFetch(passRateUrl),
            authenticatedFetch(testsInRepoUrl),
            authenticatedFetch(testsRanUrl),
            authenticatedFetch(testsPassedUrl),
            authenticatedFetch(testsFailedUrl),
            authenticatedFetch(testRunDurationUrl),
            authenticatedFetch(officialPassRateUrl),
          ]);

          // Process progress data
          if (progressResponse.ok) {
            const progressData = await progressResponse.json();
            progressPercentage =
              parseInt(progressData.progress_percentage) || 0;
            // Cap progress at 100% for display purposes
            progressPercentage = Math.min(progressPercentage, 100);
          } else {
            console.warn(
              `UI test:Failed to fetch progress for batch ${batchTime}:`,
              progressResponse.status,
            );
          }

          // Process pass rate data
          if (passRateResponse.ok) {
            const passRateData = await passRateResponse.json();
            passRatePercentage = parseFloat(passRateData.pass_rate) || 0;
            // Cap pass rate at 100% for display purposes
            passRatePercentage = Math.min(passRatePercentage, 100);
          } else {
            console.warn(
              `UI test:Failed to fetch pass rate for batch ${batchTime}:`,
              passRateResponse.status,
            );
          }

          // Process tests in repo data
          if (testsInRepoResponse.ok) {
            const testsInRepoData = await testsInRepoResponse.json();
            testsInRepo = parseInt(testsInRepoData.sum) || 0;
          } else {
            console.warn(
              `UI test:Failed to fetch tests in repo for batch ${batchTime}:`,
              testsInRepoResponse.status,
            );
          }

          // Process tests ran data
          if (testsRanResponse.ok) {
            const testsRanData = await testsRanResponse.json();
            testsRan = parseInt(testsRanData.total) || 0;
          } else {
            console.warn(
              `UI test:Failed to fetch tests ran for batch ${batchTime}:`,
              testsRanResponse.status,
            );
          }

          // Process tests passed data
          if (testsPassedResponse.ok) {
            const testsPassedData = await testsPassedResponse.json();
            testsPassed = parseInt(testsPassedData.total) || 0;
          } else {
            console.warn(
              `UI test:Failed to fetch tests passed for batch ${batchTime}:`,
              testsPassedResponse.status,
            );
          }

          // Process tests failed data
          if (testsFailedResponse.ok) {
            const testsFailedData = await testsFailedResponse.json();
            testsFailed = parseInt(testsFailedData.total) || 0;
          } else {
            console.warn(
              `UI test:Failed to fetch tests failed for batch ${batchTime}:`,
              testsFailedResponse.status,
            );
          }

          // Process test run duration data
          if (testRunDurationResponse.ok) {
            const testRunDurationData = await testRunDurationResponse.json();
            if (testRunDurationData && testRunDurationData.duration) {
              // Convert PostgreSQL interval to readable format
              const interval = testRunDurationData.duration;
              testRunDuration = formatDuration(interval);
            }
          } else {
            console.warn(
              `UI test:Failed to fetch test run duration for batch ${batchTime}:`,
              testRunDurationResponse.status,
            );
          }

          // Process official pass rate data
          if (officialPassRateResponse.ok) {
            const officialPassRateData = await officialPassRateResponse.json();
            officialPassRate =
              parseFloat(officialPassRateData.official_pass_rate) || 0;
            // Cap official pass rate at 100% for display purposes
            officialPassRate = Math.min(officialPassRate, 100);
          } else {
            console.warn(
              `UI test:Failed to fetch official pass rate for batch ${batchTime}:`,
              officialPassRateResponse.status,
            );
          }
        } catch (error) {
          console.warn(
            `UI test:Error fetching data for batch ${batchTime}:`,
            error,
          );
        }

        // Calculate number of tests with assignments and reviewed tests
        // Apply suite and product filters to get accurate counts
        let filteredTestsForCounts = transformedData;
        const suiteFilters = savedFilters?.testSuite || [];
        const productFilters = savedFilters?.testProduct || [];

        if (suiteFilters.length > 0) {
          filteredTestsForCounts = filteredTestsForCounts.filter((test) =>
            suiteFilters.includes(test.testSuite),
          );
        }
        if (productFilters.length > 0) {
          filteredTestsForCounts = filteredTestsForCounts.filter((test) =>
            productFilters.includes(test.testProduct),
          );
        }

        const assignedCount = filteredTestsForCounts.filter(
          (test) => test.assigned && test.assigned.trim() !== '',
        ).length;
        const reviewedCount = filteredTestsForCounts.filter(
          (test) => test.reviewed,
        ).length;

        console.log(
          `[UI Failing Tests] fetchFailedTests - Calculated counts with filters - Assigned: ${assignedCount}, Reviewed: ${reviewedCount}, Total: ${transformedData.length}, Filtered: ${filteredTestsForCounts.length}`,
        );

        setSummaryInfo({
          batchStartTime: batchTime ?? null,
          environment: environment,
          track: typeOfRun,
          assignedCount: assignedCount, // Number of tests with assignments
          reviewedCount: reviewedCount, // Number of reviewed tests
          progressBar: progressPercentage, // Real progress from API
          passRate: passRatePercentage, // Real pass rate from API
          testsInRepo: testsInRepo, // Total tests in repository
          testsRan: testsRan, // Total tests that ran
          testsPassed: testsPassed, // Total tests that passed
          testsFailed: testsFailed, // Total tests that failed
          testRunDuration: testRunDuration, // Formatted test run duration
          officialPassRate: officialPassRate, // Official pass rate (whitelisted tests only)
        });
      } catch (err) {
        console.error('UI test:Error fetching failed tests:', err);
        setError(err.message);
      } finally {
        if (isInitialLoad) {
          setLoading(false);
        }
      }
    },
    [batchTime, combinedFilterKey, filterParams, buildMetricUrls, savedFilters],
  ); // Use combinedFilterKey to track both suite and product filters, and savedFilters for counts

  // Effects
  // Effect for visibility detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = !document.hidden;
      console.log(
        `[UI Failing Tests] Tab visibility changed: ${visible ? 'visible' : 'hidden'}`,
      );
      setIsVisible(visible);

      // Immediately fetch data when tab becomes visible again
      if (visible && batchTime) {
        console.log(
          '[UI Failing Tests] Tab is visible again, fetching latest data...',
        );
        fetchFailedTests(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Cleanup function
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [batchTime, fetchFailedTests, combinedFilterKey]); // Add fetchFailedTests to get latest version with combined filter key

  // Effect for data fetching and WebSocket setup
  useEffect(() => {
    // 1. Fetch on initial load
    fetchFailedTests();

    // 2. Specific listener for assignment updates
    socket.on('ui-test-assigned-updated', (payload) => {
      // Check if this event is for our current batch
      if (payload.batchTime === batchTime && payload.testId) {
        console.log(
          '[WS] Test assignment updated for UI test:',
          payload.testId,
        );

        // Update allTestData with the new assignment
        setAllTestData((prevData) =>
          prevData.map((test) =>
            // Compare as strings to handle type differences
            String(test.testId) === String(payload.testId)
              ? { ...test, assigned: payload.assigned_to || '' }
              : test,
          ),
        );
      }
    });

    // 3. Cleanup: remove the listeners when the component unmounts or batchTime changes
    return () => {
      console.log(
        '[WS] UI Failing Tests - Test assigned updated, removing listeners...',
      );
      socket.off('ui-test-assigned-updated');
    };
  }, [batchTime]);

  // Effect to update filtered metrics when suite or product filter changes
  useEffect(() => {
    // Only update the metrics if we already have data (don't run on initial mount)
    if (allTestData && allTestData.length > 0) {
      console.log(
        '[UI Failing Tests] Filter changed (suite or product), updating filtered metrics...',
      );
      updateFilteredMetrics();
    }
  }, [combinedFilterKey]); // Depend on combined filter key changes

  // Effect for polling setup
  useEffect(() => {
    // Only set up polling if enabled, we have a valid batchTime, and tab is visible
    if (pollingEnabled && batchTime && isVisible) {
      console.log(
        `[UI Failing Tests] Starting polling every ${pollingInterval}ms`,
      );

      // Clear any existing interval first
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }

      // Set up new polling interval
      pollingIntervalRef.current = setInterval(() => {
        console.log('[UI Failing Tests] Fetching updated data...');
        fetchFailedTests(false); // Don't show loading state during polling
      }, pollingInterval);
    } else if (
      pollingIntervalRef.current &&
      (!isVisible || !pollingEnabled || !batchTime)
    ) {
      // Clear interval if tab becomes hidden, polling is disabled, or batchTime changes
      console.log(
        '[UI Failing Tests] Stopping polling (tab hidden, polling disabled, or batchTime changed)',
      );
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    // Cleanup function to clear interval when component unmounts or dependencies change
    return () => {
      if (pollingIntervalRef.current) {
        console.log(
          '[UI Failing Tests] Stopping and clearing polling interval',
        );
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [
    batchTime,
    pollingEnabled,
    isVisible,
    fetchFailedTests,
    combinedFilterKey,
  ]); // Add fetchFailedTests to capture updated version with combined filter key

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

export default useFailedUITests;
