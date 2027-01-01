"""Synthetic password changes and recovery; never contacts real auth."""
import json, os, time
from playwright.sync_api import sync_playwright, expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
USER={'id':'22000000-0000-0000-0000-000000000001','email':'creator@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'access_token':'mock-access-token','refresh_token':'mock-refresh-token','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}
CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS'}
def constant(value):return lambda r:r.fulfill(json=value)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844})
 calls=[]
 def auth_mock(r):
  if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=CORS,body='')
  if '/token' in r.request.url:return r.fulfill(status=200,headers=CORS,json=SESSION)
  if '/user' in r.request.url:
   if r.request.method=='PUT':calls.append(r.request.post_data_json)
   return r.fulfill(status=200,headers=CORS,json=USER)
  return r.fulfill(status=404,headers=CORS,json={})
 page.route('https://account-test.supabase.co/**',auth_mock)
 for endpoint,data in {'age':{'status':'adult'},'profiles':{'profile':{'username':'game_explorer','displayName':'Game Explorer'}},'preferences':{'preferences':{'topics':[],'games':[],'completed':True},'signals':{}},'videos':[],'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'notifications/api':{'unread':0},'account/gender':{'gender':None}}.items():page.route(BASE+'/'+endpoint+'*',constant(data))
 set_audience(page,BASE,'adult','mock-access-token')
 page.add_init_script("localStorage.setItem("+json.dumps(KEY)+","+json.dumps(json.dumps(SESSION))+")")
 # A naked URL flag must never put an existing session in password recovery.
 page.goto(BASE+'/account?settings=1&reset=1',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Account settings',exact=True).first).to_be_visible(timeout=20000)
 expect(page.get_by_role('heading',name='Set new password')).to_have_count(0)
 page.get_by_text('Sign-in & security',exact=True).click()
 page.get_by_role('button',name='Change password').click()
 expect(page.get_by_role('heading',name='Set new password')).to_be_visible()
 expect(page.get_by_label('Current password',exact=True)).to_be_visible()
 expect(page.get_by_label('Password',exact=True)).to_have_attribute('minlength','12')
 page.get_by_label('Current password',exact=True).fill('fixture-old-password')
 page.get_by_label('Password',exact=True).fill('short')
 page.get_by_role('button',name='Set new password').click()
 assert not calls
 page.get_by_label('Password',exact=True).fill('new fixture passphrase')
 page.get_by_role('button',name='Set new password').click()
 expect(page.get_by_text('Password updated.',exact=True)).to_be_visible(timeout=15000)
 assert calls[-1]['password']=='new fixture passphrase' and calls[-1]['current_password']=='fixture-old-password',calls
 # Recovery-specific PKCE proof takes the recovery form and sends no old password.
 page.evaluate("([k,v])=>localStorage.setItem(k,JSON.stringify(v))",[KEY+'-code-verifier','fixture-pkce-verifier/recovery'])
 page.goto(BASE+'/account?reset=1&code=mock-pkce-code',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Set new password')).to_be_visible(timeout=20000)
 expect(page.get_by_label('Current password',exact=True)).to_have_count(0)
 page.get_by_label('Password',exact=True).fill('recovered fixture passphrase')
 page.get_by_role('button',name='Set new password').click()
 expect(page.get_by_text('Password updated.',exact=True)).to_be_visible(timeout=15000)
 assert calls[-1]['password']=='recovered fixture passphrase' and 'current_password' not in calls[-1],calls
 browser.close()
print('Password browser security: reject URL-only recovery; require current password, strong new password, allow verified PKCE recovery.')
