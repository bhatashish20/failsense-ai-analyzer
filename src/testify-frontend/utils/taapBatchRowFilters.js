/**
 * Apply TAAP batch test table filters to row data.
 * Used on hook initial load (before Filters mounts) and by Filters.jsx.
 *
 * @param {Array<object>} data
 * @param {object} f - status, suite, product, assignedTo, manager, label, rootCause, reviewed
 * @param {Map<string, Set<string>>} managerToProductsMap
 * @returns {Array<object>}
 */
export const applyTaapBatchRowFilters = (data, f, managerToProductsMap) => {
  let rows = [...data];

  const statusSelections = Array.isArray(f.status)
    ? f.status
    : f.status && f.status !== 'all'
      ? [f.status]
      : [];
  if (statusSelections.length > 0) {
    const pipelineStatuses = new Set(['queued', 'dispatched', 'running']);
    rows = rows.filter((item) =>
      statusSelections.some((statusFilter) => {
        if (statusFilter === 'rerunning') return item.isRerunning;
        if (pipelineStatuses.has(statusFilter)) {
          return item.latestStatus === statusFilter && !item.isRerunning;
        }
        return item.status === statusFilter;
      }),
    );
  }

  if (f.suite && f.suite.length > 0) {
    rows = rows.filter((item) => f.suite.includes(item.suite));
  }
  if (f.product && f.product.length > 0) {
    rows = rows.filter((item) => f.product.includes(item.product));
  }
  if (f.assignedTo && f.assignedTo.length > 0) {
    rows = rows.filter((item) => {
      const assignedValue =
        item.assigned == null || item.assigned === ''
          ? 'UNASSIGNED'
          : item.assigned;
      return f.assignedTo.includes(assignedValue);
    });
  }
  if (f.manager && f.manager.length > 0) {
    const relatedProducts = new Set();
    f.manager.forEach((manager) => {
      const productsForManager = managerToProductsMap.get(manager);
      if (productsForManager) {
        productsForManager.forEach((product) => relatedProducts.add(product));
      }
    });
    if (relatedProducts.size > 0) {
      rows = rows.filter((item) => relatedProducts.has(item.product));
    }
  }
  if (f.label && f.label.length > 0) {
    rows = rows.filter((item) => {
      const labels = item.labels || [];
      return f.label.some((label) => labels.includes(label));
    });
  }
  if (f.rootCause && f.rootCause.length > 0) {
    rows = rows.filter((item) => {
      const rootCauseValue =
        item.rootCause == null || item.rootCause === ''
          ? 'UNASSIGNED'
          : item.rootCause;
      return f.rootCause.includes(rootCauseValue);
    });
  }
  if (f.reviewed && f.reviewed.length > 0) {
    rows = rows.filter((item) => f.reviewed.includes(item.reviewed.toString()));
  }

  return rows;
};
