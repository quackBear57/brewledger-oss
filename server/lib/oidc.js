/**
 * Optional sign-in through an OpenID Connect provider such as Authentik.
 *
 * The server does the code exchange (with PKCE), so provider tokens never reach the browser.
 * BrewLedger's own session is handed to the page through a one-time code in an HttpOnly cookie,
 * never in the URL.
 */
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const rateLimit = require('express-rate-limit');
const { ROLES } = require('./memberships');

const COOKIE_PATH = '/api/auth/oidc';
const FLOW_COOKIE = 'brewledger_oidc';
const HANDOFF_COOKIE = 'brewledger_oidc_done';
const FLOW_SECONDS = 10 * 60;
const HANDOFF_SECONDS = 60;

const isTrue = (value) => String(value || '').trim().toLowerCase() === 'true';

/** Settings from the environment, or null when sign-in through a provider is off. */
function readOidcConfig(env = process.env) {
  const required = ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'OIDC_REDIRECT_URI'];
  const missing = required.filter((key) => !env[key]?.trim());
  if (missing.length === required.length) return null;
  if (missing.length) {
    console.error(`[oidc] Off: ${missing.join(', ')} not set`);
    return null;
  }
  return {
    issuer: env.OIDC_ISSUER.trim(),
    clientId: env.OIDC_CLIENT_ID.trim(),
    clientSecret: env.OIDC_CLIENT_SECRET.trim(),
    redirectUri: env.OIDC_REDIRECT_URI.trim(),
    name: env.OIDC_PROVIDER_NAME?.trim() || 'Authentik',
    scopes: env.OIDC_SCOPES?.trim() || 'openid profile email',
    groupsClaim: env.OIDC_GROUPS_CLAIM?.trim() || 'groups',
    trustEmail: isTrue(env.OIDC_TRUST_EMAIL),
    passwordLogin: !env.PASSWORD_LOGIN?.trim() || isTrue(env.PASSWORD_LOGIN),
  };
}

async function ensureOidcSchema(db) {
  await new Promise((resolve, reject) => db.exec(`
    CREATE TABLE IF NOT EXISTS user_identities (
      issuer TEXT NOT NULL,
      subject TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      groups TEXT NOT NULL DEFAULT '[]',
      last_login_at TEXT NOT NULL,
      PRIMARY KEY (issuer, subject)
    );
    CREATE INDEX IF NOT EXISTS idx_user_identities_user ON user_identities(user_id);
    CREATE TABLE IF NOT EXISTS group_mappings (
      org_id TEXT NOT NULL REFERENCES orgs(id),
      group_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
      PRIMARY KEY (org_id, group_name)
    );`, (e) => (e ? reject(e) : resolve())));
}

/** A failure the person can do something about; `code` picks the text on the sign-in page. */
class SignInError extends Error {
  constructor(code) { super(code); this.code = code; }
}

function readCookie(req, name) {
  const match = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function groupsFrom(claims, claim) {
  const value = claims[claim];
  const list = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  return [...new Set(list.filter((g) => typeof g === 'string' && g))];
}

function registerOidc(app, oidc, { run, get, all, memberships, startSession, openingBrewery, authMiddleware, requireAdmin }) {
  const secure = oidc.redirectUri.startsWith('https:');
  const appUrl = new URL(oidc.redirectUri).origin;
  const cookie = (maxAge) => ({ httpOnly: true, sameSite: 'lax', secure, path: COOKIE_PATH, maxAge: maxAge * 1000 });
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 150, message: { error: 'Too many sign-in attempts, please try again later' } });
  const handoffs = new Map(); // one-time code -> { userId, expires }

  /** Provider details, fetched on first use so BrewLedger starts even while the provider is down. */
  let connecting;
  const connect = () => {
    connecting ||= (async () => {
      const client = await import('openid-client');
      const issuer = new URL(oidc.issuer);
      const options = issuer.protocol === 'http:' ? { execute: [client.allowInsecureRequests] } : undefined;
      return { client, config: await client.discovery(issuer, oidc.clientId, oidc.clientSecret, undefined, options) };
    })().catch((e) => { connecting = undefined; throw e; });
    return connecting;
  };

  /** Give the person exactly the access their groups map to. Access added by an admin is separate. */
  const applyGroups = async (userId) => {
    const identities = await all('SELECT groups FROM user_identities WHERE user_id = ?', [userId]);
    const groups = new Set(identities.flatMap((i) => JSON.parse(i.groups)));
    const wanted = new Map();
    for (const m of await all('SELECT org_id, group_name, role FROM group_mappings')) {
      if (groups.has(m.group_name) && wanted.get(m.org_id) !== 'admin') wanted.set(m.org_id, m.role);
    }
    const current = await all("SELECT org_id FROM memberships WHERE user_id = ? AND source = 'sso'", [userId]);
    for (const { org_id: orgId } of current) {
      if (!wanted.has(orgId)) await memberships.remove(orgId, userId, 'sso');
    }
    for (const [orgId, role] of wanted) await memberships.set(orgId, userId, role, 'sso');
  };

  /** The BrewLedger account for a provider identity: linked before, matched by email, or new. */
  const findOrCreateUser = async (claims) => {
    const linked = await get(`SELECT u.* FROM user_identities i JOIN users u ON u.id = i.user_id
      WHERE i.issuer = ? AND i.subject = ? AND COALESCE(u.deleted, 0) = 0`, [claims.iss, claims.sub]);
    const name = claims.name || claims.preferred_username || '';
    // An unproven address must not reach someone else's account, or reserve it for later
    const email = claims.email && (claims.email_verified === true || oidc.trustEmail) ? claims.email.trim() : null;
    const sameEmail = claims.email ? await get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [claims.email.trim()]) : null;
    if (linked) {
      if (email && !linked.email && !sameEmail) await run('UPDATE users SET email = ? WHERE id = ?', [email, linked.id]);
      return linked;
    }
    if (sameEmail && !sameEmail.deleted) {
      if (!email) throw new SignInError('email_unverified');
      return sameEmail;
    }
    if (sameEmail && email) {
      await run('UPDATE users SET deleted = 0, password_hash = NULL, name = ? WHERE id = ?', [name, sameEmail.id]);
      return { ...sameEmail, deleted: 0, name };
    }
    const id = uuidv4();
    await run('INSERT INTO users (id, email, created_at, name) VALUES (?, ?, ?, ?)', [id, email, new Date().toISOString(), name]);
    return { id, email, name };
  };

  app.get('/api/auth/oidc/login', limiter, async (req, res) => {
    try {
      const { client, config } = await connect();
      const flow = { state: client.randomState(), nonce: client.randomNonce(), verifier: client.randomPKCECodeVerifier() };
      const url = client.buildAuthorizationUrl(config, {
        redirect_uri: oidc.redirectUri,
        scope: oidc.scopes,
        state: flow.state,
        nonce: flow.nonce,
        code_challenge: await client.calculatePKCECodeChallenge(flow.verifier),
        code_challenge_method: 'S256',
        // After signing out here, ask who is signing in rather than reusing the provider's session
        ...(req.query.ask ? { prompt: 'login' } : {}),
      });
      res.cookie(FLOW_COOKIE, JSON.stringify(flow), cookie(FLOW_SECONDS));
      res.set('Cache-Control', 'no-store').redirect(url.href);
    } catch (e) {
      console.error('[oidc] could not start sign-in:', e.message);
      res.redirect(`${appUrl}/login?sso_error=unavailable`);
    }
  });

  app.get('/api/auth/oidc/callback', limiter, async (req, res) => {
    const fail = (code) => res.redirect(`${appUrl}/login?sso_error=${code}`);
    res.set('Cache-Control', 'no-store');
    try {
      const flow = JSON.parse(readCookie(req, FLOW_COOKIE) || 'null');
      res.clearCookie(FLOW_COOKIE, { path: COOKIE_PATH });
      if (!flow) return fail('expired');
      if (req.query.error) {
        console.warn('[oidc] provider refused sign-in:', String(req.query.error));
        return fail('denied');
      }

      const { client, config } = await connect();
      const callbackUrl = new URL(oidc.redirectUri);
      callbackUrl.search = new URL(req.originalUrl, appUrl).search;
      const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
        pkceCodeVerifier: flow.verifier,
        expectedState: flow.state,
        expectedNonce: flow.nonce,
        idTokenExpected: true,
      });
      let claims = tokens.claims();
      if ((claims[oidc.groupsClaim] === undefined || !claims.email) && config.serverMetadata().userinfo_endpoint) {
        claims = { ...await client.fetchUserInfo(config, tokens.access_token, claims.sub), ...claims };
      }
      if (claims[oidc.groupsClaim] === undefined) console.warn(`[oidc] no "${oidc.groupsClaim}" claim received; treating as no groups`);

      const user = await findOrCreateUser(claims);
      await run(`INSERT INTO user_identities (issuer, subject, user_id, groups, last_login_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (issuer, subject) DO UPDATE SET user_id = excluded.user_id, groups = excluded.groups, last_login_at = excluded.last_login_at`,
      [claims.iss, claims.sub, user.id, JSON.stringify(groupsFrom(claims, oidc.groupsClaim)), new Date().toISOString()]);
      await applyGroups(user.id);
      if (!(await openingBrewery(user))) return fail('no_access');

      for (const [code, h] of handoffs) if (h.expires < Date.now()) handoffs.delete(code);
      const code = crypto.randomBytes(32).toString('hex');
      handoffs.set(code, { userId: user.id, expires: Date.now() + HANDOFF_SECONDS * 1000 });
      res.cookie(HANDOFF_COOKIE, code, cookie(HANDOFF_SECONDS));
      res.redirect(`${appUrl}/login?sso=1`);
    } catch (e) {
      if (e instanceof SignInError) return fail(e.code);
      console.error('[oidc] sign-in failed:', e.code || '', e.message);
      fail('failed');
    }
  });

  /** The sign-in page collects its session here, once. */
  app.post('/api/auth/oidc/session', limiter, async (req, res) => {
    try {
      const code = readCookie(req, HANDOFF_COOKIE);
      const handoff = code && handoffs.get(code);
      handoffs.delete(code);
      res.clearCookie(HANDOFF_COOKIE, { path: COOKIE_PATH });
      if (!handoff || handoff.expires < Date.now()) return res.status(401).json({ error: 'Sign-in expired. Try again.' });
      const user = await get('SELECT * FROM users WHERE id = ?', [handoff.userId]);
      const orgId = await openingBrewery(user);
      if (!orgId) return res.status(403).json({ error: 'You are not a member of any brewery. Ask an admin to add you.' });
      res.set('Cache-Control', 'no-store').json(await startSession(user, orgId));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Server error' });
    }
  });

  const mappingsOf = (orgId) => all('SELECT group_name AS "group", role FROM group_mappings WHERE org_id = ? ORDER BY group_name COLLATE NOCASE', [orgId]);

  /** Would anyone still be an admin of this brewery with these mappings? */
  const keepsAnAdmin = async (orgId, mappings) => {
    const manual = await get(`SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.org_id = ? AND m.source = 'manual' AND m.role = 'admin' AND COALESCE(u.deleted, 0) = 0`, [orgId]);
    if (manual) return true;
    const adminGroups = new Set(mappings.filter((m) => m.role === 'admin').map((m) => m.group));
    const identities = await all('SELECT groups FROM user_identities');
    return identities.some((i) => JSON.parse(i.groups).some((g) => adminGroups.has(g)));
  };

  /** Applies to people who have signed in before, using the groups they had then. */
  const saveMapping = async (orgId, group, role) => {
    const others = (await mappingsOf(orgId)).filter((m) => m.group !== group);
    if (!(await keepsAnAdmin(orgId, role ? [...others, { group, role }] : others))) return false;
    if (role) {
      await run(`INSERT INTO group_mappings (org_id, group_name, role) VALUES (?, ?, ?)
        ON CONFLICT (org_id, group_name) DO UPDATE SET role = excluded.role`, [orgId, group, role]);
    } else {
      await run('DELETE FROM group_mappings WHERE org_id = ? AND group_name = ?', [orgId, group]);
    }
    // Only people in this group, so another mapping's change does not restore someone an admin removed
    const affected = (await all('SELECT user_id, groups FROM user_identities')).filter((i) => JSON.parse(i.groups).includes(group));
    for (const userId of new Set(affected.map((i) => i.user_id))) await applyGroups(userId);
    return true;
  };

  const mappingRoute = (handler) => async (req, res) => {
    try {
      await handler(req, res);
    } catch (e) {
      console.error('[oidc] group mapping failed:', e);
      res.status(500).json({ error: 'Server error' });
    }
  };
  const NO_ADMIN = { error: 'That would leave the brewery without an admin' };

  app.get('/api/group-mappings', authMiddleware, requireAdmin, mappingRoute(async (req, res) => {
    res.json({ mappings: await mappingsOf(req.user.orgId) });
  }));

  app.put('/api/group-mappings', authMiddleware, requireAdmin, mappingRoute(async (req, res) => {
    const group = typeof req.body?.group === 'string' ? req.body.group.trim() : '';
    if (!group || !ROLES.includes(req.body.role)) return res.status(400).json({ error: 'Enter a group and choose a role' });
    if (!(await saveMapping(req.user.orgId, group, req.body.role))) return res.status(400).json(NO_ADMIN);
    res.json({ mappings: await mappingsOf(req.user.orgId) });
  }));

  app.delete('/api/group-mappings/:group', authMiddleware, requireAdmin, mappingRoute(async (req, res) => {
    if (!(await saveMapping(req.user.orgId, req.params.group, null))) return res.status(400).json(NO_ADMIN);
    res.json({ mappings: await mappingsOf(req.user.orgId) });
  }));
}

module.exports = { readOidcConfig, ensureOidcSchema, registerOidc };
