import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import '../../styles/shared/test-runs-table.css';
import '../../styles/shared/global.css';
import config from '../../endpoints';
import authenticatedFetch from '../../utils/authenticatedFetch';
import { formatDuration } from '../../utils/formatDuration.js';
import { formatTimestampForDisplayWithZone } from '../../utils/formatStartTimeWithTimezones';
import StartTimeInfoTooltip from './StartTimeInfoTooltip';

/**
 * TestRunsTable component displays a table of test runs for both UI and API.
 * It fetches data from provided endpoints and displays the most recent run and paginated previous runs.
 * Includes automatic polling functionality to refresh data every 60 seconds.
 *
 * @param {Object} props - Component properties.
 * @param {string} props.uiBatchRunsEndpoint - Endpoint for fetching UI batch runs.
 * @param {string} props.uiPassRateEndpoint - Endpoint for fetching UI pass rate.
 * @param {string} props.uiProgressEndpoint - Endpoint for fetching UI progress.
 * @param {string} props.uiReviewedEndpoint - Endpoint for fetching UI reviewed percentage.
 * @param {string} props.uiDurationEndpoint - Endpoint for fetching UI run duration.
 * @param {string} props.uiOfficialPassRateEndpoint - Endpoint for fetching UI official pass rate.
 * @param {string} props.uiTestsFailedEndpoint - Endpoint for fetching UI tests failed.
 * @param {string} props.apiBatchRunsEndpoint - Endpoint for fetching API batch runs.
 * @param {string} props.apiPassRateEndpoint - Endpoint for fetching API pass rate.
 * @param {string} props.apiProgressEndpoint - Endpoint for fetching API progress.
 * @param {string} props.apiReviewedEndpoint - Endpoint for fetching API reviewed percentage.
 * @param {string} props.apiOfficialPassRateEndpoint - Endpoint for fetching API official pass rate.
 * @param {string} props.apiDurationEndpoint - Endpoint for fetching API run duration.
 * @param {string} props.apiTestsFailedEndpoint - Endpoint for fetching API tests failed.
 */
const TestRunsTable = ({
  uiBatchRunsEndpoint,
  uiPassRateEndpoint,
  uiProgressEndpoint,
  uiReviewedEndpoint,
  uiDurationEndpoint,
  uiOfficialPassRateEndpoint,
  uiTestsFailedEndpoint,
  apiBatchRunsEndpoint,
  apiPassRateEndpoint,
  apiOfficialPassRateEndpoint,
  apiProgressEndpoint,
  apiReviewedEndpoint,
  apiDurationEndpoint,
  apiTestsFailedEndpoint,
  taapUiBatchRunsEndpoint,
  eliPlusBatchRunsEndpoint,
}) => {
  // State
  const navigate = useNavigate();
  const { preferences } = useUserPreferences();
  const displayTimeZone =
    preferences.displayTimeZone === undefined ||
    preferences.displayTimeZone === null
      ? null
      : preferences.displayTimeZone;

  const runTimeDisplay = (run) =>
    formatTimestampForDisplayWithZone(run?.startTimestamp, displayTimeZone);

  // Polling configuration
  const pollingEnabled = true;
  const pollingInterval = 60000; // 1 minute

  const [mostRecentUIRun, setMostRecentUIRun] = useState(null);
  const [uiTestRuns, setUITestRuns] = useState([]);
  const [mostRecentAPIRun, setMostRecentAPIRun] = useState(null);
  const [apiTestRuns, setAPITestRuns] = useState([]);
  const [mostRecentTaapUiRun, setMostRecentTaapUiRun] = useState(null);
  const [taapUiTestRuns, setTaapUiTestRuns] = useState([]);
  const [mostRecentEliPlusRun, setMostRecentEliPlusRun] = useState(null);
  const [eliPlusTestRuns, setEliPlusTestRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Pagination state - restored from sessionStorage if available
  const [uiPage, setUIPage] = useState(() => {
    const saved = sessionStorage.getItem('testRunsUIPage');
    return saved ? parseInt(saved, 10) : 1;
  });
  const [apiPage, setAPIPage] = useState(() => {
    const saved = sessionStorage.getItem('testRunsAPIPage');
    return saved ? parseInt(saved, 10) : 1;
  });
  const [taapUiPage, setTaapUiPage] = useState(() => {
    const saved = sessionStorage.getItem('testRunsTaapUiPage');
    return saved ? parseInt(saved, 10) : 1;
  });
  const [eliPlusPage, setEliPlusPage] = useState(() => {
    const saved = sessionStorage.getItem('testRunsEliPlusPage');
    return saved ? parseInt(saved, 10) : 1;
  });
  const pageSize = 4;

  // Tooltip text for Most Recent Run types (shown next to header on row hover)
  const RUN_TYPE_TOOLTIPS = {
    taapUi: 'Taap / Momentic-based UI automation',
    eliPlus: 'ELI+ UI automation',
    ui: 'Selenium-based UI automation',
    api: 'API automation',
  };
  const [hoveredRunType, setHoveredRunType] = useState(null);
  const [hoveredPreviousRunType, setHoveredPreviousRunType] = useState(null);

  // Use refs for polling interval and visibility tracking
  const pollingIntervalRef = useRef(null);
  const containerRef = useRef(null);
  const [isVisible, setIsVisible] = useState(!document.hidden);

  // Helpers
  const getProgressBarColor = (progress) => {
    if (progress === 100) return 'linear-gradient(90deg, #10b981, #22c55e)';
    return 'linear-gradient(90deg, #fbbf24, #f59e0b)';
  };

  const getPassRateColor = (passRate) => {
    if (passRate >= 95) return 'var(--color-green-200)'; // Light green background
    return '#fee2e2'; // Light red background
  };

  const getPassRateBorderColor = (passRate) => {
    if (passRate >= 95) return 'var(--color-green-200)'; // Darker green border
    return '#fecaca'; // Darker red border
  };

  const getReviewedWarningClass = (reviewedPercentage) =>
    reviewedPercentage < 100 ? 'reviewed-warning' : '';

  const isReviewedNotApplicable = (testRun) => testRun.testsFailed === 0;

  const getReviewedDisplayValue = (testRun) =>
    isReviewedNotApplicable(testRun) ? 'N/A' : `${testRun.reviewedPercentage}%`;

  const getReviewedLabelClass = (testRun) =>
    isReviewedNotApplicable(testRun)
      ? ''
      : getReviewedWarningClass(testRun.reviewedPercentage);

  const buildBatchRunsUrl = (baseUrl, params) => {
    if (!baseUrl) return baseUrl;
    const url = new URL(baseUrl, window.location.origin);
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    });
    return url.toString();
  };

  // Data Fetching and Handlers
  /**
   * Fetches test runs from the specified endpoints and transforms the data.
   * Generic function that supports UI, API, and TAAP test runs.
   *
   * @param {Object} config - Configuration object for fetching test runs.
   * @param {string} config.batchRunsEndpoint - Endpoint for fetching batch runs.
   * @param {string} config.passRateEndpoint - Endpoint for fetching pass rate.
   * @param {string} [config.progressEndpoint] - Optional endpoint for fetching progress.
   * @param {string} config.reviewedEndpoint - Endpoint for fetching reviewed percentage.
   * @param {string} [config.durationEndpoint] - Optional endpoint for fetching run duration.
   * @param {string} [config.officialPassRateEndpoint] - Optional endpoint for fetching official pass rate.
   * @param {string} [config.testsFailedEndpoint] - Optional endpoint for fetching tests failed.
   * @param {string} [config.timeField='batch_time'] - Field name for the time identifier used in API calls.
   * @param {string} [config.dateTimeField] - Field name for date/time display (defaults to timeField if not provided).
   * @param {string} [config.identifierField='batch_time'] - Field name to use as the identifier in the result.
   * @returns {Promise<Array>} - A promise that resolves to an array of transformed test run data.
   */
  const fetchTestRuns = async ({
    batchRunsEndpoint,
    passRateEndpoint,
    progressEndpoint,
    reviewedEndpoint,
    durationEndpoint,
    officialPassRateEndpoint,
    testsFailedEndpoint,
    timeField = 'batch_time',
    dateTimeField,
    identifierField = 'batch_time',
    batchQueryParam = 'batchTime',
  }) => {
    try {
      const url = batchRunsEndpoint;
      const response = await authenticatedFetch(url, {
        method: 'GET',
        cache: 'no-cache',
        headers: {
          'Cache-Control': 'no-cache',
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        throw new Error(
          `Failed to fetch test runs: ${response.status} ${response.statusText}`,
        );
      }
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        throw new Error(`Expected JSON response but got: ${contentType}`);
      }
      const data = await response.json();
      const transformedDataPromises = data.map(async (run, index) => {
        let progress = 0;
        let passRate = 0;
        let reviewedPercentage = 0;
        let durationStr = 'N/A';
        let testsFailed = 0;
        let officialPassRate = null;

        // Get the time identifier value from the run (used for API calls)
        const timeIdentifier = run[timeField];
        // Get the display timestamp (for date/time display, defaults to timeField)
        const displayTimestamp = run[dateTimeField || timeField];

        try {
          // Fetch pass rate (if endpoint provided)
          let passRatePromise;
          if (passRateEndpoint) {
            const passRateUrl = `${passRateEndpoint}?${batchQueryParam}=${encodeURIComponent(timeIdentifier)}`;
            passRatePromise = authenticatedFetch(passRateUrl, {
              method: 'GET',
              cache: 'no-cache',
              headers: {
                'Cache-Control': 'no-cache',
                'Content-Type': 'application/json',
              },
            });
          }

          // Fetch reviewed percentage (if endpoint provided)
          let reviewedPromise;
          if (reviewedEndpoint) {
            const reviewedUrl = `${reviewedEndpoint}?${batchQueryParam}=${encodeURIComponent(timeIdentifier)}`;
            reviewedPromise = authenticatedFetch(reviewedUrl, {
              method: 'GET',
              cache: 'no-cache',
              headers: {
                'Cache-Control': 'no-cache',
                'Content-Type': 'application/json',
              },
            });
          }

          let progressPromise;
          // Fetch official pass rate for all runs (if endpoint provided)
          let officialPassRatePromise;
          if (officialPassRateEndpoint) {
            const officialUrl = `${officialPassRateEndpoint}?${batchQueryParam}=${encodeURIComponent(timeIdentifier)}`;
            officialPassRatePromise = authenticatedFetch(officialUrl, {
              method: 'GET',
              cache: 'no-cache',
              headers: {
                'Cache-Control': 'no-cache',
                'Content-Type': 'application/json',
              },
            });
          }
          // Only fetch heavy/topline metrics for the most recent run
          let durationPromise;
          let testsFailedPromise;
          if (index === 0) {
            if (progressEndpoint) {
              const progressUrl = `${progressEndpoint}?${batchQueryParam}=${encodeURIComponent(timeIdentifier)}&typeOfRun=${encodeURIComponent(run.type_of_run)}`;
              progressPromise = authenticatedFetch(progressUrl, {
                method: 'GET',
                cache: 'no-cache',
                headers: {
                  'Cache-Control': 'no-cache',
                  'Content-Type': 'application/json',
                },
              });
            }
            if (durationEndpoint) {
              const durationUrl = `${durationEndpoint}?${batchQueryParam}=${encodeURIComponent(timeIdentifier)}`;
              durationPromise = authenticatedFetch(durationUrl, {
                method: 'GET',
                cache: 'no-cache',
                headers: {
                  'Cache-Control': 'no-cache',
                  'Content-Type': 'application/json',
                },
              });
            }
            if (testsFailedEndpoint) {
              const failedUrl = `${testsFailedEndpoint}?${batchQueryParam}=${encodeURIComponent(timeIdentifier)}`;
              testsFailedPromise = authenticatedFetch(failedUrl, {
                method: 'GET',
                cache: 'no-cache',
                headers: {
                  'Cache-Control': 'no-cache',
                  'Content-Type': 'application/json',
                },
              });
            }
          }
          const [
            passRateResponse,
            progressResponse,
            reviewedResponse,
            durationResponse,
            officialPassRateResponse,
            testsFailedResponse,
          ] = await Promise.all([
            passRatePromise || Promise.resolve(null),
            progressPromise || Promise.resolve(null),
            reviewedPromise || Promise.resolve(null),
            durationPromise || Promise.resolve(null),
            officialPassRatePromise || Promise.resolve(null),
            testsFailedPromise || Promise.resolve(null),
          ]);
          if (passRateResponse && passRateResponse.ok) {
            const passRateData = await passRateResponse.json();
            passRate = parseFloat(passRateData.pass_rate) || 0;
            passRate = Math.min(passRate, 100);
          }
          if (progressResponse && progressResponse.ok) {
            const progressData = await progressResponse.json();
            progress = parseInt(progressData.progress_percentage) || 0;
            progress = Math.min(progress, 100);
          }
          if (reviewedResponse && reviewedResponse.ok) {
            const reviewedData = await reviewedResponse.json();
            reviewedPercentage =
              parseFloat(reviewedData.reviewed_percentage) || 0;
            reviewedPercentage = Math.min(reviewedPercentage, 100);
          }
          if (durationResponse && durationResponse.ok) {
            const durationData = await durationResponse.json();
            durationStr = formatDuration(durationData.duration);
          }
          if (testsFailedResponse && testsFailedResponse.ok) {
            const testsFailedData = await testsFailedResponse.json();
            testsFailed = parseInt(testsFailedData.total) || 0;
          }
          if (officialPassRateResponse && officialPassRateResponse.ok) {
            const officialData = await officialPassRateResponse.json();
            const value = parseFloat(officialData.official_pass_rate);
            if (!Number.isNaN(value)) {
              officialPassRate = Math.min(value, 100);
            }
          }
        } catch (error) {
          // Ignore errors for individual run
        }

        const branch = run.branch || '';

        const { date: dateStr, time: timeStr } = displayTimestamp
          ? formatTimestampForDisplayWithZone(displayTimestamp, null)
          : { date: 'N/A', time: 'N/A' };

        return {
          id: index + 1,
          date: dateStr,
          time: timeStr,
          startTimestamp: displayTimestamp || null,
          environment: run.environment || '',
          track: run.type_of_run || '',
          branch: branch,
          duration: durationStr,
          testsFailed: testsFailed,
          officialPassRate: officialPassRate,
          reviewedPercentage: Math.round(reviewedPercentage),
          progress: progress,
          passRate: passRate,
          batchTime: run[identifierField], // Use configurable identifier field
        };
      });
      return await Promise.all(transformedDataPromises);
    } catch (err) {
      console.error('Failed to fetch test runs:', err);
      return [];
    }
  };

  const fetchBatchTestRuns = async (batchRunsEndpoint, typeOfRun) => {
    try {
      const batchRunsUrl = buildBatchRunsUrl(batchRunsEndpoint, {
        type_of_run: typeOfRun,
        visible_in_reporting: true,
      });
      const response = await authenticatedFetch(batchRunsUrl, {
        method: 'GET',
        cache: 'no-cache',
        headers: {
          'Cache-Control': 'no-cache',
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        throw new Error(
          `Failed to fetch batch runs (${typeOfRun}): ${response.status}`,
        );
      }
      const runs = await response.json();

      const transformed = await Promise.all(
        runs.map(async (run, index) => {
          let testsFailed = 0;
          let officialPassRate = null;
          let reviewedPercentage = 0;
          let durationStr = 'N/A';
          let progress = 0;

          try {
            const batchRes = await authenticatedFetch(
              `${config.endpoints.taapUiTestBatch}?batch_uid=${encodeURIComponent(run.uid)}`,
              {
                method: 'GET',
                cache: 'no-cache',
                headers: {
                  'Cache-Control': 'no-cache',
                  'Content-Type': 'application/json',
                },
              },
            );
            if (batchRes.ok) {
              const batch = await batchRes.json();
              testsFailed = batch.tests_failed || 0;
              const reviewedCount = batch.reviewed_count || 0;
              reviewedPercentage =
                testsFailed > 0
                  ? Math.min(
                      Math.round((reviewedCount / testsFailed) * 10000) / 100,
                      100,
                    )
                  : 0;
              if (batch.duration) {
                durationStr = formatDuration(batch.duration);
              }
              const testsRan = batch.tests_ran || 0;
              const testsInBatch = batch.test_count || 0;
              const finishedPassed = batch.finished_passed || 0;
              if (testsRan > 0) {
                officialPassRate = Math.min(
                  Math.round((finishedPassed / testsRan) * 10000) / 100,
                  100,
                );
              }
              if (testsInBatch > 0) {
                progress = Math.min(
                  Math.floor((testsRan / testsInBatch) * 100),
                  100,
                );
              }
            }
          } catch {
            // Ignore errors for individual run stats
          }

          const displayTimestamp = run.start_time;
          const { date: dateStr, time: timeStr } = displayTimestamp
            ? formatTimestampForDisplayWithZone(displayTimestamp, null)
            : { date: 'N/A', time: 'N/A' };

          return {
            id: index + 1,
            date: dateStr,
            time: timeStr,
            startTimestamp: displayTimestamp || null,
            environment: run.environment || '',
            track: run.type_of_run || '',
            branch: run.branch || '',
            duration: durationStr,
            testsFailed,
            officialPassRate,
            reviewedPercentage: Math.round(reviewedPercentage),
            progress,
            passRate: 0,
            batchTime: run.uid,
          };
        }),
      );

      return transformed;
    } catch (err) {
      console.error(`Failed to fetch batch test runs (${typeOfRun}):`, err);
      return [];
    }
  };

  /**
   * Fetches all test runs for UI, API, and TAAP.
   * Sets loading and error states accordingly.
   *
   * @param {boolean} isInitialLoad - Whether this is the initial load or a polling update.
   */
  const fetchAllTestRuns = async (isInitialLoad = true) => {
    if (isInitialLoad) {
      setLoading(true);
    }
    setError(null);
    try {
      const [uiData, apiData, taapUiData, eliPlusData] = await Promise.all([
        fetchTestRuns({
          batchRunsEndpoint: uiBatchRunsEndpoint,
          passRateEndpoint: uiPassRateEndpoint,
          progressEndpoint: uiProgressEndpoint,
          reviewedEndpoint: uiReviewedEndpoint,
          durationEndpoint: uiDurationEndpoint,
          officialPassRateEndpoint: uiOfficialPassRateEndpoint,
          testsFailedEndpoint: uiTestsFailedEndpoint,
          timeField: 'batch_time',
          identifierField: 'batch_time',
        }),
        fetchTestRuns({
          batchRunsEndpoint: apiBatchRunsEndpoint,
          passRateEndpoint: apiPassRateEndpoint,
          progressEndpoint: apiProgressEndpoint,
          reviewedEndpoint: apiReviewedEndpoint,
          durationEndpoint: apiDurationEndpoint,
          officialPassRateEndpoint: apiOfficialPassRateEndpoint,
          testsFailedEndpoint: apiTestsFailedEndpoint,
          timeField: 'batch_time',
          identifierField: 'batch_time',
        }),
        taapUiBatchRunsEndpoint
          ? fetchBatchTestRuns(taapUiBatchRunsEndpoint, 'entrata')
          : Promise.resolve([]),
        eliPlusBatchRunsEndpoint
          ? fetchBatchTestRuns(eliPlusBatchRunsEndpoint, 'eli+')
          : Promise.resolve([]),
      ]);
      if (uiData.length > 0) {
        setMostRecentUIRun(uiData[0]);
        setUITestRuns(uiData.slice(1));
      } else {
        setUITestRuns([]);
      }
      if (apiData.length > 0) {
        setMostRecentAPIRun(apiData[0]);
        setAPITestRuns(apiData.slice(1));
      } else {
        setAPITestRuns([]);
      }
      if (taapUiData.length > 0) {
        setMostRecentTaapUiRun(taapUiData[0]);
        setTaapUiTestRuns(taapUiData.slice(1));
      } else {
        setTaapUiTestRuns([]);
      }
      if (eliPlusData.length > 0) {
        setMostRecentEliPlusRun(eliPlusData[0]);
        setEliPlusTestRuns(eliPlusData.slice(1));
      } else {
        setEliPlusTestRuns([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Returns the URL for a given test run based on its type.
   *
   * @param {Object} testRun - The test run data.
   * @param {string} type - The type of test run ('api', 'ui', or 'taapUi').
   * @returns {string} - The URL path for the test run.
   */
  const getRunUrl = (testRun, type) => {
    if (type === 'api')
      return `/api-failing-tests?batchTime=${testRun.batchTime}`;
    if (type === 'ui')
      return `/ui-failing-tests?batchTime=${testRun.batchTime}`;
    if (type === 'taapUi') return `/ui/batch?batch_uid=${testRun.batchTime}`;
    if (type === 'eliPlus')
      return `/ui/batch?batch_uid=${testRun.batchTime}&type=${encodeURIComponent('eli+')}`;
    return '/test-runs';
  };

  /**
   * Saves the current scroll position to sessionStorage before navigating away.
   */
  const saveScrollPosition = () => {
    sessionStorage.setItem('testRunsScrollY', window.scrollY.toString());
  };

  /**
   * Handles the click event on a previous test run table row.
   * Supports Cmd/Ctrl+Click to open in a new tab.
   *
   * @param {React.MouseEvent} e - The click event.
   * @param {Object} testRun - The test run data.
   * @param {string} type - The type of test run ('api', 'ui', or 'taapUi').
   */
  const handleRowClick = (e, testRun, type) => {
    saveScrollPosition();
    const url = getRunUrl(testRun, type);
    if (e.metaKey || e.ctrlKey) {
      window.open(url, '_blank');
    } else {
      navigate(url);
    }
  };

  // Effects
  // Effect for visibility detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = !document.hidden;
      console.log(
        `[Test Runs] Tab visibility changed: ${visible ? 'visible' : 'hidden'}`,
      );
      setIsVisible(visible);

      // Immediately fetch data when tab becomes visible again
      if (visible) {
        console.log(
          '[Test Runs] Tab is visible again, fetching latest data...',
        );
        fetchAllTestRuns(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Cleanup function
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Effect for data fetching on initial load
  useEffect(() => {
    fetchAllTestRuns();
  }, []);

  // Effect to persist pagination state to sessionStorage
  useEffect(() => {
    sessionStorage.setItem('testRunsUIPage', uiPage.toString());
  }, [uiPage]);

  useEffect(() => {
    sessionStorage.setItem('testRunsAPIPage', apiPage.toString());
  }, [apiPage]);

  useEffect(() => {
    sessionStorage.setItem('testRunsTaapUiPage', taapUiPage.toString());
  }, [taapUiPage]);

  useEffect(() => {
    sessionStorage.setItem('testRunsEliPlusPage', eliPlusPage.toString());
  }, [eliPlusPage]);

  // Effect to restore scroll position after data loads
  useEffect(() => {
    if (!loading && containerRef.current) {
      const savedScrollY = sessionStorage.getItem('testRunsScrollY');
      if (savedScrollY) {
        // Use requestAnimationFrame to ensure DOM is fully rendered
        requestAnimationFrame(() => {
          window.scrollTo(0, parseInt(savedScrollY, 10));
          // Clear the saved scroll position after restoring
          sessionStorage.removeItem('testRunsScrollY');
        });
      }
    }
  }, [loading]);

  // Effect to validate pagination bounds when data changes (only after data has loaded)
  useEffect(() => {
    // Only validate bounds after initial data load to prevent resetting saved page
    if (loading) return;

    const maxUIPage = Math.ceil(uiTestRuns.length / pageSize) || 1;
    const maxAPIPage = Math.ceil(apiTestRuns.length / pageSize) || 1;
    const maxTaapUiPage = Math.ceil(taapUiTestRuns.length / pageSize) || 1;
    const maxEliPlusPage = Math.ceil(eliPlusTestRuns.length / pageSize) || 1;
    if (uiPage > maxUIPage) setUIPage(maxUIPage);
    if (apiPage > maxAPIPage) setAPIPage(maxAPIPage);
    if (taapUiPage > maxTaapUiPage) setTaapUiPage(maxTaapUiPage);
    if (eliPlusPage > maxEliPlusPage) setEliPlusPage(maxEliPlusPage);
  }, [
    loading,
    uiTestRuns.length,
    apiTestRuns.length,
    taapUiTestRuns.length,
    eliPlusTestRuns.length,
    taapUiPage,
    eliPlusPage,
  ]);

  // Effect for polling setup
  useEffect(() => {
    // Only set up polling if enabled, we have valid endpoints, and tab is visible
    if (
      pollingEnabled &&
      isVisible &&
      (uiBatchRunsEndpoint ||
        apiBatchRunsEndpoint ||
        taapUiBatchRunsEndpoint ||
        eliPlusBatchRunsEndpoint)
    ) {
      console.log(`[Test Runs] Starting polling every ${pollingInterval}ms`);

      // Set up new polling interval
      pollingIntervalRef.current = setInterval(() => {
        console.log('[Test Runs] Fetching updated test runs data...');
        fetchAllTestRuns(false); // Don't show loading state during polling
      }, pollingInterval);
    } else if (pollingIntervalRef.current && (!isVisible || !pollingEnabled)) {
      // Clear interval if tab becomes hidden or polling is disabled
      console.log(
        '[Test Runs] Stopping polling (tab hidden or polling disabled)',
      );
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    // Cleanup function to clear interval when component unmounts
    return () => {
      if (pollingIntervalRef.current) {
        console.log('[Test Runs] Stopping and clearing polling interval');
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, [
    pollingEnabled,
    isVisible,
    uiBatchRunsEndpoint,
    apiBatchRunsEndpoint,
    taapUiBatchRunsEndpoint,
    eliPlusBatchRunsEndpoint,
  ]);

  // Render
  if (loading) {
    return (
      <div className='loading-container'>
        <div className='loading-banner'>Loading test runs...</div>
      </div>
    );
  }
  if (error) {
    return (
      <div className='test-runs-container'>
        <div className='test-runs-header'>
          <h1>Test Runs</h1>
        </div>
        <div className='error-message-box'>
          <span className='error-icon' role='img' aria-label='Error'>
            ⚠️
          </span>
          <div className='error-content'>
            <div className='error-title'>
              Oops! Something went wrong while loading test runs.
            </div>
            <div className='error-details'>
              Please try again or contact support if the problem persists.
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
    );
  }

  // Pagination logic for UI, API, and TAAP test runs
  const uiTotalPages = Math.ceil(uiTestRuns.length / pageSize) || 1;
  const apiTotalPages = Math.ceil(apiTestRuns.length / pageSize) || 1;
  const taapUiTotalPages = Math.ceil(taapUiTestRuns.length / pageSize) || 1;
  const eliPlusTotalPages = Math.ceil(eliPlusTestRuns.length / pageSize) || 1;
  const paginatedUITestRuns = uiTestRuns.slice(
    (uiPage - 1) * pageSize,
    uiPage * pageSize,
  );
  const paginatedAPITestRuns = apiTestRuns.slice(
    (apiPage - 1) * pageSize,
    apiPage * pageSize,
  );
  const paginatedTaapUiTestRuns = taapUiTestRuns.slice(
    (taapUiPage - 1) * pageSize,
    taapUiPage * pageSize,
  );
  const paginatedEliPlusTestRuns = eliPlusTestRuns.slice(
    (eliPlusPage - 1) * pageSize,
    eliPlusPage * pageSize,
  );

  return (
    <div className='test-runs-container' ref={containerRef}>
      {(mostRecentUIRun ||
        mostRecentAPIRun ||
        mostRecentTaapUiRun ||
        mostRecentEliPlusRun) && (
        <div className='most-recent-runs-parent-container'>
          <div className='most-recent-runs-header-row'>
            <h2 className='most-recent-runs-title'>Most Recent Runs</h2>
            {hoveredRunType && (
              <span className='most-recent-run-tooltip' role='tooltip'>
                {RUN_TYPE_TOOLTIPS[hoveredRunType]}
              </span>
            )}
          </div>
          <div className='most-recent-runs-grid'>
            {mostRecentTaapUiRun && (
              <Link
                to={getRunUrl(mostRecentTaapUiRun, 'taapUi')}
                className='most-recent-run-container'
                onClick={saveScrollPosition}
                onMouseEnter={() => setHoveredRunType('taapUi')}
                onMouseLeave={() => setHoveredRunType(null)}
              >
                <div className='single-line-layout'>
                  <h3 className='run-type-title'>UI 2.0</h3>
                  <div className='summary-row'>
                    <div className='summary-item'>
                      <span className='summary-label'>Date:</span>
                      <span className='summary-value'>
                        {runTimeDisplay(mostRecentTaapUiRun).date}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Start Time:</span>
                      <span className='summary-value start-time-value-with-tooltip'>
                        {runTimeDisplay(mostRecentTaapUiRun).time}{' '}
                        {runTimeDisplay(mostRecentTaapUiRun).zoneLabel}
                        <StartTimeInfoTooltip
                          utcTimestamp={mostRecentTaapUiRun.startTimestamp}
                          className='start-time-inline-tooltip'
                        />
                      </span>
                    </div>
                    {typeof mostRecentTaapUiRun.officialPassRate ===
                      'number' && (
                      <div className='summary-item'>
                        <span className='summary-label'>
                          Official Pass Rate:
                        </span>
                        <span
                          className='pass-rate pass-rate-badge'
                          style={{
                            backgroundColor: getPassRateColor(
                              mostRecentTaapUiRun.officialPassRate,
                            ),
                            borderColor: getPassRateBorderColor(
                              mostRecentTaapUiRun.officialPassRate,
                            ),
                          }}
                        >
                          {mostRecentTaapUiRun.officialPassRate.toFixed(2)}%
                        </span>
                      </div>
                    )}
                    <div className='summary-item'>
                      <span className='summary-label'>Progress:</span>
                      <div className='progress-bar'>
                        <div
                          className='progress-fill'
                          style={{
                            width: `${mostRecentTaapUiRun.progress}%`,
                            background: getProgressBarColor(
                              mostRecentTaapUiRun.progress,
                            ),
                          }}
                        ></div>
                      </div>
                      <span className='progress-text'>
                        {mostRecentTaapUiRun.progress}%
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Duration:</span>
                      <span className='summary-value'>
                        {mostRecentTaapUiRun.duration}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Environment:</span>
                      <span className='environment-badge'>
                        {mostRecentTaapUiRun.environment}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Type of Run:</span>
                      <span className='track-badge'>
                        {mostRecentTaapUiRun.track}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Branch:</span>
                      <span className='branch-badge'>
                        {mostRecentTaapUiRun.branch}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Tests Failed:</span>
                      <span className='summary-value'>
                        {mostRecentTaapUiRun.testsFailed}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span
                        className={`summary-label ${getReviewedLabelClass(mostRecentTaapUiRun)}`}
                      >
                        Reviewed:
                      </span>
                      <span
                        className={`reviewed-percentage ${getReviewedLabelClass(mostRecentTaapUiRun)}`}
                      >
                        {getReviewedDisplayValue(mostRecentTaapUiRun)}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            )}

            {mostRecentUIRun && (
              <Link
                to={getRunUrl(mostRecentUIRun, 'ui')}
                className='most-recent-run-container'
                onClick={saveScrollPosition}
                onMouseEnter={() => setHoveredRunType('ui')}
                onMouseLeave={() => setHoveredRunType(null)}
              >
                <div className='single-line-layout'>
                  <h3 className='run-type-title'>UI</h3>
                  <div className='summary-row'>
                    <div className='summary-item'>
                      <span className='summary-label'>Date:</span>
                      <span className='summary-value'>
                        {runTimeDisplay(mostRecentUIRun).date}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Start Time:</span>
                      <span className='summary-value start-time-value-with-tooltip'>
                        {runTimeDisplay(mostRecentUIRun).time}{' '}
                        {runTimeDisplay(mostRecentUIRun).zoneLabel}
                        <StartTimeInfoTooltip
                          utcTimestamp={mostRecentUIRun.startTimestamp}
                          className='start-time-inline-tooltip'
                        />
                      </span>
                    </div>
                    {typeof mostRecentUIRun.officialPassRate === 'number' && (
                      <div className='summary-item'>
                        <span className='summary-label'>
                          Official Pass Rate:
                        </span>
                        <span
                          className='pass-rate pass-rate-badge'
                          style={{
                            backgroundColor: getPassRateColor(
                              mostRecentUIRun.officialPassRate,
                            ),
                            borderColor: getPassRateBorderColor(
                              mostRecentUIRun.officialPassRate,
                            ),
                          }}
                        >
                          {mostRecentUIRun.officialPassRate.toFixed(2)}%
                        </span>
                      </div>
                    )}
                    <div className='summary-item'>
                      <span className='summary-label'>Progress:</span>
                      <div className='progress-bar'>
                        <div
                          className='progress-fill'
                          style={{
                            width: `${mostRecentUIRun.progress}%`,
                            background: getProgressBarColor(
                              mostRecentUIRun.progress,
                            ),
                          }}
                        ></div>
                      </div>
                      <span className='progress-text'>
                        {mostRecentUIRun.progress}%
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Duration:</span>
                      <span className='summary-value'>
                        {mostRecentUIRun.duration}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Environment:</span>
                      <span className='environment-badge'>
                        {mostRecentUIRun.environment}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Type of Run:</span>
                      <span className='track-badge'>
                        {mostRecentUIRun.track}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Branch:</span>
                      <span className='branch-badge'>
                        {mostRecentUIRun.branch}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Tests Failed:</span>
                      <span className='summary-value'>
                        {mostRecentUIRun.testsFailed}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span
                        className={`summary-label ${getReviewedLabelClass(mostRecentUIRun)}`}
                      >
                        Reviewed:
                      </span>
                      <span
                        className={`reviewed-percentage ${getReviewedLabelClass(mostRecentUIRun)}`}
                      >
                        {getReviewedDisplayValue(mostRecentUIRun)}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            )}

            {mostRecentAPIRun && (
              <Link
                to={getRunUrl(mostRecentAPIRun, 'api')}
                className='most-recent-run-container'
                onClick={saveScrollPosition}
                onMouseEnter={() => setHoveredRunType('api')}
                onMouseLeave={() => setHoveredRunType(null)}
              >
                <div className='single-line-layout'>
                  <h3 className='run-type-title'>API</h3>
                  <div className='summary-row'>
                    <div className='summary-item'>
                      <span className='summary-label'>Date:</span>
                      <span className='summary-value'>
                        {runTimeDisplay(mostRecentAPIRun).date}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Start Time:</span>
                      <span className='summary-value start-time-value-with-tooltip'>
                        {runTimeDisplay(mostRecentAPIRun).time}{' '}
                        {runTimeDisplay(mostRecentAPIRun).zoneLabel}
                        <StartTimeInfoTooltip
                          utcTimestamp={mostRecentAPIRun.startTimestamp}
                          className='start-time-inline-tooltip'
                        />
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Official Pass Rate:</span>
                      <span
                        className='pass-rate pass-rate-badge'
                        style={{
                          backgroundColor: getPassRateColor(
                            mostRecentAPIRun.passRate,
                          ),
                          borderColor: getPassRateBorderColor(
                            mostRecentAPIRun.passRate,
                          ),
                        }}
                      >
                        {mostRecentAPIRun.passRate.toFixed(2)}%
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Progress:</span>
                      <div className='progress-bar'>
                        <div
                          className='progress-fill'
                          style={{
                            width: `${mostRecentAPIRun.progress}%`,
                            background: getProgressBarColor(
                              mostRecentAPIRun.progress,
                            ),
                          }}
                        ></div>
                      </div>
                      <span className='progress-text'>
                        {mostRecentAPIRun.progress}%
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Duration:</span>
                      <span className='summary-value'>
                        {mostRecentAPIRun.duration}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Environment:</span>
                      <span className='environment-badge'>
                        {mostRecentAPIRun.environment}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Type of Run:</span>
                      <span className='track-badge'>
                        {mostRecentAPIRun.track}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Branch:</span>
                      <span className='branch-badge'>
                        {mostRecentAPIRun.branch}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Tests Failed:</span>
                      <span className='summary-value'>
                        {mostRecentAPIRun.testsFailed}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span
                        className={`summary-label ${getReviewedLabelClass(mostRecentAPIRun)}`}
                      >
                        Reviewed:
                      </span>
                      <span
                        className={`reviewed-percentage ${getReviewedLabelClass(mostRecentAPIRun)}`}
                      >
                        {getReviewedDisplayValue(mostRecentAPIRun)}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            )}
            {mostRecentEliPlusRun && (
              <div
                className='most-recent-run-container'
                onClick={(e) =>
                  handleRowClick(e, mostRecentEliPlusRun, 'eliPlus')
                }
                onMouseEnter={() => setHoveredRunType('eliPlus')}
                onMouseLeave={() => setHoveredRunType(null)}
              >
                <div className='single-line-layout'>
                  <h3 className='run-type-title'>ELI+</h3>
                  <div className='summary-row'>
                    <div className='summary-item'>
                      <span className='summary-label'>Date:</span>
                      <span className='summary-value'>
                        {runTimeDisplay(mostRecentEliPlusRun).date}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Start Time:</span>
                      <span className='summary-value start-time-value-with-tooltip'>
                        {runTimeDisplay(mostRecentEliPlusRun).time}{' '}
                        {runTimeDisplay(mostRecentEliPlusRun).zoneLabel}
                        <StartTimeInfoTooltip
                          utcTimestamp={mostRecentEliPlusRun.startTimestamp}
                          className='start-time-inline-tooltip'
                        />
                      </span>
                    </div>
                    {typeof mostRecentEliPlusRun.officialPassRate ===
                      'number' && (
                      <div className='summary-item'>
                        <span className='summary-label'>
                          Official Pass Rate:
                        </span>
                        <span
                          className='pass-rate pass-rate-badge'
                          style={{
                            backgroundColor: getPassRateColor(
                              mostRecentEliPlusRun.officialPassRate,
                            ),
                            borderColor: getPassRateBorderColor(
                              mostRecentEliPlusRun.officialPassRate,
                            ),
                          }}
                        >
                          {mostRecentEliPlusRun.officialPassRate.toFixed(2)}%
                        </span>
                      </div>
                    )}
                    <div className='summary-item'>
                      <span className='summary-label'>Progress:</span>
                      <div className='progress-bar'>
                        <div
                          className='progress-fill'
                          style={{
                            width: `${mostRecentEliPlusRun.progress}%`,
                            background: getProgressBarColor(
                              mostRecentEliPlusRun.progress,
                            ),
                          }}
                        ></div>
                      </div>
                      <span className='progress-text'>
                        {mostRecentEliPlusRun.progress}%
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Duration:</span>
                      <span className='summary-value'>
                        {mostRecentEliPlusRun.duration}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Environment:</span>
                      <span className='environment-badge'>
                        {mostRecentEliPlusRun.environment}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Type of Run:</span>
                      <span className='track-badge'>
                        {mostRecentEliPlusRun.track}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Branch:</span>
                      <span className='branch-badge'>
                        {mostRecentEliPlusRun.branch}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span className='summary-label'>Tests Failed:</span>
                      <span className='summary-value'>
                        {mostRecentEliPlusRun.testsFailed}
                      </span>
                    </div>
                    <div className='summary-item'>
                      <span
                        className={`summary-label ${getReviewedLabelClass(mostRecentEliPlusRun)}`}
                      >
                        Reviewed:
                      </span>
                      <span
                        className={`reviewed-percentage ${getReviewedLabelClass(mostRecentEliPlusRun)}`}
                      >
                        {getReviewedDisplayValue(mostRecentEliPlusRun)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <div className='previous-test-runs-section'>
        <div className='previous-test-runs-header-row'>
          <div className='previous-test-runs-header'>
            Previous UI 2.0 Test Batches:
          </div>
          {hoveredPreviousRunType === 'taapUi' && (
            <span className='previous-run-tooltip' role='tooltip'>
              {RUN_TYPE_TOOLTIPS.taapUi}
            </span>
          )}
        </div>
        <div className='test-runs-table-container'>
          <table className='test-runs-table'>
            <thead>
              <tr>
                <th>Date</th>
                <th>Start Time</th>
                <th>Environment</th>
                <th>Type of Run</th>
                <th>Branch</th>
                <th>Reviewed %</th>
                <th>Official Pass Rate</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTaapUiTestRuns.length === 0 ? (
                <tr>
                  <td colSpan='7' className='empty-state-cell'>
                    No previous UI 2.0 test batches found.
                  </td>
                </tr>
              ) : (
                paginatedTaapUiTestRuns.map((testRun) => (
                  <tr
                    key={testRun.id}
                    className='test-run-row'
                    onClick={(e) => handleRowClick(e, testRun, 'taapUi')}
                    onMouseEnter={() => setHoveredPreviousRunType('taapUi')}
                    onMouseLeave={() => setHoveredPreviousRunType(null)}
                  >
                    <td>{runTimeDisplay(testRun).date}</td>
                    <td>
                      <span className='start-time-value-with-tooltip'>
                        {runTimeDisplay(testRun).time}{' '}
                        {runTimeDisplay(testRun).zoneLabel}
                        <StartTimeInfoTooltip
                          utcTimestamp={testRun.startTimestamp}
                          className='start-time-inline-tooltip'
                        />
                      </span>
                    </td>
                    <td>{testRun.environment}</td>
                    <td>{testRun.track}</td>
                    <td>{testRun.branch}</td>
                    <td>{testRun.reviewedPercentage}%</td>
                    <td>
                      {testRun.officialPassRate !== null &&
                      testRun.officialPassRate !== undefined ? (
                        <span
                          className='pass-rate-badge'
                          style={{
                            backgroundColor: getPassRateColor(
                              testRun.officialPassRate,
                            ),
                            borderColor: getPassRateBorderColor(
                              testRun.officialPassRate,
                            ),
                          }}
                        >
                          {testRun.officialPassRate.toFixed(2)}%
                        </span>
                      ) : (
                        <span className='summary-value'>N/A</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {taapUiTotalPages > 1 && (
            <div className='pagination-controls'>
              <button
                onClick={() => setTaapUiPage((prev) => Math.max(prev - 1, 1))}
                disabled={taapUiPage === 1}
              >
                Previous
              </button>
              <span style={{ margin: '0 1rem' }}>
                Page {taapUiPage} of {taapUiTotalPages}
              </span>
              <button
                onClick={() =>
                  setTaapUiPage((prev) => Math.min(prev + 1, taapUiTotalPages))
                }
                disabled={taapUiPage === taapUiTotalPages}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
      <div className='previous-test-runs-section'>
        <div className='previous-test-runs-header-row'>
          <div className='previous-test-runs-header'>
            Previous UI Test Runs:
          </div>
          {hoveredPreviousRunType === 'ui' && (
            <span className='previous-run-tooltip' role='tooltip'>
              {RUN_TYPE_TOOLTIPS.ui}
            </span>
          )}
        </div>
        <div className='test-runs-table-container'>
          <table className='test-runs-table'>
            <thead>
              <tr>
                <th>Date</th>
                <th>Start Time</th>
                <th>Environment</th>
                <th>Type of Run</th>
                <th>Reviewed %</th>
                <th>Official Pass Rate</th>
              </tr>
            </thead>
            <tbody>
              {paginatedUITestRuns.length === 0 ? (
                <tr>
                  <td colSpan='7' className='empty-state-cell'>
                    No previous UI test runs found.
                  </td>
                </tr>
              ) : (
                paginatedUITestRuns.map((testRun) => (
                  <tr
                    key={testRun.id}
                    className='test-run-row'
                    onClick={(e) => handleRowClick(e, testRun, 'ui')}
                    onMouseEnter={() => setHoveredPreviousRunType('ui')}
                    onMouseLeave={() => setHoveredPreviousRunType(null)}
                  >
                    <td>{runTimeDisplay(testRun).date}</td>
                    <td>
                      <span className='start-time-value-with-tooltip'>
                        {runTimeDisplay(testRun).time}{' '}
                        {runTimeDisplay(testRun).zoneLabel}
                        <StartTimeInfoTooltip
                          utcTimestamp={testRun.startTimestamp}
                          className='start-time-inline-tooltip'
                        />
                      </span>
                    </td>
                    <td>{testRun.environment}</td>
                    <td>{testRun.track}</td>
                    <td>{testRun.reviewedPercentage}%</td>
                    <td>
                      {testRun.officialPassRate !== null &&
                      testRun.officialPassRate !== undefined ? (
                        <span
                          className='pass-rate-badge'
                          style={{
                            backgroundColor: getPassRateColor(
                              testRun.officialPassRate,
                            ),
                            borderColor: getPassRateBorderColor(
                              testRun.officialPassRate,
                            ),
                          }}
                        >
                          {testRun.officialPassRate.toFixed(2)}%
                        </span>
                      ) : (
                        <span className='summary-value'>N/A</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {uiTotalPages > 1 && (
            <div className='pagination-controls'>
              <button
                onClick={() => setUIPage((prev) => Math.max(prev - 1, 1))}
                disabled={uiPage === 1}
              >
                Previous
              </button>
              <span style={{ margin: '0 1rem' }}>
                Page {uiPage} of {uiTotalPages}
              </span>
              <button
                onClick={() =>
                  setUIPage((prev) => Math.min(prev + 1, uiTotalPages))
                }
                disabled={uiPage === uiTotalPages}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
      <div className='previous-test-runs-section'>
        <div className='previous-test-runs-header-row'>
          <div className='previous-test-runs-header'>
            Previous API Test Runs:
          </div>
          {hoveredPreviousRunType === 'api' && (
            <span className='previous-run-tooltip' role='tooltip'>
              {RUN_TYPE_TOOLTIPS.api}
            </span>
          )}
        </div>
        <div className='test-runs-table-container'>
          <table className='test-runs-table'>
            <thead>
              <tr>
                <th>Date</th>
                <th>Start Time</th>
                <th>Environment</th>
                <th>Type of Run</th>
                <th>Reviewed %</th>
                <th>Official Pass Rate</th>
              </tr>
            </thead>
            <tbody>
              {paginatedAPITestRuns.length === 0 ? (
                <tr>
                  <td colSpan='7' className='empty-state-cell'>
                    No previous API test runs found.
                  </td>
                </tr>
              ) : (
                paginatedAPITestRuns.map((testRun) => (
                  <tr
                    key={testRun.id}
                    className='test-run-row'
                    onClick={(e) => handleRowClick(e, testRun, 'api')}
                    onMouseEnter={() => setHoveredPreviousRunType('api')}
                    onMouseLeave={() => setHoveredPreviousRunType(null)}
                  >
                    <td>{runTimeDisplay(testRun).date}</td>
                    <td>
                      <span className='start-time-value-with-tooltip'>
                        {runTimeDisplay(testRun).time}{' '}
                        {runTimeDisplay(testRun).zoneLabel}
                        <StartTimeInfoTooltip
                          utcTimestamp={testRun.startTimestamp}
                          className='start-time-inline-tooltip'
                        />
                      </span>
                    </td>
                    <td>{testRun.environment}</td>
                    <td>{testRun.track}</td>
                    <td>{testRun.reviewedPercentage}%</td>
                    <td>
                      <span
                        className='pass-rate-badge'
                        style={{
                          backgroundColor: getPassRateColor(testRun.passRate),
                          borderColor: getPassRateBorderColor(testRun.passRate),
                        }}
                      >
                        {testRun.passRate.toFixed(2)}%
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {apiTotalPages > 1 && (
            <div className='pagination-controls'>
              <button
                onClick={() => setAPIPage((prev) => Math.max(prev - 1, 1))}
                disabled={apiPage === 1}
              >
                Previous
              </button>
              <span style={{ margin: '0 1rem' }}>
                Page {apiPage} of {apiTotalPages}
              </span>
              <button
                onClick={() =>
                  setAPIPage((prev) => Math.min(prev + 1, apiTotalPages))
                }
                disabled={apiPage === apiTotalPages}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
      <div className='previous-test-runs-section'>
        <div className='previous-test-runs-header-row'>
          <div className='previous-test-runs-header'>
            Previous ELI+ Test Batches:
          </div>
          {hoveredPreviousRunType === 'eliPlus' && (
            <span className='previous-run-tooltip' role='tooltip'>
              {RUN_TYPE_TOOLTIPS.eliPlus}
            </span>
          )}
        </div>
        <div className='test-runs-table-container'>
          <table className='test-runs-table'>
            <thead>
              <tr>
                <th>Date</th>
                <th>Start Time</th>
                <th>Environment</th>
                <th>Type of Run</th>
                <th>Branch</th>
                <th>Reviewed %</th>
                <th>Official Pass Rate</th>
              </tr>
            </thead>
            <tbody>
              {paginatedEliPlusTestRuns.length === 0 ? (
                <tr>
                  <td colSpan='7' className='empty-state-cell'>
                    No previous ELI+ test batches found.
                  </td>
                </tr>
              ) : (
                paginatedEliPlusTestRuns.map((testRun) => (
                  <tr
                    key={testRun.id}
                    className='test-run-row'
                    onClick={(e) => handleRowClick(e, testRun, 'eliPlus')}
                    onMouseEnter={() => setHoveredPreviousRunType('eliPlus')}
                    onMouseLeave={() => setHoveredPreviousRunType(null)}
                  >
                    <td>{runTimeDisplay(testRun).date}</td>
                    <td>
                      <span className='start-time-value-with-tooltip'>
                        {runTimeDisplay(testRun).time}{' '}
                        {runTimeDisplay(testRun).zoneLabel}
                        <StartTimeInfoTooltip
                          utcTimestamp={testRun.startTimestamp}
                          className='start-time-inline-tooltip'
                        />
                      </span>
                    </td>
                    <td>{testRun.environment}</td>
                    <td>{testRun.track}</td>
                    <td>{testRun.branch}</td>
                    <td>{testRun.reviewedPercentage}%</td>
                    <td>
                      {testRun.officialPassRate !== null &&
                      testRun.officialPassRate !== undefined ? (
                        <span
                          className='pass-rate-badge'
                          style={{
                            backgroundColor: getPassRateColor(
                              testRun.officialPassRate,
                            ),
                            borderColor: getPassRateBorderColor(
                              testRun.officialPassRate,
                            ),
                          }}
                        >
                          {testRun.officialPassRate.toFixed(2)}%
                        </span>
                      ) : (
                        <span className='summary-value'>N/A</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {eliPlusTotalPages > 1 && (
            <div className='pagination-controls'>
              <button
                onClick={() => setEliPlusPage((prev) => Math.max(prev - 1, 1))}
                disabled={eliPlusPage === 1}
              >
                Previous
              </button>
              <span style={{ margin: '0 1rem' }}>
                Page {eliPlusPage} of {eliPlusTotalPages}
              </span>
              <button
                onClick={() =>
                  setEliPlusPage((prev) =>
                    Math.min(prev + 1, eliPlusTotalPages),
                  )
                }
                disabled={eliPlusPage === eliPlusTotalPages}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TestRunsTable;
