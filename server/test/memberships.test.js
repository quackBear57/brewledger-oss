const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('crypto');
const sqlite3 = require('sqlite3');
const { startServer } = require('./helpers');
const { ensureMemberships } = require('../lib/memberships');

let server;
before(async () => { server = await startServer(); });
after(() => server.stop());

const mail = () => `${randomUUID()}@example.com`;
const invite = (token, body) => server.request('POST', '/api/auth/invite', { token, body });
const login = (email, password = 'password') => server.request('POST', '/api/auth/login', { body: { email, password } });
const members = async (token) => (await server.request('GET', '/api/users', { token })).body.users;

async function addUser(admin, extra = {}) {
  const email = mail();
  const { body } = await invite(admin.token, { email, name: 'Sam', password: 'password', ...extra });
  return { email, userId: body.userId, ...(await login(email)).body };
}

test('existing users keep their brewery and role on upgrade, once', async () => {
  const db = new sqlite3.Database(':memory:');
  const exec = (sql) => new Promise((ok, no) => db.exec(sql, (e) => (e ? no(e) : ok())));
  const rows = () => new Promise((ok, no) => db.all('SELECT org_id, user_id, role, source FROM memberships ORDER BY user_id', (e, r) => (e ? no(e) : ok(r))));
  await exec(`CREATE TABLE orgs (id TEXT PRIMARY KEY); CREATE TABLE users (id TEXT PRIMARY KEY, org_id TEXT, role TEXT, created_at TEXT, deleted INTEGER);
    INSERT INTO orgs VALUES ('o'); INSERT INTO users VALUES ('a','o','admin','t',0), ('b','o',NULL,NULL,NULL), ('gone','o','user','t',1);`);
  await ensureMemberships(db);
  assert.deepEqual(await rows(), [
    { org_id: 'o', user_id: 'a', role: 'admin', source: 'manual' },
    { org_id: 'o', user_id: 'b', role: 'user', source: 'manual' },
  ]);
  await exec("DELETE FROM memberships WHERE user_id = 'b'");
  await ensureMemberships(db);
  assert.equal((await rows()).length, 1, 'a later start does not bring removed access back');
  await new Promise((ok) => db.close(ok));
});

test('one person works in two breweries with a different role in each', async () => {
  const [a, b] = [await server.registerOrg('Alpha'), await server.registerOrg('Beta')];
  const sam = await addUser(a);
  assert.deepEqual((await invite(b.token, { email: sam.email, role: 'admin' })).body.existing, true);

  const { body } = await login(sam.email);
  assert.equal(body.orgId, a.orgId);
  assert.deepEqual(body.breweries.map(x => [x.name, x.role]), [['Alpha', 'user'], ['Beta', 'admin']]);
  assert.equal((await server.request('GET', '/api/users', { token: body.token })).status, 403);

  const switched = (await server.request('POST', '/api/session/switch', { token: body.token, body: { orgId: b.orgId } })).body;
  assert.equal(switched.orgId, b.orgId);
  assert.equal(switched.role, 'admin');
  assert.equal((await server.request('GET', '/api/session', { token: body.token })).status, 401, 'the old session ends');
  assert.equal((await members(switched.token)).length, 2);
  assert.equal((await login(sam.email)).body.orgId, b.orgId, 'opens the last brewery used');
});

test('switching needs a membership', async () => {
  const [a, b] = [await server.registerOrg(), await server.registerOrg()];
  assert.equal((await server.request('POST', '/api/session/switch', { token: a.token, body: { orgId: b.orgId } })).status, 403);
});

test('a signed-in person can add a brewery and becomes its admin', async () => {
  const sam = await addUser(await server.registerOrg());
  const { body } = await server.request('POST', '/api/orgs', { token: sam.token, body: { name: 'Second site' } });
  const switched = (await server.request('POST', '/api/session/switch', { token: sam.token, body })).body;
  assert.equal(switched.role, 'admin');
  assert.equal(switched.orgName, 'Second site');
  assert.ok((await server.sync(switched.token, {}, { cursor: 0 })).body.updates.categories.length > 5);
});

test('users cannot do admin actions', async () => {
  const org = await server.registerOrg();
  const sam = await addUser(org);
  for (const [method, url, body] of [
    ['POST', '/api/auth/invite', { email: mail(), name: 'x', password: 'password' }],
    ['PATCH', `/api/users/${org.userId}`, { role: 'user' }],
    ['DELETE', `/api/users/${org.userId}`],
    ['PUT', `/api/orgs/${org.orgId}/brewery-info`, { brewery_name: 'Mine' }],
    ['POST', '/api/billing/cancel-subscription', {}],
    ['POST', '/api/integrations/qbo/disconnect', {}],
  ]) {
    assert.equal((await server.request(method, url, { token: sam.token, body })).status, 403, `${method} ${url}`);
  }
});

test('changing a role takes effect at once, but the last admin stays', async () => {
  const org = await server.registerOrg();
  const sam = await addUser(org);
  const setRole = (id, role, token = org.token) => server.request('PATCH', `/api/users/${id}`, { token, body: { role } });
  assert.equal((await setRole(org.userId, 'user')).status, 400);
  assert.equal((await setRole(sam.userId, 'admin')).status, 200);
  assert.equal((await members(sam.token)).length, 2);
  assert.equal((await setRole(org.userId, 'user', sam.token)).status, 200);
  assert.equal((await server.request('GET', '/api/users', { token: org.token })).status, 403);
});

test('removing someone ends their access here only', async () => {
  const [a, b] = [await server.registerOrg(), await server.registerOrg()];
  const sam = await addUser(a);
  await invite(b.token, { email: sam.email });
  assert.equal((await server.request('DELETE', `/api/users/${sam.userId}`, { token: a.token })).status, 200);
  assert.equal((await server.sync(sam.token, {})).status, 401);
  const again = await login(sam.email);
  assert.equal(again.body.orgId, b.orgId);
  await server.request('DELETE', `/api/users/${sam.userId}`, { token: b.token });
  assert.equal((await login(sam.email)).status, 403);
  assert.equal((await invite(a.token, { email: sam.email })).status, 200, 'can be added back');
});

test("an admin cannot change the email of someone who is also in another brewery", async () => {
  const [a, b] = [await server.registerOrg(), await server.registerOrg()];
  const sam = await addUser(a);
  const rename = () => server.request('PATCH', `/api/users/${sam.userId}`, { token: a.token, body: { name: 'Sam', email: mail() } });
  assert.equal((await rename()).status, 200);
  const current = (await members(a.token)).find(m => m.id === sam.userId).email;
  await invite(b.token, { email: current });
  assert.equal((await rename()).status, 403);
});
