# Studio / Admin sign-in hardening

The release uses a shared durable rate-limiting RPC (apply its migration before deployment) and the existing private document store. Sign-in will fail closed if its security checks or session storage are unavailable. Guests do not read the session store.

- Existing Studio access code remains the first factor. The 15-minute per-network budget is 7 admitted attempts, with an installation-wide cap of 60. The server verifies a trusted proxy address (IPv6 grouped by /64); missing addresses use a single limited bucket. Cookies, browser IDs, and user-controlled forwarded headers cannot reset this budget. Rate counters store keyed digests, not raw addresses. Exhausted buckets reset at the window boundary.
- Sessions last at most 2 hours. A successful login issues a new signed random cookie and registers only a keyed identifier and expiry in a server-side private record. Logout revokes the registered session. Old-format cookies require a new login; rotating the access code, session signing secret, or MFA configuration also invalidates older sessions. The store retains at most 32 current sessions; expired sessions are pruned on changes. Failed/forged tokens do not access private storage.
- Existing owner access is preserved when second-factor environment variables have **not** been configured. Authenticator MFA is implemented but **not enabled** until the owner enrolls it.

## Enable authenticator MFA without sharing a secret

1. In a trusted local password manager/authenticator, create a unique random base32 TOTP secret of at least 160 bits (at least 32 unpadded base32 characters). Configure the authenticator for six digits, SHA-1, and 30-second time steps. Keep the backup securely offline or in the owner's password manager. Do not paste secrets into chat, issues, source code, or logs.
2. In the Aempy production Vercel environment, add **STUDIO_TOTP_SECRET** as a sensitive server-only variable using that exact base32 value, and **STUDIO_MFA_REQUIRED=yes** as a server-only configuration. Set both before redeploying. A malformed seed or required flag with no seed fails closed. Keep the current STUDIO_ACCESS_CODE and STUDIO_SESSION_SECRET unless deliberately rotating them; use a strong unique randomly generated access code and high-entropy signing secret in the long term. Never prefix these secrets with NEXT_PUBLIC_.
3. Deploy, sign into /login?next=admin using the access code and the current authenticator code. A successful code is consumed once, even across browsers or concurrent requests; allow a new authenticator time step before testing sign-in again. Confirm anonymous admin requests remain denied. Verify older deployment URLs remain protected by Vercel deployment protection.
4. If the device is lost, recover the offline backup or deliberately rotate the second-factor secret through the owner's Vercel account. There is no email-based fallback or public enrollment endpoint. Do not unset the required flag as a routine recovery shortcut.

This is appropriate for the current single-owner administration. For multiple administrators, migrate to identity-bound individual staff accounts with allowlisted immutable identities, per-account MFA, individual audit attribution, and separate role scopes before granting staff access.

The security migration and synthetic tests are independent of live payments; no payment, private media, or existing account records are altered. The rollout does **not** require a paid plan.
