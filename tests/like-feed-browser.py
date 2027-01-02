"""Local verified-like feed simulation. No real user data, media or writes."""
import os,time,json
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
now=int(time.time()*1000);day=86400000
def post(id,title,game,channel,created,category='Guides'):
 return {'id':id,'title':title,'game':game,'channel':channel,'created':created,'category':category}
seed=post('SeedPost001','Game guide I like','Cozy Farm','Small creator',now-day)
related=post('Match000001','Related game guide','Cozy Farm','Small creator',now-day)
other=post('Other000001','Unrelated popular guide','Battle Game','Other creator',now-day)
old=post('OldViral001','Older guide with new likes','Retro game','Another creator',now-60*day)
posts=[seed,related,other,old]
key=lambda p:p['id']+'-'+str(p['created'])
totals={key(seed):{'liked':0,'videos':0,'myLike':False,'recentLikes':0},key(other):{'liked':8,'videos':0,'myLike':False,'recentLikes':0},key(old):{'liked':40,'videos':0,'myLike':False,'recentLikes':20}}
actions=[]
def timeline(route):
 data=route.request.post_data_json
 if data['action']=='liked':
  assert data['id']==seed['id']
  actions.append(data['value']);row=totals[key(seed)];row.update(myLike=data['value'],liked=int(data['value']),recentLikes=int(data['value']))
 assert data['action'] in ('read','liked'), data
 route.fulfill(json={'me':'testplayer','following':[],'profileFollowing':[],'shares':[],'totals':totals})
def mock(value):return lambda r:r.fulfill(json=value)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 session={'user':{'id':'like-fixture'},'access_token':'mock-token','expires_at':int(time.time())+3600}
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
 set_audience(page,BASE,'adult')
 page.route('https://**/*',lambda r:r.abort())
 for endpoint,value in {'age':{'status':'adult'},'videos':posts,'viewers':{other['id']:60,old['id']:1000},'subscriptions':{'studio':False,'channels':[]},'boosts':{'active':[],'enabled':False},'comments':{'count':0,'price':0,'enabled':False,'top':None},'preferences':{'preferences':{'completed':True},'signals':{}},'notifications/api':{'unread':0}}.items():
  page.route(BASE+'/'+endpoint+'*',mock(value))
 page.route(BASE+'/timeline',timeline)
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.locator('.homeClip')).to_have_count(15)
 def order():return page.locator('.homePostTitle').all_text_contents()
 def before(a,b):return order().index(a['title'])<order().index(b['title'])
 expect(page.locator('#homeMore')).not_to_be_visible()
 page.wait_for_function("()=>document.querySelector('[data-id=SeedPost001][data-toggle=liked]')?.disabled===false")
 assert before(other,related),order()
 initial=order()
 card=page.locator('.homeClip').filter(has=page.locator(f'.homePostTitle[href="/watch/{seed["id"]}"]'))
 def like(value):
  card.locator('[data-toggle=liked]').click()
  expect(card.locator('[data-toggle=liked]')).to_have_attribute('aria-pressed',str(value).lower())
  expect(card.locator('[data-toggle=liked]')).to_have_attribute('aria-busy','false')
 like(True);assert actions==[True]
 assert order()==initial,'Liking should not shift the viewport or restart the feed'
 page.get_by_role('button',name='Trending',exact=True).click()
 expect(page.locator('.homePostTitle').first).to_have_text(old['title'])
 page.get_by_role('button',name='For you',exact=True).click()
 assert before(related,other),order()
 like(False);assert actions==[True,False]
 page.get_by_role('button',name='Trending',exact=True).click()
 page.get_by_role('button',name='For you',exact=True).click()
 assert before(other,related),order()
 assert not errors,errors
 b.close()
print('Like feed: verified like nudges related game and creator on next ranking, unlike removes affinity, no viewport jump, recent likes drive organic Trending.')
