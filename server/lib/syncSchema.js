/**
 * Synced tables and their change sequence.
 *
 * Every insert or update takes the next number from sync_state, so a client can ask for
 * "everything after N" and never miss a row. Triggers assign it, which covers writes made outside
 * the sync endpoint (registration, imports, QuickBooks, migrations) as well.
 */

/** Table name -> entity type, in the order pushed changes are applied (parents first). */
const SYNC_TABLES = {
  items: 'item',
  locations: 'location',
  batches: 'batch',
  count_sessions: 'count_session',
  ledger_entries: 'ledger',
  vessels: 'vessel',
  categories: 'category',
  batch_additions: 'batch_addition',
  batch_readings: 'batch_reading',
  packaging_runs: 'packaging_run',
  variance_events: 'variance_event',
  par_levels: 'par_level',
  allocations: 'allocation',
  recipes: 'recipe',
  recipe_items: 'recipe_item',
  milestone_templates: 'milestone_template',
  batch_milestones: 'batch_milestone',
  batch_locations: 'batch_location',
  batch_volume_adjustments: 'batch_volume_adjustment',
  batch_volume_snapshots: 'batch_volume_snapshot',
  batch_location_transfers: 'batch_location_transfer',
  batch_step_logs: 'batch_step_log',
};

const exec = (db, sql) => new Promise((resolve, reject) => {
  db.exec(sql, (err) => (err ? reject(err) : resolve()));
});
const columns = (db, table) => new Promise((resolve, reject) => {
  db.all(`PRAGMA table_info(${table})`, (err, rows) => (err ? reject(err) : resolve(rows.map((r) => r.name))));
});

/** Idempotent: safe to run on every start, and numbers rows that predate it. */
async function ensureSyncSchema(db) {
  await exec(db, `
    CREATE TABLE IF NOT EXISTS sync_state (id INTEGER PRIMARY KEY CHECK (id = 1), seq INTEGER NOT NULL);
    INSERT OR IGNORE INTO sync_state (id, seq) VALUES (1, 0);
  `);
  for (const table of Object.keys(SYNC_TABLES)) {
    if (!(await columns(db, table)).includes('seq')) {
      await exec(db, `ALTER TABLE ${table} ADD COLUMN seq INTEGER`);
    }
    const assign = `BEGIN
        UPDATE sync_state SET seq = seq + 1 WHERE id = 1;
        UPDATE ${table} SET seq = (SELECT seq FROM sync_state WHERE id = 1) WHERE id = NEW.id;
      END`;
    await exec(db, `
      CREATE INDEX IF NOT EXISTS idx_${table}_org_seq ON ${table}(org_id, seq);
      CREATE TRIGGER IF NOT EXISTS trg_${table}_seq_insert AFTER INSERT ON ${table} ${assign};
      CREATE TRIGGER IF NOT EXISTS trg_${table}_seq_update AFTER UPDATE OF data, server_updated_at ON ${table} ${assign};
      UPDATE ${table} SET server_updated_at = server_updated_at WHERE seq IS NULL;
    `);
  }
}

module.exports = { SYNC_TABLES, ensureSyncSchema };
