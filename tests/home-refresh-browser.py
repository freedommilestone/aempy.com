"""Exercise real Home UI with mock read-only catalog and clock; no production writes."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
now=int(time.time()*1000)
def post(i,channel='Creator',owned=False):
 return {'id':f'Feed{i:07d}','title':f'Post {i}','channel':channel,'game':'Example game','category':'Gameplay','created':now+i*1000,'mine':owned}
state={'posts':[post(i,'Followed' if i%2==0 else 'Creator',i%5==0) for i in range(45,0,-1)],'picks':[],'fail':False,'checks':0,'refreshes':0}
def manifest(rows):
 return [{'id':x['id'],'key':x['id'] if x.get('art') else x['id']+'-'+str(x['created']),'channel':x['channel'],'mine':x.get('mine',False)} for x in rows]
def bind(page):
 page.route('https://**/*',lambda r:r.abort())
 session={'user':{'id':'test-member'},'access_token':'mock-token','expires_at':int(time.time())+3600}
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
 set_audience(page,BASE,'adult')
 def videos(r):
  url=r.request.url
  if 'updates=1' in url:
   state['checks']+=1
   return r.fulfill(json={'entries':manifest(state['posts']+state['picks'])})
  if 'catalog=1' in url:
   state['refreshes']+=1
   if state['fail']:return r.fulfill(status=503,json={'message':'Unavailable'})
   return r.fulfill(json=state['posts']+state['picks'])
  return r.fulfill(json=state['posts'])
 page.route(BASE+'/videos*',videos)
 data={'viewers':{},'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[{'channel':'Followed','count':1,'following':True}]},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None},'preferences':{'preferences':{'completed':True},'signals':{}},'age':{'status':'adult'}}
 for endpoint,value in data.items():page.route(BASE+'/'+endpoint+'*',(lambda v:lambda r:r.fulfill(json=v))(value))
def touch(cdp,x,y,dx,dy):
 cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':0}]})
 for i in range(1,9):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/8,'y':y+dy*i/8,'id':0}]})
 cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce',has_touch=True,is_mobile=True)
 page.clock.install()
 bind(page);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.locator('#homeRefresh')).to_be_enabled(timeout=20000)
 expect(page.locator('#homeRefresh')).to_be_hidden()
 expect(page.locator('header .menu')).to_be_hidden()
 state['picks']=page.evaluate('window.AEMPY_PICKS')
 expect(page.locator('#videos .clip')).to_have_count(16)
 page.evaluate("window.firstNode=document.querySelector('#videos .clip')")
 # Sentinel automatically loads more without rebuilding existing videos or comments.
 page.locator('#homeMore').scroll_into_view_if_needed()
 expect(page.locator('#videos .clip')).to_have_count(32)
 assert page.evaluate("firstNode===document.querySelector('#videos .clip')")
 # New posts arrive while the user is reading mid-feed; no automatic insertion.
 state['posts']=[post(46,'Followed'),post(47,'Creator')]+state['posts']
 page.clock.fast_forward(61000)
 expect(page.locator('#homeNewPosts')).to_have_text('↑ 2 new posts')
 expect(page.locator('#homeNewPosts')).to_be_visible()
 assert page.locator('#videos [data-home-key^="Feed0000047"]').count()==0
 assert page.evaluate("firstNode===document.querySelector('#videos .clip')")
 assert page.evaluate('scrollY>0')
 page.screenshot(path='/tmp/aempy-new-posts-mobile.png',full_page=False)
 # Click new posts: latest content moves to top in this session.
 page.locator('#homeNewPosts').click()
 expect(page.locator('#videos .title').first).to_have_text('Post 47')
 expect(page.locator('#videos .title').nth(1)).to_have_text('Post 46')
 expect(page.locator('#videos .clip')).to_have_count(16)
 expect(page.locator('#homeNewPosts')).to_be_hidden()
 page.wait_for_function('()=>scrollY===0')
 assert state['refreshes']==1
 # Load the rest; no duplicates at the end.
 while page.locator('#homeMore').is_visible():
  before=page.locator('#videos .clip').count()
  page.locator('#homeMore').scroll_into_view_if_needed()
  page.wait_for_function('(n)=>document.querySelectorAll("#videos .clip").length>n',arg=before)
 expect(page.locator('#homeEnd')).to_be_visible()
 keys=page.locator('#videos [data-home-key]').evaluate_all('es=>es.map(e=>e.dataset.homeKey)')
 assert len(keys)==len(set(keys))==len(state['posts'])+len(state['picks'])
 # A failed refresh must leave existing posts untouched.
 state['fail']=True
 page.evaluate('window.scrollTo(0,0)')
 cdp=page.context.new_cdp_session(page)
 box=page.locator('#sections button').first.bounding_box()
 touch(cdp,box['x']+box['width']/2,box['y']+box['height']/2,0,140)
 expect(page.locator('#homePullStatus')).to_have_text('Could not refresh. Try again.')
 assert page.locator('#videos .clip').count()==len(keys)
 state['fail']=False
 page.evaluate('window.scrollTo(0,0)')
 page.clock.fast_forward(2000)
 # Real touchscreen pull at top (start on tabs, not player controls).
 state['posts'].insert(0,post(48,'Followed',True))
 box=page.locator('#sections button').first.bounding_box()
 touch(cdp,box['x']+box['width']/2,box['y']+box['height']/2,0,140)
 expect(page.locator('#videos .title').first).to_have_text('Post 48')
 assert state['refreshes']==3
 # A deleted/hidden/age-ineligible item disappears on next authoritative check,
 # without adding new unseen posts or destroying the retained neighbor.
 state['posts']=[r for r in state['posts'] if r['id']!='Feed0000048']
 page.evaluate("window.secondNode=document.querySelectorAll('#videos .clip')[1]")
 page.clock.fast_forward(61000)
 expect(page.locator('#videos [data-home-key^="Feed0000048"]')).to_have_count(0)
 assert page.evaluate("secondNode===document.querySelector('#videos .clip')")
 # Followed feeds only announce relevant new titles.
 page.get_by_role('button',name='Following',exact=True).click()
 state['posts']=[post(49,'Creator'),post(50,'Followed')]+state['posts']
 page.clock.fast_forward(61000)
 expect(page.locator('#homeNewPosts')).to_have_text('↑ 1 new post')
 page.locator('#homeNewPosts').click()
 expect(page.locator('#videos .title').first).to_have_text('Post 50')
 assert page.locator('#videos .title',has_text='Post 49').count()==0
 page.get_by_role('button',name='Your Posts',exact=True).click()
 assert all(t.startswith('Post ') for t in page.locator('#videos .title').all_text_contents())
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 assert not errors,errors
 browser.close()
 print('Home refresh browser passed: foreground new-post banner, stable infinite append, refresh/pull, no duplicates, failure, removal, tab scope and responsive layout.')
