import { API_BASE_URL, API_V1_URL } from '../config/apiConfig';

const AUTH_TOKEN_KEY = 'auth_token';
const USER_KEY = 'user';
const ACCESS_TOKEN_KEY = 'logo_admin_access_token';
const REFRESH_TOKEN_KEY = 'logo_admin_refresh_token';
const LEGACY_TOKEN_KEY = 'logo_admin_token';
const LOGO_USER_KEY = 'logo_admin_user';

/**
 * Get current Access Token from localStorage or sessionStorage
 */
export function getAccessToken() {
  return (
    localStorage.getItem(AUTH_TOKEN_KEY) ||
    localStorage.getItem(ACCESS_TOKEN_KEY) ||
    localStorage.getItem('logo_customer_token') ||
    localStorage.getItem(LEGACY_TOKEN_KEY) ||
    localStorage.getItem('logo_merchant_token') ||
    localStorage.getItem('token') ||
    localStorage.getItem('access_token') ||
    sessionStorage.getItem(AUTH_TOKEN_KEY) ||
    sessionStorage.getItem(ACCESS_TOKEN_KEY) ||
    sessionStorage.getItem('access_token') ||
    ''
  );
}

/**
 * Get current Refresh Token from localStorage or sessionStorage
 */
export function getRefreshToken() {
  const isMerchantCtx =
    typeof window !== 'undefined' && window.location?.pathname?.startsWith('/merchant');
  const isCustomerCtx =
    typeof window !== 'undefined' &&
    (window.location?.pathname?.startsWith('/dashboard') ||
      window.location?.search?.includes('view=customer'));

  if (isMerchantCtx) {
    return (
      localStorage.getItem('logo_merchant_refresh_token') ||
      localStorage.getItem(REFRESH_TOKEN_KEY) ||
      localStorage.getItem('refresh_token') ||
      localStorage.getItem('logo_customer_refresh_token') ||
      sessionStorage.getItem(REFRESH_TOKEN_KEY) ||
      sessionStorage.getItem('refresh_token') ||
      ''
    );
  }
  if (isCustomerCtx) {
    return (
      localStorage.getItem('logo_customer_refresh_token') ||
      localStorage.getItem(REFRESH_TOKEN_KEY) ||
      localStorage.getItem('refresh_token') ||
      localStorage.getItem('logo_merchant_refresh_token') ||
      sessionStorage.getItem(REFRESH_TOKEN_KEY) ||
      sessionStorage.getItem('refresh_token') ||
      ''
    );
  }
  return (
    localStorage.getItem(REFRESH_TOKEN_KEY) ||
    localStorage.getItem('logo_customer_refresh_token') ||
    localStorage.getItem('logo_merchant_refresh_token') ||
    localStorage.getItem('refresh_token') ||
    sessionStorage.getItem(REFRESH_TOKEN_KEY) ||
    sessionStorage.getItem('refresh_token') ||
    ''
  );
}

/**
 * Save access and refresh tokens to localStorage
 */
export function setTokens({ accessToken, refreshToken }) {
  if (accessToken) {
    const tokenStr = accessToken.trim();
    localStorage.setItem(AUTH_TOKEN_KEY, tokenStr);
    localStorage.setItem(ACCESS_TOKEN_KEY, tokenStr);
    localStorage.setItem(LEGACY_TOKEN_KEY, tokenStr);
    localStorage.setItem('token', tokenStr);
    localStorage.setItem('access_token', tokenStr);
    if (localStorage.getItem('logo_merchant_token')) {
      localStorage.setItem('logo_merchant_token', tokenStr);
    }
    if (localStorage.getItem('logo_customer_token')) {
      localStorage.setItem('logo_customer_token', tokenStr);
    }
  }
  if (refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    if (localStorage.getItem('logo_merchant_refresh_token')) {
      localStorage.setItem('logo_merchant_refresh_token', refreshToken);
    }
    if (localStorage.getItem('logo_customer_refresh_token')) {
      localStorage.setItem('logo_customer_refresh_token', refreshToken);
    }
  }
}

/**
 * Save user profile data to localStorage
 */
export function setUserSession(userData) {
  if (userData && typeof userData === 'object') {
    const userJson = JSON.stringify(userData);
    localStorage.setItem(USER_KEY, userJson);
    localStorage.setItem(LOGO_USER_KEY, userJson);

    const resolvedId = userData.id || userData.user_id || userData.userId || userData._id;
    const resolvedCode = userData.user_code || userData.userCode || userData.code;

    if (resolvedId) {
      localStorage.setItem('user_id', String(resolvedId));
      localStorage.setItem('userId', String(resolvedId));
      localStorage.setItem('logo_admin_user_id', String(resolvedId));
    }
    if (resolvedCode) {
      localStorage.setItem('user_code', String(resolvedCode));
      localStorage.setItem('userCode', String(resolvedCode));
    }
  }
}

/**
 * Clear all authentication tokens and user session data
 */
export function clearTokens() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  localStorage.removeItem(LOGO_USER_KEY);
  localStorage.removeItem('token');
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user_id');
  localStorage.removeItem('userId');
  localStorage.removeItem('user_code');
  localStorage.removeItem('userCode');

  sessionStorage.clear();
}

let _inFlightRefreshPromise = null;

function _isTokenExpired(token) {
  if (!token || typeof token !== 'string') return false;
  const clean = token.replace(/^Bearer\s+/i, '').trim();
  const parts = clean.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 ? '='.repeat(4 - (base64.length % 4)) : '';
    const payload = JSON.parse(atob(base64 + pad));
    if (typeof payload?.exp === 'number') {
      return Date.now() >= (payload.exp - 30) * 1000;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Attempt to refresh access token using refresh token (deduplicated across parallel requests)
 */
export async function refreshAccessToken() {
  if (_inFlightRefreshPromise) {
    return _inFlightRefreshPromise;
  }

  _inFlightRefreshPromise = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    const baseUrl = API_BASE_URL.replace(/\/$/, '');
    const refreshEndpoints = [
      `${baseUrl}/api/v1/auth/refresh`,
      `${baseUrl}/api/v1/auth/refresh-token`,
      `${baseUrl}/api/v1/auth/token/refresh`,
    ];

    let lastError = null;

    for (const endpoint of refreshEndpoints) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${refreshToken}`,
          },
          body: JSON.stringify({ refresh_token: refreshToken, refreshToken }),
        });

        if (response.ok) {
          const data = await response.json();
          const newAccessToken =
            data.access_token || data.accessToken || data.token || data.data?.access_token || data.data?.token;
          const newRefreshToken =
            data.refresh_token || data.refreshToken || data.data?.refresh_token || refreshToken;

          if (newAccessToken) {
            setTokens({ accessToken: newAccessToken, refreshToken: newRefreshToken });
            return newAccessToken;
          }
        }
      } catch (err) {
        lastError = err;
      }
    }

    clearTokens();
    throw lastError || new Error('Failed to refresh authentication token');
  })();

  try {
    return await _inFlightRefreshPromise;
  } finally {
    _inFlightRefreshPromise = null;
  }
}

/**
 * Centralized Authenticated Fetch Wrapper (`apiFetch`)
 * Automatically attaches Bearer JWT token and resolves URL endpoints against API_BASE_URL
 */
export async function apiFetch(endpoint, options = {}) {
  const baseUrl = API_BASE_URL.replace(/\/$/, '');
  
  let url = endpoint;
  if (!endpoint.startsWith('http')) {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    url = `${baseUrl}${cleanEndpoint}`;
  }

  const accessToken = getAccessToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  if (accessToken && !headers['Authorization'] && !headers['authorization']) {
    const rawToken = accessToken.trim();
    const bearer = rawToken.startsWith('Bearer ') ? rawToken : `Bearer ${rawToken}`;
    headers['Authorization'] = bearer;
  }

  // Proactively refresh expired JWT before firing request to prevent 401 bursts
  const activeAuth = headers['Authorization'] || headers['authorization'];
  if (activeAuth && _isTokenExpired(activeAuth) && getRefreshToken() && !url.includes('/auth/refresh')) {
    try {
      const freshToken = await refreshAccessToken();
      if (freshToken) {
        headers['Authorization'] = `Bearer ${freshToken}`;
      }
    } catch (_) {}
  }

  // 30-second timeout to avoid indefinite hang when backend is unreachable
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(new Error('Request timed out. Please try again.')),
    30000
  );

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (fetchErr) {
    if (
      fetchErr?.name === 'AbortError' ||
      String(fetchErr?.message || fetchErr || '').toLowerCase().includes('abort')
    ) {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw fetchErr;
  } finally {
    clearTimeout(timeoutId);
  }

  // Handle 401 Unauthorized token refresh
  if (response.status === 401 && getRefreshToken()) {
    try {
      const newAccessToken = await refreshAccessToken();
      if (newAccessToken) {
        headers['Authorization'] = `Bearer ${newAccessToken}`;
        response = await fetch(url, {
          ...options,
          headers,
        });
      }
    } catch (refreshErr) {
      console.warn('Token refresh notice:', refreshErr);
    }
  }

  return response;
}
