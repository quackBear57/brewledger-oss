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

test('keeps each person\'s hidden pages, and refuses anything that is not a page', async () => {
  const [a, b] = [await server.registerOrg(), await server.registerOrg()];
  const save = (hiddenPages, token = a.token) => server.request('PUT', '/api/session/hidden-pages', { token, body: { hiddenPages } });
  const hidden = async (token) => (await server.request('GET', '/api/session', { token })).body.hiddenPages;
  assert.deepEqual(a.hiddenPages, []);
  assert.equal((await save(['/count', '/losses', '/count'])).status, 200);
  assert.deepEqual(await hidden(a.token), ['/count', '/losses']);
  assert.deepEqual(await hidden(b.token), []);
  for (const bad of ['/count', ['javascript:alert(1)'], [1], Array(51).fill('/count')]) assert.equal((await save(bad)).status, 400);
  assert.equal((await save(['/count'], 'nope')).status, 401);
  assert.equal((await save([])).status, 200);
  assert.deepEqual(await hidden(a.token), []);
});
