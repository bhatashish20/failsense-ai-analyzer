import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/ui/failed-tests-filter.css';
import FilterDropdown from '../../components/ui/FilterDropdown.jsx';
import { useFilters } from '../../context/FiltersContext.jsx';
import useAPIFilterOptions from '../../hooks/useAPIFilterOptions.js';
import useDebounce from '../../hooks/useDebounce.js';

const APIFailedTestsFilters = ({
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
  const [autoSelectedProducts, setAutoSelectedProducts] = useState(false);
  const [previousManager, setPreviousManager] = useState(
    savedFilters.manager || [],
  );
  const [isInitialMount, setIsInitialMount] = useState(true);

  // Refs for all filter dropdowns
  const testSuiteRef = useRef(null);
  const testProductRef = useRef(null);
  const assignedToRef = useRef(null);
  const managerRef = useRef(null);
  const testLevelRef = useRef(null);
  const rootCauseRef = useRef(null);
  const reviewedRef = useRef(null);

  const { suites, products, suiteToProductsMapping, managerToProductsMapping } =
    useAPIFilterOptions();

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
      const managerProducts = new Set();
      debouncedFilters.manager.forEach((manager) => {
        const productsForManager = managerToProductsMap.get(manager);
        if (productsForManager) {
          productsForManager.forEach((product) => managerProducts.add(product));
        }
      });
      data = data.filter((item) => managerProducts.has(item.testProduct));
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

    setFilteredCount(data.length);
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
    const availableSuites = suites;
    let availableProducts = products;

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

    if (filters.testSuite && filters.testSuite.length > 0) {
      const relatedProducts = new Set();
      filters.testSuite.forEach((suite) => {
        const productsForSuite = suiteToProductsMap.get(suite);
        if (productsForSuite) {
          productsForSuite.forEach((product) => relatedProducts.add(product));
        }
      });
      availableProducts = availableProducts.filter((product) =>
        relatedProducts.has(product),
      );
    }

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

    if (options.assignedTo) {
      options.assignedTo.sort();
      const unassignedIndex = options.assignedTo.indexOf('UNASSIGNED');
      if (unassignedIndex > 0) {
        options.assignedTo.splice(unassignedIndex, 1);
        options.assignedTo.unshift('UNASSIGNED');
      }
    }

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
  useEffect(() => {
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
        setFilters((prev) => ({ ...prev, testProduct: validProducts }));
      }
    }
  }, [filterOptions.testProduct, filters.testProduct, filters.testSuite]);

  // Mark initial mount as complete after first render
  useEffect(() => {
    setIsInitialMount(false);
  }, []);

  // Auto-select products when manager filter changes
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

        let productsArray = Array.from(relatedProducts).sort();
        if (filters.testSuite && filters.testSuite.length > 0) {
          const availableProducts = new Set(filterOptions.testProduct);
          productsArray = productsArray.filter((product) =>
            availableProducts.has(product),
          );
        }

        setFilters((prev) => ({ ...prev, testProduct: productsArray }));
        setAutoSelectedProducts(true);
      } else {
        if (autoSelectedProducts) {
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
    setAutoSelectedProducts(false);
    setPreviousManager([]);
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

export default APIFailedTestsFilters;
