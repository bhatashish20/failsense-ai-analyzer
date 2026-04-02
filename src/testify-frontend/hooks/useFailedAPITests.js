import { useEffect, useRef, useState } from 'react';
import config from '../endpoints';
import socket from '../services/socket.js';
import authenticatedFetch from '../utils/authenticatedFetch';
import { formatDuration } from '../utils/formatDuration';

/**
 * Custom React hook for fetching and managing API test failure data.
 * It fetches test results, summary information (progress, pass rate, reviewed percentage),
 * and handles real-time updates via WebSockets and automatic polling every 30 seconds.
 *
 * @param {string} batchTime - The batch time used to filter and fetch test results.
 * @returns {{
 *   allTestData: Array<Object>,
 *   filteredData: Array<Object>,
 *   setFilteredData: Function,
 *   summaryInfo: Object,
 *   loading: boolean,
 *   error: string
 * }} An object containing test data, filtering functions, summary info, loading state, and error.
 */
const useFailedAPITests = (batchTime) => {
  // State
  const [allTestData, setAllTestData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [summaryInfo, setSummaryInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isVisible, setIsVisible] = useState(!document.hidden);

  // Refs
  const pollingIntervalRef = useRef(null);

  // Polling configuration
  const pollingEnabled = true;
  const pollingInterval = 30000; // 30 seconds

  // Core data fetching logic
  /**
   * Fetches failed API tests and associated summary information.
   * Handles initial loading state and error reporting.
   *
   * @param {boolean} isInitialLoad - Indicates if this is the initial data fetch.
   */
  const fetchFailedTests = async (isInitialLoad = true) => {
    // Only set loading state on initial load to prevent flickering on updates
    if (isInitialLoad) {
      setLoading(true);
    }
    setError(null);
    try {
      const response = await authenticatedFetch(
        `${config.endpoints.apiTestFailures}?batchTime=${batchTime}`,
      );
      if (!response.ok) {
        let errorMsg = 'Failed to fetch API test results';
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
        // Transform test level from "Level 1" etc to "L1", "L2", "L3"
        const testLevelMap = {
          'Level 1': 'L1',
          'Level 2': 'L2',
          'Level 3': 'L3',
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
          reviewed: !!test.mark_as_reviewed,
          testFileName: test.test_file_name,
          testName: test.test_name,
          environment: test.environment,
          timeOfTestRun: test.time_of_test_run,
          timeOfTestRunEpoch: test.time_of_test_run_epoch,
          duration: test.duration,
          failureMessage: test.failure_message,
          endpoint: test.endpoint,
          requestPayload: test.request_payload,
          responseStatusCode: test.response_status_code,
          responseBody: test.response_body,
          notes: test.notes || '',
          testLevel: transformedTestLevel || '',
          testSuite: test.suite || '',
          testProduct: test.product || '',
          testDescription: test.test_description || '',
        };
      });

      // Backend returns sorted by time_of_test_run_epoch ASC; trust server order
      setAllTestData(transformedData);
      setFilteredData(transformedData); // Initially, filtered data is all data

      // Always fetch summary info, even when there are no failures
      // Get type_of_run and environment from first record if available, otherwise fetch from batch runs
      const firstRecord = data.length > 0 ? data[0] : null;
      let typeOfRun = firstRecord?.type_of_run || null;
      let environment = firstRecord?.environment || null;

      // If we don't have type_of_run or environment (no failures), fetch from batch runs endpoint
      if (!typeOfRun || !environment) {
        try {
          const batchRunsResponse = await authenticatedFetch(
            config.endpoints.apiBatchRunsEndpoint,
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
            'API test:Failed to fetch batch runs for environment/type_of_run:',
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

      try {
        // Fetch all metrics in parallel (note: no official pass rate for API tests)
        const progressUrl = `${config.endpoints.apiProgressEndpoint}?batchTime=${encodeURIComponent(batchTime)}&typeOfRun=${encodeURIComponent(typeOfRun)}`;
        const passRateUrl = `${config.endpoints.apiTestRunPassRate}?batchTime=${encodeURIComponent(batchTime)}`;
        const testsInRepoUrl = `${config.endpoints.apiTestsInRepo}?batchTime=${encodeURIComponent(batchTime)}&typeOfRun=${encodeURIComponent(firstRecord.type_of_run)}`;
        const testsRanUrl = `${config.endpoints.apiTestsRan}?batchTime=${encodeURIComponent(batchTime)}`;
        const testsPassedUrl = `${config.endpoints.apiTestsPassed}?batchTime=${encodeURIComponent(batchTime)}`;
        const testsFailedUrl = `${config.endpoints.apiTestsFailed}?batchTime=${encodeURIComponent(batchTime)}`;
        const testRunDurationUrl = `${config.endpoints.apiTestRunDuration}?batchTime=${encodeURIComponent(batchTime)}`;

        const [
          progressResponse,
          passRateResponse,
          testsInRepoResponse,
          testsRanResponse,
          testsPassedResponse,
          testsFailedResponse,
          testRunDurationResponse,
        ] = await Promise.all([
          authenticatedFetch(progressUrl),
          authenticatedFetch(passRateUrl),
          authenticatedFetch(testsInRepoUrl),
          authenticatedFetch(testsRanUrl),
          authenticatedFetch(testsPassedUrl),
          authenticatedFetch(testsFailedUrl),
          authenticatedFetch(testRunDurationUrl),
        ]);
        // Process progress data
        if (progressResponse.ok) {
          const progressData = await progressResponse.json();
          progressPercentage = parseInt(progressData.progress_percentage) || 0;
          // Cap progress at 100% for display purposes
          progressPercentage = Math.min(progressPercentage, 100);
        } else {
          console.warn(
            `Failed to fetch API progress for batch ${batchTime}:`,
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
            `Failed to fetch API pass rate for batch ${batchTime}:`,
            passRateResponse.status,
          );
        }

        // Process tests in repo data
        if (testsInRepoResponse.ok) {
          const testsInRepoData = await testsInRepoResponse.json();
          testsInRepo = parseInt(testsInRepoData.sum) || 0;
        } else {
          console.warn(
            `API test:Failed to fetch tests in repo for batch ${batchTime}:`,
            testsInRepoResponse.status,
          );
        }

        // Process tests ran data
        if (testsRanResponse.ok) {
          const testsRanData = await testsRanResponse.json();
          testsRan = parseInt(testsRanData.total) || 0;
        } else {
          console.warn(
            `API test:Failed to fetch tests ran for batch ${batchTime}:`,
            testsRanResponse.status,
          );
        }

        // Process tests passed data
        if (testsPassedResponse.ok) {
          const testsPassedData = await testsPassedResponse.json();
          testsPassed = parseInt(testsPassedData.total) || 0;
        } else {
          console.warn(
            `API test:Failed to fetch tests passed for batch ${batchTime}:`,
            testsPassedResponse.status,
          );
        }

        // Process tests failed data
        if (testsFailedResponse.ok) {
          const testsFailedData = await testsFailedResponse.json();
          testsFailed = parseInt(testsFailedData.total) || 0;
        } else {
          console.warn(
            `API test:Failed to fetch tests failed for batch ${batchTime}:`,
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
            `API test:Failed to fetch test run duration for batch ${batchTime}:`,
            testRunDurationResponse.status,
          );
        }
      } catch (error) {
        console.warn(
          `API test:Error fetching pass rate data for batch ${batchTime}:`,
          error,
        );
      }

      // Calculate number of tests with assignments
      const assignedCount = transformedData.filter(
        (test) => test.assigned && test.assigned.trim() !== '',
      ).length;
      // Calculate number of reviewed tests
      const reviewedCount = transformedData.filter(
        (test) => test.reviewed,
      ).length;

      setSummaryInfo({
        batchStartTime: batchTime ?? null,
        environment: environment,
        track: typeOfRun,
        totalFailures: transformedData.length, // Total number of failure rows
        assignedCount: assignedCount, // Number of tests with assignments
        reviewedCount: reviewedCount, // Number of reviewed tests
        progressBar: progressPercentage,
        passRate: passRatePercentage,
        testsInRepo: testsInRepo, // Total tests in repository
        testsRan: testsRan, // Total tests that ran
        testsPassed: testsPassed, // Total tests that passed
        testsFailed: testsFailed, // Total tests that failed
        testRunDuration: testRunDuration, // Formatted test run duration
        officialPassRate: null, // API tests don't have official pass rate
      });
    } catch (err) {
      console.error('API test:Error fetching failed tests:', err);
      setError(err.message);
    } finally {
      if (isInitialLoad) {
        setLoading(false);
      }
    }
  };

  // Effects
  // Effect for visibility detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = !document.hidden;
      console.log(
        `[API Failing Tests] Tab visibility changed: ${visible ? 'visible' : 'hidden'}`,
      );
      setIsVisible(visible);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Cleanup function
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Effect for data fetching and WebSocket setup
  useEffect(() => {
    // Fetch on initial load
    if (batchTime) {
      fetchFailedTests();
    }

    // Specific listener for assignment updates
    socket.on('api-test-assigned-updated', (payload) => {
      // Check if timestamps match exactly and payload contains testId
      if (batchTime === payload.batchTime && payload.testId) {
        console.log(
          '[WS] API Test assignment updated for test:',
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

    // Cleanup: remove the listeners when the component unmounts or batchTime changes
    return () => {
      console.log('[WS] API Failing Tests - removing listeners...');
      socket.off('api-test-assigned-updated');
    };
  }, [batchTime]);

  // Effect for polling setup
  useEffect(() => {
    // Only set up polling if enabled, we have a valid batchTime, and tab is visible
    if (pollingEnabled && batchTime && isVisible) {
      console.log(
        `[API Failing Tests] Starting polling every ${pollingInterval}ms`,
      );

      // Clear any existing interval first
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }

      // Set up new polling interval
      pollingIntervalRef.current = setInterval(() => {
        console.log('[API Failing Tests] Fetching updated data...');
        fetchFailedTests(false); // Don't show loading state during polling
      }, pollingInterval);
    } else if (
      pollingIntervalRef.current &&
      (!isVisible || !pollingEnabled || !batchTime)
    ) {
      // Clear interval if tab becomes hidden, polling is disabled, or batchTime changes
      console.log(
        '[API Failing Tests] Stopping polling (tab hidden, polling disabled, or batchTime changed)',
      );
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    // Cleanup function to clear interval when component unmounts or dependencies change
    return () => {
      if (pollingIntervalRef.current) {
        console.log(
          '[API Failing Tests] Stopping and clearing polling interval',
        );
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [batchTime, pollingEnabled, isVisible]);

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

export default useFailedAPITests;
