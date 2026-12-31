import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { db, SYNC_TABLES, importLegacyDatabase, isDatabaseFor } from '../db';
import { AuthService } from './AuthService';
import { LedgerRepository } from '../repositories/LedgerRepository';
import { SyncRepository } from '../repositories/SyncRepository';
import {
  lastSyncTimestamp, isSyncing, syncError, isOffline, pendingCount, issueCount, incrementSyncTrigger
} from '../composables/useSync';
import { useSession } from '../composables/useSession';
import { API_BASE_URL } from '../config';

const PUSH_SIZE = 500;

/** Rows of these tables are removed locally once deleted; the rest keep a hidden marker. */
const REMOVED_WHEN_DELETED = new Set([
  'batch_locations', 'batch_volume_adjustments', 'batch_volume_snapshots', 'batch_location_transfers'
]);

const fingerprint = (row) => {
  const { sync_status, base_version, ...content } = row;
  return JSON.stringify(content);
};
const isPlanned = (batch) => (batch.status || 'PLANNED').toUpperCase() === 'PLANNED';

/** Unsent rows as [{ table, row }], with vessels freed before they are filled (see server/lib/sync.js). */
async function collectPending() {
  const changes = [];
  for (const table of SYNC_TABLES) {
    const rows = await db.table(table).where('sync_status').equals('pending').toArray();
    changes.push(...rows.map(row => ({ table, row })));
  }
  const rank = ({ table, row }) => {
    if (table === 'batch_locations' && row.deleted_at) return 0;
    if (table === 'batches' && (row.deleted_at || isPlanned(row))) return 1;
    return 2;
  };
  return changes.sort((a, b) => rank(a) - rank(b));
}

async function getMeta(key, fallback) {
  return (await db.sync_meta.get(key))?.value ?? fallback;
}

/** Identifies this copy of the data, so the server recognises a resend after a lost response. */
async function getCopyId() {
  let id = await getMeta('device_id');
  if (!id) {
    id = uuidv4();
    await db.sync_meta.put({ key: 'device_id', value: id });
  }
  return id;
}

async function applyResult(result, sent) {
  const table = db.table(result.table);
  const local = await table.get(result.id);
  if (!local) return;
  const editedSince = fingerprint(local) !== fingerprint(sent);
  const key = `${result.table}:${result.id}`;

  if (result.status === 'applied') {
    await table.update(result.id, editedSince
      ? { base_version: result.version, version: Math.max(local.version || 0, result.version + 1) }
      : { base_version: result.version, version: result.version, sync_status: 'synced' });
    await db.sync_issues.delete(key);
    return;
  }

  await db.sync_issues.put({
    key,
    table: result.table,
    record_id: result.id,
    status: result.status,
    reason: result.reason,
    record: local,
    server: result.server || null,
    created_at: new Date().toISOString()
  });
  if (result.server) {
    await putRemote(result.table, result.server);
  } else {
    await table.update(result.id, { sync_status: 'rejected' });
  }
}

async function putRemote(table, row) {
  if (row.deleted_at && REMOVED_WHEN_DELETED.has(table)) {
    await db.table(table).delete(row.id);
  } else {
    await db.table(table).put({ ...row, sync_status: 'synced', base_version: row.version || 0 });
  }
}

/** Save one response: results, new records, stock totals and position all succeed or none do. */
async function applyResponse(response, sent) {
  await db.transaction('rw', [...SYNC_TABLES, 'onhand_cache', 'sync_meta', 'sync_issues'], async () => {
    const sentByKey = new Map(sent.map(({ table, row }) => [`${table}:${row.id}`, row]));
    for (const result of response.results || []) {
      const row = sentByKey.get(`${result.table}:${result.id}`);
      if (row) await applyResult(result, row);
    }
    for (const table of SYNC_TABLES) {
      const rows = response.updates?.[table] || [];
      if (rows.length === 0) continue;
      const locals = await db.table(table).bulkGet(rows.map(row => row.id));
      for (const [i, row] of rows.entries()) {
        // An unsent edit stays; the next push finds out whether it conflicts
        if (locals[i]?.sync_status !== 'pending') await putRemote(table, row);
      }
    }
    if (response.inventory_snapshot) await LedgerRepository.setCacheFromSnapshot(response.inventory_snapshot);
    await db.sync_meta.put({ key: 'cursor', value: response.cursor });
  });
}

export const SyncService = {
  isSyncing: false,
  syncIntervalId: null,
  current: null,
  again: false,

  async startSyncLoop(intervalMs = 30000) {
    if (this.syncIntervalId !== null) return;
    const sync = () => this.sync();
    this.onVisible = () => { if (document.visibilityState === 'visible') this.sync(); };
    this.syncIntervalId = setInterval(sync, intervalMs);
    this.onOnline = sync;
    window.addEventListener('online', this.onOnline);
    document.addEventListener('visibilitychange', this.onVisible);
    await this.sync();
  },

  stopSyncLoop() {
    if (this.syncIntervalId !== null) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = null;
      window.removeEventListener('online', this.onOnline);
      document.removeEventListener('visibilitychange', this.onVisible);
    }
  },

  /** Sync now. A call during a running sync adds another round, so its changes are included. */
  sync() {
    if (this.current) {
      this.again = true;
      return this.current;
    }
    this.current = (async () => {
      try {
        do {
          this.again = false;
          await this.runExclusive();
        } while (this.again && !syncError.value);
      } finally {
        this.current = null;
      }
    })();
    return this.current;
  },

  /** Only one tab syncs at a time; the others pick the result up from the shared database. */
  async runExclusive() {
    if (!navigator.locks) return this.runOnce();
    return navigator.locks.request(`brewledger-sync:${db.name}`, () => this.runOnce());
  },

  async runOnce() {
    const session = await AuthService.getSession();
    if (!session || !session.token) return;
    // Another tab signed in to a different account; never send this one's changes as theirs
    if (!isDatabaseFor(session.orgId, session.userId)) return;
    const database = db;

    this.isSyncing = true;
    isSyncing.value = true;
    try {
      await importLegacyDatabase(session.orgId);
      const deviceId = await getCopyId();
      const pending = await collectPending();
      let response;
      do {
        const batch = pending.splice(0, PUSH_SIZE);
        const changes = {};
        for (const { table, row } of batch) (changes[table] ||= []).push(row);
        ({ data: response } = await axios.post(`${API_BASE_URL}/sync`, {
          deviceId,
          changes: batch.length ? changes : undefined,
          cursor: await getMeta('cursor', 0)
        }, {
          headers: { Authorization: `Bearer ${session.token}` },
          timeout: 60000
        }));
        if (database !== db) return; // signed in to another account meanwhile
        await applyResponse(response, batch);
      } while (pending.length > 0 || response.hasMore);

      const { orgStatus } = response;
      if (orgStatus && localStorage.getItem('token') === session.token) {
        // Not the copy from the start of this sync: settings may have been changed since
        await AuthService.setSession({ ...(await AuthService.getSession()), ...orgStatus });
        await useSession().refreshSession();
      }
      syncError.value = null;
      isOffline.value = false;
      lastSyncTimestamp.value = response.serverTimestamp || new Date().toISOString();
      incrementSyncTrigger();
    } catch (e) {
      console.error('Sync failed', e);
      syncError.value = e.response?.data?.error || e.message;
      isOffline.value = !!e.isAxiosError && !e.response;
      if (e.response?.status === 401) await AuthService.endSession(session.token);
    } finally {
      this.isSyncing = false;
      isSyncing.value = false;
      await this.refreshCounts();
    }
  },

  async refreshCounts() {
    try {
      pendingCount.value = await SyncRepository.countPending();
      issueCount.value = await db.sync_issues.count();
    } catch (e) {
      console.warn('Could not count unsent changes', e);
    }
  }
};
