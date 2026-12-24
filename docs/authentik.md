# Sign in with Authentik

Optional. With the `OIDC_*` settings empty, BrewLedger uses its own email and password sign-in. Other OpenID Connect providers work too if they send a list of group names.

BrewLedger must be served from the same address as its API (the default Docker setup), over HTTPS.

## 1. In Authentik

1. Create the groups you want, for example `brewery-staff` and `brewery-leads`, and add people to them.
2. Go to **Applications → Applications → New Application**. Choose **OAuth2/OIDC** as the provider type.
3. Set:
   - **Slug:** `brewledger`
   - **Client type:** Confidential
   - **Redirect URI:** `https://brewery.example.com/api/auth/oidc/callback` (your address, matched exactly)
   - **Scopes:** keep `openid`, `profile` and `email`. The default `profile` scope includes group names.
   - **Signing key:** choose a certificate, so ID tokens are signed with RS256.
4. Copy the client ID and secret.
5. To limit who can open BrewLedger at all, bind a group to the application.

### Verified email

BrewLedger links someone's existing account by email only if Authentik says the address is verified. Since version 2025.10 Authentik says it is **not**, unless you change that. If you control the addresses in Authentik, do one of these:

- **In Authentik:** under **Customization → Property Mappings**, add a **Scope Mapping** with scope name `email` and this expression, then use it on the provider instead of the default `email` mapping:

  ```python
  return {"email": request.user.email, "email_verified": True}
  ```

- **In BrewLedger:** set `OIDC_TRUST_EMAIL=true`.

Do not do either if people can change their own email address in Authentik: they could enter a colleague's address and open that account.

## 2. In BrewLedger

Add to `.env` and restart:

```bash
OIDC_ISSUER=https://auth.example.com/application/o/brewledger/
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_REDIRECT_URI=https://brewery.example.com/api/auth/oidc/callback
```

Then sign in with your password as an admin, open **Settings → User Management**, and add each group with a role. A group can be used by several breweries; each brewery's admin sets this for their own.

## How access works

- Groups are read at every sign-in. Someone in several mapped groups gets every matching brewery, with the higher role in each.
- People added by an admin in BrewLedger keep that access whatever their groups say.
- Someone with no matching group and no added access cannot get in.
- Changing a mapping applies at once to people who have signed in before. Changing a group **in Authentik** applies at their next sign-in; sessions last up to 7 days. To cut someone off now, take them out of the group and remove them under **User Management**.
- Keep at least one admin added by hand, so a group change in Authentik cannot leave a brewery without one.

## Turning passwords off

Set `PASSWORD_LOGIN=false` once an admin can sign in through Authentik. This also turns off registration and password resets. New people then only need a mapped group, or an admin adding their email.

If Authentik is down and you need to get in, set it back to `true` and restart. That needs an admin who has a password.

While passwords are on, an account linked to Authentik can still be opened with its old password.

## Problems

| Message | Cause |
|---|---|
| The sign-in service cannot be reached | The server cannot reach `OIDC_ISSUER`, or it does not match the issuer in Authentik exactly, including the final `/` |
| None of your groups has access | No mapped group. Names must match exactly |
| The address has not been verified | See [Verified email](#verified-email) |
| Sign-in failed | See the server log for lines starting with `[oidc]` |
