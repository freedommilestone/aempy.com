"""The first visible frame must already be the current Home design.
Block JavaScript and slow data separately; no real engagement writes."""
import os,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')

def verify_shell(page,selected='For you'):
 expect(page.locator('body')).to_have_class('cleanHome')
 expect(page.locator('#sections button')).to_have_text(['For you','Trending','Following','Your Posts'])
 expect(page.locator('#sections button[aria-pressed=true]')).to_have_text(selected)
 expect(page.locator('.homeBottomNav a')).to_have_text(['Home','Discover','Post','Communities','Notifications'],use_inner_text=True)
 expect(page.locator('header .mobileProfileTrigger')).to_be_visible()
 expect(page.locator('header .search')).to_be_visible()
 expect(page.locator('#rail')).not_to_be_visible()
 expect(page.locator('#right')).not_to_be_visible()
 expect(page.locator('.composer')).not_to_be_visible()
 expect(page.locator('.homeLookup')).not_to_be_visible()
 expect(page.locator('.seoClip')).to_have_count(0)
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert page.evaluate("Array.from(document.querySelectorAll('link[rel=stylesheet]')).every(e=>e.parentElement===document.head)")
 post=page.locator('.homeBottomNav a[href="/create"]').bounding_box()
 assert abs(post['x']+post['width']/2-195)<2,post

def bind(page):
 page.route('https://**/*',lambda route:route.abort())
 data={'viewers':{},'timeline':{'me':'fixture','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None},'videos':[]}
 for path,body in data.items():page.route(BASE+'/'+path+'*',(lambda val:lambda route:route.fulfill(json=val))(body))
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,java_script_enabled=False)
 bind(page)
 page.goto(BASE+'/',wait_until='load')
 verify_shell(page)
 expect(page.locator('#videos .homeClip').first).to_be_visible()
 media=page.locator('#videos .homeClip .media,#videos .homeClip .sampleHomeMedia').first.bounding_box()
 assert media['width']>=388,media
 page.screenshot(path='/tmp/aempy-first-paint-mobile.png')
 for key,label in [('following','Following'),('mine','Your Posts'),('trending','Trending')]:
  page.goto(BASE+'/?feed='+key,wait_until='load');verify_shell(page,label)
  if key in ['following','mine']:
   expect(page.locator('#videos .homeClip')).to_have_count(0)
   expect(page.locator('#videos [aria-busy=true]')).to_be_visible()
 page.goto(BASE+'/?sample=1',wait_until='load');verify_shell(page)
 expect(page.locator('.sampleFeedNotice')).to_be_visible()
 # Hold network initialization after the JS mount, and observe first-frame
 # shell/card geometry throughout. Only local fixture requests are fulfilled.
 page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 bind(page);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 held=[]
 def hold(route):
  if held:route.fulfill(json=[])
  else:held.append(route)
 page.route(BASE+'/videos*',hold)
 page.goto(BASE+'/',wait_until='domcontentloaded')
 page.wait_for_function("()=>document.querySelector('#homeMore') !== null")
 verify_shell(page)
 expect(page.locator('#videos .homeClip').first).to_be_visible()
 expect(page.locator('header .mobileProfileTrigger')).to_have_count(1)
 before=page.locator('.homeFeedHeader').bounding_box()
 for _ in range(30):
  if held:break
  page.wait_for_timeout(100)
 assert held,'initial videos request not made'
 held[0].fulfill(json=[])
 page.wait_for_function("()=>!document.querySelector('[data-home-first-card]')")
 verify_shell(page)
 after=page.locator('.homeFeedHeader').bounding_box()
 assert abs(before['height']-after['height'])<2,(before,after)
 page.get_by_role('button',name='Following',exact=True).click()
 expect(page.locator('#sections button[aria-pressed=true]')).to_have_text('Following')
 page.get_by_role('button',name='Your Posts',exact=True).click()
 expect(page.locator('.homeMineEmpty')).to_contain_text('Sign in')
 assert not errors,errors
 page.close();browser.close()
print('Home first-render passed: current shell with JavaScript disabled and delayed API, full-width media, five nav links, selected tabs, no old layout or duplicate profile icon.')
