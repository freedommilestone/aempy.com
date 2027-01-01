import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {withGalleryFooter} from '../../lib/gallery-footer'
import {seoHtml} from '../../lib/gallery-seo'
export const dynamic='force-dynamic'
const settingsIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 3-.6 2.3-2 .9L4.2 5 2 8.8l1.8 1.5v2.4L2 14.2 4.2 18l2.2-1.2 2 .9L9 20h4.5l.6-2.3 2-.9 2.2 1.2 2.2-3.8-1.8-1.5v-2.4l1.8-1.5L18.3 5l-2.2 1.2-2-.9-.6-2.3z"/><circle cx="11.2" cy="11.5" r="3.2"/></svg>'
export async function GET(){
 const home=await readFile(path.join(process.cwd(),'public/gallery/index.html'),'utf8')
 const header=home.slice(home.indexOf('<header>'),home.indexOf('</header>')+9).replace('</header>','<h1 class="noticeMobileTitle">Notifications</h1><button type="button" id="noticeOptions" class="noticeIconButton noticeHeaderSettings" aria-label="Notification settings" title="Notification settings" aria-controls="noticeOptionsPanel" aria-expanded="false" hidden>'+settingsIcon+'</button></header>')
 const page=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Notifications | Aempy</title><link rel="stylesheet" href="/gallery/style.css"><link rel="stylesheet" href="/gallery/post-navigation.css"><link rel="stylesheet" href="/gallery/notifications.css?v=timeline-20270101"></head><body class="cleanPost noticePage">${header}
 <main class="noticeMain">
 <div class="noticeHeading"><h2>Notifications</h2><button type="button" id="noticeDesktopOptions" class="noticeIconButton" aria-label="Notification settings" aria-controls="noticeOptionsPanel" aria-expanded="false" hidden>${settingsIcon}</button></div>
 <div id="noticeSignedOut" class="noticeEmpty" hidden><h2>Sign in to see your notifications.</h2><p>Keep up with activity on your posts and communities.</p><a class="noticePrimary" href="/account?returnTo=%2Fnotifications">Sign in</a></div>
 <div id="noticeInbox" hidden>
 <div class="noticeToolbar"><div class="noticeTabs" role="group" aria-label="Notification timeline"><button id="noticeAll" aria-pressed="true">All</button><button id="noticeMentions" aria-pressed="false">Mentions</button><button id="noticeUnread" aria-pressed="false">Unread <span id="noticeCount" hidden>0</span></button></div></div>
 <section id="noticeOptionsPanel" class="noticeFilters" aria-label="Notification settings" hidden>
 <div class="noticeSettingsHead"><h2>Notification settings</h2><button type="button" id="noticeCloseOptions" class="noticeIconButton" aria-label="Close notification settings">×</button></div>
 <div class="noticeSettingsActions"><button type="button" id="noticeRefresh" class="noticeText">Refresh notifications</button><button id="noticeMarkAll" type="button" class="noticeText">Mark all as read</button></div>
 <label>Filter notifications<select id="noticeKind"><option value="">All activity</option><option value="follows">Follows</option><option value="engagement">Post engagement</option><option value="comments">Paid comments</option><option value="communities">Communities</option><option value="mentions">Mentions</option></select></label>
 <details class="noticePreferences"><summary>Notification preferences</summary><form id="noticePrefs"><label><input name="follows" type="checkbox"> New followers</label><label><input name="engagement" type="checkbox"> Likes, reposts and private-save milestones</label><label><input name="comments" type="checkbox"> Confirmed paid comments</label><label><input name="communities" type="checkbox"> Community activity</label><label><input name="mentions" type="checkbox"> Mentions of your username</label><button class="noticePrimary">Save preferences</button></form></details>
 <details class="noticePrivacy"><summary>About notifications &amp; privacy</summary><p>Recent activity covers the last 30 days. Mentions include direct replies and comments, and standalone @username references in visible member posts and eligible parties. Saves appear only as delayed aggregate milestones, with individual saver identities private. Community activity is visible only to eligible members.</p></details>
 </section>
 <button id="noticeNew" type="button" class="noticeNew" hidden>New notifications ↑</button>
 <div id="noticeList" class="noticeList" aria-label="Notifications"></div>
 <button id="noticeMore" type="button" class="noticeMore" hidden>Show more notifications</button>
 <div id="noticeEmpty" class="noticeEmpty" hidden><h2 id="noticeEmptyTitle">You’re all caught up</h2><p id="noticeEmptyText">No notifications yet.</p><a class="noticeSecondary" href="/">Explore home →</a></div>
 </div><p id="noticeStatus" role="status" aria-live="polite">Loading notifications…</p><button id="noticeRetry" type="button" class="noticeMore" hidden>Try again</button>
 </main><!--site-footer--><script src="/gallery/post-navigation.js"></script><script src="/gallery/notification-inbox.js?v=timeline-20270101"></script></body></html>`
 return new Response(seoHtml(await withGalleryFooter(page),{path:'/notifications',title:'Your notifications | Aempy',description:'Private account notifications.',noindex:true}),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}})
}
