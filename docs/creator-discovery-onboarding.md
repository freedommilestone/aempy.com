# Interests and creator follows during onboarding

After sign-in, age confirmation and public identity setup, viewers get an optional two-step setup: select up to eight interests and twelve favorite games, then follow up to twelve real available Aempy channels. Skip is supported; no interests or follows are preselected. Existing users can complete the setup once or revisit it through Account Settings → Edit preferences.

The preferences endpoint verifies the authenticated account and its private age record. It stores only preference IDs and completion state in a private, member-keyed Blob object. Available game IDs are validated against the directory; teen game suggestions and all creator suggestions are drawn from content the account is eligible to view. Channels include actual creator-owned Aempy channels and credited external source channels already represented by real posts; no fabricated accounts or content.

The follow batch uses the existing subscription records and atomic ETag writes. It adds only explicitly selected eligible channels without duplicate subscribers or removing any existing follows. Existing followed channels are marked as such in onboarding. If saving fails, retrying is safe.

The Home feed remains all eligible content. Explicit preferences boost the ranking of exact game aliases, related game genres/platforms, video formats and creator-disclosed AI formats without filtering everything else out. Real followed channels retain their existing ranking boost and Following feed. The preference endpoint returns a compact set of ranking signals, and a same-account cache avoids a blank experience on temporary failures. Account page completion status is a lightweight read. No new navigation menu item is added.

Tests: `node tests/preferences.cjs`, `node tests/subscriptions.cjs`, `python tests/onboarding-browser.py` and the signup/profile/account and age-access regressions. No production account or follow is created by tests.
