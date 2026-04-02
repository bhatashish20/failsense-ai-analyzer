// ===================== Imports =====================
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { userHasPermission } from '../../shared/rbac.js';
import { setLogoutCallback } from '../utils/authenticatedFetch';
import { buildReturnToUrl } from '../utils/authReturnTo';

// ===================== Context =====================
const AuthContext = createContext({
  user: null,
  role: 'guest',
  permissions: [],
  hasPermission: (_perm) => false,
  loading: true,
  login: async (_email, _password) => {},
  logout: async () => {},
  refresh: async () => {},
  logoutAndRedirect: async () => {},
  suppressReturnToRef: { current: false },
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const suppressReturnToRef = useRef(false);
  const baseUrl = import.meta.env.VITE_BASE_URL || '';

  const fetchMe = useCallback(async () => {
    try {
      let resp = await fetch(`${baseUrl}/auth/me`, { credentials: 'include' });

      if (resp.status === 401) {
        const refreshResp = await fetch(`${baseUrl}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (refreshResp.ok) {
          resp = await fetch(`${baseUrl}/auth/me`, { credentials: 'include' });
        }
      }

      if (resp.ok) {
        const data = await resp.json();
        setUser(data);
      } else {
        setUser(null);
      }
    } catch (_err) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  // Route change listener - checks auth on browser back/forward navigation
  useEffect(() => {
    const checkAuthOnRouteChange = () => {
      // If user becomes null and we're on a protected route, redirect immediately
      if (!loading && !user && window.location.pathname !== '/') {
        if (suppressReturnToRef.current) {
          suppressReturnToRef.current = false;
          window.location.href = '/';
          return;
        }
        window.location.href = buildReturnToUrl(
          window.location.pathname,
          window.location.search,
          window.location.hash,
        );
      }
    };

    // Check immediately
    checkAuthOnRouteChange();

    // Listen for popstate (browser back/forward)
    window.addEventListener('popstate', checkAuthOnRouteChange);

    return () => {
      window.removeEventListener('popstate', checkAuthOnRouteChange);
    };
  }, [user, loading]);

  const login = useCallback(
    async (email, password) => {
      const resp = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });

      if (!resp.ok) {
        const { error } = await resp
          .json()
          .catch(() => ({ error: 'Login failed' }));
        throw new Error(error || 'Login failed');
      }

      // Check if response contains challenge (NEW_PASSWORD_REQUIRED)
      // When challenge is present, backend returns JSON with challenge and session
      const contentType = resp.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const data = await resp.json();
        if (data.challenge === 'NEW_PASSWORD_REQUIRED') {
          // Return challenge data instead of fetching user
          return { challenge: data.challenge, session: data.session };
        }
      }

      // Normal login success - fetch user data
      await fetchMe();
      return null;
    },
    [baseUrl, fetchMe],
  );

  const logout = useCallback(async () => {
    try {
      await fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setUser(null);
    }
  }, [baseUrl]);

  const refresh = useCallback(async () => {
    try {
      const resp = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      return resp.ok;
    } catch (_err) {
      return false;
    }
  }, [baseUrl]);

  const logoutAndRedirect = useCallback(
    async (options = {}) => {
      const { preserveReturnTo = true } = options;
      suppressReturnToRef.current = !preserveReturnTo;
      try {
        await fetch(`${baseUrl}/auth/logout`, {
          method: 'POST',
          credentials: 'include',
        });
      } finally {
        setUser(null);
        // Redirect to login page
        if (preserveReturnTo) {
          window.location.href = buildReturnToUrl(
            window.location.pathname,
            window.location.search,
            window.location.hash,
          );
        } else {
          window.location.href = '/';
        }
      }
    },
    [baseUrl],
  );

  // Set up logout callback for authenticatedFetch
  useEffect(() => {
    setLogoutCallback(logoutAndRedirect);
  }, [logoutAndRedirect]);

  const permissions = user?.permissions ?? [];

  const hasPermission = useCallback(
    (perm) => userHasPermission(permissions, perm),
    [permissions],
  );

  const value = useMemo(
    () => ({
      user,
      role: user?.role || 'guest',
      permissions,
      hasPermission,
      loading,
      login,
      logout,
      refresh,
      logoutAndRedirect,
      suppressReturnToRef,
    }),
    [
      user,
      permissions,
      hasPermission,
      loading,
      login,
      logout,
      refresh,
      logoutAndRedirect,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);

// ===================== Protected Route =====================
export const ProtectedRoute = ({ children }) => {
  const { user, loading, suppressReturnToRef } = useAuth();
  const location = useLocation();
  const returnTo = buildReturnToUrl(
    location.pathname,
    location.search,
    location.hash,
  );
  const loginRedirect = suppressReturnToRef.current ? '/' : returnTo;

  // Immediate redirect check on route change or auth state change
  useEffect(() => {
    // If we're on a protected route and not authenticated, redirect immediately
    if (!loading && !user && location.pathname !== '/') {
      // Use window.location.href to clear browser history
      if (suppressReturnToRef.current) {
        suppressReturnToRef.current = false;
        window.location.href = '/';
        return;
      }
      window.location.href = returnTo;
    }
  }, [user, loading, location.pathname, returnTo]);

  useEffect(() => {
    if (!loading && !user && suppressReturnToRef.current) {
      suppressReturnToRef.current = false;
    }
  }, [user, loading, suppressReturnToRef]);

  if (loading) return null;
  if (!user) {
    return <Navigate to={loginRedirect} replace state={{ from: location }} />;
  }
  return children;
};

/** Renders children only if the user has the permission; otherwise redirects to /test-runs. */
export const RequirePermission = ({ permission, children }) => {
  const { hasPermission, loading } = useAuth();
  if (loading) {
    return null;
  }
  if (!hasPermission(permission)) {
    return <Navigate to='/test-runs' replace />;
  }
  return children;
};
