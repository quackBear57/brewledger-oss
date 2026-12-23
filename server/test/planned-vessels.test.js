const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('crypto');
const { startServer } = require('./helpers');

let srv, token, vessel;
before(async () => { srv = await startServer(); });
after(async () => { await srv.stop(); });

const entity = (fields) => ({ id: randomUUID(), version: 1, updated_at: new Date().toISOString(), ...fields });
const next = (e, fields) => ({ ...e, ...fields, version: e.version + 1 });
const batch = (name, status) => entity({ name, status });
const split = (b) => entity({ parent_batch_id: b.id, vessel_id: vessel.id, current_volume: 10 });
const pull = async () => (await srv.sync(token)).body.updates;
const find = (rows, e) => rows.find((r) => r.id === e.id);

beforeEach(async () => {
  ({ token } = await srv.registerOrg());
  vessel = entity({ name: 'FV-1', type: 'FERMENTER' });
  await srv.sync(token, { vessels: [vessel] });
});

test('planned batches share a vessel with each other and with a started batch', async () => {
  const batches = [batch('A', 'PLANNED'), batch('B', 'PLANNED'), batch('C', 'Knocked Out')];
  await srv.sync(token, { batches, batch_locations: batches.map(split) });
  assert.equal((await pull()).batch_locations.length, 3);
});

test('a second started batch cannot take the vessel', async () => {
  const a = batch('A', 'Knocked Out');
  const b = batch('B', 'Knocked Out');
  const sa = split(a);
  await srv.sync(token, { batches: [a], batch_locations: [sa] });
  await srv.sync(token, { batches: [b], batch_locations: [split(b)] });
  assert.deepEqual((await pull()).batch_locations.map((s) => s.id), [sa.id]);
});

test('a planned batch cannot start while its vessel is occupied', async () => {
  const a = batch('A', 'Knocked Out');
  const b = batch('B', 'PLANNED');
  await srv.sync(token, { batches: [a, b], batch_locations: [split(a), split(b)] });
  await srv.sync(token, { batches: [next(b, { status: 'Knocked Out' })] });
  assert.equal(find((await pull()).batches, b).status, 'PLANNED');
});

test('finishing one batch and starting the next works in a single sync', async () => {
  const a = batch('A', 'Knocked Out');
  const b = batch('B', 'PLANNED');
  const sa = split(a);
  await srv.sync(token, { batches: [a, b], batch_locations: [sa, split(b)] });
  await srv.sync(token, {
    batches: [next(b, { status: 'Knocked Out' })],
    batch_locations: [next(sa, { deleted_at: new Date().toISOString() })],
  });
  assert.equal(find((await pull()).batches, b).status, 'Knocked Out');
});

test('deleting a batch frees its vessel', async () => {
  const a = batch('A', 'Knocked Out');
  const b = batch('B', 'PLANNED');
  await srv.sync(token, { batches: [a, b], batch_locations: [split(a), split(b)] });
  await srv.sync(token, {
    batches: [next(b, { status: 'Knocked Out' }), next(a, { deleted_at: new Date().toISOString() })],
  });
  assert.equal(find((await pull()).batches, b).status, 'Knocked Out');
});

test('the serving report counts only beer that is in a tank', async () => {
  const a = batch('A', 'Knocked Out');
  const b = batch('B', 'PLANNED');
  await srv.sync(token, { batches: [a, b], batch_locations: [split(a), split(b)] });
  const { body } = await srv.request('GET', '/api/reports/serving', { token });
  assert.match(JSON.stringify(body), /"quantity":10[,}]/);
  assert.doesNotMatch(JSON.stringify(body), /"quantity":20[,}]/);
});
