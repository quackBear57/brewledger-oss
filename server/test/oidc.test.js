const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('crypto');
const { startServer } = require('./helpers');
const { startProvider } = require('./mockProvider');
const { readOidcConfig } = require('../lib/oidc');

let provider, server, settings;
const mail = () => `${randomUUID()}@example.com`;
const someone = (extra) => ({ sub: randomUUID(), name: 'Kim', email: mail(), email_verified: true, groups: [], ...extra });

before(async () => {
  provider = await startProvider();
  settings = {
    issuer: provider.issuer, clientId: 'brewledger', clientSecret: 'secret', redirectUri: 'https://brew.test/api/auth/oidc/callback',
    name: 'Authentik', scopes: 'openid profile email', groupsClaim: 'groups', trustEmail: false, passwordLogin: true,
  };
  server = await startServer({ oidc: settings });
});
after(async () => { await server.stop(); await provider.stop(); });
beforeEach(() => { provider.claimsIn = 'id_token'; provider.tamper = null; });

const fetchApp = (target, path, cookie = '', method = 'GET') => fetch(target.baseUrl + path, { method, redirect: 'manual', headers: { cookie } });
const cookieOf = (res) => (res.headers.getSetCookie()[res.headers.getSetCookie().length - 1] || '').split(';')[0];

/** Go through the whole sign-in as a browser would. */
async function signIn(person, target = server) {
  provider.person = person;
  const start = await fetchApp(target, '/api/auth/oidc/login');
  const back = new URL((await fetch(start.headers.get('location'), { redirect: 'manual' })).headers.get('location'));
  const done = await fetchApp(target, back.pathname + back.search, cookieOf(start));
  const location = new URL(done.headers.get('location'));
  if (location.searchParams.has('sso_error')) return { error: location.searchParams.get('sso_error') };
  const session = await fetchApp(target, '/api/auth/oidc/session', cookieOf(done), 'POST');
  return { location, cookie: cookieOf(done), setCookie: done.headers.getSetCookie().join(), ...(await session.json()) };
}
const map = (org, group, role) => server.request('PUT', '/api/group-mappings', { token: org.token, body: { group, role } });
const breweries = (s) => s.breweries.map((b) => [b.name, b.role]);

test('is off unless every setting is filled in', () => {
  const env = { OIDC_ISSUER: 'https://a/', OIDC_CLIENT_ID: 'b', OIDC_CLIENT_SECRET: 'c', OIDC_REDIRECT_URI: 'https://d/' };
  assert.equal(readOidcConfig({ OIDC_ISSUER: '' }), null);
  assert.equal(readOidcConfig({ ...env, OIDC_CLIENT_ID: '' }), null);
  assert.equal(readOidcConfig(env).passwordLogin, true);
  assert.equal(readOidcConfig({ ...env, PASSWORD_LOGIN: 'false' }).passwordLogin, false);
});

test('groups give access to several breweries, refreshed at each sign-in', async () => {
  const [a, b] = [await server.registerOrg('Alpha'), await server.registerOrg('Beta')];
  await map(a, 'alpha-staff', 'user');
  await map(a, 'alpha-leads', 'admin');
  await map(b, 'beta-staff', 'user');
  const kim = someone({ groups: ['alpha-staff', 'alpha-leads', 'beta-staff', 'unrelated'] });
  const first = await signIn(kim);
  assert.deepEqual(breweries(first), [['Alpha', 'admin'], ['Beta', 'user']]);
  const second = await signIn({ ...kim, groups: ['beta-staff'] });
  assert.deepEqual(breweries(second), [['Beta', 'user']]);
  assert.equal(second.userId, first.userId);
  const old = await server.request('GET', '/api/session', { token: first.token });
  assert.equal(old.status, first.orgId === a.orgId ? 401 : 200, 'losing a group ends open sessions there');
  assert.equal((await signIn({ ...kim, groups: [] })).error, 'no_access');
});

test('no token appears in a URL, cookies are protected, and the hand-off works once', async () => {
  const org = await server.registerOrg();
  await map(org, 'handoff', 'user');
  const session = await signIn(someone({ groups: ['handoff'] }));
  assert.equal(session.location.href, 'https://brew.test/login?sso=1');
  assert.match(session.setCookie, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await fetchApp(server, '/api/auth/oidc/session', session.cookie, 'POST')).status, 401);
  assert.equal(provider.seen.at(-1).code_challenge_method, 'S256');
});

test('access given by an admin survives group changes', async () => {
  const org = await server.registerOrg('Manual');
  const kim = someone({ groups: ['manual-leads'] });
  await map(org, 'manual-leads', 'admin');
  await signIn(kim);
  await server.request('POST', '/api/auth/invite', { token: org.token, body: { email: kim.email } });
  assert.deepEqual(breweries(await signIn({ ...kim, groups: [] })), [['Manual', 'user']]);
});

test('an existing account is linked only by a verified email', async () => {
  const org = await server.registerOrg('Linked');
  const email = mail();
  const { body } = await server.request('POST', '/api/auth/invite', { token: org.token, body: { email, name: 'Sam', password: 'password' } });
  const sam = someone({ email: email.toUpperCase(), email_verified: false });
  assert.equal((await signIn(sam)).error, 'email_unverified');
  assert.equal((await signIn({ ...sam, email_verified: true })).userId, body.userId);
  assert.equal((await signIn(sam)).userId, body.userId, 'stays linked afterwards');

  const trusting = await startServer({ oidc: { ...settings, trustEmail: true } });
  const other = await trusting.registerOrg();
  const added = await trusting.request('POST', '/api/auth/invite', { token: other.token, body: { email, name: 'Sam', password: 'password' } });
  assert.equal((await signIn(sam, trusting)).userId, added.body.userId);
  await trusting.stop();
});

test('an unverified email is not stored, so an invitation to it cannot reach the wrong person', async () => {
  const org = await server.registerOrg();
  await map(org, 'unverified', 'user');
  const kim = someone({ email_verified: false, groups: ['unverified'] });
  const session = await signIn(kim);
  const { body } = await server.request('GET', '/api/users', { token: org.token });
  assert.equal(body.users.find((u) => u.id === session.userId).email, null);
});

test('reads groups from userinfo when the ID token has none', async () => {
  const org = await server.registerOrg('Userinfo');
  await map(org, 'from-userinfo', 'user');
  provider.claimsIn = 'userinfo';
  assert.deepEqual(breweries(await signIn(someone({ groups: ['from-userinfo'] }))), [['Userinfo', 'user']]);
});

test('refuses a wrong nonce, a wrong audience and a missing sign-in cookie', async () => {
  for (const tamper of [{ nonce: 'x' }, { aud: 'another-app' }, { iss: 'https://elsewhere.test/' }]) {
    provider.tamper = tamper;
    assert.equal((await signIn(someone())).error, 'failed', JSON.stringify(tamper));
  }
  const res = await fetchApp(server, '/api/auth/oidc/callback?code=x&state=y');
  assert.match(res.headers.get('location'), /sso_error=expired/);
});

test('changing a mapping applies at once and cannot remove the last admin', async () => {
  const org = await server.registerOrg('Mapped');
  await map(org, 'mapped-leads', 'admin');
  const kim = await signIn(someone({ groups: ['mapped-leads', 'mapped-staff'] }));
  await map(org, 'mapped-staff', 'user');
  assert.equal((await server.request('DELETE', `/api/users/${org.userId}`, { token: kim.token })).status, 200);
  const remove = (group) => server.request('DELETE', `/api/group-mappings/${encodeURIComponent(group)}`, { token: kim.token });
  assert.equal((await remove('mapped-leads')).status, 400);
  assert.equal((await map({ token: kim.token }, 'mapped-leads', 'user')).status, 400);
  assert.equal((await remove('mapped-staff')).status, 200);
  assert.equal((await server.request('GET', '/api/session', { token: kim.token })).body.role, 'admin');
});

test('only admins manage mappings', async () => {
  const org = await server.registerOrg();
  await map(org, 'plain', 'user');
  const kim = await signIn(someone({ groups: ['plain'] }));
  assert.equal((await map({ token: kim.token }, 'plain', 'admin')).status, 403);
  assert.equal((await server.request('GET', '/api/group-mappings', { token: kim.token })).status, 403);
});

test('someone removed by an admin is signed out at once', async () => {
  const org = await server.registerOrg();
  await map(org, 'removable', 'user');
  const kim = await signIn(someone({ groups: ['removable'] }));
  assert.equal((await server.request('DELETE', `/api/users/${kim.userId}`, { token: org.token })).status, 200);
  assert.equal((await server.request('GET', '/api/session', { token: kim.token })).status, 401);
  await map(org, 'unrelated-group', 'user');
  const { body } = await server.request('GET', '/api/users', { token: org.token });
  assert.ok(!body.users.some((u) => u.id === kim.userId), 'changing another mapping does not bring them back');
});

test('someone who only uses the provider cannot be signed in with a password', async () => {
  const org = await server.registerOrg();
  await map(org, 'nopass', 'user');
  const kim = someone({ groups: ['nopass'] });
  await signIn(kim);
  assert.equal((await server.request('POST', '/api/auth/login', { body: { email: kim.email, password: 'null' } })).status, 401);
});

test('password sign-in can be turned off', async () => {
  const open = await startServer({ oidc: settings });
  const org = await open.registerOrg();
  await open.stop();
  const closed = await startServer({ oidc: { ...settings, passwordLogin: false } });
  for (const path of ['login', 'register-org', 'request-password-reset', 'reset-password']) {
    assert.equal((await closed.request('POST', `/api/auth/${path}`, { body: { email: mail(), password: 'password' } })).status, 403, path);
  }
  assert.deepEqual((await closed.request('GET', '/api/config')).body, { selfHosted: false, passwordLogin: false, ssoName: 'Authentik' });
  await closed.stop();
  assert.ok(org.token);
});

test('without a provider nothing changes', async () => {
  const plain = await startServer({ oidc: null });
  assert.deepEqual((await plain.request('GET', '/api/config')).body, { selfHosted: false, passwordLogin: true, ssoName: null });
  assert.equal((await plain.request('GET', '/api/auth/oidc/login')).status, 404);
  assert.ok((await plain.registerOrg()).token);
  await plain.stop();
});
