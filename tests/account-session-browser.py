"""Local auth session regression: sign in once, reopen Account, refresh and retry.
All credentials and endpoints are mocked; no real accounts or production writes."""
import json,os,time
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
PUBLIC_KEY='sb-fyiygeejsylbthfcddgi-auth-token'
USER={'id':'22000000-0000-0000-0000-000000000001','email':'creator@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
def session(access='mock-access-token',refresh='mock-refresh-token',expires=3600):
 return {'access_token':access,'refresh_token':refresh,'token_type':'bearer','expires_in':expires,'expires_at':int(time.time())+expires,'user':USER}
CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
def constant(value):return lambda r:r.fulfill(json=value)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844})
 calls=[];state={'delay':False,'fail':False,'revoked':False}
 def authenticate(r):
  url=r.request.url
  if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=CORS,body='')
  if '/token' in url:
   calls.append('refresh' if 'refresh_token' in url else 'password')
   if state['revoked']:return r.fulfill(status=400,headers=CORS,json={'code':'refresh_token_not_found','msg':'Invalid refresh token'})
   return r.fulfill(status=200,headers=CORS,json=session('refreshed-token','rotated-refresh') if 'refresh_token' in url else session())
  if '/logout' in url:return r.fulfill(status=204,headers=CORS,body='')
  if '/user' in url:
   calls.append('user')
   if state['delay']:time.sleep(0.6)
   if state['fail']:return r.fulfill(status=503,headers=CORS,json={'message':'temporary unavailable'})
   return r.fulfill(status=200,headers=CORS,json=USER)
  return r.fulfill(status=404,headers=CORS,json={})
 page.route('https://account-test.supabase.co/**',authenticate)
 page.route('https://www.youtube.com/**',lambda r:r.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda r:r.abort())
 page.route('https://i.ytimg.com/**',lambda r:r.abort())
 set_audience(page,BASE,'adult','mock-access-token')
 for path,body in {'age':{'status':'adult'},'profiles':{'profile':{'username':'game_explorer','displayName':'Game Explorer'}},'preferences':{'preferences':{'topics':[],'games':[],'completed':True},'signals':{}},'videos':[],'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'enabled':False,'price':0},'notifications/api':{'unread':0}}.items():
  page.route(BASE+'/'+path+'*',constant(body))
 page.goto(BASE+'/account')
 expect(page.get_by_role('heading',name='Sign in',exact=True)).to_be_visible()
 page.get_by_label('Email address').fill(USER['email']);page.get_by_label('Password',exact=True).fill('mock-only-password')
 page.get_by_role('button',name='Sign in',exact=True).click()
 expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=20000)
 assert page.evaluate("(k)=>JSON.parse(localStorage.getItem(k)).refresh_token",KEY)=='mock-refresh-token'
 # Record even a transient login-form flash starting with the initial HTML.
 page.add_init_script("""window.sawLogin=false;new MutationObserver(()=>{if(document.querySelector('.authCard input[name=password]'))window.sawLogin=true}).observe(document,{subtree:true,childList:true});""")
 state['delay']=True
 page.goto(BASE+'/',wait_until='domcontentloaded')
 page.locator('.homeBottomNav a[href="/account"]').click()
 page.get_by_role('link',name='Earnings dashboard',exact=True).click()
 expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=20000)
 assert not page.evaluate('window.sawLogin')
 assert calls.count('password')==1
 # Direct URL, saved history, and reload must preserve the same session.
 page.goto(BASE+'/account?library=saved')
 expect(page.get_by_role('heading',name='Your gaming library')).to_be_visible(timeout=20000)
 assert not page.evaluate('window.sawLogin')
 page.reload()
 expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=20000)
 assert not page.evaluate('window.sawLogin')
 # Transient verification failure is a retry screen rather than a sign-in.
 state['delay']=False;state['fail']=True
 page.goto(BASE+'/account')
 expect(page.get_by_role('button',name='Try again')).to_be_visible(timeout=25000)
 expect(page.get_by_label('Password',exact=True)).to_have_count(0)
 assert page.evaluate("(k)=>!!localStorage.getItem(k)",KEY)
 state['fail']=False;page.get_by_role('button',name='Try again').click()
 expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=20000)
 assert calls.count('password')==1
 # Expired token while browsing, before visiting Account: the gallery SDK
 # must rotate it in the background so the user remains signed in.
 page.goto(BASE+'/',wait_until='domcontentloaded')
 page.evaluate("([k,s])=>localStorage.setItem(k,JSON.stringify(s))",[KEY,session(expires=-30)])
 page.reload(wait_until='domcontentloaded')
 page.wait_for_function("(k)=>JSON.parse(localStorage.getItem(k)||'null')?.refresh_token==='rotated-refresh'",arg=KEY,timeout=20000)
 assert 'refresh' in calls and calls.count('password')==1
 expect(page.locator('.homeBottomNav a[href="/account"] .mobileAccountAvatar')).to_be_visible(timeout=15000)
 page.goto(BASE+'/account')
 expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=20000)
 assert 'refresh' in calls and calls.count('password')==1
 assert page.evaluate("(k)=>JSON.parse(localStorage.getItem(k)).refresh_token",KEY)=='rotated-refresh'
 assert not page.evaluate('window.sawLogin')
 # Genuine refresh-token revocation must still require login.
 page.goto(BASE+'/',wait_until='domcontentloaded')
 state['revoked']=True
 page.evaluate("([k,s])=>localStorage.setItem(k,JSON.stringify(s))",[KEY,session(expires=-30)])
 page.goto(BASE+'/account')
 expect(page.get_by_role('heading',name='Sign in',exact=True)).to_be_visible(timeout=20000)
 assert not page.evaluate("(k)=>localStorage.getItem(k)",KEY)
 b.close()
print('Account session tests passed: password login once, Account drawer, saved history, reload, retry, token refresh, revoked session.')
