// ===================== Imports =====================
import { useEffect, useState } from 'react';
import { mergeMockAssignees } from '../data/mock-assignees';
import config from '../endpoints';
import authenticatedFetch from '../utils/authenticatedFetch';

// ===================== Cache =====================
// Global cache to store assignable users across component instances (raw API payload)
let cachedUsers = null;
let cacheTimestamp = null;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// ===================== Hook =====================
/**
 * Custom hook to fetch assignable users (admin and sdet roles) from Cognito
 * Caches the result for 5 minutes to reduce API calls
 * With VITE_MOCK_ASSIGNEES=true, appends mock names for local testing (see data/mock-assignees.js)
 * @returns {Object} { users, loading, error }
 */
export function useAssignableUsers() {
  // Initialize state from cache if available
  const isCacheValid =
    cachedUsers && cacheTimestamp && Date.now() - cacheTimestamp < CACHE_TTL;
  const [users, setUsers] = useState(
    isCacheValid ? mergeMockAssignees(cachedUsers) : [],
  );
  const [loading, setLoading] = useState(!isCacheValid);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchUsers = async () => {
      // Check if cache is still valid
      const now = Date.now();
      if (cachedUsers && cacheTimestamp && now - cacheTimestamp < CACHE_TTL) {
        setUsers(mergeMockAssignees(cachedUsers));
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);
        const res = await authenticatedFetch(config.endpoints.assignableUsers, {
          credentials: 'include',
        });

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(
            errorData.error || 'Failed to fetch assignable users',
          );
        }

        const data = await res.json();
        const usersData = data || [];

        // Update cache
        cachedUsers = usersData;
        cacheTimestamp = now;

        setUsers(mergeMockAssignees(usersData));
      } catch (err) {
        setError(err.message || 'Failed to fetch assignable users');
        setUsers(mergeMockAssignees([]));
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, []);

  return { users, loading, error };
}
