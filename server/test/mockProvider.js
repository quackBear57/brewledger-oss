/** A small OpenID provider laid out like Authentik (issuer /application/o/<slug>/). Signs in whoever `person` is. */
const http = require('http');
const crypto = require('crypto');

const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

async function startProvider({ port = 0, host = '127.0.0.1', publicHost = '127.0.0.1' } = {}) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const codes = new Map();
  const provider = { person: null, seen: [], claimsIn: 'id_token', tamper: null };
  const json = (res, body, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, provider.issuer);
    if (url.pathname.endsWith('/.well-known/openid-configuration')) {
      const at = (path) => new URL(path, provider.issuer).href;
      return json(res, {
        issuer: provider.issuer, authorization_endpoint: at('/application/o/authorize/'), token_endpoint: at('/application/o/token/'),
        userinfo_endpoint: at('/application/o/userinfo/'), jwks_uri: at('jwks/'), response_types_supported: ['code'],
        subject_types_supported: ['public'], id_token_signing_alg_values_supported: ['RS256'], code_challenge_methods_supported: ['S256'],
      });
    }
    if (url.pathname.endsWith('/jwks/')) return json(res, { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k', alg: 'RS256', use: 'sig' }] });
    if (url.pathname.endsWith('/authorize/')) {
      const query = Object.fromEntries(url.searchParams);
      provider.seen.push(query);
      const code = crypto.randomUUID();
      codes.set(code, { query, person: provider.person });
      const back = new URL(query.redirect_uri);
      back.search = new URLSearchParams({ code, state: query.state });
      res.writeHead(302, { Location: back.href });
      return res.end();
    }
    if (url.pathname.endsWith('/token/')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const form = new URLSearchParams(body);
      const issued = codes.get(form.get('code'));
      codes.delete(form.get('code'));
      const challenge = crypto.createHash('sha256').update(form.get('code_verifier') || '').digest('base64url');
      if (!issued || challenge !== issued.query.code_challenge || form.get('client_secret') !== 'secret') return json(res, { error: 'invalid_grant' }, 400);
      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: provider.issuer, aud: issued.query.client_id, iat: now, exp: now + 300, nonce: issued.query.nonce, sub: issued.person.sub,
        ...(provider.claimsIn === 'id_token' ? issued.person : {}), ...provider.tamper,
      };
      const input = `${b64({ alg: 'RS256', kid: 'k' })}.${b64(claims)}`;
      const signature = crypto.sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url');
      const accessToken = crypto.randomUUID();
      codes.set(accessToken, issued);
      return json(res, { access_token: accessToken, token_type: 'Bearer', expires_in: 300, id_token: `${input}.${signature}` });
    }
    if (url.pathname.endsWith('/userinfo/')) return json(res, codes.get(req.headers.authorization?.slice(7))?.person || {}, 200);
    return json(res, {}, 404);
  });
  await new Promise((resolve) => server.listen(port, host, resolve));
  provider.issuer = `http://${publicHost}:${server.address().port}/application/o/brewledger/`;
  provider.stop = () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); });
  return provider;
}

module.exports = { startProvider };
