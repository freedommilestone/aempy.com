"""Synthetic slow API regression: render moderated server seed without waiting,
preserve existing nodes, then hydrate reads. No external media or live writes."""
import os,time,json,re
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
now=int(time.time()*1000)
def post(id,title,age=0):
 return {'id':id,'title':title,'channel':'Fixture creator','game':'Fixture game','category':'Guides','created':now-age,'description':'Fixture description','ageSuitable':True}
first=post('FirstSeed01','First verified seed',100)
second=post('SecondSee01','Second verified seed',200)
later=post('ExtraPost01','Additional catalog post',-100)
key=lambda x:x['id']+'-'+str(x['created'])
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 session={'user':{'id':'fast-feed-test'},'access_token':'fixture-token','expires_at':int(time.time())+3600}
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
 page.add_init_script("localStorage.setItem('aempy-fast-feed-test-feed-rank-hints-v1',"+json.dumps(json.dumps({'at':now,'rows':[[key(second),{'liked':50,'recentLikes':25,'videos':0,'myLike':False}]]}))+")")
 set_audience(page,BASE,'adult','fixture-token')
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 for path,data in {'preferences':{'signals':{}},'notifications/api':{'unread':0},'profiles':{},'comments':{'count':0,'price':0,'enabled':False,'top':None}}.items():
  page.route(BASE+'/'+path+'*',(lambda val:lambda r:r.fulfill(json=val))(data))
 def page_seed(r):
  response=r.fetch()
  html=response.text()
  html=re.sub(r'window.AEMPY_PICKS=.*?;window.AEMPY_INITIAL_POSTS=', 'window.AEMPY_PICKS=[];window.AEMPY_INITIAL_POSTS=',html,count=1)
  html=re.sub(r'window.AEMPY_INITIAL_POSTS=.*?;window.AEMPY_HOME_SEED_READY=', 'window.AEMPY_INITIAL_POSTS='+json.dumps([first,second])+';window.AEMPY_HOME_SEED_READY=',html,count=1)
  html=re.sub(r'window.AEMPY_HOME_SEED_READY=(?:true|false)', 'window.AEMPY_HOME_SEED_READY=true',html,count=1)
  r.fulfill(response=response,body=html)
 page.route(BASE+'/',page_seed)
 held={}
 for path in ['videos','viewers','timeline','boosts','subscriptions']:
  page.route(BASE+'/'+path,(lambda name:lambda r:held.setdefault(name,r))(path))
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.locator('#homeLoading')).not_to_be_visible(timeout=3000)
 expect(page.locator('#videos .homePostTitle')).to_have_count(2)
 assert page.locator('#videos .homePostTitle').all_text_contents()==[second['title'],first['title']]
 # Rank-only cached signal never fabricates visible reaction counts.
 expect(page.locator('[data-toggle=liked][data-id='+second['id']+'] .actionCount')).to_have_count(0)
 page.evaluate("window.firstCard=document.querySelector('#videos .homeClip');window.originalOrder=[...document.querySelectorAll('#videos .homePostTitle')].map(x=>x.textContent)")
 page.wait_for_timeout(1000)
 assert 'videos' in held and 'timeline' in held and 'viewers' in held,held.keys()
 # These source reads are still held. Snapshot must already be visible.
 assert page.evaluate("window.firstCard===document.querySelector('#videos .homeClip')")
 # Fresh data includes another post. Do not reorder/recreate the existing nodes.
 held['videos'].fulfill(json=[later,second,first])
 held['viewers'].fulfill(json={first['id']:12})
 held['timeline'].fulfill(json={'me':'fixture','following':[],'profileFollowing':[],'shares':[],'totals':{key(first):{'liked':2,'videos':0,'myLike':True,'recentLikes':2}}})
 held['boosts'].fulfill(json={'active':[],'enabled':False})
 held['subscriptions'].fulfill(json={'studio':False,'channels':[]})
 expect(page.locator('[data-toggle=liked][data-id='+first['id']+']')).to_have_attribute('aria-pressed','true')
 expect(page.locator('[data-viewers='+first['id']+']')).to_have_text('12 views')
 expect(page.locator('#homeRefresh')).to_be_enabled()
 assert page.evaluate("window.firstCard===document.querySelector('#videos .homeClip') && JSON.stringify(window.originalOrder)===JSON.stringify([...document.querySelectorAll('#videos .homePostTitle')].slice(0,2).map(x=>x.textContent))")
 # The additional returned post is available without replacing the first view.
 if not page.locator('#videos .homePostTitle',has_text=later['title']).count():
  expect(page.locator('#homeMore')).to_be_visible()
  page.locator('#homeMore').click()
 expect(page.locator('#videos .homePostTitle',has_text=later['title'])).to_be_visible()
 assert page.evaluate("window.firstCard===document.querySelector('#videos .homeClip')")
 assert not errors,errors
 b.close()
print('Fast Home passed: verified seed visible before five slow reads, no DOM replacement or order flash, background reactions/views and appended catalog.')
