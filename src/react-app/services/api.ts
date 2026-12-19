/**
 * API Service Layer - Base Configuration
 * NavaPay Merchant Dashboard
 */

// Base URL - يُقرأ من متغير البيئة VITE_API_URL
// ⚠️ يجب ضبط VITE_API_URL في ملف .env (مثلاً: http://78.47.51.234:8090/api/v1)
export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

// Token Storage Keys
const ACCESS_TOKEN_KEY = 'nava_access_token';
const REFRESH_TOKEN_KEY = 'nava_refresh_token';
const USER_DATA_KEY = 'nava_user_data';
const MERCHANT_DATA_KEY = 'nava_merchant_data';
const DEVICE_ID_KEY = 'nava_device_id';

// Device Info - مطلوب للنواة
const generateUUID = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const getDeviceId = (): string => {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = 'web_' + generateUUID();
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  return deviceId;
};

/** The device id this browser sends as X-Device-Id (the value stored by the backend as deviceId) */
export const getCurrentDeviceId = (): string => getDeviceId();

const getDeviceHeaders = (): Record<string, string> => {
  return {
    'X-Device-Id': getDeviceId(),
    'X-Device-Type': 'web',
    'X-Device-Name': navigator.userAgent.includes('Mobile') ? 'Mobile Browser' : 'Desktop Browser',
    'X-Os-Version': navigator.platform || 'Unknown',
    'X-App-Version': import.meta.env.VITE_APP_VERSION || '1.0.0',
  };
};

// Token Management
export const tokenManager = {
  getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),

  setTokens: (accessToken: string, refreshToken: string) => {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },

  clearTokens: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_DATA_KEY);
    localStorage.removeItem(MERCHANT_DATA_KEY);
  },

  getUserData: () => {
    const data = localStorage.getItem(USER_DATA_KEY);
    return data ? JSON.parse(data) : null;
  },

  setUserData: (data: any) => {
    localStorage.setItem(USER_DATA_KEY, JSON.stringify(data));
  },

  getMerchantData: () => {
    const data = localStorage.getItem(MERCHANT_DATA_KEY);
    return data ? JSON.parse(data) : null;
  },

  setMerchantData: (data: any) => {
    localStorage.setItem(MERCHANT_DATA_KEY, JSON.stringify(data));
  },

  isAuthenticated: () => !!localStorage.getItem(ACCESS_TOKEN_KEY),
};

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  page: number;
  total: number;
  totalPages: number;
}

// API Error Class
export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public data?: any,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Extract the backend error message (NestJS validation errors come as an array) with a localized prefix
export const getErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof ApiError && error.statusCode === 0) {
    return `${fallback}: تعذر الاتصال بالخادم`;
  }
  const raw = error instanceof ApiError ? (error.data?.message ?? error.message) : error instanceof Error ? error.message : '';
  const detail = Array.isArray(raw) ? raw.join('، ') : String(raw || '');
  return detail ? `${fallback}: ${detail}` : fallback;
};

// Turn a relative backend path (e.g. /api/v1/pay/<token>) into an absolute URL on the backend host
export const toAbsoluteApiUrl = (path: string): string => {
  if (/^https?:\/\//.test(path)) return path;
  const base = /^https?:\/\//.test(API_BASE_URL) ? API_BASE_URL : window.location.origin;
  return new URL(path, base).href;
};

// Public auth endpoints: a 401 there means wrong credentials, not an expired session, so no token refresh
const PUBLIC_AUTH_ENDPOINTS = ['/auth/otp/', '/auth/register', '/auth/login', '/auth/refresh', '/auth/pin/reset/'];

// PIN-confirmed actions: a 401 means wrong/locked PIN (each attempt is counted by the backend), not an expired session, so no refresh+retry.
// Matched by method + path so GET /users/me/devices still refreshes an expired token.
const PIN_PROTECTED_ENDPOINTS: Array<{ method: string; test: (endpoint: string) => boolean }> = [
  { method: 'POST', test: (e) => e === '/auth/logout-all' },
  { method: 'DELETE', test: (e) => e.startsWith('/users/me/devices/') },
];

const isPinProtected = (endpoint: string, method?: string): boolean => {
  const m = (method || 'GET').toUpperCase();
  return PIN_PROTECTED_ENDPOINTS.some((p) => p.method === m && p.test(endpoint));
};

// Read the response body without assuming JSON. JSON.parse on the raw text yields exactly what response.json() would (objects and plain arrays alike)
async function parseBody(response: Response): Promise<{ data: unknown; isJson: boolean; hasBody: boolean }> {
  const text = await response.text();
  if (!text.trim()) return { data: undefined, isJson: false, hasBody: false };
  try {
    return { data: JSON.parse(text), isJson: true, hasBody: true };
  } catch {
    return { data: undefined, isJson: false, hasBody: true };
  }
}

// HTTP Request Helper
async function request<T>(
  endpoint: string,
  options: RequestInit = {},
  isRetry = false,
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = tokenManager.getAccessToken();

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...getDeviceHeaders(), // إضافة معلومات الجهاز
    ...options.headers,
  };

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Status is checked before the body is interpreted: 204/empty bodies and non-JSON error pages (502/503 HTML from a proxy) must not become "network errors"
    const { data, isJson, hasBody } = await parseBody(response);

    // Handle token refresh on 401
    // Retry once only: a 401 after a successful refresh is not an expired session (e.g. wrong PIN), so do not refresh again
    if (response.status === 401 && !isRetry && tokenManager.getRefreshToken() && !PUBLIC_AUTH_ENDPOINTS.some(p => endpoint.startsWith(p)) && !isPinProtected(endpoint, options.method)) {
      const refreshed = await refreshAccessTokenOnce();
      if (refreshed) {
        // Retry original request
        return request<T>(endpoint, options, true);
      }
      // Refresh failed, clear tokens and redirect
      tokenManager.clearTokens();
      window.location.href = import.meta.env.BASE_URL + 'login';
      throw new ApiError('Session expired', 401);
    }

    if (!response.ok) {
      if (!isJson) {
        // Proxy/gateway error pages: keep the real HTTP status and a clear message (error.data stays undefined so getErrorMessage uses this message)
        const unavailable = response.status === 502 || response.status === 503 || response.status === 504;
        throw new ApiError(
          unavailable ? `الخادم غير متاح مؤقتاً (HTTP ${response.status})` : `خطأ من الخادم (HTTP ${response.status})`,
          response.status,
        );
      }
      const errorBody = data as { message?: string; error?: string } | null;
      throw new ApiError(
        errorBody?.message || errorBody?.error || 'Request failed',
        response.status,
        data,
      );
    }

    // 204 / empty body: the request succeeded, there is just nothing to parse
    if (!hasBody) {
      return { success: true } as T;
    }
    // 2xx with a non-JSON body (e.g. an HTML page served in place of the API)
    if (!isJson) {
      throw new ApiError('رد غير متوقع من الخادم', response.status);
    }

    // HTTP 200/201 { success: false } is returned unchanged: callers inspect response.success
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      error instanceof Error ? error.message : 'Network error',
      0,
    );
  }
}

// Token Refresh
async function refreshAccessToken(): Promise<boolean> {
  try {
    const refreshToken = tokenManager.getRefreshToken();
    if (!refreshToken) return false;

    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!response.ok) return false;

    const data = await response.json();
    const tokens = data.data || data; // Backend returns { success, data: { accessToken, refreshToken } }
    if (tokens.accessToken) {
      tokenManager.setTokens(tokens.accessToken, tokens.refreshToken || refreshToken);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// Only one refresh request at a time: the backend rotates refresh tokens and revokes all sessions when one is reused
let refreshInFlight: Promise<boolean> | null = null;
const refreshAccessTokenOnce = (): Promise<boolean> => {
  if (!refreshInFlight) {
    refreshInFlight = refreshAccessToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
};

// Export API Methods
export const api = {
  get: <T>(endpoint: string, params?: Record<string, any>) => {
    // Drop undefined/null values so they are not sent as the string "undefined"
    params = params && Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null));
    const queryString = params
      ? '?' + new URLSearchParams(params as Record<string, string>).toString()
      : '';
    return request<T>(`${endpoint}${queryString}`, { method: 'GET' });
  },

  post: <T>(endpoint: string, data?: any) =>
    request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    }),

  patch: <T>(endpoint: string, data?: any) =>
    request<T>(endpoint, {
      method: 'PATCH',
      body: data ? JSON.stringify(data) : undefined,
    }),

  put: <T>(endpoint: string, data?: any) =>
    request<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    }),

  delete: <T>(endpoint: string, data?: any) =>
    request<T>(endpoint, {
      method: 'DELETE',
      body: data ? JSON.stringify(data) : undefined,
    }),
};

export default api;
