/**
 * Maps legacy UI/API failing-tests `summaryInfo` (FailedTestsSummary shape)
 * into the shape expected by UI 2.0 {@link Summary}.
 */
export function mapLegacyFailingTestsSummaryToV2(summaryInfo) {
  if (!summaryInfo) return null;

  const testsFailed = Number(summaryInfo.testsFailed) || 0;
  const reviewedCount = Number(summaryInfo.reviewedCount) || 0;
  const reviewedPercentage =
    testsFailed > 0
      ? Math.min(Math.round((reviewedCount / testsFailed) * 10000) / 100, 100)
      : 0;

  const testsRan = Number(summaryInfo.testsRan) || 0;
  const testsInRepo = Number(summaryInfo.testsInRepo) || 0;
  const testsInBatch = testsRan > 0 ? testsRan : testsInRepo;

  const pass = Number(summaryInfo.passRate);
  const official =
    summaryInfo.officialPassRate != null
      ? Number(summaryInfo.officialPassRate)
      : null;
  const officialPassRate =
    official != null && !Number.isNaN(official)
      ? official
      : !Number.isNaN(pass)
        ? pass
        : 0;

  return {
    batchStartTime: summaryInfo.batchStartTime ?? null,
    environment: summaryInfo.environment ?? '—',
    typeOfRun: summaryInfo.track ?? summaryInfo.typeOfRun ?? '—',
    branch: summaryInfo.branch ?? '',
    testsInBatch,
    testsQueued: 0,
    testsDispatched: 0,
    testsRunning: 0,
    testsPassed: Number(summaryInfo.testsPassed) || 0,
    testsFailed,
    testsRerunning: 0,
    reviewedCount,
    reviewedPercentage,
    assignedCount: Number(summaryInfo.assignedCount) || 0,
    progressBar: Number(summaryInfo.progressBar) || 0,
    officialPassRate,
    testRunDuration: summaryInfo.testRunDuration ?? 'N/A',
    batchEndTime: summaryInfo.batchEndTime ?? null,
  };
}
