# Home feed tabs

- **For you:** existing interest-ranked feed containing all eligible content.
- **Trending:** organic discovery ranked by measured distinct-browser playback counts, current likes and saves, post recency and recent repost timestamps. Lifetime playbacks/likes/saves are not falsely presented as a daily volume; no paid boost is inserted into Trending. If activity is zero or unavailable, show newest posts with a truthful explanatory state. The order refreshes on feed load/tab selection, not after each autoplay.
- **Following:** existing subscribed channels and followed players' reposts.
- **Your Posts:** only posts identified by the authenticated publishing/ownership data, newest first; distinguish account-owned posts from legacy videos shared from this browser. Quick link to each post's existing management controls. Sign-in, loading, unavailable, and empty states are distinct. No other creators' posts appear in this tab.
- Direct links `/?feed=trending` and `/?feed=mine` work; changing tab updates the URL. All feeds respect existing age/content moderation controls and preserve autoplay and content details. Four buttons fit across a narrow mobile screen without adding top-level navigation or clutter.

- On touchscreens, swiping left or right within Home moves to the next or previous visible tab, without wrapping or navigating away. Vertical scrolling, pinch zoom, edge gestures, the search box, comments, menus and embedded video player controls retain their normal behavior. Tab buttons remain available as an alternative.

### Refresh and continuous browsing

Home renders 16 posts at a time from the ranked eligible snapshot. An intersection sentinel appends the next batch (manual Load more remains accessible) without rebuilding already-mounted players, comment controls, or sponsor measurement. Reaching the end of the available feed shows a caught-up state rather than recycling posts. The current Blob-backed catalog remains bounded by the existing publishing capacity; this is lazy rendering, not an unbounded server-cursor store.

While Home is visible, check a compact audience-filtered manifest at `/videos?updates=1` roughly once per minute; do not hydrate full creator profiles for these checks. Newly eligible post keys are queued without rearranging the feed. The new-post button counts relevant titles in the active feed (Following uses subscribed channels/current followed reposts; Your Posts requests ownership flags). A real refresh (button, new-post pill, or deliberate downward pull at the top) fetches the current eligible catalog, resets the scroll position, and places newly arrived posts first in For You and Following while keeping Trending organic. New posts in Your Posts remain newest-first. No polling while the page is hidden. On a successful manifest, hidden/deleted/newly ineligible posts are removed without waiting for an explicit refresh; failures never invent counts or clear the existing snapshot.

Horizontal tab swipes, vertical scrolling, pinch zoom, edge navigation, comments, forms and native player controls retain their behavior. Pull-to-refresh starts at the top in the feed outside embedded players and controls; a persistent refresh icon supports all devices. This uses the existing age and publication controls and does not change payments or ranking of paid placements.
