import React, { useEffect, useMemo, useState } from 'react';
import '../../../styles/ui/failed-tests-filter.css';
import FilterDropdown from '../../../components/ui/FilterDropdown.jsx';
import { useFilters } from '../../../context/FiltersContext.jsx';
import config from '../../../endpoints.js';
import useDebounce from '../../../hooks/useDebounce.js';
import authenticatedFetch from '../../../utils/authenticatedFetch.js';
import { applyTaapBatchRowFilters } from '../../../utils/taapBatchRowFilters.js';

const STATUS_FILTER_OPTIONS = [
  'failed',
  'passed',
  'queued',
  'dispatched',
  'running',
  'rerunning',
];

const STATUS_OPTION_LABELS = {
  failed: 'Failed',
  passed: 'Passed',
  queued: 'Queued',
  dispatched: 'Dispatched',
  running: 'Running',
  rerunning: 'Rerunning',
};

const normalizeStatusFilter = (raw) => {
  if (Array.isArray(raw)) {
    return [...new Set(raw.filter((x) => STATUS_FILTER_OPTIONS.includes(x)))];
  }
  if (typeof raw === 'string' && raw === 'all') return [];
  if (typeof raw === 'string' && STATUS_FILTER_OPTIONS.includes(raw))
    return [raw];
  if (raw === undefined || raw === null) return ['failed'];
  return ['failed'];
};

/**
 * Filters - Filter component for TAAP Failed Tests page
 *
 * Filters: Suite, Product, Assigned To, Label, Root Cause, Reviewed
 *
 * Suite, Product, and Label options are fetched from the test_info table
 * (not dependent on failures). Assigned To and Root Cause are derived from
 * the actual test data.
 */
export const Filters = ({
  allTestData,
  onDataFiltered,
  onFilteringStateChange,
}) => {
  const { taapFilters: savedFilters, updateTaapFilters } = useFilters();

  const [filters, setFilters] = useState(() => {
    const merged = {
      suite: [],
      product: [],
      assignedTo: [],
      manager: [],
      label: [],
      rootCause: [],
      reviewed: [],
      ...savedFilters,
    };
    merged.status = normalizeStatusFilter(merged.status);
    return merged;
  });
  const debouncedFilters = useDebounce(filters, 300);
  const [filteredCount, setFilteredCount] = useState(allTestData.length);
  const [autoSelectedProducts, setAutoSelectedProducts] = useState(false);
  const [previousManager, setPreviousManager] = useState(
    savedFilters.manager || [],
  );
  const [isInitialMount, setIsInitialMount] = useState(true);

  // API-fetched filter options (not dependent on failures)
  const [apiSuites, setApiSuites] = useState([]);
  const [apiProducts, setApiProducts] = useState([]);
  const [apiLabels, setApiLabels] = useState([]);
  const [managerToProductsMapping, setManagerToProductsMapping] = useState({});

  const managerToProductsMap = useMemo(() => {
    const mapping = new Map();
    if (
      managerToProductsMapping &&
      typeof managerToProductsMapping === 'object'
    ) {
      Object.entries(managerToProductsMapping).forEach(
        ([manager, productsArray]) => {
          mapping.set(manager, new Set(productsArray));
        },
      );
    }
    return mapping;
  }, [managerToProductsMapping]);

  // Fetch filter options from API on mount
  useEffect(() => {
    const fetchFilterOptions = async () => {
      try {
        const [suitesRes, productsRes, labelsRes, managerMapRes] =
          await Promise.all([
            authenticatedFetch(config.endpoints.taapUiDistinctSuites),
            authenticatedFetch(config.endpoints.taapUiDistinctProducts),
            authenticatedFetch(config.endpoints.taapUiDistinctLabels),
            authenticatedFetch(config.endpoints.taapUiManagerToProductsMapping),
          ]);

        if (suitesRes.ok) {
          const data = await suitesRes.json();
          setApiSuites(data);
        }
        if (productsRes.ok) {
          const data = await productsRes.json();
          setApiProducts(data);
        }
        if (labelsRes.ok) {
          const data = await labelsRes.json();
          setApiLabels(data);
        }
        if (managerMapRes.ok) {
          const data = await managerMapRes.json();
          setManagerToProductsMapping(data || {});
        }
      } catch (error) {
        console.error('Failed to fetch TAAP filter options:', error);
      }
    };

    fetchFilterOptions();
  }, []);

  // Set loading state when filters change
  useEffect(() => {
    onFilteringStateChange(true);
  }, [filters, onFilteringStateChange]);

  // Apply filters and clear loading state when debounced filters change
  useEffect(() => {
    const data = applyTaapBatchRowFilters(
      allTestData,
      debouncedFilters,
      managerToProductsMap,
    );

    setFilteredCount(data.length);
    onDataFiltered(data);
    onFilteringStateChange(false);
    updateTaapFilters(debouncedFilters);
  }, [
    debouncedFilters,
    allTestData,
    managerToProductsMap,
    onDataFiltered,
    onFilteringStateChange,
    updateTaapFilters,
  ]);

  // Build filter options - Suite, Product, Manager, Label from API; AssignedTo, RootCause from test data

  const filterOptions = useMemo(() => {
    let availableProducts = apiProducts;

    if (filters.manager && filters.manager.length > 0) {
      const relatedProducts = new Set();
      filters.manager.forEach((manager) => {
        const productsForManager = managerToProductsMap.get(manager);
        if (productsForManager) {
          productsForManager.forEach((product) => relatedProducts.add(product));
        }
      });
      availableProducts = apiProducts.filter((product) =>
        relatedProducts.has(product),
      );
    }

    const options = {
      // These come from API (all available options, not just those with failures)
      suite: apiSuites,
      product: availableProducts,
      label: apiLabels,
      manager: Array.from(managerToProductsMap.keys()).sort(),
      // These are derived from actual test data (failure-specific)
      assignedTo: [],
      rootCause: [],
    };

    allTestData.forEach((test) => {
      // Assigned To - handle null/empty as 'UNASSIGNED'
      const assignedValue =
        test.assigned == null || test.assigned === ''
          ? 'UNASSIGNED'
          : test.assigned;
      if (!options.assignedTo.includes(assignedValue)) {
        options.assignedTo.push(assignedValue);
      }

      // Root Cause - handle null/empty as 'UNASSIGNED'
      const rootCauseValue =
        test.rootCause == null || test.rootCause === ''
          ? 'UNASSIGNED'
          : test.rootCause;
      if (!options.rootCause.includes(rootCauseValue)) {
        options.rootCause.push(rootCauseValue);
      }
    });

    // Sort rootCause alphabetically
    options.rootCause.sort();

    // Sort assignedTo with UNASSIGNED first
    options.assignedTo.sort();
    const unassignedIndex = options.assignedTo.indexOf('UNASSIGNED');
    if (unassignedIndex > 0) {
      options.assignedTo.splice(unassignedIndex, 1);
      options.assignedTo.unshift('UNASSIGNED');
    }

    return options;
  }, [
    allTestData,
    apiSuites,
    apiProducts,
    apiLabels,
    filters.manager,
    managerToProductsMap,
  ]);

  useEffect(() => {
    setIsInitialMount(false);
  }, []);

  useEffect(() => {
    if (isInitialMount) {
      return;
    }

    const managerChanged =
      JSON.stringify([...(filters.manager || [])].sort()) !==
      JSON.stringify([...(previousManager || [])].sort());

    if (managerChanged) {
      setPreviousManager(filters.manager || []);

      if (filters.manager && filters.manager.length > 0) {
        const relatedProducts = new Set();
        filters.manager.forEach((manager) => {
          const productsForManager = managerToProductsMap.get(manager);
          if (productsForManager) {
            productsForManager.forEach((product) =>
              relatedProducts.add(product),
            );
          }
        });

        const availableProductsSet = new Set(filterOptions.product);
        const productsArray = Array.from(relatedProducts)
          .filter((product) => availableProductsSet.has(product))
          .sort();
        setFilters((prev) => ({ ...prev, product: productsArray }));
        setAutoSelectedProducts(true);
      } else if (autoSelectedProducts) {
        setFilters((prev) => ({ ...prev, product: [] }));
        setAutoSelectedProducts(false);
      }
    }
  }, [
    filters.manager,
    managerToProductsMap,
    previousManager,
    autoSelectedProducts,
    isInitialMount,
    filterOptions.product,
  ]);

  const hasActiveFilters = useMemo(() => {
    const st = debouncedFilters.status;
    const statusActive =
      !Array.isArray(st) ||
      st.length === 0 ||
      st.length !== 1 ||
      st[0] !== 'failed';
    const filterValues = [
      debouncedFilters.suite,
      debouncedFilters.product,
      debouncedFilters.assignedTo,
      debouncedFilters.manager,
      debouncedFilters.label,
      debouncedFilters.rootCause,
      debouncedFilters.reviewed,
    ];
    return (
      statusActive ||
      filterValues.some((values) => Array.isArray(values) && values.length > 0)
    );
  }, [
    debouncedFilters.status,
    debouncedFilters.suite,
    debouncedFilters.product,
    debouncedFilters.assignedTo,
    debouncedFilters.manager,
    debouncedFilters.label,
    debouncedFilters.rootCause,
    debouncedFilters.reviewed,
  ]);

  const handleClearFilters = () => {
    const clearedFilters = {
      status: ['failed'],
      suite: [],
      product: [],
      assignedTo: [],
      manager: [],
      label: [],
      rootCause: [],
      reviewed: [],
    };
    setFilters(clearedFilters);
    updateTaapFilters(clearedFilters);
    setAutoSelectedProducts(false);
    setPreviousManager([]);
  };

  return (
    <div className='filters-panel'>
      <div className='filters-container'>
        <FilterDropdown
          label='Suite'
          id='suite'
          options={filterOptions.suite}
          selectedValues={filters.suite}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, suite: values }))
          }
        />

        <FilterDropdown
          label='Product'
          id='product'
          options={filterOptions.product}
          selectedValues={filters.product}
          onChange={(values) => {
            setFilters((prev) => ({ ...prev, product: values }));
            setAutoSelectedProducts(false);
          }}
        />

        <FilterDropdown
          label='Manager'
          id='manager'
          options={filterOptions.manager}
          selectedValues={filters.manager || []}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, manager: values }))
          }
        />

        <FilterDropdown
          label='Label'
          id='label'
          options={filterOptions.label}
          selectedValues={filters.label}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, label: values }))
          }
        />

        <FilterDropdown
          label='Root Cause'
          id='rootCause'
          options={filterOptions.rootCause}
          selectedValues={filters.rootCause}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, rootCause: values }))
          }
        />

        <FilterDropdown
          label='Assigned To'
          id='assignedTo'
          options={filterOptions.assignedTo}
          selectedValues={filters.assignedTo}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, assignedTo: values }))
          }
        />

        <FilterDropdown
          label='Reviewed'
          id='reviewed'
          options={['true', 'false']}
          selectedValues={filters.reviewed}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, reviewed: values }))
          }
        />

        <FilterDropdown
          label='Status'
          id='status'
          options={STATUS_FILTER_OPTIONS}
          selectedValues={filters.status ?? []}
          getOptionLabel={(v) => STATUS_OPTION_LABELS[v] ?? v}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, status: values }))
          }
        />

        <div className='filter-actions'>
          <button onClick={handleClearFilters} className='clear-filters-btn'>
            Clear Filters
          </button>
          {hasActiveFilters && (
            <div className='filtered-count'>
              <span className='count-text'>
                {filteredCount} {filteredCount === 1 ? 'record' : 'records'}{' '}
                from {allTestData.length}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
