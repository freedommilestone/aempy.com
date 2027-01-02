"""Verify first paint and authenticated view for account deep links, no earnings flash or request."""
import json,os,time,io
from PIL import Image
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
USER={'id':'22000000-0000-0000-0000-000000000001','email':'example@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'access_token':'mock-access-token','refresh_token':'mock-refresh-token','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 raw=browser.new_page(java_script_enabled=False,viewport={'width':390,'height':844})
 for href,heading in [('/account?settings=1','Account settings'),('/account?view=settings','Account settings'),('/account?view=posts','My Profile'),('/account?view=profile&section=interests','My Profile'),('/account?library=liked','Viewing activity'),('/following','Following & followers')]:
  raw.goto(BASE+href,wait_until='domcontentloaded')
  expect(raw.get_by_role('heading',name=heading,exact=True)).to_be_visible()
  expect(raw.locator('.earningsHero,.earningsHome')).to_have_count(0)
 raw.goto(BASE+'/account',wait_until='domcontentloaded')
 expect(raw.get_by_role('heading',name='Estimated creator earnings')).to_be_visible()
 browser.close()
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844})
 page.add_init_script("localStorage.setItem("+json.dumps(KEY)+","+json.dumps(json.dumps(SESSION))+");window.earningsFrames=[];new MutationObserver(()=>{if(document.querySelector('.earningsHero,.earningsHome'))window.earningsFrames.push(location.search||'dashboard')}).observe(document,{childList:true,subtree:true});")
 earnings=[];errors=[];dashboard_requests=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('request',lambda r:earnings.append(r.url) if '/account/earnings' in r.url else None)
 page.on('request',lambda r:dashboard_requests.append(r.url) if any(path in r.url for path in ['/videos?catalog=1','/timeline','/viewers','/profiles/social']) else None)
 def auth(route):
  cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
  if route.request.method=='OPTIONS':return route.fulfill(status=200,headers=cors,body='')
  time.sleep(.25);route.fulfill(json=USER,headers=cors)
 page.route('https://account-test.supabase.co/**',auth)
 for endpoint,body in {'age':{'status':'adult'},'profiles':{'profile':{'username':'example_user','displayName':'Example User','publicId':'a'*64,'avatarUrl':'/profile-avatar/'+'a'*64+'?v=1'}},'preferences':{'preferences':{'topics':[],'games':[],'completed':True}},'videos?catalog=1':[],'timeline':{'me':'fixture','following':[],'shares':[],'totals':{}},'subscriptions':{'channels':[]},'viewers':{},'profiles/social':{'following':0,'followers':0,'people':[]},'profiles/connection-counts':{'following':0,'followers':0,'followersLowerBound':False},'interests/api':{'entries':[],'catalog':[],'canShare':True,'invites':False},'notifications/api':{'unread':0,'preferences':{}},'credits/balance':{'availableCredits':0,'mode':'demo_only','checkoutAvailable':False}}.items():
  page.route(BASE+'/'+endpoint,(lambda v:lambda r:r.fulfill(json=v))(body))
 page.route(BASE+'/preferences*',lambda r:r.fulfill(json={'preferences':{'topics':[],'games':[],'completed':True}}))
 page.route(BASE+'/account/earnings',lambda r:r.fulfill(json={'currency':'usd','periodDays':30,'gross':0,'estimated':0,'comments':0,'earningItems':0,'partial':False,'daily':[],'top':[]}))
 def verify_settings():
  expect(page.get_by_role('heading',name='Account settings',exact=True)).to_be_visible()
  expect(page.locator('.mobileContextBack')).to_be_visible()
  expect(page.locator('.hubHeaderAccount')).to_be_visible()
  expect(page.get_by_role('heading',name='Sign-in & security')).to_be_visible(timeout=25000)
  expect(page.get_by_label('Username',exact=True)).to_have_value('example_user')
  expect(page.locator('.hubHero,.hubSocialStats')).to_have_count(0)
  expect(page.locator('.settingsGroup')).to_have_count(5)
  expect(page.locator('.settingsGroup').first).to_have_attribute('open','')
  expect(page.locator('.settingsGroup').nth(1)).not_to_have_attribute('open','')
  expect(page.get_by_role('button',name='Change password')).to_be_hidden()
  page.locator('.settingsGroup').nth(1).locator(':scope > summary').click()
  expect(page.get_by_role('button',name='Change password')).to_be_visible()
  page.locator('.settingsGroup').nth(1).locator(':scope > summary').click()
  expect(page.get_by_role('button',name='Sign out',exact=True)).to_be_visible()
  for width in (320,390,768,1280):
   page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  page.set_viewport_size({'width':390,'height':844})
  expect(page.locator('.earningsHero,.earningsHome')).to_have_count(0)
  assert page.evaluate('window.earningsFrames')==[],page.evaluate('window.earningsFrames')
  assert not earnings,earnings
 # Keep the real account header neutral until the verified profile photo loads.
 avatar=io.BytesIO();Image.new('RGB',(96,96),'#527961').save(avatar,format='JPEG')
 pending=[]
 def delay_photo(route):pending.append(route)
 page.route(BASE+'/profile-avatar/**',delay_photo)
 page.goto(BASE+'/account?settings=1',wait_until='domcontentloaded')
 expect(page.locator('.hubHeaderAccount .mobileAccountAvatar')).to_have_attribute('data-photo-state','pending',timeout=20000)
 expect(page.locator('.hubHeaderAccount .mobileAccountInitial')).to_have_count(0)
 expect(page.locator('.hubHeaderAccount img')).to_have_css('opacity','0')
 for _ in range(50):
  if pending:break
  page.wait_for_timeout(100)
 assert pending
 for route in pending:route.fulfill(body=avatar.getvalue(),content_type='image/jpeg')
 page.unroute(BASE+'/profile-avatar/**',delay_photo)
 page.route(BASE+'/profile-avatar/**',lambda route:route.fulfill(body=avatar.getvalue(),content_type='image/jpeg'))
 expect(page.locator('.hubHeaderAccount .mobileAccountAvatar')).to_have_attribute('data-photo-state','loaded')
 verify_settings()
 assert not dashboard_requests,dashboard_requests
 page.screenshot(path='/tmp/aempy-account-settings-new.png',full_page=True)
 page.reload(wait_until='domcontentloaded');verify_settings()
 page.goto(BASE+'/account?view=settings',wait_until='domcontentloaded');verify_settings()
 # Moving between account sections does not remount auth or show creator content.
 def menu(label):
  page.locator('.hubHeaderAccount').click()
  expect(page.locator('.drawerConnections a[href="/following"] strong')).to_have_text('0')
  expect(page.locator('.drawerConnections a[href="/following?view=followers"] strong')).to_have_text('0')
  page.locator('#mobileAccountDrawer').get_by_role('link',name=label,exact=True).click()
 menu('My Profile');expect(page.get_by_role('heading',name='My Profile').first).to_be_visible()
 menu('Account settings');verify_settings()
 page.locator('.mobileContextBack').click();expect(page.get_by_role('heading',name='My Profile').first).to_be_visible()
 page.go_forward();verify_settings()
 # Account drawer from a separate page takes the same direct route.
 page.goto(BASE+'/save-history',wait_until='domcontentloaded')
 page.locator('.mobileProfileTrigger').click()
 page.locator('#mobileAccountDrawer').get_by_role('link',name='Account settings',exact=True).click()
 expect(page).to_have_url(BASE+'/account?settings=1');verify_settings()
 # Normal earnings entry still works when actually selected.
 with page.expect_request(lambda r:'/account/earnings' in r.url):menu('Earnings dashboard')
 expect(page.get_by_role('heading',name='Estimated creator earnings')).to_be_visible(timeout=25000)
 assert len(earnings)>=1
 page.route(BASE+'/profile/'+'a'*64,lambda r:r.fulfill(content_type='text/html',body='<h1>Example User public profile</h1>'))
 page.locator('.hubHeaderAccount').click()
 expect(page.get_by_role('link',name='View your public profile')).to_have_attribute('href','/profile/'+'a'*64)
 expect(page.locator('.mobileAccountClose')).to_be_focused()
 assert page.locator('.drawerIdentity').evaluate('e=>getComputedStyle(e).outlineStyle')=='none'
 page.locator('.drawerHandle').click()
 expect(page).to_have_url(BASE+'/profile/'+'a'*64)
 assert not errors,errors
 browser.close()
print('Account navigation passed: server-rendered destination, verified session, direct Settings, reload, alias, in-account history, external account drawer, no earnings flash/request, explicit earnings dashboard.')
