"""Test Home feeds with mock engagement and ownership; no external media or writes."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
now=int(time.time()*1000)
posts=[
 {'id':'OwnVideo001','title':'My cozy clip','channel':'My channel','game':'Cozy Farm','category':'Gameplay','created':now-1000,'mine':True},
 {'id':'OwnArticle1','title':'My guide','channel':'My channel','game':'Cozy Farm','category':'Articles','created':now-2000,'mine':True,'article':True,'minutes':1,'description':'An original guide.'},
 {'id':'ViralVideo1','title':'Trending clip','channel':'Viral channel','game':'Battle Game','category':'Highlights','created':now-86400000},
 {'id':'PaidVideo01','title':'Sponsored clip','profileId':'a'*64,'channel':'Sponsor','game':'Other','category':'Gameplay','created':now-86400000*2}
]
def constant(value):return lambda r:r.fulfill(json=value)
def bind(page,guest=False):
 page.route('https://www.youtube.com/**',lambda r:r.abort());page.route('https://www.youtube-nocookie.com/**',lambda r:r.abort());page.route('https://i.ytimg.com/**',lambda r:r.abort())
 every={'viewers':{'ViralVideo1':500,'OwnVideo001':4},'timeline':{'me':'testplayer','following':[],'profileFollowing':['a'*64],'shares':[{'player':'someone','key':'ViralVideo1-'+str(posts[2]['created']),'id':'ViralVideo1','time':now-1000}],'totals':{'ViralVideo1-'+str(posts[2]['created']):{'liked':99,'videos':30}}},'subscriptions':{'studio':False,'channels':[{'channel':'Viral channel','count':5,'following':True}]},'boosts':{'active':[{'key':'PaidVideo01-'+str(posts[3]['created']),'campaign':'test'}],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None},'preferences':{'preferences':{'topics':[],'games':['cozy'],'completed':True},'signals':{'exact':['cozyfarm'],'related':[],'categories':[],'ai':[]}},'age':{'status':'adult'}}
 for name,data in every.items():page.route(BASE+'/'+name+'*',constant(data))
 page.route(BASE+'/videos*',constant([] if guest else posts))
 if not guest:
  session={'user':{'id':'test-member'},'access_token':'mock-token','expires_at':int(time.time())+3600}
  page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
  set_audience(page,BASE,'adult','mock-token')
def swipe(cdp,x,y,dx,dy,steps=8):
 cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':0}]})
 for i in range(1,steps+1) if dx or dy else []:
  cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/steps,'y':y+dy*i/steps,'id':0}]})
 cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
def touch_on(page,cdp,locator,dx,dy):
 box=locator.bounding_box()
 assert box,locator
 x=max(30,min(360,box['x']+box['width']/2))
 y=box['y']+box['height']/2
 swipe(cdp,x,y,dx,dy)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 guest=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce',has_touch=True,is_mobile=True)
 bind(guest,True)
 guest.goto(BASE+'/?feed=mine',wait_until='domcontentloaded')
 expect(guest.locator('.homeMineEmpty')).to_contain_text('Sign in to see and manage')
 expect(guest.locator('#videos .clip')).to_have_count(0)
 expect(guest.locator('.homeMineAction')).to_have_attribute('href','/account?returnTo=%2F%3Ffeed%3Dmine')
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce',has_touch=True,is_mobile=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)));bind(page)
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.locator('#sections button')).to_have_text(['For you','Trending','Following','Your Posts'])
 expect(page.locator('#videos .clip')).to_have_count(15,timeout=15000)
 expect(page.locator('#videos .title').first).to_have_text('My cozy clip',timeout=15000)
 page.get_by_role('button',name='Trending',exact=True).click()
 expect(page).to_have_url(BASE+'/?feed=trending')
 expect(page.locator('#videos .title').first).to_have_text('Trending clip')
 expect(page.locator('#homeFeedNote')).to_be_hidden()
 expect(page.locator('#homeFeedNote')).to_have_text('')
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#videos .title').first).to_have_text('Trending clip')
 expect(page.locator('#homeFeedNote')).to_be_hidden()
 expect(page.locator('[data-sponsored]')).to_have_count(0)
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  assert page.locator('#sections button').evaluate_all('rows=>rows.every(x=>Math.abs(x.getBoundingClientRect().top-rows[0].getBoundingClientRect().top)<2)')
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-trending-mobile.png',full_page=False)
 page.get_by_role('button',name='Following',exact=True).click()
 expect(page.locator('#videos .clip')).to_have_count(2);expect(page.locator('#videos .title',has_text='Trending clip')).to_be_visible();expect(page.locator('#videos .title',has_text='Sponsored clip')).to_be_visible()
 page.get_by_role('button',name='Your Posts',exact=True).click()
 expect(page).to_have_url(BASE+'/?feed=mine')
 expect(page.locator('#videos .clip')).to_have_count(2)
 expect(page.locator('#videos .title')).to_have_text(['My cozy clip','My guide'])
 expect(page.locator('.homeMineManage a')).to_have_count(2)
 expect(page.locator('.homeMineManage').first).to_contain_text('Shared from this browser')
 expect(page.locator('.homeMineManage').nth(1)).to_contain_text('On your profile')
 page.screenshot(path='/tmp/aempy-your-posts-mobile.png',full_page=False)
 page.get_by_role('button',name='Search',exact=True).click();page.locator('#videoSearch').fill('no match')
 expect(page.locator('#homeSearchStatus')).to_contain_text('No matching posts')
 page.get_by_role('button',name='Back from search').click()
 expect(page.locator('#videos .clip')).to_have_count(2)
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#videos .clip')).to_have_count(2)
 expect(page.locator('#sections button[aria-pressed=true]')).to_have_text('Your Posts')
 page.get_by_role('button',name='For you',exact=True).click()
 expect(page).to_have_url(BASE+'/')
 expect(page.locator('#videos .clip')).to_have_count(15)
 # Real touchscreen events: move through all tabs in both directions.
 cdp=page.context.new_cdp_session(page)
 def selected(name,path):
  expect(page.locator('#sections button[aria-pressed=true]')).to_have_text(name)
  expect(page).to_have_url(BASE+path)
 def from_feed(dx,dy=0):
  # A link/thumbnail can initiate a swipe without opening the post.
  swipe(cdp,250 if dx<0 else 130,330,dx,dy)
 from_feed(-150); selected('Trending','/?feed=trending')
 from_feed(-150); selected('Following','/?feed=following')
 from_feed(-150); selected('Your Posts','/?feed=mine')
 from_feed(-150); selected('Your Posts','/?feed=mine') # End does not wrap.
 from_feed(150); selected('Following','/?feed=following')
 from_feed(150); selected('Trending','/?feed=trending')
 from_feed(150); selected('For you','/')
 from_feed(150); selected('For you','/') # Start does not wrap.
 touch_on(page,cdp,page.get_by_role('button',name='Following',exact=True),-145,0)
 selected('Trending','/?feed=trending')
 touch_on(page,cdp,page.get_by_role('button',name='Trending',exact=True),145,0)
 selected('For you','/')
 from_feed(-35); selected('For you','/') # Short flick.
 from_feed(-125,180); selected('For you','/') # Diagonal vertical intent.
 page.evaluate('window.scrollTo(0,0)')
 swipe(cdp,210,590,0,-310);selected('For you','/')
 page.wait_for_function('scrollY>0')
 # Let native inertial scrolling finish before issuing a new tap.
 page.wait_for_timeout(1200)
 page.evaluate('window.scrollTo(0,0)')
 page.wait_for_timeout(150)
 # A swipe beginning near the viewport edge is reserved for browser navigation.
 swipe(cdp,10,330,180,0);selected('For you','/')
 page.wait_for_timeout(700)
 # Clicking after a swipe still changes tabs (and returning still preserves ownership).
 touch_on(page,cdp,page.get_by_role('button',name='Your Posts',exact=True),0,0)
 selected('Your Posts','/?feed=mine')
 expect(page.locator('#videos .clip')).to_have_count(2)
 touch_on(page,cdp,page.get_by_role('button',name='For you',exact=True),0,0)
 selected('For you','/')
 assert not errors,errors
 browser.close()
 print('Home tabs browser passed: four tabs, organic trending, no paid placement, personalized For You, Following, ownership-only Your Posts, direct links, guest gate, search, real touch swipes, vertical scrolling and narrow mobile layout.')
