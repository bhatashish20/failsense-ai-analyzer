import React, { createContext, useCallback, useContext, useState } from 'react';

const FiltersContext = createContext();

const TAAP_FILTERS_STORAGE_KEY = 'sdet-analytics.taap-batch-filters.v1';

const STATUS_FILTER_VALUES = [
  'failed',
  'passed',
  'queued',
  'dispatched',
  'running',
  'rerunning',
];

const DEFAULT_TAAP_FILTERS = {
  status: ['failed'],
  suite: [],
  product: [],
  assignedTo: [],
  manager: [],
  label: [],
  rootCause: [],
  reviewed: [],
};

const TAAP_ARRAY_KEYS = [
  'suite',
  'product',
  'assignedTo',
  'manager',
  'label',
  'rootCause',
  'reviewed',
];

const normalizeStatusSelections = (raw) => {
  if (Array.isArray(raw)) {
    return [
      ...new Set(
        raw.filter(
          (x) => typeof x === 'string' && STATUS_FILTER_VALUES.includes(x),
        ),
      ),
    ];
  }
  if (typeof raw === 'string') {
    if (raw === 'all' || raw === '') return [];
    if (STATUS_FILTER_VALUES.includes(raw)) return [raw];
  }
  return ['failed'];
};

const normalizeTaapFilters = (parsed) => {
  if (!parsed || typeof parsed !== 'object') {
    return { ...DEFAULT_TAAP_FILTERS };
  }
  const out = { ...DEFAULT_TAAP_FILTERS };
  out.status =
    'status' in parsed
      ? normalizeStatusSelections(parsed.status)
      : DEFAULT_TAAP_FILTERS.status;
  TAAP_ARRAY_KEYS.forEach((key) => {
    out[key] = Array.isArray(parsed[key]) ? [...parsed[key]] : [];
  });
  return out;
};

const readStoredTaapFilters = () => {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_TAAP_FILTERS };
  }
  try {
    const raw = window.localStorage.getItem(TAAP_FILTERS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_TAAP_FILTERS };
    }
    return normalizeTaapFilters(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_TAAP_FILTERS };
  }
};

const persistTaapFilters = (filters) => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      TAAP_FILTERS_STORAGE_KEY,
      JSON.stringify(filters),
    );
  } catch {
    // Quota, private mode, etc.
  }
};

export const FiltersProvider = ({ children }) => {
  // UI Test filters
  const [savedFilters, setSavedFilters] = useState({
    testSuite: [],
    testProduct: [],
    assignedTo: [],
    manager: [],
    testLevel: [],
    rootCause: [],
    reviewed: [],
  });

  const [taapFilters, setTaapFilters] = useState(() => readStoredTaapFilters());

  const updateFilters = (newFilters) => {
    setSavedFilters(newFilters);
  };

  const updateTaapFilters = useCallback((newFilters) => {
    const next = normalizeTaapFilters(newFilters);
    setTaapFilters(next);
    persistTaapFilters(next);
  }, []);

  return (
    <FiltersContext.Provider
      value={{
        savedFilters,
        updateFilters,
        taapFilters,
        updateTaapFilters,
      }}
    >
      {children}
    </FiltersContext.Provider>
  );
};

export const useFilters = () => {
  const context = useContext(FiltersContext);
  if (!context) {
    throw new Error('useFilters must be used within a FiltersProvider');
  }
  return context;
};
