import axios from 'axios';
import { appStorage } from '../storage/storage';
import { showErrorToast } from '../utils/toast';
import {
  getIsNetworkOnline,
  reportNetworkFailure,
  reportNetworkSuccess,
  setNetworkReachabilityUrl,
} from '../network/networkMonitor';

// Base API & Asset URLs (single source of truth)
export const DEFAULT_API_URL = 'https://api.defenceautolink.com/api';
// export const DEFAULT_API_URL = 'https://backend.defenceautolink.com/api';

export const DEFAULT_IMAGE_BASE_URL = DEFAULT_API_URL.replace(/\/api\/?$/, '');

/**
 * Resolves full URL for uploaded assets .
 * Strips backslash escapes (\/uploads -> /uploads) and prepends image base URL.
 */
export const getImageUrl = (path?: string | null): string | null => {
  if (!path || typeof path !== 'string') return null;
  const trimmed = path.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  // Strip escape backslashes if present (e.g. \/uploads\/brands\/...)
  const normalized = trimmed.replace(/\\/g, '');
  const cleanPath = normalized.startsWith('/') ? normalized : `/${normalized}`;
  return `${DEFAULT_IMAGE_BASE_URL}${cleanPath}`;
};

// In-Memory Token Store for Mobile
let authToken: string | null = null;
let currentBaseUrl: string = DEFAULT_API_URL;
let unauthorizedCallback: (() => void) | null = null;
let maintenanceCallback: ((active: boolean) => void) | null = null;

const isMaintenanceFlag = (data: any): boolean => {
  const rawVal = data?.maintenance ?? data?.data?.maintenance;
  if (rawVal === undefined || rawVal === null) return false;
  return (
    rawVal === true ||
    rawVal === 1 ||
    rawVal === '1' ||
    String(rawVal).toLowerCase() === 'true'
  );
};

export const setAuthToken = (token: string | null) => {
  authToken = token;
};

export const getAuthToken = () => authToken;

export const setApiBaseUrl = (url: string) => {
  currentBaseUrl = url;
  api.defaults.baseURL = url;
  setNetworkReachabilityUrl(url);
};

export const getApiBaseUrl = () => currentBaseUrl;

/**
 * Register global listener for 401 Unauthorized errors (e.g. to navigate to Login)
 */
export const setOnUnauthorizedHandler = (callback: () => void) => {
  unauthorizedCallback = callback;
};

/**
 * Register global listener for 503 / maintenance: true responses from backend
 */
export const setOnMaintenanceHandler = (
  callback: ((active: boolean) => void) | null,
) => {
  maintenanceCallback = callback;
};

// Create Axios Instance with default settings
export const api = axios.create({
  baseURL: DEFAULT_API_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: 15000,
});

// Request Interceptor: Attach Bearer Token automatically
api.interceptors.request.use(
  config => {
    if (authToken) {
      config.headers.Authorization = `Bearer ${authToken}`;
    }
    const isFormData =
      config.data instanceof FormData ||
      (config.data &&
        (typeof config.data.append === 'function' ||
          Array.isArray(config.data?._parts)));
    if (isFormData) {
      // Allow browser / native fetch boundary calculation
      delete config.headers['Content-Type'];
    }
    return config;
  },
  error => Promise.reject(error),
);

// Response Interceptor: Global Error & Unauthenticated Handling
api.interceptors.response.use(
  response => {
    reportNetworkSuccess();
    if (isMaintenanceFlag(response?.data)) {
      maintenanceCallback?.(true);
    }
    return response;
  },
  async error => {
    if (error.response) {
      reportNetworkSuccess();
      const { status, data } = error.response;

      if (status === 503 || isMaintenanceFlag(data)) {
        maintenanceCallback?.(true);
        return Promise.reject(error);
      }

      if (status === 401) {
        authToken = null;
        try {
          await appStorage.clearAll();
        } catch (storageErr) {
          console.log('Error clearing storage on 401:', storageErr);
        }

        showErrorToast(
          'Session Expired',
          'Your session has expired. Please log in again.',
        );

        if (unauthorizedCallback) {
          unauthorizedCallback();
        }
      } else if (status === 403) {
        const msg =
          data?.message || 'You do not have permission to perform this action.';
        showErrorToast('Access Denied', msg);
      }
    } else if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
      // Ignore intentionally cancelled requests
    } else if (
      error.code === 'ECONNABORTED' ||
      error.message?.includes('timeout')
    ) {
      reportNetworkFailure();
      if (getIsNetworkOnline()) {
        showErrorToast(
          'Connection Timeout',
          'The request timed out. Please check your internet connection.',
        );
      }
    } else if (error.message === 'Network Error' || !error.response) {
      reportNetworkFailure();
      if (getIsNetworkOnline()) {
        showErrorToast(
          'Network Unavailable',
          'Cannot reach Defence Autolink servers. Check your connection.',
        );
      }
    }

    return Promise.reject(error);
  },
);

export default api;
