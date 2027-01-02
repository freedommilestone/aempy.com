"""Public title invitation: explicit acceptance, existing and new accounts, no real writes."""
import os,json,time
from urllib.parse import urlparse,parse_qs
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
URL=BASE+'/communities/title/game%3Atest-game'
KEY='game:test-game'
AUTHKEY='sb-fyiygeejsylbthfcddgi-auth-token'
USER={'id':'22000000-0000-0000-0000-000000000001','email':'fixture@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
session={'user':USER,'access_token':'fixture-token','refresh_token':'fixture-refresh','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer'}
title={'key':KEY,'name':'Test Game','kind':'game','label':'RPG','href':'/game/test-game'}
CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
for flow in ('existing','signup','restricted'):
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
  page=b.new_page(viewport={'width':390,'height':844});writes=[];signups=[];joined=False
  def api(r):
   global joined
   x=r.request.post_data_json
   assert x['titleKey']==KEY
   if x['action']=='joinTitle':
    assert x['confirm'] is True and x['summary'] is True
    writes.append(x)
    if flow=='restricted':return r.fulfill(status=403,json={'error':'Communities are currently available to signed-in adult accounts.'})
    joined=True
   elif x['action']!='title':raise AssertionError(x)
   return r.fulfill(json={'title':title,'joined':joined,'people':[],'parties':[],'memberCount':int(joined)})
  def auth(r):
   if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=CORS,body='')
   url=r.request.url
   if '/signup' in url:
    signups.append(parse_qs(urlparse(url).query)['redirect_to'][0])
    return r.fulfill(json={'user':USER},headers=CORS)
   if '/token' in url:return r.fulfill(json=session,headers=CORS)
   if '/user' in url:return r.fulfill(json=USER,headers=CORS)
   return r.fulfill(status=404,json={},headers=CORS)
  page.route('https://**/*',lambda r:r.abort())
  page.route('https://account-test.supabase.co/**',auth)
  if flow!='signup':page.add_init_script("localStorage.setItem("+json.dumps(AUTHKEY)+","+json.dumps(json.dumps(session))+")")
  page.route(URL+'*',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-title-community.html').read_text()))
  page.route(BASE+'/communities/api',api)
  for path,body in {'age':{'status':'teen' if flow=='restricted' else 'adult'},'profiles':{'profile':{'username':'test_player','displayName':'Test Player'}},'preferences':{'preferences':{'topics':[],'games':[],'completed':True},'signals':{}},'videos':[],'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'enabled':False,'price':0},'notifications/api':{'unread':0}}.items():
   page.route(BASE+'/'+path+'*',(lambda value:lambda r:r.fulfill(json=value))(body))
  set_audience(page,BASE,'teen' if flow=='restricted' else 'adult','fixture-token')
  # A forged or externally pasted acceptance URL cannot bypass consent.
  if flow=='existing':
   page.goto(URL+'?accept=00000000-0000-0000-0000-000000000000',wait_until='domcontentloaded')
   expect(page.locator('#acceptTitleInvite')).to_be_visible()
   assert not writes
  page.goto(URL+'?invite=1',wait_until='domcontentloaded')
  expect(page.locator('#titleInvitation')).to_be_visible()
  assert not writes
  page.locator('#acceptTitleInvite').click()
  if flow=='signup':
   expect(page.get_by_role('heading',name='Sign in',exact=True)).to_be_visible(timeout=20000)
   dest=parse_qs(urlparse(page.url).query)['returnTo'][0]
   assert dest.startswith('/communities/title/game%3Atest-game?accept=')
   page.get_by_text('New to Aempy? Sign up').click()
   page.get_by_label('Date of birth').fill('1990-02-28')
   page.get_by_role('button',name='Continue').click()
   page.get_by_label('Display name').fill('Test Player')
   page.get_by_label('Username').fill('test_player')
   page.get_by_label('Email address').fill(USER['email'])
   page.get_by_label('Password',exact=True).fill('fixture-only-password-123')
   page.get_by_role('button',name='Create account',exact=True).click()
   expect(page.get_by_text('Check your email for a confirmation link.',exact=False)).to_be_visible(timeout=20000)
   assert parse_qs(urlparse(signups[0]).query)['returnTo'][0]==dest
   assert parse_qs(urlparse(signups[0]).query)['onboarding']==['1']
   assert not writes
   # Simulate opening the email confirmation callback in the same browser.
   page.goto(signups[0]+'&code=fixture-confirm-code',wait_until='domcontentloaded')
  if flow=='restricted':
   expect(page.locator('#titleInviteMessage')).to_contain_text('adult accounts')
   assert not joined and len(writes)==1
  else:
   expect(page.locator('#titleInviteMessage')).to_contain_text('Welcome to the community',timeout=25000)
   expect(page).to_have_url(URL)
   expect(page.locator('.gameLogActivity')).to_have_attribute('aria-pressed','true')
   assert joined and len(writes)==1
   page.reload(wait_until='domcontentloaded')
   expect(page.locator('.gameLogActivity')).to_have_attribute('aria-pressed','true')
   assert len(writes)==1
  b.close()
print('Community invitation browser passed: safe link, existing and new signup account, email-confirmation return, no accidental join, adult-only restriction.')
