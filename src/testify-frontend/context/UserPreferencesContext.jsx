// ===================== Imports =====================
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authenticatedFetch } from '../utils/authenticatedFetch.js';
import { useAuth } from './AuthContext';

// ===================== Context =====================
const UserPreferencesContext = createContext({
  preferences: {},
  loading: true,
  profilePictureUploadsAvailable: false,
  updatePreferences: async (_patch) => {},
  refreshPreferences: async () => {},
});

export const UserPreferencesProvider = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const [preferences, setPreferences] = useState({});
  const [profilePictureUploadsAvailable, setProfilePictureUploadsAvailable] =
    useState(false);
  const [loading, setLoading] = useState(true);
  const baseUrl = import.meta.env.VITE_BASE_URL || '';

  const loadPreferences = useCallback(async () => {
    const resp = await authenticatedFetch(`${baseUrl}/me/preferences`);
    if (!resp.ok) {
      setPreferences({});
      setProfilePictureUploadsAvailable(false);
      return;
    }
    const data = await resp.json();
    setPreferences(data.preferences ?? {});
    setProfilePictureUploadsAvailable(
      Boolean(data.profilePictureUploadsAvailable),
    );
  }, [baseUrl]);

  useEffect(() => {
    if (authLoading) {
      return;
    }
    if (!user) {
      setPreferences({});
      setProfilePictureUploadsAvailable(false);
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        await loadPreferences();
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading, loadPreferences]);

  const updatePreferences = useCallback(
    async (patch) => {
      const resp = await authenticatedFetch(`${baseUrl}/me/preferences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update preferences');
      }
      const data = await resp.json();
      const next = data.preferences ?? {};
      setPreferences(next);
      if ('profilePictureUploadsAvailable' in data) {
        setProfilePictureUploadsAvailable(
          Boolean(data.profilePictureUploadsAvailable),
        );
      }
      return next;
    },
    [baseUrl],
  );

  const refreshPreferences = useCallback(async () => {
    await loadPreferences();
  }, [loadPreferences]);

  const value = useMemo(
    () => ({
      preferences,
      loading,
      profilePictureUploadsAvailable,
      updatePreferences,
      refreshPreferences,
    }),
    [
      preferences,
      loading,
      profilePictureUploadsAvailable,
      updatePreferences,
      refreshPreferences,
    ],
  );

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
};

export const useUserPreferences = () => useContext(UserPreferencesContext);
