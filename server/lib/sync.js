/** Applies changes pushed by a device and collects the changes it has not seen. */
const { isDeepStrictEqual } = require('util');
const { SYNC_TABLES } = require('./syncSchema');

const PAGE_SIZE = 1000;
/** Bookkeeping fields that differ between copies of the same record. */
const LOCAL_FIELDS = ['sync_status', 'base_version', 'server_updated_at', 'last_device_id', 'updated_at', 'org_id'];

const isPlanned = (batch) => (batch.status || 'PLANNED').toUpperCase() === 'PLANNED';
const parse = (json) => { try { return JSON.parse(json); } catch (_) { return null; } };
const content = (entity) => {
  const copy = JSON.parse(JSON.stringify(entity));
  for (const field of LOCAL_FIELDS) delete copy[field];
  return copy;
};

/**
 * Order changes so that parents precede children and vessels are freed before they are filled;
 * finishing one batch and starting the next in the same tank then works within one push.
 */
function orderChanges(changes) {
  const rows = (table) => (Array.isArray(changes[table]) ? changes[table] : []).filter(Boolean).map((entity) => ({ table, entity }));
  const splits = rows('batch_locations');
  const batches = rows('batches');
  const frees = ({ entity }) => !!entity.deleted_at || isPlanned(entity);
  const ordered = {
    batches: [...splits.filter((c) => c.entity.deleted_at), ...batches.filter(frees), ...batches.filter((c) => !frees(c))],
    batch_locations: splits.filter((c) => !c.entity.deleted_at),
  };
  return Object.keys(SYNC_TABLES).flatMap((table) => ordered[table] || rows(table));
}

function createSync({ get, all, run, validateEntity, countActiveLocations, getOrgMaxLocations }) {
  // Checking a version and then writing it takes several statements, so pushes run one at a time.
  let queue = Promise.resolve();
  const exclusive = (fn) => {
    const result = queue.then(fn);
    queue = result.catch(() => {});
    return result;
  };

  /** Rules beyond field validation. Returns a reason to refuse the change, or null. */
  const findProblem = async (type, entity, existing, orgId) => {
    if (type === 'location' && !entity.deleted_at && (!existing || existing.deleted_at)) {
      const max = await getOrgMaxLocations(orgId);
      if (await countActiveLocations(orgId) >= max) return `Location limit reached. Maximum allowed: ${max}`;
    }
    if (type === 'category' && entity.deleted_at) {
      if ((existing?.name || entity.name) === 'Finished Beer' || existing?.is_system === true || entity.is_system === true) {
        return 'This category is required for TTB reporting and cannot be deleted.';
      }
    }
    if (type === 'item' && entity.deleted_at) {
      if ((existing?.category || entity.category) === 'Finished Beer' && (existing?.name || entity.name) === 'Finished Beer') {
        return 'This item is required for TTB reporting and cannot be deleted.';
      }
    }
    if (entity.client_request_id && (type === 'ledger' || type === 'batch_volume_adjustment')) {
      const table = type === 'ledger' ? 'ledger_entries' : 'batch_volume_adjustments';
      const dup = await get(`SELECT id FROM ${table} WHERE client_request_id = ?`, [entity.client_request_id]);
      if (dup && dup.id !== entity.id) return 'This entry was already recorded.';
    }
    const valid = await validateEntity(type, entity, orgId);
    if (valid !== true) return typeof valid === 'string' ? valid : 'This record is incomplete or invalid.';
    return null;
  };

  const store = async (table, type, entity, orgId, now) => {
    const data = JSON.stringify(entity);
    if (type === 'ledger') {
      await run(
        `INSERT INTO ledger_entries
         (id, org_id, item_id, location_id, batch_id, transfer_group_id, reversal_group_id, reversed_of_ledger_id, client_request_id, created_at, server_updated_at, version, data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [entity.id, orgId, entity.item_id, entity.location_id, entity.batch_id || null, entity.transfer_group_id || null,
          entity.reversal_group_id || null, entity.reversed_of_ledger_id || null, entity.client_request_id || null,
          entity.created_at, now, entity.version, data]
      );
      await run(
        `INSERT INTO onhand_cache (org_id, item_id, location_id, quantity, last_updated) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(org_id, item_id, location_id)
         DO UPDATE SET quantity = quantity + excluded.quantity, last_updated = excluded.last_updated`,
        [orgId, entity.item_id, entity.location_id, entity.quantity, now]
      );
    } else if (type === 'batch_volume_adjustment') {
      await run(
        `INSERT OR REPLACE INTO batch_volume_adjustments
         (id, org_id, updated_at, server_updated_at, version, data, client_request_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [entity.id, orgId, entity.updated_at, now, entity.version, data, entity.client_request_id || null]
      );
    } else {
      await run(
        `INSERT OR REPLACE INTO ${table} (id, org_id, updated_at, server_updated_at, version, data) VALUES (?, ?, ?, ?, ?, ?)`,
        [entity.id, orgId, entity.updated_at, now, entity.version, data]
      );
    }
  };

  const applyChange = async (table, incoming, { orgId, deviceId, now }) => {
    const type = SYNC_TABLES[table];
    const result = (status, extra = {}) => ({ table, id: incoming.id, status, ...extra });
    if (typeof incoming.id !== 'string' || !incoming.id) return result('rejected', { reason: 'This record has no id.' });

    const row = await get(`SELECT org_id, version, data FROM ${table} WHERE id = ?`, [incoming.id]);
    if (row && row.org_id !== orgId) return result('rejected', { reason: 'This record id is already in use.' });
    const existing = row ? parse(row.data) : null;
    const currentVersion = row?.version || 0;

    if (row) {
      // The ledger is append-only, so a second copy can only be a retry after a lost response.
      if (type === 'ledger' || isDeepStrictEqual(content(incoming), content(existing || {}))) {
        return result('applied', { version: currentVersion });
      }
      // A device's own earlier write is always an ancestor of its next one, even if it never
      // heard that write was accepted. Clients that send no base_version get the older rule.
      const ownWrite = !!deviceId && existing?.last_device_id === deviceId;
      const stale = incoming.base_version == null
        ? (incoming.version || 0) <= currentVersion
        : incoming.base_version !== currentVersion;
      if (stale && !ownWrite) {
        return result('conflict', { reason: 'Someone else changed this record first.', server: existing });
      }
    }

    const entity = { ...incoming, server_updated_at: now, version: Math.max(incoming.version || 0, currentVersion + 1) };
    delete entity.sync_status;
    delete entity.base_version;
    delete entity.last_device_id;
    if (deviceId) entity.last_device_id = deviceId;
    if (entity.updated_at > now) entity.updated_at = now;

    const problem = await findProblem(type, entity, existing, orgId);
    if (problem) return result('rejected', { reason: problem, ...(existing ? { server: existing } : {}) });

    await store(table, type, entity, orgId, now);
    return result('applied', { version: entity.version });
  };

  const push = (changes, context) => exclusive(async () => {
    const results = [];
    for (const { table, entity } of orderChanges(changes || {})) {
      const result = await applyChange(table, entity, context);
      if (result.status !== 'applied') {
        console.warn(`[sync] ${result.status} ${table} ${result.id}: ${result.reason}`);
      }
      results.push(result);
    }
    return results;
  });

  const emptyUpdates = () => Object.fromEntries(Object.keys(SYNC_TABLES).map((table) => [table, []]));
  const toEntity = (row) => {
    const entity = parse(row.data);
    if (entity) entity.server_updated_at = row.server_updated_at;
    return entity;
  };

  /** One page of changes after the cursor, oldest first across all tables. */
  const pull = async (orgId, cursor) => {
    // Read the upper bound first: a row written during the queries below waits for the next pull.
    const { seq: latest } = await get('SELECT seq FROM sync_state WHERE id = 1');
    // A cursor from the future means the database was restored from a backup: start over.
    const from = cursor > latest ? 0 : cursor;
    const rows = [];
    for (const table of Object.keys(SYNC_TABLES)) {
      const page = await all(
        `SELECT seq, data, server_updated_at FROM ${table} WHERE org_id = ? AND seq > ? AND seq <= ? ORDER BY seq LIMIT ?`,
        [orgId, from, latest, PAGE_SIZE + 1]
      );
      for (const row of page) rows.push({ table, row });
    }
    rows.sort((a, b) => a.row.seq - b.row.seq);
    const page = rows.slice(0, PAGE_SIZE);
    const hasMore = rows.length > PAGE_SIZE;
    const updates = emptyUpdates();
    for (const { table, row } of page) {
      const entity = toEntity(row);
      if (entity) updates[table].push(entity);
    }
    return { updates, hasMore, cursor: hasMore ? page[page.length - 1].row.seq : latest };
  };

  /** Timestamp-based pull for clients that predate cursors. */
  const pullSince = async (orgId, timestamp) => {
    const updates = emptyUpdates();
    for (const table of Object.keys(SYNC_TABLES)) {
      const rows = await all(
        `SELECT data, server_updated_at FROM ${table} WHERE org_id = ?${timestamp ? ' AND server_updated_at > ?' : ''}`
          + (table === 'ledger_entries' ? ' ORDER BY created_at DESC LIMIT 100' : ''),
        timestamp ? [orgId, timestamp] : [orgId]
      );
      updates[table] = rows.map(toEntity).filter(Boolean);
    }
    return { updates, hasMore: false };
  };

  return async function handleSync(req, res) {
    const { changes, cursor, lastSyncTimestamp, deviceId } = req.body || {};
    const { orgId } = req.user;
    const now = new Date().toISOString();
    if (cursor !== undefined && !(Number.isSafeInteger(cursor) && cursor >= 0)) {
      return res.status(400).json({ error: 'Invalid cursor' });
    }

    const results = await push(changes, { orgId, deviceId: typeof deviceId === 'string' ? deviceId : null, now });
    const pulled = cursor === undefined ? await pullSince(orgId, lastSyncTimestamp) : await pull(orgId, cursor);
    const snapshot = pulled.hasMore ? null : await all(
      'SELECT item_id, location_id, quantity FROM onhand_cache WHERE org_id = ?', [orgId]
    );
    const org = await get('SELECT subscription_plan, subscription_status, trial_ends_at FROM orgs WHERE id = ?', [orgId]);

    res.json({
      results,
      ...pulled,
      inventory_snapshot: snapshot,
      serverTimestamp: now,
      orgStatus: org ? {
        subscriptionPlan: org.subscription_plan,
        subscriptionStatus: org.subscription_status,
        trialEndsAt: org.trial_ends_at,
      } : null,
    });
  };
}

module.exports = { createSync, PAGE_SIZE };
