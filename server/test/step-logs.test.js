const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('crypto');
const { startServer } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(() => server.stop());

test('brew day notes reach other devices, and incomplete ones are refused', async () => {
  const { token } = await server.registerOrg();
  const batch = { id: randomUUID(), version: 1, name: 'Ale', status: 'PLANNED' };
  const log = { id: randomUUID(), version: 1, batch_id: batch.id, label: 'Mash', notes: 'Hit 65 C', logged_at: new Date().toISOString() };
  const bad = { id: randomUUID(), version: 1, batch_id: batch.id, label: 'Boil', logged_at: 'yesterday' };
  await server.sync(token, { batches: [batch], batch_step_logs: [log, bad] }, { cursor: 0 });
  const { body } = await server.sync(token, {}, { cursor: 0 });
  assert.deepEqual(body.updates.batch_step_logs.map((l) => [l.id, l.notes]), [[log.id, 'Hit 65 C']]);
});
