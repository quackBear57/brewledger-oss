const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('crypto');
const { startServer } = require('./helpers');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv.stop(); });

const entity = (fields) => ({ id: randomUUID(), version: 1, updated_at: new Date().toISOString(), ...fields });

test('sync requires a session', async () => {
  assert.equal((await srv.sync(undefined, {})).status, 401);
});

test('a pushed record comes back on a fresh sync', async () => {
  const { token } = await srv.registerOrg();
  const vessel = entity({ name: 'FV-1', type: 'FERMENTER' });
  await srv.sync(token, { vessels: [vessel] });
  const { body } = await srv.sync(token);
  assert.deepEqual(body.updates.vessels.map((v) => v.id), [vessel.id]);
});

test('one brewery never sees another brewery\'s records', async () => {
  const a = await srv.registerOrg('A');
  const b = await srv.registerOrg('B');
  await srv.sync(a.token, { vessels: [entity({ name: 'FV-A', type: 'FERMENTER' })] });
  const { body } = await srv.sync(b.token);
  assert.deepEqual(body.updates.vessels, []);
});
