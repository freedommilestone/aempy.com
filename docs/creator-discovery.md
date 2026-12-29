# Creator discovery and sponsored discussion

## Public saved collections
- Ordinary Save remains a private interaction; it does not publish the saver or a backlink, and existing saves are not migrated or shared.
- From a post's More menu, choose **Add to collection**. The Account sidebar has a **Saved posts** shortcut to the private library, which also links to **My saved collections** at `/collections/manage`. Named collections are private by default; members can select from their own saved library or add an eligible post directly.
- An eligible adult can explicitly submit a collection for Studio review. At least three distinct guest-eligible original posts from two different creators plus a descriptive title and description are necessary. The Studio moderation route is `/studio/saved-collections`. Only selected public metadata and eligible original post links appear, never the curator's account ID or ordinary saver identities.
- Editing or withdrawing makes a collection private again. Hide or delete removes it from public discovery. A changed/deleted/age-restricted original is excluded; a thin collection is noindex and omitted from the sitemap. Explicitly public approved collections appear on `/collections` and in the sitemap only when meaningful and the relevant stores are available. Search service caches may lag revocation.

## Search-visible comment text
- A new live-confirmed paid comment can opt in to public search review as text only (30–400 characters, meaningful text, no media, email, raw URL or markup). Existing comments, test checkout and demo credits do not automatically become indexable.
- Studio > Public comment search review (`/studio/comment-search`) reviews exact text, identity and sponsored destination if any. Approve only useful, original, safe, non-spam comments. Payment does not confer approval. The original post must be guest-eligible for approved discussion to be rendered to public search.
- The original canonical video, Short or article page server-renders up to 12 unique approved comments, visible to people with or without JavaScript; no separate low-value comment pages. Public identity is disclosed in the explicit opt-in. Raw payment receipts, private account IDs, and payment amounts are absent from the public search block.
- An author can withdraw from public search through their comment; Studio can reject or hide it. Public search is read from current review state, not copied to durable public pages. External caches are outside Aempy's control.

## Sponsored links
- An optional relevant HTTPS website may accompany a qualifying paid text comment. Only verified live checkout with consent and explicit Studio approval makes the link visible; the destination is validated and never fetched by the server. The user visits the external destination directly; there is no open redirect or redirect-based tracking.
- Sponsored links carry `rel="sponsored ugc nofollow noopener noreferrer"` and a visible Sponsored link label. They are advertising, not purchased organic backlinks or endorsements.
- Best-effort aggregate outbound events count at most one per approved link/network/UTC day, up to 500 per day. A keyed, day- and link-specific network hash reduces duplicate counting; no raw IP, user identity, or cross-link identifier in the counter. The advertiser can view their estimated count in the signed-in thread. Clicks are not unique people, conversions, sales, or payment events.
- Real checkout still depends on the existing creator price, verified payout setup and Stripe configuration; no test purchases, real charges, payout changes, or checkout activation were part of this build.

SEO follows the crawlable original link approach and proper sponsored/UGC qualification in [Google's link guidelines](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) and [outbound link guidelines](https://developers.google.com/search/docs/crawling-indexing/qualify-outbound-links). Discovery and search ranking are not guaranteed.
