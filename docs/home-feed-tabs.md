# Home feed tabs

- **For you:** existing interest-ranked feed containing all eligible content.
- **Trending:** organic discovery ranked by measured distinct-browser playback counts, current likes and saves, post recency and recent repost timestamps. Lifetime playbacks/likes/saves are not falsely presented as a daily volume; no paid boost is inserted into Trending. If activity is zero or unavailable, show newest posts with a truthful explanatory state. The order refreshes on feed load/tab selection, not after each autoplay.
- **Following:** existing subscribed channels and followed players' reposts.
- **Your Posts:** only posts identified by the authenticated publishing/ownership data, newest first; distinguish account-owned posts from legacy videos shared from this browser. Quick link to each post's existing management controls. Sign-in, loading, unavailable, and empty states are distinct. No other creators' posts appear in this tab.
- Direct links `/?feed=trending` and `/?feed=mine` work; changing tab updates the URL. All feeds respect existing age/content moderation controls and preserve autoplay and content details. Four buttons fit across a narrow mobile screen without adding top-level navigation or clutter.

- On touchscreens, swiping left or right within Home moves to the next or previous visible tab, without wrapping or navigating away. Vertical scrolling, pinch zoom, edge gestures, the search box, comments, menus and embedded video player controls retain their normal behavior. Tab buttons remain available as an alternative.
