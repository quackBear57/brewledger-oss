const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers');

let server;
before(async () => { server = await startServer(); });
after(() => server.stop());

test('describes the signed-in user without returning the token', async () => {
  const org = await server.registerOrg('Session Brewery');
  const { status, body } = await server.request('GET', '/api/session', { token: org.token });
  assert.equal(status, 200);
  assert.equal(body.orgId, org.orgId);
  assert.equal(body.orgName, 'Session Brewery');
  assert.equal(body.role, 'admin');
  assert.equal(body.token, undefined);
});

test('refuses an unknown token', async () => {
  assert.equal((await server.request('GET', '/api/session', { token: 'nope' })).status, 401);
});
