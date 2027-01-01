# Advertiser dashboard

The private `/ads` workspace is linked from the account menu and Advertising page, as well as Discover's game and entertainment promotion links. It uses the shared returning-session flow and account birthday verification.

## Drafts and delivery

- Drafts support game sponsorships (direct Steam or itch.io store URL and existing impression packages), video post boosts, planned entertainment sponsorships and planned paid comments. They are stored under the verified account's `game-ad-drafts/<user-id>/campaigns-v1.json` document, in the existing private Supabase advertising table. No schema migration, public row access, or changes to other account data are required.
- A draft is never a paid placement. Advertisers can create, revise, archive or restore drafts; changes use version checks and atomic compare-and-swap. The prior single game ad draft can be copied without deleting it. No external URL is fetched for a draft.
- The results view is from existing confirmed live campaign receipts attributable to that account. Do not invent prior purchase amounts, click totals or advertiser ownership for older rows. New confirmed receipts retain the exact amount and authenticated boost owner. Test-mode records are excluded. Gross confirmed purchases are not a statement of net billing or refunds. If reconciliation is incomplete, display that explicitly.
- Game ad click events use the existing signed placement tickets, adult audience check and browser cookie. They are deduplicated per campaign/browser/UTC day, stored as hashes, and independent of qualified impressions. They are approximate events, not unique people or conversions. Legacy game-ad click counts start with the first tracked event; post boost and paid comment conversion attribution are not measured in this dashboard.

## Launch controls

This release does not enable checkout, charge anyone, approve campaigns or create paid inventory. The existing checkout/reconciliation configuration remains authoritative. When existing live game checkout is available, a game draft can be opened in the existing review-and-checkout screen. Entertainment sponsorship checkout is planned, and paid comment pricing and availability depend on the creator. The dashboard can open an existing boost/comment target; it does not schedule or purchase it.

Before public monetization, reconcile historical Stripe payment and connected-account records, verify provider approval and an end-to-end sandbox payment, transfer, refunds and ledger behavior. Define moderation review for paid creatives and refund/cancellation operations before advertising at scale. No sample metrics should be inserted into production.
