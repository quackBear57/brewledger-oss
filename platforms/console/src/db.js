import Dexie from 'dexie';

/**
 * Each brewery and user has its own database, so one account's unsent work is never uploaded by
 * another. `db` is a live binding: importers always see the currently open database.
 */
export let db;

/** Records exchanged with the server, parents before children. */
export const SYNC_TABLES = [
  'items', 'locations', 'batches', 'count_sessions', 'ledger_entries', 'vessels', 'categories',
  'batch_additions', 'batch_readings', 'packaging_runs', 'variance_events', 'par_levels',
  'allocations', 'recipes', 'recipe_items', 'milestone_templates', 'batch_milestones',
  'batch_locations', 'batch_volume_adjustments', 'batch_volume_snapshots', 'batch_location_transfers',
  'batch_step_logs'
];

const LEGACY_NAME = 'BrewsterConsoleDB';

function createDatabase(name) {
  const database = new Dexie(name);

  database.version(10).stores({
    // Auth & Sync Stores
    auth_state: 'key', // singleton, key='current'

    // Data Stores
    locations: 'id, name, org_id, sync_status',
    items: 'id, name, category, default_location_id, org_id, sync_status',
    batches: 'id, name, batch_date, status, vessel_id, org_id, sync_status', // + planned_volume, planned_volume_unit
    count_sessions: 'id, location_id, status, org_id, sync_status',

    // New Tables for Features
    vessels: 'id, name, type, org_id, sync_status',
    categories: 'id, name, org_id, sync_status',
    batch_additions: 'id, batch_id, item_id, event_type, org_id, sync_status',
    batch_readings: 'id, batch_id, reading_type, org_id, sync_status',
    packaging_runs: 'id, batch_id, org_id, sync_status',
    batch_milestones: 'id, batch_id, milestone_type, org_id, sync_status',

    // Tier 1
    variance_events: 'id, item_id, location_id, count_session_id, reason, org_id, sync_status',
    par_levels: 'id, item_id, location_id, org_id, sync_status',
    allocations: 'id, batch_id, item_id, location_id, org_id, sync_status',

    // Recipes
    recipes: 'id, name, org_id, sync_status',
    recipe_items: 'id, recipe_id, item_id, org_id, sync_status',

    // Ledger - append only
    ledger_entries: 'id, type, item_id, location_id, batch_id, count_session_id, transfer_group_id, reversal_group_id, reversed_of_ledger_id, created_at, org_id, sync_status',

    // Cache
    onhand_cache: '[item_id+location_id], item_id, location_id' 
  });

  // v11-v12: batch_locations, batch_volume_adjustments, etc. (if not present, add)
  database.version(11).stores({
    batches: 'id, name, batch_date, status, org_id, sync_status',
    batch_readings: 'id, batch_id, batch_location_id, reading_type, org_id, sync_status',
    batch_milestones: 'id, batch_id, batch_location_id, milestone_type, org_id, sync_status',
    batch_locations: 'id, parent_batch_id, vessel_id, org_id, sync_status'
  });
  database.version(12).stores({
    batch_volume_adjustments: 'id, batch_location_id, created_at, org_id, sync_status'
  });
  // v13: milestone_templates; batch_milestones use milestone_definition_id
  database.version(13).stores({
    milestone_templates: 'id, org_id, sync_status',
    batch_milestones: 'id, batch_id, batch_location_id, milestone_definition_id, org_id, sync_status'
  });

  // v14: volume snapshots & transfers; richer adjustment index
  database.version(14).stores({
    batch_volume_adjustments: 'id, batch_location_id, derived_from_snapshot_id, created_at, org_id, sync_status',
    batch_volume_snapshots: 'id, batch_location_id, measured_at, org_id, sync_status',
    batch_location_transfers: 'id, source_batch_location_id, parent_batch_id, destination_location_id, destination_vessel_id, org_id, sync_status'
  });

  // v15: vessel location_id (serving tank → location link)
  database.version(15).stores({
    vessels: 'id, name, type, location_id, org_id, sync_status'
  });

  // v16: sync position and edits the server refused
  database.version(16).stores({
    sync_meta: 'key',
    sync_issues: 'key, table'
  });

  database.version(17).stores({
    batch_step_logs: 'id, batch_id, org_id, sync_status'
  }).upgrade((tx) => tx.table('sync_meta').delete('cursor')); // fetch what the previous app version skipped

  return database;
}

/** Whether the open database belongs to this account. False when another tab switched account. */
export const isDatabaseFor = (orgId, userId) => db.name === databaseName(orgId, userId);

const databaseName = (orgId, userId) => (orgId ? `brewledger-${orgId}-${userId || 'user'}` : 'brewledger-signed-out');

/** Switch to the given account's database. Existing data stays on the device. */
export function openDatabaseFor(orgId, userId) {
  const name = databaseName(orgId, userId);
  if (db?.name === name) return db;
  db?.close();
  db = createDatabase(name);
  return db;
}

openDatabaseFor(localStorage.getItem('orgId'), localStorage.getItem('userId'));

/** Delete this person's other brewery databases from the device, keeping any with unsent or refused changes. */
export async function removeSentDatabases(orgIds, userId) {
  for (const orgId of orgIds) {
    const name = databaseName(orgId, userId);
    if (name === db.name || !(await onDevice(name))) continue;
    const other = createDatabase(name);
    const counts = await Promise.all([
      ...SYNC_TABLES.map((table) => other.table(table).where('sync_status').equals('pending').count()),
      other.sync_issues.count()
    ]);
    if (counts.every((n) => n === 0)) await other.delete();
    else other.close();
  }
}

/**
 * Not Dexie.exists: that opens the database, briefly creating it. If the page is left at that
 * moment the browser can keep it locked, and the next page would wait for it before showing anything.
 */
const onDevice = async (name) => (await Dexie.getDatabaseNames()).includes(name);

/**
 * Bring this brewery's rows over from the single database used by earlier versions, including
 * edits that were never sent. Runs once; other breweries' rows are left for their own sign-in.
 */
export async function importLegacyDatabase(orgId) {
  if (!orgId || await db.sync_meta.get('legacy_imported')) return;
  if (await onDevice(LEGACY_NAME)) {
    const legacy = await new Dexie(LEGACY_NAME).open();
    try {
      const present = new Set(legacy.tables.map((t) => t.name));
      const tables = SYNC_TABLES.filter((t) => present.has(t));
      const ours = {};
      for (const table of tables) {
        ours[table] = await legacy.table(table).filter((row) => row.org_id === orgId).toArray();
      }
      await db.transaction('rw', [...tables, 'sync_meta', 'onhand_cache'], async () => {
        for (const table of tables) {
          await db.table(table).bulkPut(ours[table].map((row) => (
            row.sync_status === 'synced' ? { ...row, base_version: row.version || 0 } : row
          )));
        }
        await db.sync_meta.put({ key: 'legacy_imported', value: true });
      });
      let remaining = 0;
      for (const table of tables) {
        await legacy.table(table).bulkDelete(ours[table].map((row) => row.id));
        remaining += await legacy.table(table).count();
      }
      if (remaining === 0) await legacy.delete();
    } finally {
      legacy.close();
    }
  } else {
    await db.sync_meta.put({ key: 'legacy_imported', value: true });
  }
}

// Helper to clear database for reset
export async function resetDatabase() {
  await db.delete();
  await db.open();
}
