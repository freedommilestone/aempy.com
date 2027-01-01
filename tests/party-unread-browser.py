"""Member-only party counts, snapshot acknowledgement, new posts, and banner order."""
import os,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
title=dict(key='game:test-game',name='Test Game',kind='game',label='RPG',href='/game/test-game')
owner=dict(id='a'*64,name='Indie Creator',username='indie_creator')
other=dict(id='b'*64,name='Another Member',username='another_member')
party=dict(slug='indie-devs',name='Indie Devs',description='An independent game discussion group.',rules='Be kind and respect intellectual property.',category='Gaming',mode='free',priceCents=0,owner=owner,memberCount=2,review='approved',archived=False,checkoutAvailable=False,role='owner',visibility='public',titleKey=title['key'])
posts=[dict(id='post-2',author=other,title='Second discussion',body='A new update',created=int(time.time()*1000)),dict(id='post-1',author=other,title='First discussion',body='A first update',created=int(time.time()*1000)-1)]
unread=2;ack=[]
def api(route):
 global unread
 body=route.request.post_data_json
 action=body['action']
 if action=='mine':
  return route.fulfill(json={'titleCommunities':[title],'communities':[dict(party,unreadDiscussions=unread)],'invitations':[]})
 if action=='read':
  return route.fulfill(json={'community':dict(party,posts=posts,discussionCursor=posts[0]['id'] if unread else None,members=[],reports=[],playDates=[],banned=False)})
 if action=='readDiscussions':
  assert body['slug']==party['slug'] and body['through']==posts[0]['id']
  ack.append(body['through']);unread=0
  return route.fulfill(json={'unreadDiscussions':0})
 raise AssertionError(action)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 user={'id':'22000000-0000-0000-0000-000000000001','email':'fixture@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
 session={'user':user,'access_token':'fixture-token','refresh_token':'fixture-refresh','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer'}
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
 def auth(r):
  cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
  if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=cors,body='')
  r.fulfill(json=user,headers=cors)
 page.route('https://account-test.supabase.co/**',auth)
 set_audience(page,BASE,'adult')
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 page.route(BASE+'/communities',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-directory.html').read_text()))
 page.route(BASE+'/communities/indie-devs',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-detail.html').read_text()))
 page.route(BASE+'/communities/api',api)
 page.goto(BASE+'/communities',wait_until='domcontentloaded')
 expect(page.locator('#communityMineCards')).to_contain_text('Test Game')
 expect(page.locator('#partyMineCards .partyUnread')).to_have_text('2')
 expect(page.locator('#partyMineCards .partyUnread')).to_have_attribute('aria-label','2 unread discussions')
 banner=page.locator('.partyCreateBanner')
 expect(banner).to_have_attribute('href','/communities/create')
 expect(banner.locator('img')).to_have_attribute('src','/gallery/why/creator-community.webp')
 banner.scroll_into_view_if_needed()
 page.wait_for_function("document.querySelector('.partyCreateBanner img').naturalWidth>0")
 for w in (320,390,768,1366):
  page.set_viewport_size({'width':w,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  assert page.locator('#communityMineCards').bounding_box()['y']<page.locator('#partyMine').bounding_box()['y']<banner.bounding_box()['y']
 page.set_viewport_size({'width':390,'height':844});page.locator('#communityMine').scroll_into_view_if_needed()
 page.screenshot(path='/tmp/aempy-party-unread-mobile.png')
 assert not ack
 page.locator('#partyMineCards a').click()
 expect(page.locator('#communityPosts')).to_contain_text('Second discussion')
 for _ in range(20):
  if ack:break
  page.wait_for_timeout(100)
 assert ack and all(x=='post-2' for x in ack),ack
 page.goto(BASE+'/communities',wait_until='domcontentloaded')
 expect(page.locator('#partyMineCards')).to_contain_text('Indie Devs')
 expect(page.locator('#partyMineCards .partyUnread')).to_have_count(0)
 unread=1
 page.evaluate("dispatchEvent(new StorageEvent('storage',{key:'aempy-party-refresh'}))")
 expect(page.locator('#partyMineCards .partyUnread')).to_have_text('1')
 banner.click()
 expect(page).to_have_url(BASE+'/communities/create')
 assert not errors,errors
 b.close()
print('Party activity browser passed: real API count, per-party read acknowledgement, fresh update, illustrated banner and responsive order.')
