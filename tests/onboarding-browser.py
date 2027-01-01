"""Browser signup onboarding / preference edit / first feed with local mock data."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
USER={'id':'22000000-0000-0000-0000-000000000001','email':'creator@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'access_token':'mock-access-token','refresh_token':'mock-refresh-token','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}
CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
choices={'topics':[{'id':'sim','label':'Cozy & simulation','icon':'✿'},{'id':'ai-anime','label':'AI anime','icon':'✧'},{'id':'gameboy','label':'Retro & Game Boy','icon':'▣'},{'id':'tcg','label':'Trading card games','icon':'♠'},{'id':'board-games','label':'Board games','icon':'♟'},{'id':'anime','label':'Anime','icon':'✧'},{'id':'movies','label':'Movies','icon':'▣'}],'games':[{'id':'1','name':'Cozy Farm','genre':'Simulation','art':None,'top':True},{'id':'2','name':'Battle Game','genre':'FPS','art':None,'top':True}],'creators':[{'channel':'Cozy Creator','label':'Cozy Creator','posts':1,'game':'Cozy Farm'},{'channel':'Battle Creator','label':'Battle Creator','posts':1,'game':'Battle Game'}]}
posts=[{'id':'CozyVideo01','title':'A cozy adventure','channel':'Cozy Creator','game':'Cozy Farm','category':'Gameplay','created':1798412522000},{'id':'BattlVideo1','title':'A battle adventure','channel':'Battle Creator','game':'Battle Game','category':'Gameplay','created':1798412522001}]
state={'preferences':{'topics':[],'games':[],'completed':False},'signals':{},'following':[]}
saved=[]
def handler(obj):return lambda r:r.fulfill(json=obj)
def preferences(route):
 if route.request.method=='POST':
  data=route.request.post_data_json
  assert route.request.headers['authorization']=='Bearer mock-access-token'
  saved.append(data)
  if data.get('skip'):state['preferences']['completed']=True
  else:
   state['preferences']=data
   state['signals']={'exact':['cozyfarm'] if '1' in data['games'] else [],'related':['cozyfarm'] if 'sim' in data['topics'] else [],'ai':['anime'] if 'ai-anime' in data['topics'] else [],'categories':[]}
 route.fulfill(json={'preferences':state['preferences'],'signals':state['signals'],**(choices if 'options=1' in route.request.url else {})})
def subscriptions(r):
 data=r.request.post_data_json
 if data['action']=='followMany':
  assert data['names']==['Cozy Creator']
  state['following']=list(set(state['following']+data['names']))
 r.fulfill(json={'studio':False,'channels':[{'channel':c,'following':True,'count':1} for c in state['following']]})
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.add_init_script("const s="+json.dumps(json.dumps(SESSION))+";localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',s);localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',s)")
 set_audience(page,BASE,'adult','mock-access-token')
 page.route('https://account-test.supabase.co/**',lambda r:r.fulfill(status=200,headers=CORS,json=USER))
 page.route('https://www.youtube.com/**',lambda r:r.abort());page.route('https://www.youtube-nocookie.com/**',lambda r:r.abort());page.route('https://i.ytimg.com/**',lambda r:r.abort())
 page.route(BASE+'/profiles',handler({'profile':{'username':'game_explorer','displayName':'Game Explorer'}}))
 page.route(BASE+'/age',handler({'status':'adult'}))
 page.route(BASE+'/preferences*',preferences)
 page.route(BASE+'/subscriptions',subscriptions)
 page.route(BASE+'/videos*',handler(posts))
 for name,data in {'viewers':{},'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'enabled':False,'price':0,'top':None}}.items():page.route(BASE+'/'+name+'*',handler(data))
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(BASE+'/account',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=25000)
 expect(page.get_by_role('heading',name='What do you enjoy?')).to_have_count(0)
 page.goto(BASE+'/account?returnTo=%2Fgame%2F1245620',wait_until='domcontentloaded')
 expect(page).to_have_url(BASE+'/game/1245620',timeout=15000)
 # Explicit new-signup email-confirmation journey still offers personalization.
 page.goto(BASE+'/account?onboarding=1',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='What do you enjoy?')).to_be_visible(timeout=25000)
 page.get_by_role('button',name='Cozy & simulation').click()
 expect(page.get_by_role('button',name='Cozy & simulation')).to_have_attribute('aria-pressed','true')
 page.get_by_role('button',name='AI anime').click()
 for label in ['Retro & Game Boy','Trading card games','Board games','Anime','Movies']:
  page.get_by_role('button',name=label,exact=True).click()
  expect(page.get_by_role('button',name=label,exact=True)).to_have_attribute('aria-pressed','true')
 page.get_by_role('searchbox',name='Search available games').fill('Cozy')
 expect(page.get_by_role('button',name='Battle Game',exact=False)).not_to_be_visible()
 page.get_by_role('button',name='Cozy Farm',exact=False).click()
 for w in [320,390,768,1280]:
  page.set_viewport_size({'width':w,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-interests-mobile.png',full_page=True)
 page.get_by_role('button',name='Continue').click()
 expect(page.get_by_role('heading',name='Find creators to follow')).to_be_visible()
 page.get_by_role('button',name='Cozy Creator',exact=False).click()
 expect(page.get_by_role('button',name='Cozy Creator',exact=False)).to_have_attribute('aria-pressed','true')
 page.screenshot(path='/tmp/aempy-follow-creators-mobile.png',full_page=True)
 page.get_by_role('button',name='Finish & explore',exact=False).click()
 expect(page).to_have_url(BASE+'/')
 expect(page.locator('#videos .clip .title').first).to_have_text('A cozy adventure',timeout=15000)
 assert page.locator('#videos .clip .title').filter(has_text='A battle adventure').count()==1
 assert state['following']==['Cozy Creator'] and saved[-1]=={'topics':['sim','ai-anime','gameboy','tcg','board-games','anime','movies'],'games':['1'],'completed':True}
 page.goto(BASE+'/account?interests=1',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='What do you enjoy?')).to_be_visible(timeout=25000)
 expect(page.get_by_role('button',name='AI anime')).to_have_attribute('aria-pressed','true')
 expect(page.get_by_role('button',name='Retro & Game Boy')).to_have_attribute('aria-pressed','true')
 expect(page.get_by_role('button',name='Trading card games')).to_have_attribute('aria-pressed','true')
 expect(page.get_by_role('button',name='Board games')).to_have_attribute('aria-pressed','true')
 page.get_by_role('button',name='Continue').click()
 expect(page.get_by_role('button',name='Cozy Creator',exact=False)).to_be_disabled()
 page.get_by_role('button',name='Cancel',exact=True).click()
 expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=15000)
 assert not errors,errors
 browser.close()
 print('Onboarding browser passed: optional interest selection, game search, creator follow, Home ordering without excluding content, responsive layout, edit and skip.')
