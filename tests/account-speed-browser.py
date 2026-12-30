"""Exercise the returning-account experience under deterministic network delay.
Only test credentials and mocked private data are used."""
import asyncio,json,os,time
from playwright.async_api import async_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
USER={'id':'22000000-0000-0000-0000-000000000001','email':'creator@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'access_token':'mock-access-token','refresh_token':'mock-refresh-token','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}
CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
  page=await browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
  starts={};finishes={};errors=[]
  page.on('pageerror',lambda err:errors.append(str(err)))
  await page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(SESSION))+");window.flash=false;new MutationObserver(()=>{if(document.querySelector('.authCard input[name=password]'))window.flash=true}).observe(document,{subtree:true,childList:true});")
  async def auth(r):
   if r.request.method=='OPTIONS':return await r.fulfill(status=200,headers=CORS,body='')
   starts['verify']=time.monotonic();await asyncio.sleep(.85);finishes['verify']=time.monotonic()
   await r.fulfill(status=200,headers=CORS,json=USER)
  async def respond(r,key,body,delay=0):
   starts.setdefault(key,time.monotonic());await asyncio.sleep(delay);finishes[key]=time.monotonic()
   await r.fulfill(json=body)
  await page.route('https://account-test.supabase.co/**',auth)
  await page.route('https://i.ytimg.com/**',lambda r:r.abort())
  await page.route(BASE+'/age',lambda r:respond(r,'age',{'status':'adult'},.85))
  await page.route(BASE+'/profiles',lambda r:respond(r,'profile',{'profile':{'username':'game_explorer','displayName':'Game Explorer'}},.85))
  await page.route(BASE+'/preferences*',lambda r:respond(r,'preferences',{'preferences':{'topics':[],'games':[],'completed':True},'signals':{}},.85))
  post={'id':'Video000001','title':'My saved video','channel':'Creator','game':'Elden Ring','category':'Gameplay','created':100}
  await page.route(BASE+'/videos*',lambda r:respond(r,'posts',[post],.2))
  await page.route(BASE+'/timeline',lambda r:respond(r,'timeline',{'me':'testplayer','following':[],'shares':[],'totals':{'Video000001-100':{'mySave':True,'myLike':False,'liked':0,'videos':1},'Video000001':{'mySave':True,'myLike':False,'liked':0,'videos':1}}},.2))
  await page.route(BASE+'/subscriptions',lambda r:respond(r,'channels',{'studio':False,'channels':[]},2.5))
  await page.route(BASE+'/viewers',lambda r:respond(r,'views',{},2.5))
  await page.route(BASE+'/notifications/api',lambda r:respond(r,'notifications',{'unread':0}))
  await page.goto(BASE+'/account?library=saved',wait_until='domcontentloaded')
  await expect(page.locator('.hubLoading')).to_be_visible()
  await expect(page.locator('.authArt')).to_be_hidden()
  await expect(page.locator('.hubBottomNav')).to_be_visible()
  await expect(page.get_by_role('link',name='Home',exact=True).last).to_be_visible()
  assert await page.locator('.authCard input').count()==0
  await page.screenshot(path='/tmp/aempy-account-loading-mobile.png')
  await expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=15000)
  elapsed=time.monotonic()-min(starts[k] for k in ['verify','age','profile','preferences'])
  print(f'All four startup requests: {elapsed:.2f}s, fixed 0.85s response delays.')
  assert max(starts[k] for k in ['verify','age','profile','preferences'])-min(starts[k] for k in ['verify','age','profile','preferences'])<0.5,starts
  assert elapsed<2.4,elapsed
  assert not await page.evaluate('window.flash')
  await expect(page.get_by_text('My saved video',exact=True)).to_be_visible(timeout=10000)
  assert 'views' not in finishes and 'channels' not in finishes,finishes
  await page.locator('.hubBottomNav a[href="/account"]').click()
  await expect(page.get_by_role('link',name='Earnings dashboard')).to_be_visible()
  await page.screenshot(path='/tmp/aempy-account-loaded-mobile.png')
  await page.wait_for_timeout(3000)
  assert not errors,errors
  print('Passed: dashboard-shaped first paint, parallel startup, early saved posts while creator metrics still pending.')
  await browser.close()
asyncio.run(main())
