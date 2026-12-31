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
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult' if state['signed'] else 'guest'}))
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'displayName':'Viewer','username':'viewer'}}))
 page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 page.goto(URL,wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='New Name')).to_be_visible()
 expect(page.locator('#profilePosts')).to_be_visible()
 expect(page.locator('#profileInterests')).to_be_hidden()
 expect(page.locator('#profilePrimaryAction a')).to_have_text('Follow')
 expect(page.locator('#profileSocialCounts')).to_be_empty()
 expect(page.get_by_text('No posts to show')).to_be_visible()
 page.get_by_role('tab',name='Activity').click()
 expect(page.locator('#interestPublic')).to_contain_text('Sign in')
 # Adult profile shows exact data: one follow button next to avatar, posted
 # media, featured visual badge strip, and one section at a time.
 state['signed']=True
 page.evaluate("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({user:{id:'test'},access_token:'mock-token',expires_at:Date.now()/1000+3600}))")
 page.goto(URL,wait_until='domcontentloaded')
 expect(page.locator('.memberPost')).to_have_count(3)
 expect(page.locator('#profilePostsSearchPanel')).to_be_hidden()
 page.locator('header .search').click()
 expect(page.locator('#profileSearch')).to_be_focused()
 expect(page.locator('.profilePostFilters')).to_be_visible()
 page.get_by_role('button',name='Close search').click()
 expect(page.locator('#profilePostsSearchPanel')).to_be_hidden()
 expect(page.locator('#profileBadgePreview .memberBadge')).to_have_count(2)
 expect(page.locator('#profileSocialCounts')).to_contain_text('4')
 expect(page.get_by_role('button',name='+ Follow')).to_be_visible()
 page.get_by_role('button',name='+ Follow').click()
 expect(page.get_by_role('button',name='Following',exact=True)).to_be_visible()
 expect(page.locator('#profileSocialCounts')).to_contain_text('5')
 expect(page.locator('#profileBadgePreview .memberBadge').first.get_by_role('link',name='Discussion →')).to_have_attribute('href',badge)
 page.screenshot(path='/tmp/aempy-member-profile-mobile.png',full_page=False)
 page.get_by_role('link',name='All badges →').click()
 expect(page.get_by_role('tab',name='Activity')).to_have_attribute('aria-selected','true')
 expect(page.locator('#profilePosts')).to_be_hidden()
 expect(page.locator('#interestPublic .memberBadge')).to_have_count(2)
 expect(page.locator('.memberCover,.memberJoined')).to_have_count(0)
 expect(page.locator('.memberIdentityText h1')).to_have_text('New Name')
 expect(page.locator('#interestPublic .memberBadgeGroupHeading h3')).to_have_text(['Games','Entertainment'])
 expect(page.locator('#interestPublic .memberBadgeGroups.is-pair')).to_have_count(1)
 a,b=[e.bounding_box() for e in page.locator('#interestPublic .memberBadgeGroup').all()]
 assert abs(a['y']-b['y'])<2 and a['x']+a['width']<b['x'],(a,b)
 expect(page.locator('#interestPublic .memberBadgeStatus')).to_have_text(['Completed','Watching'])
 expect(page.locator('#interestPublic .memberBadge .activityEmblem')).to_have_count(2)
 expect(page.locator('#interestPublic .memberBadgeCover').first).to_have_attribute('href',badge)
 for width in (320,390,768,1280):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  assert page.locator('#interestPublic .memberBadgeCover').first.evaluate('e=>e.getBoundingClientRect().height>e.getBoundingClientRect().width'),width
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-member-badges-mobile.png',full_page=False)
 page.get_by_role('tab',name='Activity').press('ArrowRight')
 expect(page.locator('#profileCollections')).to_be_visible()
 expect(page.get_by_role('link',name='Adventure favorites',exact=False)).to_be_visible()
 page.get_by_role('tab',name='About').click()
 expect(page.locator('#profileAbout')).to_be_visible()
 page.locator('.identityHistoryRow').filter(has_text='Username').locator('summary').click()
 expect(page.locator('.identityHistoryRow time')).to_have_count(1)
 for width in (320,390,768,1280):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':1280,'height':900})
 page.get_by_role('tab',name='Posts').click();page.screenshot(path='/tmp/aempy-member-profile-desktop.png',full_page=False)
 state['owner']=True
 page.reload(wait_until='domcontentloaded');expect(page.get_by_role('link',name='Edit profile')).to_be_visible()
 expect(page.get_by_role('button',name='+ Follow')).to_have_count(0)
 page.get_by_role('tab',name='Activity').click();expect(page.get_by_role('link',name='Manage activity →')).to_be_visible()
 assert not errors,errors
 browser.close()
print('Member profile browser: guest gates, actual tabs, post and collection cards, fee discussion shortcuts, follow state, owner action and responsive design.')
