# Profile transparency

- Editable public username, display name, channel name and profile picture live in **Account → Account settings → Public profile**.
- Images are cropped and re-encoded locally as a small JPEG; the image endpoint independently checks the format and dimensions. The original upload is not stored.
- The permanent member hash and channel routing key never change. Public display aliases are resolved only for account-owned articles and AI entertainment; third-party YouTube channels remain attributed to their original source.
- New paid comments keep the payment-time name snapshot and link to a stable, separately derived public identity. Legacy comments are preserved without claiming a stable identity that was not recorded.
- An owner-only table plus a protected database trigger creates a public projection with no raw account IDs/email/private details. The four dated change timelines are server-generated. A no-op save does not increment the count. Old usernames remain reserved to the same account; duplicate handles and cross-account writes fail. All dates display in UTC; pre-migration history is unknown and not fabricated.
- Publish the additive migration in the dedicated Aempy Supabase project **before** deploying the code. Test with `tests/profile-transparency-migration.mjs`, `tests/public-profile.cjs`, and `tests/profile-browser.py`. No test account or fake public post is needed in production.
