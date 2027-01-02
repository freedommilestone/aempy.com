"""Synthetic adult/guest profile UI, actual route-generated fixture. No real accounts or payments."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
adult=Path('/tmp/aempy-member-profile-adult.html').read_text()
guest=Path('/tmp/aempy-public-profile-fixture.html').read_text()
id=re.search('data-member-profile="([a-f0-9]{64})"',adult).group(1)
URL=BASE+'/profile/'+id
badge='/profile/'+id+'/badge/game%3Aelden-ring/legacy'
rows=[{'key':'game:elden-ring','kind':'game','name':'Elden Ring','label':'RPG','status':'Completed','href':'/game/elden-ring','badgeHref':badge},{'key':'show:one-piece','kind':'show','name':'One Piece','label':'Anime','status':'Watching','href':'/entertainment/title/one-piece','badgeHref':'/profile/'+id+'/badge/show%3Aone-piece/legacy'}]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 state={'signed':False,'followed':False,'owner':False}
 page.route(URL,lambda r:r.fulfill(content_type='text/html',body=adult if state['signed'] else guest))
 def social(r):
  if r.request.method=='POST':state['followed']=r.request.post_data_json['value']
  r.fulfill(json={'followers':4+int(state['followed']),'following':7,'followed':state['followed'],'self':state['owner'],'canFollow':not state['owner'],'discoverable':True})
 page.route(BASE+'/profiles/social**',social)
 page.route(BASE+'/interests/api**',lambda r:r.fulfill(json={'self':state['owner'],'entries':rows,'invites':False}))
 page.route(BASE+'/profile/'+id+'/comments*',lambda r:r.fulfill(json={'entries':[{'postTitle':'Example post','href':'/watch/MockVideo02?comments=MockVideo02','message':'A public comment','created':1798412522000,'attachment':False}],'nextCursor':None}))
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult' if state['signed'] else 'guest'}))
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'displayName':'Viewer','username':'viewer'}}))
 page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 page.goto(URL,wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='New Name')).to_be_visible()
 expect(page.locator('#profilePosts')).to_be_visible()
 expect(page.locator('#profileInterests')).to_be_hidden()
 expect(page.locator('#profilePrimaryAction a')).to_have_text('Follow')
 expect(page.locator('#profileEarnings')).to_have_count(0)
 expect(page.locator('#profileVisitorActions')).to_be_visible()
 expect(page.locator('#profileLatestComments')).to_have_count(0)
 expect(page.locator('#profileMore summary')).to_be_visible()
 page.locator('#profileMore summary').click()
 expect(page.get_by_role('button',name='Copy profile link')).to_be_visible()
 page.keyboard.press('Escape')
 expect(page.locator('#profileMore')).not_to_have_attribute('open','')
 expect(page.locator('header .profileTopIdentity strong')).to_have_text('New Name')
 expect(page.locator('header .profileTopIdentity small')).to_have_text('0 posts')
 expect(page.locator('header #profileShare')).to_be_visible()
 expect(page.locator('header .mobileContextBack')).to_be_visible()
 expect(page.locator('#profileSocialCounts')).to_be_empty()
 expect(page.get_by_text('No posts to show')).to_be_visible()
 page.get_by_role('tab',name='Communities').click()
 expect(page.locator('#interestPublic')).to_contain_text('Sign in')
 # Adult profile shows the X-style cover/avatar, one follow button and
 # single-column posts. Communities are available in their own tab.
 state['signed']=True
 page.evaluate("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({user:{id:'test'},access_token:'mock-token',expires_at:Date.now()/1000+3600}))")
 page.goto(URL,wait_until='domcontentloaded')
 expect(page.locator('#profilePosts .memberPost')).to_have_count(3)
 expect(page.locator('header .profileTopIdentity small')).to_have_text('3 posts')
 expect(page.locator('#profileEarnings')).to_have_count(0)
 expect(page.locator('#profileVisitorActions')).to_be_visible()
 expect(page.get_by_role('link',name='Comments on latest post')).to_have_attribute('href',re.compile(r'^/(watch|articles)/MockVideo0[123]\?comments=MockVideo0[123]$'))
 expect(page.locator('#profileMore summary')).to_be_visible()
 page.locator('#profileMore summary').click()
 expect(page.locator('#profileMore .memberMoreMenu')).to_be_visible()
 page.locator('#profileMore').get_by_role('link',name='About this account').click()
 expect(page.locator('#profileAbout')).to_be_visible()
 expect(page.locator('#profileMore .memberMoreMenu')).to_be_hidden()
 page.get_by_role('button',name='Close account information').click()
 expect(page.locator('#profileAbout')).to_be_hidden()
 page.get_by_role('tab',name='Posts',exact=True).click()
 assert page.locator('#profileMore').bounding_box()['x']<page.locator('#profileLatestComments').bounding_box()['x']<page.get_by_role('button',name='Follow',exact=True).bounding_box()['x']
 expect(page.get_by_role('tab')).to_have_text(['Posts','Comments','Reposts','Communities'])
 page.get_by_role('tab',name='Comments').click()
 expect(page.locator('#profileComments')).to_be_visible()
 expect(page.locator('.profileCommentCard')).to_contain_text('A public comment')
 expect(page.locator('.profileCommentDiscussion')).to_have_attribute('href','/watch/MockVideo02?comments=MockVideo02')
 page.get_by_role('tab',name='Reposts').click()
 expect(page.locator('#profileReposts .memberPost')).to_have_count(1)
 expect(page.locator('#profileReposts .memberRepostCredit')).to_contain_text('Xbox')
 page.get_by_role('tab',name='Posts',exact=True).click()
 assert page.locator('.profileTimelineHeading h2').evaluate('e=>getComputedStyle(e).clipPath')!='none'
 expect(page.locator('#profilePostsSearchPanel')).to_be_hidden()
 page.locator('header .search').click()
 expect(page.locator('#profileSearch')).to_be_focused()
 expect(page.locator('.profilePostFilters')).to_be_visible()
 page.get_by_role('button',name='Back from search').click()
 expect(page.locator('#profilePostsSearchPanel')).to_be_hidden()
 expect(page.locator('#profileBadgePreview')).to_have_count(0)
 expect(page.locator('.memberCover')).to_be_visible()
 for selector in ('.memberCover','#profilePosts .memberPostMedia'):
  rect=page.locator(selector).first.bounding_box();assert abs(rect['x'])<=1 and abs(rect['width']-390)<=1,(selector,rect)
 expect(page.locator('.memberJoined')).to_contain_text('Joined December 2026')
 expect(page.locator('.memberHandle')).to_have_text('@test_creator')
 assert page.locator('.memberAvatar').bounding_box()['y'] < page.locator('.memberCover').bounding_box()['y']+page.locator('.memberCover').bounding_box()['height']
 assert page.locator('.memberIdentityText').bounding_box()['y']>=page.locator('.memberAvatar').bounding_box()['y']+page.locator('.memberAvatar').bounding_box()['height']
 expect(page.locator('#profilePosts .memberPostComments')).to_have_count(3)
 assert all('?comments=' in u for u in page.locator('#profilePosts .memberPostComments').evaluate_all('els=>els.map(e=>e.href)'))
 assert page.locator('#profilePosts .memberPostGrid').evaluate('e=>getComputedStyle(e).gridTemplateColumns.split(" ").length')==1
 expect(page.locator('#profileSocialCounts')).to_contain_text('4')
 expect(page.get_by_role('button',name='Follow',exact=True)).to_be_visible()
 page.get_by_role('button',name='Follow',exact=True).click()
 expect(page.get_by_role('button',name='Following',exact=True)).to_be_visible()
 expect(page.locator('#profileSocialCounts')).to_contain_text('5')
 expect(page.locator('#profileSocialCounts .profileSocialCount small')).to_have_text(['Following','Followers'])
 expect(page.locator('#profileSocialCounts a')).to_have_count(0)
 page.screenshot(path='/tmp/aempy-member-profile-mobile.png',full_page=False)
 page.get_by_role('tab',name='Communities').click()
 expect(page.get_by_role('tab',name='Communities')).to_have_attribute('aria-selected','true')
 expect(page.locator('#profilePosts')).to_be_hidden()
 expect(page.locator('#interestPublic .memberCommunityRow')).to_have_count(2)
 expect(page.locator('.memberCover,.memberJoined')).to_have_count(2)
 expect(page.locator('.memberIdentityText h1')).to_have_text('New Name')
 expect(page.locator('#interestPublic .memberCommunityText small')).to_have_text(['Community member','Community member'])
 expect(page.locator('#interestPublic .activityEmblem')).to_have_count(0)
 expect(page.locator('#interestPublic .memberCommunityIdentity').first).to_have_attribute('href','/communities/title/game%3Aelden-ring')
 expect(page.locator('#interestPublic a[href*="/badge/"]')).to_have_count(0)
 for width in (320,390,768,1280):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  assert page.locator('#interestPublic .memberCommunityArtwork').first.evaluate('e=>e.getBoundingClientRect().height===e.getBoundingClientRect().width'),width
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-member-badges-mobile.png',full_page=False)
 page.get_by_role('tab',name='Communities').press('ArrowRight')
 expect(page.locator('#profilePosts')).to_be_visible()
 page.locator('.memberJoined').click()
 expect(page.locator('#profileAbout')).to_be_visible()
 page.locator('.identityHistoryRow').filter(has_text='Username').locator('summary').click()
 expect(page.locator('.identityHistoryRow time')).to_have_count(1)
 for width in (320,390,768,1280):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.get_by_role('button',name='Close account information').click()
 page.set_viewport_size({'width':1280,'height':900})
 page.get_by_role('tab',name='Posts',exact=True).click();page.screenshot(path='/tmp/aempy-member-profile-desktop.png',full_page=False)
 state['owner']=True
 page.reload(wait_until='domcontentloaded');expect(page.get_by_role('link',name='Edit profile')).to_be_visible()
 expect(page.locator('#profileEarnings')).to_have_count(0)
 expect(page.locator('#profileVisitorActions')).to_be_hidden()
 assert page.locator('.memberActions :is(a,button):visible').count()==1
 page.set_viewport_size({'width':390,'height':844});page.evaluate('window.scrollTo(0,0)');page.screenshot(path='/tmp/aempy-owner-profile-reference.png')
 expect(page.get_by_role('button',name='Follow',exact=True)).to_have_count(0)
 expect(page.get_by_role('link',name='View followers list')).to_have_attribute('href','/following?view=followers')
 expect(page.get_by_role('link',name='View following list')).to_have_attribute('href','/following?view=following')
 page.get_by_role('tab',name='Communities').click();expect(page.get_by_role('link',name='Manage communities →')).to_be_visible()
 assert not errors,errors
 browser.close()
print('Member profile browser: guest gates, actual tabs, post and collection cards, community membership links, follow state, owner action and responsive design.')
