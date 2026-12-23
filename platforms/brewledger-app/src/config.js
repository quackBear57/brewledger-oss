export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

let runtimeConfigPromise;

export function getRuntimeConfig() {
  if (!runtimeConfigPromise) {
    runtimeConfigPromise = fetch(`${API_BASE_URL}/config`)
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load app config (${response.status})`);
        return response.json();
      })
      .catch((error) => {
        runtimeConfigPromise = undefined;
        throw error;
      });
  }
  return runtimeConfigPromise;
}

// Console URL for billing management (Capacitor app redirects here)
export const CONSOLE_BASE_URL = import.meta.env.VITE_CONSOLE_BASE_URL || 'http://localhost:5174';
