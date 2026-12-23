import { ref } from 'vue';

// Shared state
const lastSyncTimestamp = ref(null);
const isSyncing = ref(false);
const syncError = ref(null);
/** The last attempt could not reach the server. */
const isOffline = ref(false);
/** Local changes not yet accepted by the server, as of the last sync attempt. */
const pendingCount = ref(0);
/** Edits the server refused that still need a decision. */
const issueCount = ref(0);
// Increments on every successful sync so views can watch and reload (avoids same-timestamp = no watch fire)
const syncTrigger = ref(0);

// Export refs for direct access (e.g., in services)
export { lastSyncTimestamp, isSyncing, syncError, isOffline, pendingCount, issueCount, syncTrigger };

/**
 * Call after a successful sync so views watching syncTrigger will reload.
 */
export function incrementSyncTrigger() {
  syncTrigger.value += 1;
}

/**
 * Composable to access sync state and trigger sync updates.
 */
export function useSync() {
  /**
   * Update the last sync timestamp (call after successful sync).
   * @param {string|number|Date} timestamp - Optional timestamp; defaults to current time.
   */
  const updateSyncTimestamp = (timestamp = null) => {
    lastSyncTimestamp.value = timestamp || new Date().toISOString();
  };

  /**
   * Set syncing status.
   */
  const setSyncing = (syncing) => {
    isSyncing.value = syncing;
  };

  return {
    lastSyncTimestamp,
    isSyncing,
    syncError,
    isOffline,
    pendingCount,
    issueCount,
    syncTrigger,
    updateSyncTimestamp,
    setSyncing,
  };
}
