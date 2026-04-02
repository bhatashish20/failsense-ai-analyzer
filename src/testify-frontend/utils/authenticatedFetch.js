// ===================== Imports =====================
const baseUrl = import.meta.env.VITE_BASE_URL || '';

// ===================== State Management =====================
let refreshPromise = null; // Track ongoing refresh attempt
let logoutCallback = null; // Callback to logout and redirect

// ===================== Setup =====================
/**
 * Sets the logout callback function that will be called when refresh fails
 * @param {Function} callback - Function to call for logout and redirect
 */
export function setLogoutCallback(callback) {
  logoutCallback = callback;
}

// ===================== Core Functions =====================
/**
 * Attempts to refresh the access token using the refresh token
 * @returns {Promise<boolean>} True if refresh succeeded, false otherwise
 */
async function attemptTokenRefresh() {
  try {
    const resp = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    return resp.ok;
  } catch (_err) {
    return false;
  }
}

/**
 * Authenticated fetch wrapper that handles 401 errors by attempting token refresh
 * If refresh succeeds, retries the original request
 * If refresh fails, triggers logout and redirect
 *
 * @param {string|Request} input - The URL or Request object
 * @param {RequestInit} init - Fetch options
 * @returns {Promise<Response>} The fetch response
 */
export async function authenticatedFetch(input, init = {}) {
  // Ensure credentials are included for authenticated requests
  const options = {
    ...init,
    credentials: init.credentials || 'include',
  };

  // Make the initial request
  let response = await fetch(input, options);

  // If not a 401, return the response as-is
  if (response.status !== 401) {
    return response;
  }

  // Handle 401: attempt token refresh
  // Prevent multiple simultaneous refresh attempts
  if (!refreshPromise) {
    refreshPromise = attemptTokenRefresh();
  }

  const refreshSucceeded = await refreshPromise;

  // Clear the refresh promise after it completes
  refreshPromise = null;

  if (!refreshSucceeded) {
    // Refresh failed - trigger logout and redirect
    // Only redirect if we're not already on the login page to prevent loops
    if (logoutCallback && window.location.pathname !== '/') {
      logoutCallback();
    }
    // Return the original 401 response
    return response;
  }

  // Refresh succeeded - retry the original request
  // Clone the request if it's a Request object, or use the original input
  const retryInput = input instanceof Request ? input.clone() : input;

  // Retry with the same options
  response = await fetch(retryInput, options);

  // If we get another 401 after refresh, something is wrong - logout
  // Only redirect if we're not already on the login page to prevent loops
  if (response.status === 401) {
    if (logoutCallback && window.location.pathname !== '/') {
      logoutCallback();
    }
  }

  return response;
}

// ===================== Export =====================
export default authenticatedFetch;
