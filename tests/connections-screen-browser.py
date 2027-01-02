"""Separate following/followers routes and stable first-render tests; synthetic auth."""
import json,os,time
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
USER={'id':'22000000-0000-0000-0000-000000000001','email':'example@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'access_token':'mock-access-token','refresh_token':'mock-refresh-token','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}
ME='a'*64;FRIEND='b'*64;FOLLOWER='c'*64
args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']
def mock(value):return lambda r:r.fulfill(json=value)
with sync_playwright() as p:
 def launch():return p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=args)
 browser=launch();raw=browser.new_page(java_script_enabled=False,viewport={'width':390,'height':844})
 for route,view in [('/following','following'),('/followers','followers'),('/following?view=followers','followers')]:
  raw.goto(BASE+route,wait_until='domcontentloaded')
  expect(raw.locator('.connectionScreen')).to_have_attribute('data-connections-view',view)
  expect(raw.locator('.connectionViewTabs [aria-current=page]')).to_have_text(view.capitalize())
  expect(raw.get_by_role('heading',name=view.capitalize(),exact=True)).to_be_visible()
  expect(raw.locator('.hubHero,.hubWelcome,.earningsHome,.earningsHero')).to_have_count(0)
  expect(raw.locator('.authArt')).to_be_hidden()
 browser.close()
 browser=launch();page=browser.new_page(viewport={'width':390,'height':844});errors=[];mutations=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("localStorage.setItem("+json.dumps(KEY)+","+json.dumps(json.dumps(SESSION))+");window.badFrames=[];new MutationObserver(()=>{const v=location.pathname.slice(1),s=document.querySelector('.connectionScreen');if(document.querySelector('.hubHero,.hubWelcome,.earningsHero,.earningsHome')||s&&s.dataset.connectionsView!==v)window.badFrames.push(v)}).observe(document,{childList:true,subtree:true,attributes:true});")
 def auth(r):
  cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
  if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=cors,body='')
  time.sleep(.35);r.fulfill(json=USER,headers=cors)
 page.route('https://account-test.supabase.co/**',auth)
 for endpoint,data in {'age':{'status':'adult'},'profiles':{'profile':{'publicId':ME,'displayName':'Game Explorer','username':'game_explorer'}},'preferences?status=1':{'preferences':{'topics':[],'games':[],'completed':True}},'subscriptions':{'channels':[{'channel':'Xbox','following':True}]},'timeline':{'following':[]}}.items():page.route(BASE+'/'+endpoint,mock(data))
 def social(r):
  if r.request.method=='POST':
   body=r.request.post_data_json;mutations.append(body);return r.fulfill(json={'followed':body['value']})
  r.fulfill(json={'following':1,'followers':1,'people':[{'id':FRIEND,'name':'Shared Friend','username':'shared_friend','channelKey':'Player abc1234'}]})
 page.route(BASE+'/profiles/social',social)
 page.route(BASE+'/profiles/social/followers?offset=0',mock({'people':[{'id':FOLLOWER,'name':'Follower One','username':'follower_one','followed':False}],'nextOffset':30,'linkedCount':31}))
 page.route(BASE+'/profiles/social/followers?offset=30',mock({'people':[{'id':'d'*64,'name':'Follower Two','username':'follower_two','followed':True}],'nextOffset':None,'linkedCount':31}))
 page.goto(BASE+'/following',wait_until='domcontentloaded')
 expect(page.locator('.connectionTopName h1')).to_have_text('Game Explorer')
 expect(page.locator('.connectionTopName small')).to_have_text('@game_explorer')
 expect(page.locator('.connectionScreenRow')).to_have_count(2)
 expect(page.get_by_role('link',name='Shared Friend',exact=False)).to_have_attribute('href','/profile/'+FRIEND)
 expect(page.get_by_role('button',name='Unfollow Shared Friend')).to_be_visible()
 page.get_by_role('button',name='Unfollow Shared Friend').click()
 expect(page.get_by_role('button',name='Follow Shared Friend')).to_be_visible()
 assert mutations[-1]=={'profile':FRIEND,'value':False}
 page.get_by_role('button',name='Follow Shared Friend').click()
 expect(page.get_by_role('button',name='Unfollow Shared Friend')).to_be_visible()
 assert page.evaluate('window.badFrames')==[]
 page.screenshot(path='/tmp/aempy-following-mobile.png')
 page.locator('.connectionViewTabs').get_by_role('link',name='Followers').click()
 expect(page).to_have_url(BASE+'/followers')
 expect(page.locator('.connectionViewTabs [aria-current=page]')).to_have_text('Followers')
 expect(page.get_by_role('link',name='Follower One',exact=False)).to_be_visible()
 expect(page.get_by_role('link',name='Shared Friend',exact=False)).to_have_count(0)
 page.get_by_role('button',name='Follow Follower One').click()
 expect(page.get_by_role('button',name='Unfollow Follower One')).to_be_visible()
 page.get_by_role('button',name='Show more followers').click()
 expect(page.get_by_role('link',name='Follower Two',exact=False)).to_be_visible()
 expect(page.get_by_role('button',name='Unfollow Follower Two')).to_be_visible()
 assert page.evaluate('window.badFrames')==[]
 for width in (320,390,768,1280):
  page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-followers-mobile.png')
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('.connectionViewTabs [aria-current=page]')).to_have_text('Followers')
 expect(page.get_by_role('link',name='Follower One',exact=False)).to_be_visible()
 assert page.evaluate('window.badFrames')==[]
 assert not errors,errors
 browser.close()
print('Connections screen: two SSR views, no generic account flash, direct navigation, follow/unfollow, pagination and mobile layout passed.')
