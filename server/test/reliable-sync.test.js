const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { randomUUID } = require('crypto');
const { startServer } = require('./helpers');
const { initDb, connect } = require('../init_db');

let srv, token;
before(async () => { srv = await startServer(); });
after(async () => { await srv.stop(); });
beforeEach(async () => { ({ token } = await srv.registerOrg()); });

const entity = (fields) => ({ id: randomUUID(), version: 1, updated_at: new Date().toISOString(), ...fields });
const push = async (device, changes, cursor = 0) =>
  (await srv.sync(token, changes, { deviceId: device, cursor })).body;
const pullAll = async () => {
  const rows = [];
  let cursor = 0;
  for (;;) {
    const body = await push('reader', undefined, cursor);
    rows.push(...body.updates.ledger_entries);
    cursor = body.cursor;
    if (!body.hasMore) return { rows, body };
  }
};

test('a stale edit is reported as a conflict with the server copy, even with a higher version', async () => {
  const vessel = entity({ name: 'FV-1', type: 'FERMENTER' });
  await push('a', { vessels: [vessel] });
  await push('b', { vessels: [{ ...vessel, name: 'From B', version: 2, base_version: 1 }] });
  const { results } = await push('a', { vessels: [{ ...vessel, name: 'From A', version: 5, base_version: 1 }] });
  assert.equal(results[0].status, 'conflict');
  assert.equal(results[0].server.name, 'From B');
});

test('resending after a lost response is accepted once, with or without further edits', async () => {
  const vessel = entity({ name: 'FV-1', type: 'FERMENTER' });
  await push('a', { vessels: [vessel] });
  const again = await push('a', { vessels: [vessel] });
  assert.deepEqual([again.results[0].status, again.results[0].version], ['applied', 1]);
  const edited = await push('a', { vessels: [{ ...vessel, name: 'Edited', version: 2 }] });
  assert.deepEqual([edited.results[0].status, edited.results[0].version], ['applied', 2]);
});

test('invalid records are rejected with a reason and do not block the rest', async () => {
  const good = entity({ name: 'FV-1', type: 'FERMENTER' });
  const orphan = entity({ type: 'RECEIVE', item_id: 'missing', location_id: 'missing', quantity: 1 });
  const { results } = await push('a', { vessels: [entity({ type: 'FERMENTER' }), good], ledger_entries: [orphan] });
  const byId = Object.fromEntries(results.map((r) => [r.id, r]));
  assert.equal(byId[good.id].status, 'applied');
  assert.match(byId[orphan.id].reason, /item does not exist/);
  assert.equal(results.filter((r) => r.status === 'rejected').length, 2);
});

test('a record id owned by another brewery cannot be read or overwritten', async () => {
  const vessel = entity({ name: 'Theirs', type: 'FERMENTER' });
  await push('a', { vessels: [vessel] });
  const other = await srv.registerOrg('Other');
  const { body } = await srv.sync(other.token, { vessels: [{ ...vessel, name: 'Mine', version: 9 }] }, { cursor: 0 });
  assert.equal(body.results[0].status, 'rejected');
  assert.equal(body.results[0].server, undefined);
  assert.equal((await push('a')).updates.vessels[0].name, 'Theirs');
});

test('a large ledger arrives completely, with stock totals on the last page', async () => {
  const item = entity({ name: 'Malt' });
  const location = entity({ name: 'Store' });
  await push('a', { items: [item], locations: [location] });
  const entries = Array.from({ length: 1500 }, () => entity({
    type: 'RECEIVE', item_id: item.id, location_id: location.id, quantity: 1,
    client_request_id: randomUUID(), created_at: new Date().toISOString(),
  }));
  await push('a', { ledger_entries: entries.slice(0, 1000) });
  await push('a', { ledger_entries: entries.slice(1000) });

  const first = await push('reader');
  assert.equal(first.hasMore, true);
  assert.equal(first.inventory_snapshot, null);
  const { rows, body } = await pullAll();
  assert.equal(new Set(rows.map((r) => r.id)).size, 1500);
  assert.equal(body.inventory_snapshot[0].quantity, 1500);
});

test('simultaneous pushes from several devices do not lose stock movements', async () => {
  const item = entity({ name: 'Hops' });
  const location = entity({ name: 'Cooler' });
  await push('a', { items: [item], locations: [location] });
  await Promise.all(Array.from({ length: 8 }, (_, i) => push(`d${i}`, {
    ledger_entries: [entity({ type: 'RECEIVE', item_id: item.id, location_id: location.id, quantity: 2, client_request_id: randomUUID() })],
  })));
  assert.equal((await push('a')).inventory_snapshot[0].quantity, 16);
});

test('an up-to-date client receives nothing; server-side writes still reach it', async () => {
  const { cursor } = await push('a');
  assert.deepEqual((await push('a', undefined, cursor)).updates.locations, []);
  await srv.request('POST', '/api/locations', { token, body: { name: 'Added by API' } });
  assert.deepEqual((await push('a', undefined, cursor)).updates.locations.map((l) => l.name), ['Added by API']);
});

test('a cursor ahead of a restored database starts over', async () => {
  const body = await push('a', undefined, 10 ** 9);
  assert.ok(body.updates.categories.length > 0);
  assert.ok(body.cursor < 10 ** 9);
});

test('upgrading an existing database numbers its rows, and repeating is harmless', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brewledger-upgrade-'));
  const db = connect(path.join(dir, 'old.sqlite'));
  const sql = (method, text) => new Promise((resolve, reject) => db[method](text, (e, r) => (e ? reject(e) : resolve(r))));
  try {
    await sql('exec', `CREATE TABLE items (id TEXT PRIMARY KEY, org_id TEXT, updated_at TEXT, server_updated_at TEXT, version INTEGER, data TEXT);
      INSERT INTO items VALUES ('1', 'o', 't', 't', 1, '{"id":"1"}'), ('2', 'o', 't', 't', 1, '{"id":"2"}');`);
    await initDb(db);
    await initDb(db);
    assert.deepEqual((await sql('all', 'SELECT seq FROM items ORDER BY id')).map((r) => r.seq), [1, 2]);
    await sql('exec', `UPDATE items SET data = '{}' WHERE id = '1'`);
    assert.equal((await sql('get', `SELECT seq FROM items WHERE id = '1'`)).seq, 3);
  } finally {
    await new Promise((resolve) => db.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
