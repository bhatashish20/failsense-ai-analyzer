import { useEffect, useState } from 'react';
import config from '../endpoints.js';
import authenticatedFetch from '../utils/authenticatedFetch';

// Global cache to store filter options across component instances
let cachedSuites = null;
let cachedProducts = null;
let cachedSuiteToProductsMapping = null;
let cachedManagerToProductsMapping = null;
let fetchPromise = null; // To prevent duplicate fetches

/**
 * Custom hook to fetch and cache test suite and product filter options.
 * Data is fetched once on first mount and cached globally for the application lifetime.
 *
 * @returns {{
 *   suites: Array<string>,
 *   products: Array<string>,
 *   suiteToProductsMapping: Object,
 *   managerToProductsMapping: Object,
 *   loading: boolean,
 *   error: string|null
 * }}
 */
const useFilterOptions = () => {
  const [suites, setSuites] = useState(cachedSuites || []);
  const [products, setProducts] = useState(cachedProducts || []);
  const [suiteToProductsMapping, setSuiteToProductsMapping] = useState(
    cachedSuiteToProductsMapping || {},
  );
  const [managerToProductsMapping, setManagerToProductsMapping] = useState(
    cachedManagerToProductsMapping || {},
  );
  const [loading, setLoading] = useState(
    !cachedSuites ||
      !cachedProducts ||
      !cachedSuiteToProductsMapping ||
      !cachedManagerToProductsMapping,
  );
  const [error, setError] = useState(null);

  useEffect(() => {
    // If already cached, use cached data
    if (
      cachedSuites &&
      cachedProducts &&
      cachedSuiteToProductsMapping &&
      cachedManagerToProductsMapping
    ) {
      setSuites(cachedSuites);
      setProducts(cachedProducts);
      setSuiteToProductsMapping(cachedSuiteToProductsMapping);
      setManagerToProductsMapping(cachedManagerToProductsMapping);
      setLoading(false);
      return;
    }

    // If fetch is already in progress, wait for it
    if (fetchPromise) {
      fetchPromise
        .then(() => {
          setSuites(cachedSuites);
          setProducts(cachedProducts);
          setSuiteToProductsMapping(cachedSuiteToProductsMapping);
          setManagerToProductsMapping(cachedManagerToProductsMapping);
          setLoading(false);
        })
        .catch((err) => {
          setError(err.message);
          setLoading(false);
        });
      return;
    }

    // Fetch filter options
    const fetchFilterOptions = async () => {
      try {
        setLoading(true);
        const [
          suitesResponse,
          productsResponse,
          mappingResponse,
          managerMappingResponse,
        ] = await Promise.all([
          authenticatedFetch(config.endpoints.uiDistinctTestSuites),
          authenticatedFetch(config.endpoints.uiDistinctTestProducts),
          authenticatedFetch(config.endpoints.uiSuiteToProductsMapping),
          authenticatedFetch(config.endpoints.uiManagerToProductsMapping),
        ]);

        if (suitesResponse.ok) {
          const suitesData = await suitesResponse.json();
          cachedSuites = suitesData;
          setSuites(suitesData);
        } else {
          throw new Error('Failed to fetch test suites');
        }

        if (productsResponse.ok) {
          const productsData = await productsResponse.json();
          cachedProducts = productsData;
          setProducts(productsData);
        } else {
          throw new Error('Failed to fetch test products');
        }

        if (mappingResponse.ok) {
          const mappingData = await mappingResponse.json();
          cachedSuiteToProductsMapping = mappingData;
          setSuiteToProductsMapping(mappingData);
        } else {
          throw new Error('Failed to fetch suite-to-products mapping');
        }

        if (managerMappingResponse.ok) {
          const managerMappingData = await managerMappingResponse.json();
          cachedManagerToProductsMapping = managerMappingData;
          setManagerToProductsMapping(managerMappingData);
        } else {
          throw new Error('Failed to fetch manager-to-products mapping');
        }

        setLoading(false);
      } catch (err) {
        console.error('Failed to fetch filter options:', err);
        setError(err.message);
        setLoading(false);
        throw err;
      }
    };

    // Store the fetch promise to prevent duplicate fetches
    fetchPromise = fetchFilterOptions();

    fetchPromise.finally(() => {
      fetchPromise = null; // Clear the promise after completion
    });
  }, []);

  return {
    suites,
    products,
    suiteToProductsMapping,
    managerToProductsMapping,
    loading,
    error,
  };
};

export default useFilterOptions;
