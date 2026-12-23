// Configuration for BrewLedger Console App
// Shared backend API with mobile web app

// Original line:
// export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
// This works internally, but not through a tunnel:
//export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://192.168.0.3:3026/api';
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const SAVED_CONFIG_KEY = 'runtimeConfig';
let runtimeConfigPromise;

/** Server settings. Offline, the last ones received are used and the server is asked again a minute later. */
export function getRuntimeConfig() {
  if (!runtimeConfigPromise) {
    runtimeConfigPromise = fetch(`${API_BASE_URL}/config`, { signal: AbortSignal.timeout(5000) })
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load app config (${response.status})`);
        return response.json();
      })
      .then((config) => {
        localStorage.setItem(SAVED_CONFIG_KEY, JSON.stringify(config));
        return config;
      })
      .catch((error) => {
        const saved = localStorage.getItem(SAVED_CONFIG_KEY);
        if (!saved) {
          runtimeConfigPromise = undefined;
          throw error;
        }
        setTimeout(() => { runtimeConfigPromise = undefined; }, 60000);
        return JSON.parse(saved);
      });
  }
  return runtimeConfigPromise;
}

// API endpoints
export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    LOGOUT: '/auth/logout',
    VERIFY: '/auth/verify',
  },
  SYNC: {
    SYNC_DATA: '/sync',
    GET_UPDATES: '/sync/updates',
  },
  INVENTORY: {
    ITEMS: '/items',
    ITEM_BY_ID: (id) => `/items/${id}`,
    CATEGORIES: '/items/categories',
    LOCATIONS: '/locations',
  },
  BATCHES: {
    BATCHES: '/batches',
    BATCH_BY_ID: (id) => `/batches/${id}`,
    RECIPES: '/recipes',
  },
  REPORTS: {
    GENERATE: '/reports/generate',
    LIST: '/reports',
    DOWNLOAD: (id) => `/reports/${id}/download`,
  },
  SETTINGS: {
    ORGANIZATION: '/settings/organization',
    USERS: '/settings/users',
    PREFERENCES: '/settings/preferences',
  },
};

// SEO: Base URL for canonical tags (used when window is unavailable, e.g. prerender)
export const SITE_BASE_URL = import.meta.env.VITE_SITE_BASE_URL || 'http://localhost:5174';

// Contact email shown on landing page error fallback
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL || 'support@example.com';

// Mobile app store listings (optional — set via env for production deployments)
export const APP_STORE_URL = import.meta.env.VITE_APP_STORE_URL || '';
export const GOOGLE_PLAY_URL = import.meta.env.VITE_GOOGLE_PLAY_URL || '';

// Application configuration
export const APP_CONFIG = {
  APP_NAME: 'BrewLedger Console',
  APP_VERSION: '1.0.0',
  ENVIRONMENT: import.meta.env.MODE || 'development',

  // Sync configuration
  SYNC_INTERVAL: 5 * 60 * 1000, // 5 minutes in milliseconds
  MAX_SYNC_RETRIES: 3,

  // UI configuration
  DEFAULT_PAGE_SIZE: 50,
  MAX_PAGE_SIZE: 200,

  // Feature flags
  FEATURES: {
    REAL_TIME_SYNC: true,
    BULK_OPERATIONS: true,
    ADVANCED_REPORTING: true,
    MULTI_USER_SUPPORT: true,
  },
};

// Local storage keys
export const STORAGE_KEYS = {
  AUTH_TOKEN: 'token',
  USER_ID: 'userId',
  ORG_ID: 'orgId',
  ORG_NAME: 'orgName',
  USER_NAME: 'userName',
  USER_ROLE: 'userRole',
  THEME: 'theme',
  LAST_SYNC_TIMESTAMP: 'lastSyncTimestamp',
  PREFERENCES: 'console_preferences',
};

// Default values
export const DEFAULTS = {
  THEME: 'light',
  CURRENCY: 'USD',
  MEASUREMENT_SYSTEM: 'imperial',
  DATE_FORMAT: 'YYYY-MM-DD',
  TIME_FORMAT: 'HH:mm',
};
