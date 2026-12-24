/** Ported from the former phone app's suite. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers');

let server, org;
const calls = {};
const post = (path, body = {}) => server.request('POST', `/api/billing/${path}`, { token: org.token, body });
const orgStatus = async () => (await server.request('GET', '/api/session', { token: org.token })).body.subscriptionStatus;

before(async () => {
  server = await startServer();
  org = await server.registerOrg();
  server.app.stripe = {
    checkout: { sessions: {
      create: async (config) => { calls.checkout = config; return { url: 'https://stripe.test/checkout' }; },
      retrieve: async () => ({ metadata: { orgId: calls.paidFor }, customer: 'cus_1', subscription: 'sub_1', payment_status: 'paid' }),
    } },
    subscriptions: { cancel: async (id) => { calls.cancelled = id; } },
    billingPortal: { sessions: { create: async (config) => { calls.portal = config; return { url: 'https://stripe.test/portal' }; } } },
  };
});
after(() => server.stop());

test('checkout and the portal return to the web app', async () => {
  assert.equal((await post('create-checkout-session', { returnUrl: 'https://brew.test' })).body.url, 'https://stripe.test/checkout');
  assert.equal(calls.checkout.success_url, 'https://brew.test/billing/success?session_id={CHECKOUT_SESSION_ID}');
  assert.equal((await post('create-portal-session')).status, 400, 'no billing account yet');
});

test("another brewery's payment is refused, its own activates the subscription", async () => {
  calls.paidFor = 'someone-else';
  assert.equal((await post('confirm-subscription', { sessionId: 's' })).status, 403);
  calls.paidFor = org.orgId;
  assert.equal((await post('confirm-subscription', { sessionId: 's' })).status, 200);
  assert.equal(await orgStatus(), 'active');
  await post('create-portal-session', { returnUrl: 'https://brew.test' });
  assert.equal(calls.portal.return_url, 'https://brew.test/settings');
});

test('cancelling during the trial goes back to the trial', async () => {
  assert.equal((await post('cancel-subscription')).body.status, 'trialing');
  assert.equal(calls.cancelled, 'sub_1');
});

test('billing needs a sign-in', async () => {
  assert.equal((await server.request('POST', '/api/billing/cancel-subscription')).status, 401);
});
