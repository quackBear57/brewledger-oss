/** Test harness: a real app on an ephemeral port, backed by a throwaway SQLite file. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { randomUUID } = require('crypto');
const createApp = require('../server');
const { initDb } = require('../init_db');

async function startServer(config = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brewledger-test-'));
  const app = createApp({ dbPath: path.join(dir, 'test.sqlite'), ...config });
  await initDb(app.db);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const request = async (method, url, { token, body } = {}) => {
    const res = await fetch(baseUrl + url, {
      method,
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { /* not JSON */ }
    return { status: res.status, headers: res.headers, body: json, text };
  };

  return {
    app,
    baseUrl,
    request,
    async registerOrg(name = 'Test Brewery') {
      const res = await request('POST', '/api/auth/register-org', {
        body: { orgName: name, email: `${randomUUID()}@example.com`, password: 'password', adminName: 'Admin' },
      });
      if (res.status !== 200) throw new Error(`register failed: ${res.text}`);
      return res.body;
    },
    sync(token, changes, extra = {}) {
      return request('POST', '/api/sync', { token, body: { changes, ...extra } });
    },
    async stop() {
      await new Promise((resolve) => server.close(resolve));
      await new Promise((resolve) => app.db.close(resolve));
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

module.exports = { startServer };
