import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/ui/failed-tests-filter.css';
import FilterDropdown from '../../components/ui/FilterDropdown.jsx';
import { useFilters } from '../../context/FiltersContext.jsx';
import useDebounce from '../../hooks/useDebounce.js';
import useFilterOptions from '../../hooks/useFilterOptions.js';

const FailedTestsFilters = ({
  allTestData,
  onDataFiltered,
  onFilteringStateChange,
  onToggleCollapse = () => {},
  isCollapsed = false,
  disableToggle = false,
}) => {
  const { savedFilters, updateFilters } = useFilters();
  const initialFilters = {
    testSuite: [],
    testProduct: [],
    assignedTo: [],
    manager: [],
    testLevel: [],
    rootCause: [],
    reviewed: [],
  };
  const [filters, setFilters] = useState({
    ...initialFilters,
    ...savedFilters,
  });
  const debouncedFilters = useDebounce(filters, 300);
  const [filteredCount, setFilteredCount] = useState(allTestData.length);
  const [autoSelectedProducts, setAutoSelectedProducts] = useState(false); // Track if products were auto-selected
  const [previousManager, setPreviousManager] = useState(
    savedFilters.manager || [],
  ); // Track previous manager selection, initialize from saved filters
  const [isInitialMount, setIsInitialMount] = useState(true); // Track initial mount to skip auto-selection on restore

  // Refs for all filter dropdowns
  const testSuiteRef = useRef(null);
  const testProductRef = useRef(null);
  const assignedToRef = useRef(null);
  const managerRef = useRef(null);
  const testLevelRef = useRef(null);
  const rootCauseRef = useRef(null);
  const reviewedRef = useRef(null);

  // Fetch suite and product options from cached hook (fetched once globally)
  const { suites, products, suiteToProductsMapping, managerToProductsMapping } =
    useFilterOptions();

  // Set loading state when filters change
  useEffect(() => {
    onFilteringStateChange(true);
  }, [filters, onFilteringStateChange]);

  // Apply filters and clear loading state when debounced filters change
  useEffect(() => {
    let data = [...allTestData];

    if (debouncedFilters.testSuite.length > 0) {
      data = data.filter((item) =>
        debouncedFilters.testSuite.includes(item.testSuite),
      );
    }
    if (debouncedFilters.testProduct.length > 0) {
      data = data.filter((item) =>
        debouncedFilters.testProduct.includes(item.testProduct),
      );
    }
    if (debouncedFilters.assignedTo.length > 0) {
      data = data.filter((item) => {
        const assignedValue =
          item.assigned == null || item.assigned === ''
            ? 'UNASSIGNED'
            : item.assigned;
        return debouncedFilters.assignedTo.includes(assignedValue);
      });
    }
    if (debouncedFilters.manager && debouncedFilters.manager.length > 0) {
      data = data.filter((item) => {
        const managerValue =
          item.manager == null || item.manager === ''
            ? 'UNASSIGNED'
            : item.manager;
        return debouncedFilters.manager.includes(managerValue);
      });
    }
    if (debouncedFilters.testLevel.length > 0) {
      data = data.filter((item) =>
        debouncedFilters.testLevel.includes(item.testLevel),
      );
    }
    if (debouncedFilters.rootCause.length > 0) {
      data = data.filter((item) =>
        debouncedFilters.rootCause.includes(item.rootCause),
      );
    }
    if (debouncedFilters.reviewed.length > 0) {
      data = data.filter((item) =>
        debouncedFilters.reviewed.includes(item.reviewed.toString()),
      );
    }

    setFilteredCount(data.length); // Update filtered count
    onDataFiltered(data);
    onFilteringStateChange(false);
    updateFilters(debouncedFilters);
  }, [
    debouncedFilters,
    allTestData,
    onDataFiltered,
    onFilteringStateChange,
    updateFilters,
  ]);

  // Build manager-to-products mapping from database data
  // This ensures products are mapped based on the ui_test_info table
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

  // Convert suite-to-products mapping from object to Map for consistency
  const suiteToProductsMap = useMemo(() => {
    const mapping = new Map();
    if (suiteToProductsMapping && typeof suiteToProductsMapping === 'object') {
      Object.entries(suiteToProductsMapping).forEach(
        ([suite, productsArray]) => {
          mapping.set(suite, new Set(productsArray));
        },
      );
    }
    return mapping;
  }, [suiteToProductsMapping]);

  const filterOptions = useMemo(() => {
    const availableSuites = suites; // Always show all suites
    let availableProducts = products;

    // Filter products based on selected manager (show only manager's products)
    if (filters.manager && filters.manager.length > 0) {
      const relatedProducts = new Set();
      filters.manager.forEach((manager) => {
        const productsForManager = managerToProductsMap.get(manager);
        if (productsForManager) {
          productsForManager.forEach((product) => relatedProducts.add(product));
        }
      });
      availableProducts = products.filter((product) =>
        relatedProducts.has(product),
      );
    }

    // Further filter products based on selected suites (if both manager and suite are selected)
    if (filters.testSuite && filters.testSuite.length > 0) {
      const relatedProducts = new Set();
      filters.testSuite.forEach((suite) => {
        const productsForSuite = suiteToProductsMap.get(suite);
        if (productsForSuite) {
          productsForSuite.forEach((product) => relatedProducts.add(product));
        }
      });
      // Intersect with currently available products (from manager filter if applied)
      availableProducts = availableProducts.filter((product) =>
        relatedProducts.has(product),
      );
    }

    // Get all managers from ui_test_info (via managerToProductsMap keys)
    const allManagers = Array.from(managerToProductsMap.keys()).sort();

    const options = {
      testSuite: availableSuites,
      testProduct: availableProducts,
      assignedTo: [],
      manager: allManagers,
      testLevel: [],
      rootCause: [],
    };

    allTestData.forEach((test) => {
      // Handle null or empty string as 'UNASSIGNED'
      const assignedValue =
        test.assigned == null || test.assigned === ''
          ? 'UNASSIGNED'
          : test.assigned;

      if (!options.assignedTo.includes(assignedValue)) {
        options.assignedTo.push(assignedValue);
      }

      if (test.testLevel && !options.testLevel.includes(test.testLevel)) {
        options.testLevel.push(test.testLevel);
      }
      if (test.rootCause && !options.rootCause.includes(test.rootCause)) {
        options.rootCause.push(test.rootCause);
      }
    });

    // Sort options alphabetically
    // First handle assignedTo
    if (options.assignedTo) {
      options.assignedTo.sort();
      const unassignedIndex = options.assignedTo.indexOf('UNASSIGNED');
      if (unassignedIndex > 0) {
        options.assignedTo.splice(unassignedIndex, 1);
        options.assignedTo.unshift('UNASSIGNED');
      }
    }

    // Sort testLevel and rootCause (suite and product data is already sorted from backend)
    if (options.testLevel) options.testLevel.sort();
    if (options.rootCause) options.rootCause.sort();

    return options;
  }, [
    allTestData,
    suites,
    products,
    filters.testSuite,
    filters.manager,
    suiteToProductsMap,
    managerToProductsMap,
  ]);

  // Auto-clean selected products when they become unavailable due to suite filter changes
  // When products are auto-selected by manager AND suite is selected, intersect them
  useEffect(() => {
    // Only clean products when suites are selected and products exist
    if (
      filters.testSuite &&
      filters.testSuite.length > 0 &&
      filters.testProduct &&
      filters.testProduct.length > 0
    ) {
      const availableProducts = new Set(filterOptions.testProduct);
      const validProducts = filters.testProduct.filter((product) =>
        availableProducts.has(product),
      );

      if (validProducts.length !== filters.testProduct.length) {
        console.log(
          `[Filters] Auto-cleaning products based on suite. Before: ${filters.testProduct.length}, After: ${validProducts.length}`,
        );
        setFilters((prev) => ({ ...prev, testProduct: validProducts }));
        // Keep autoSelectedProducts flag if it was set (still auto-selected, just filtered by suite)
      }
    }
  }, [filterOptions.testProduct, filters.testProduct, filters.testSuite]);

  // Mark initial mount as complete after first render
  useEffect(() => {
    setIsInitialMount(false);
  }, []);

  // Auto-select products when manager filter changes
  useEffect(() => {
    // Skip auto-selection on initial mount to preserve saved filter state
    if (isInitialMount) {
      return;
    }

    // Check if manager selection has actually changed
    const managerChanged =
      JSON.stringify([...(filters.manager || [])].sort()) !==
      JSON.stringify([...(previousManager || [])].sort());

    if (managerChanged) {
      setPreviousManager(filters.manager || []);

      if (filters.manager && filters.manager.length > 0) {
        // Manager was selected - auto-select all related products
        const relatedProducts = new Set();

        // Collect all products for selected managers
        filters.manager.forEach((manager) => {
          const productsForManager = managerToProductsMap.get(manager);
          if (productsForManager) {
            productsForManager.forEach((product) =>
              relatedProducts.add(product),
            );
          }
        });

        // If suite is selected, intersect with suite's products
        let productsArray = Array.from(relatedProducts).sort();
        if (filters.testSuite && filters.testSuite.length > 0) {
          const availableProducts = new Set(filterOptions.testProduct);
          productsArray = productsArray.filter((product) =>
            availableProducts.has(product),
          );
          console.log(
            `[Filters] Manager + Suite intersection: ${productsArray.length} product(s)`,
          );
        }

        console.log(
          `[Filters] Auto-selecting products for selected manager(s)`,
        );
        setFilters((prev) => ({ ...prev, testProduct: productsArray }));
        setAutoSelectedProducts(true); // Mark as auto-selected
      } else {
        // Manager was deselected - clear products if they were auto-selected
        if (autoSelectedProducts) {
          console.log(
            '[Filters] No managers selected, clearing auto-selected products',
          );
          setFilters((prev) => ({ ...prev, testProduct: [] }));
          setAutoSelectedProducts(false);
        }
      }
    }
  }, [
    filters.manager,
    managerToProductsMap,
    previousManager,
    filters.testSuite,
    filterOptions.testProduct,
    autoSelectedProducts,
    isInitialMount,
  ]);

  const handleClearFilters = () => {
    const clearedFilters = {
      testSuite: [],
      testProduct: [],
      assignedTo: [],
      manager: [],
      testLevel: [],
      rootCause: [],
      reviewed: [],
    };
    setFilters(clearedFilters);
    updateFilters(clearedFilters);
    setAutoSelectedProducts(false); // Reset auto-selection flag
    setPreviousManager([]); // Reset previous manager tracking
  };

  return (
    <div className='filters-panel'>
      <div className='filters-container'>
        <FilterDropdown
          ref={testSuiteRef}
          label='Suite'
          id='testSuite'
          options={filterOptions.testSuite}
          selectedValues={filters.testSuite}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, testSuite: values }))
          }
        />

        <FilterDropdown
          ref={testProductRef}
          label='Product'
          id='testProduct'
          options={filterOptions.testProduct}
          selectedValues={filters.testProduct}
          onChange={(values) => {
            setFilters((prev) => ({ ...prev, testProduct: values }));
            // User manually changed products, mark as no longer auto-selected
            setAutoSelectedProducts(false);
          }}
        />

        <FilterDropdown
          ref={managerRef}
          label='Manager'
          id='manager'
          options={filterOptions.manager}
          selectedValues={filters.manager || []}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, manager: values }))
          }
        />

        <FilterDropdown
          ref={testLevelRef}
          label='Test Level'
          id='testLevel'
          options={filterOptions.testLevel}
          selectedValues={filters.testLevel}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, testLevel: values }))
          }
        />

        <FilterDropdown
          ref={rootCauseRef}
          label='Root Cause'
          id='rootCause'
          options={filterOptions.rootCause}
          selectedValues={filters.rootCause}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, rootCause: values }))
          }
        />

        <FilterDropdown
          ref={assignedToRef}
          label='Assigned To'
          id='assignedTo'
          options={filterOptions.assignedTo}
          selectedValues={filters.assignedTo}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, assignedTo: values }))
          }
        />

        <FilterDropdown
          ref={reviewedRef}
          label='Reviewed'
          id='reviewed'
          options={['true', 'false']}
          selectedValues={filters.reviewed}
          onChange={(values) =>
            setFilters((prev) => ({ ...prev, reviewed: values }))
          }
        />

        <div className='filter-actions'>
          <button onClick={handleClearFilters} className='clear-filters-btn'>
            Clear Filters
          </button>
          {filteredCount !== allTestData.length && (
            <div className='filtered-count'>
              <span className='count-text'>
                {filteredCount} {filteredCount === 1 ? 'record' : 'records'}{' '}
                from {allTestData.length}
              </span>
            </div>
          )}
        </div>
      </div>
      <div className='filters-collapse-footer'>
        <button
          type='button'
          className='filters-collapse-toggle filters-footer-toggle'
          onClick={onToggleCollapse}
          aria-expanded={!isCollapsed}
          disabled={disableToggle}
          title={
            disableToggle
              ? 'Bulk edit is active. Close bulk edit to collapse filters.'
              : isCollapsed
                ? 'Expand filters panel'
                : 'Collapse filters panel'
          }
        >
          <span className='filters-collapse-label'>
            {isCollapsed ? 'Expand Filters' : 'Collapse Filters'}
          </span>
          <span
            className={`filters-collapse-icon${!isCollapsed ? ' expanded' : ''}`}
            aria-hidden='true'
          >
            <svg
              width='16'
              height='16'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='2'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <path d='M6 9l6 6 6-6' />
            </svg>
          </span>
        </button>
      </div>
    </div>
  );
};

export default FailedTestsFilters;
