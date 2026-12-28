const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('crypto');
const { startServer } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(() => server.stop());

const row = (fields) => ({ id: randomUUID(), version: 1, updated_at: new Date().toISOString(), ...fields });
const deleted = (record) => ({ ...record, version: 2, base_version: 1, deleted_at: new Date().toISOString() });

test('a vessel can be deleted unless a started batch is in it, and takes no batches afterwards', async () => {
  const { token } = await server.registerOrg();
  const vessel = row({ name: 'FV-1', type: 'FERMENTER' });
  const batch = row({ name: 'Ale', status: 'FERMENTING' });
  const split = row({ parent_batch_id: batch.id, vessel_id: vessel.id, current_volume: 5 });
  const push = async (changes) => (await server.sync(token, changes, { cursor: 0 })).body.results.map((r) => [r.table, r.status, r.reason]);

  const setup = await push({ vessels: [vessel], batches: [batch], batch_locations: [split] });
  assert.equal(setup.length, 3);
  const accepted = setup[0][1];

  const [[, refused, reason]] = await push({ vessels: [deleted(vessel)] });
  assert.notEqual(refused, accepted);
  assert.match(reason, /started batch/);

  // Emptying and deleting in one push works, whatever order the device sends them in
  const both = await push({ vessels: [deleted(vessel)], batch_locations: [deleted(split)] });
  assert.ok(both.every(([, status]) => status === accepted), JSON.stringify(both));

  const [[, late, why]] = await push({ batch_locations: [row({ parent_batch_id: batch.id, vessel_id: vessel.id, current_volume: 5 })] });
  assert.notEqual(late, accepted);
  assert.match(why, /deleted/);
});
