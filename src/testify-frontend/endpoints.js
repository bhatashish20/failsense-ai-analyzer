/** Empty string = same origin as the Vite dev server so /auth and /ui-test-results use the proxy (cookies work). */
function viteBackendBase() {
  const v = import.meta.env.VITE_BACKEND_HOST;
  if (v === undefined || v === null || String(v).trim() === '') {
    return '';
  }
  return String(v).replace(/\/$/, '');
}

const BACKEND_HOST = viteBackendBase();

const config = {
  endpoints: {
    // UI Test endpoints
    uiTestFailures: `${BACKEND_HOST}/ui-test-results/getUITestFailures`,
    uiTestRunProgress: `${BACKEND_HOST}/ui-test-results/getUITestRunProgress`,
    uiTestRunPassRate: `${BACKEND_HOST}/ui-test-results/getUITestRunPassRate`,
    uiTestById: `${BACKEND_HOST}/ui-test-results/getUITestById`,
    uiTestFailureHistory: `${BACKEND_HOST}/ui-test-results/getUITestFailureHistory`,
    updateUITestNotes: `${BACKEND_HOST}/ui-test-results/updateUITestNotes`,
    updateUITestRandDTask: `${BACKEND_HOST}/ui-test-results/updateUITestRandDTask`,
    updateUITestSdetTask: `${BACKEND_HOST}/ui-test-results/updateUITestSdetTask`,
    updateUITestAssignedTo: `${BACKEND_HOST}/ui-test-results/updateUITestAssignedTo`,
    updateUITestRootCause: `${BACKEND_HOST}/ui-test-results/updateUITestRootCause`,
    updateUITestMarkAsReviewed: `${BACKEND_HOST}/ui-test-results/updateUITestMarkAsReviewed`,
    bulkUpdateUITestResults: `${BACKEND_HOST}/ui-test-results/bulkUpdate`,
    uiTestsInRepo: `${BACKEND_HOST}/ui-test-results/getUITestsInRepo`,
    uiTestsRan: `${BACKEND_HOST}/ui-test-results/getUITestsRan`,
    uiTestsPassed: `${BACKEND_HOST}/ui-test-results/getUITestsPassed`,
    uiTestsFailed: `${BACKEND_HOST}/ui-test-results/getUITestsFailed`,
    uiTestRunDuration: `${BACKEND_HOST}/ui-test-results/getUITestRunDuration`,
    uiTestOfficialPassRate: `${BACKEND_HOST}/ui-test-results/getUITestOfficialPassRate`,
    uiDistinctTestSuites: `${BACKEND_HOST}/ui-test-results/getDistinctTestSuites`,
    uiDistinctTestProducts: `${BACKEND_HOST}/ui-test-results/getDistinctTestProducts`,
    uiSuiteToProductsMapping: `${BACKEND_HOST}/ui-test-results/getSuiteToProductsMapping`,
    uiManagerToProductsMapping: `${BACKEND_HOST}/ui-test-results/getManagerToProductsMapping`,

    // API Test endpoints
    apiTestFailures: `${BACKEND_HOST}/api-test-results/getFailedAPITestResults`,
    apiTestRunPassRate: `${BACKEND_HOST}/api-test-results/getAPITestRunPassRate`,
    apiTestById: `${BACKEND_HOST}/api-test-results/getAPITestById`,
    updateAPITestNotes: `${BACKEND_HOST}/api-test-results/updateAPITestNotes`,
    updateAPITestRandDTask: `${BACKEND_HOST}/api-test-results/updateAPITestRandDTask`,
    updateAPITestSdetTask: `${BACKEND_HOST}/api-test-results/updateAPITestSdetTask`,
    updateAPITestAssignedTo: `${BACKEND_HOST}/api-test-results/updateAPITestAssignedTo`,
    updateAPITestRootCause: `${BACKEND_HOST}/api-test-results/updateAPITestRootCause`,
    updateAPITestMarkAsReviewed: `${BACKEND_HOST}/api-test-results/updateAPITestMarkAsReviewed`,
    apiTestsInRepo: `${BACKEND_HOST}/api-test-results/getAPITestsInRepo`,
    apiTestsRan: `${BACKEND_HOST}/api-test-results/getAPITestsRan`,
    apiTestsPassed: `${BACKEND_HOST}/api-test-results/getAPITestsPassed`,
    apiTestsFailed: `${BACKEND_HOST}/api-test-results/getAPITestsFailed`,
    apiTestRunDuration: `${BACKEND_HOST}/api-test-results/getAPITestRunDuration`,
    bulkUpdateAPITestResults: `${BACKEND_HOST}/api-test-results/bulkUpdate`,
    apiDistinctTestSuites: `${BACKEND_HOST}/api-test-results/getDistinctAPITestSuites`,
    apiDistinctTestProducts: `${BACKEND_HOST}/api-test-results/getDistinctAPITestProducts`,
    apiSuiteToProductsMapping: `${BACKEND_HOST}/api-test-results/getAPISuiteToProductsMapping`,
    apiManagerToProductsMapping: `${BACKEND_HOST}/api-test-results/getAPIManagerToProductsMapping`,

    // User endpoints
    assignableUsers: `${BACKEND_HOST}/admin/users/assignable`,

    // Admin product–manager assignment (admin only). GET + POST share collection URL.
    adminProductAssignmentProducts: `${BACKEND_HOST}/admin/product-assignment/products`,
    adminProductAssignmentManagers: `${BACKEND_HOST}/admin/product-assignment/managers`,
    adminProductAssignmentUpdateProduct: (productUid) =>
      `${BACKEND_HOST}/admin/product-assignment/products/${productUid}`,
    adminProductAssignmentDeleteProduct: (productUid) =>
      `${BACKEND_HOST}/admin/product-assignment/products/${productUid}`,

    // Test Runs Page endpoints (needed by TestRunsPage)
    uiBatchRunsEndpoint: `${BACKEND_HOST}/ui-test-results/getUITestBatchRuns`,
    uiPassRateEndpoint: `${BACKEND_HOST}/ui-test-results/getUITestRunPassRate`,
    uiProgressEndpoint: `${BACKEND_HOST}/ui-test-results/getUITestRunProgress`,
    uiTestRunReviewedPercentageEndpoint: `${BACKEND_HOST}/ui-test-results/getUITestRunReviewedPercentage`,
    apiBatchRunsEndpoint: `${BACKEND_HOST}/api-test-results/getAPITestUniqueBatchRuns`,
    apiPassRateEndpoint: `${BACKEND_HOST}/api-test-results/getAPITestRunPassRate`,
    apiProgressEndpoint: `${BACKEND_HOST}/api-test-results/getAPITestRunProgress`,
    apiTestRunReviewedPercentageEndpoint: `${BACKEND_HOST}/api-test-results/getAPITestRunReviewedPercentage`,

    // TAAP UI Test endpoints
    taapUiBatchRunsEndpoint: `${BACKEND_HOST}/ui-tests/test-batches/batches`,
    taapUiTestResults: `${BACKEND_HOST}/ui-tests/test-results/results`,
    taapUiTestFailures: `${BACKEND_HOST}/ui-tests/test-results/failures`,
    taapUiTestBatch: `${BACKEND_HOST}/ui-tests/test-results/test-batch`,
    taapUiBulkUpdate: `${BACKEND_HOST}/ui-tests/test-results/bulk-update`,
    taapUiDistinctSuites: `${BACKEND_HOST}/ui-tests/test-info/distinct-suites`,
    taapUiDistinctProducts: `${BACKEND_HOST}/ui-tests/test-info/distinct-products`,
    taapUiDistinctLabels: `${BACKEND_HOST}/ui-tests/test-info/distinct-labels`,
    taapUiTestDetails: `${BACKEND_HOST}/ui-tests/test-results/test-details`,
    taapUiTestFailureHistory: `${BACKEND_HOST}/ui-tests/test-results/failure-history`,
    taapUiRerun: `${BACKEND_HOST}/ui-tests/test-results/rerun`,
    /** Failure Intelligence & Ownership Engine (FIOE) */
    taapUiFailureEnforcement: `${BACKEND_HOST}/ui-tests/test-results/enforce-failures`,
    /** FailSense AI (LLM triage + Slack/Jira when not dry_run) */
    failSenseTaap: `${BACKEND_HOST}/failsense/taap`,
    failSenseTaapBatchSlackWatch: `${BACKEND_HOST}/failsense/taap/batch-slack-watch`,
    failSenseTaapBatchSlackWatchStop: `${BACKEND_HOST}/failsense/taap/batch-slack-watch/stop`,
    failSenseLegacyUi: `${BACKEND_HOST}/failsense/legacy-ui`,
    failSenseApi: `${BACKEND_HOST}/failsense/api`,
    taapUiManagerToProductsMapping: `${BACKEND_HOST}/ui-tests/test-info/manager-products`,

    // ELI+ uses the same pages/endpoints as TAAP UI v2, filtered by type_of_run
    eliPlusBatchRunsEndpoint: `${BACKEND_HOST}/ui-tests/test-batches/batches`,

    // Scheduled Runs
    scheduledRuns: `${BACKEND_HOST}/scheduled-runs-temp`,
  },
};

export default config;
