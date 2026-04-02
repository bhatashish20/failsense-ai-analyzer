// ===================== Imports =====================
import React from 'react';
import TestRunsTable from '../../components/shared/TestRunsTable';
import config from '../../endpoints';
import MainLayout from '../../layout/MainLayout';

// ===================== Component =====================
const TestRunsPage = () => {
  // ========== Render ==========
  return (
    <MainLayout>
      <TestRunsTable
        uiBatchRunsEndpoint={config.endpoints.uiBatchRunsEndpoint}
        uiPassRateEndpoint={config.endpoints.uiPassRateEndpoint}
        uiProgressEndpoint={config.endpoints.uiProgressEndpoint}
        uiReviewedEndpoint={
          config.endpoints.uiTestRunReviewedPercentageEndpoint
        }
        uiDurationEndpoint={config.endpoints.uiTestRunDuration}
        uiOfficialPassRateEndpoint={config.endpoints.uiTestOfficialPassRate}
        uiTestsFailedEndpoint={config.endpoints.uiTestsFailed}
        apiBatchRunsEndpoint={config.endpoints.apiBatchRunsEndpoint}
        apiPassRateEndpoint={config.endpoints.apiPassRateEndpoint}
        apiOfficialPassRateEndpoint={config.endpoints.apiTestOfficialPassRate}
        apiProgressEndpoint={config.endpoints.apiProgressEndpoint}
        apiReviewedEndpoint={
          config.endpoints.apiTestRunReviewedPercentageEndpoint
        }
        apiDurationEndpoint={config.endpoints.apiTestRunDuration}
        apiTestsFailedEndpoint={config.endpoints.apiTestsFailed}
        taapUiBatchRunsEndpoint={config.endpoints.taapUiBatchRunsEndpoint}
        eliPlusBatchRunsEndpoint={config.endpoints.eliPlusBatchRunsEndpoint}
      />
    </MainLayout>
  );
};

// ===================== Export =====================
export default TestRunsPage;
