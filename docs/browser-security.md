# Browser security policy

The site sends its response policy from `next.config.ts`; it does not rely on a
JavaScript shim, and all visitors receive it before a page can execute. This is
defense in depth, not a substitute for authentication, output escaping,
database access controls, upload handling or dependency updates.

## Enforced today

- Framing denied (`frame-ancestors 'none'` and `X-Frame-Options: DENY`),
  MIME sniffing disabled, unused camera/mic/location/device/payment permissions
  disabled, and framework branding header removed. Vercel supplies HTTPS/HSTS.
- Cross-origin referrers are limited to the site origin, preserving the
  YouTube embed integration. Private login, operational review, report and
  attachment routes use no-referrer.
- CSP defaults to same-origin resources, disallows object/embed plugins and
  base URL changes, restricts form submission to the same origin, and limits
  scripts to same-origin resources and the official YouTube player origins.
  Production does not allow dynamic code evaluation. YouTube frames, current
  reviewed catalog image origins, Steam trailer CDN, data/blob previews and
  the exact configured Supabase project are expressly allowed. There is no
  broad HTTPS script/connect allowlist or third-party telemetry endpoint.
- Script-free admin, review and report forms have a stricter, script-denying
  policy. Only the legacy support/game-submission forms retain inline style
  permission. Serving attachments retains the restrictive sandbox. The
  React-based Studio landing and dashboard still use the compatibility policy.

## Remaining inline-script migration

The public gallery has inline bootstraps and event attributes. Next also emits
inline hydration scripts. Enforcing a fully inline-free policy without
migrating these would disable account login and navigation. Therefore
`script-src 'unsafe-inline'` is deliberately retained in the compatibility
policy. CSP cannot reliably stop every reflected/stored inline-script sink
until this final allowance is removed.

A parallel stricter report-only policy removes inline-script permission and
sets `script-src-attr 'none'`. Reports are local browser diagnostics only;
there is no reporting endpoint, so visitor URLs or violation content are not
transmitted to a new service.

Suggested migration:
1. Replace gallery HTML's inline event attributes with event listeners in
   same-origin scripts. Keep untrusted input out of script contexts.
2. Move static bootstraps into local scripts, or serialize data into safely
   escaped non-executable JSON script elements.
3. Add per-response nonces (or hashes for genuinely static script content)
   for any remaining server-generated script and Next hydration; apply
   nonces to both the response and request framework integration. Do not reuse
   static nonces or cache nonce-bearing private HTML across requests.
4. Verify every page with a nonce/hash policy and remove all inline allowances
   from the enforced script directives. Repeat CSP checks on each new content
   or integration source; never add a broad script origin to silence warnings.

## Checks

`node tests/browser-security.cjs` validates the actual Next header matcher,
private policy overrides and the catalog artwork/trailer allowlist.
`python tests/browser-security-policy.py` uses Chromium with intercepted
synthetic resources to prove the public rules allow local content, approved
YouTube and exact Supabase calls while blocking unapproved scripts, frames,
requests, form submissions and eval. It also verifies script execution is
denied on an admin form. All test requests stay in fixtures (no live writes).

After each deployment, check response headers on the real public and protected
routes and rerun the mobile Home, account, Discover, preview and sign-in flows.
New external artwork in source-controlled catalogs should receive an explicit
reviewed image-origin exception, not arbitrary third-party script or API access.
