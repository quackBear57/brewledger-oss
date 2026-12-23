const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('crypto');
const { startServer } = require('./helpers');

test('a deleted batch reaches other devices and its vessel can be reused', async () => {
  const srv = await startServer();
  try {
    const { token } = await srv.registerOrg();
    const now = new Date().toISOString();
    const entity = (fields) => ({ id: randomUUID(), version: 1, updated_at: now, ...fields });
    const vessel = entity({ name: 'FV-1', type: 'FERMENTER' });
    const batch = entity({ name: 'Pale', status: 'Knocked Out' });
    const split = entity({ parent_batch_id: batch.id, vessel_id: vessel.id, current_volume: 10 });
    const first = await srv.sync(token, { vessels: [vessel], batches: [batch], batch_locations: [split] });
    await new Promise((resolve) => setTimeout(resolve, 5));

    await srv.sync(token, {
      batches: [{ ...batch, version: 2, deleted_at: now }],
      batch_locations: [{ ...split, version: 2, deleted_at: now }],
    });
    const other = (await srv.sync(token, undefined, { lastSyncTimestamp: first.body.serverTimestamp })).body.updates;
    assert.equal(other.batches[0].deleted_at, now);
    assert.equal(other.batch_locations[0].deleted_at, now);

    const reuse = entity({ name: 'Stout', status: 'Knocked Out' });
    const reuseSplit = entity({ parent_batch_id: reuse.id, vessel_id: vessel.id, current_volume: 8 });
    await srv.sync(token, { batches: [reuse], batch_locations: [reuseSplit] });
    const all = (await srv.sync(token)).body.updates;
    assert.ok(all.batch_locations.some((s) => s.id === reuseSplit.id));
  } finally {
    await srv.stop();
  }
});
