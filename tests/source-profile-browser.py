"""Source profile visitor layout: real route, synthetic source posts/actions."""
import os
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
CHANNEL='GameSpot'
POSTS=[{'id':'Video000001','channel':CHANNEL,'title':'Gameplay walkthrough','game':'Counter-Strike 2','category':'Guides','created':1798412522002},{'id':'Short000001','channel':CHANNEL,'title':'Quick clip','game':'Counter-Strike 2','category':'Highlights','short':True,'created':1798412522001},{'id':'Article0001','channel':CHANNEL,'title':'Game guide article','game':'Indie game','category':'Articles','article':True,'description':'Sample guide','created':1798412522000},{'id':'Other000001','channel':'Different source','title':'Other post','game':'Indie game','category':'Gameplay','created':1798412522003}]
followed=False
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 def mock(value):return lambda r:r.fulfill(json=value)
 for path,value in {'videos':POSTS,'timeline':{'me':'f'*20,'following':[],'shares':[],'totals':{}},'viewers':{},'boosts':{'active':[],'plans':{}},'age':{'status':'guest'},'comments':{'count':0,'enabled':False},'notifications/api':{'unread':0}}.items():page.route(BASE+'/'+path+'*',mock(value))
 def subscriptions(r):
  global followed
  body=r.request.post_data_json
  if body['action']=='follow':assert body['name']==CHANNEL;followed=body['value']
  r.fulfill(json={'studio':False,'channels':[{'channel':CHANNEL,'count':int(followed),'following':followed,'visible':True,'editable':False,'profile':{'bio':'Public source bio','location':'Austin','links':['https://example.com']}}]})
 page.route(BASE+'/subscriptions',subscriptions)
 page.goto(BASE+'/channel/@GameSpot',wait_until='domcontentloaded')
 expect(page.locator('.channelName h1')).to_have_text(CHANNEL)
 expect(page.locator('.channelEyebrow')).to_have_text('YouTube source profile')
 expect(page.locator('header .sourceTopIdentity strong')).to_have_text(CHANNEL)
 expect(page.locator('header #sourceTopCount')).to_have_text('3 posts')
 expect(page.locator('header .brand')).to_be_hidden()
 expect(page.locator('header .mobileContextBack')).to_be_visible()
 expect(page.locator('header #sourceTopShare')).to_be_visible()
 expect(page.locator('#channelAbout')).to_contain_text('Public source bio')
 expect(page.locator('#channelCount')).to_have_text('0 Aempy followers')
 expect(page.locator('#videos .channelClip')).to_have_count(3)
 expect(page.get_by_text('Other post')).to_have_count(0)
 expect(page.locator('#channelManagement')).to_be_hidden()
 expect(page.locator('.channelActions .follow')).to_have_text('Follow')
 assert page.locator('#sourceMore').bounding_box()['x']<page.locator('#sourceLatestComments').bounding_box()['x']<page.locator('.channelActions .follow').bounding_box()['x']
 expect(page.locator('#sourceLatestComments')).to_have_attribute('href','/watch/Video000001?comments=Video000001')
 page.locator('#sourceMore summary').click()
 expect(page.get_by_role('button',name='Copy profile link')).to_be_visible()
 page.keyboard.press('Escape')
 expect(page.get_by_role('button',name='Copy profile link')).to_be_hidden()
 page.locator('.channelActions .follow').click()
 expect(page.locator('.channelActions .follow')).to_have_text('Following')
 expect(page.locator('#channelCount')).to_have_text('1 Aempy follower')
 page.locator('.channelActions .follow').click()
 expect(page.locator('.channelActions .follow')).to_have_text('Follow')
 page.get_by_role('button',name='Media',exact=True).click()
 expect(page.locator('#videos .channelClip')).to_have_count(2)
 page.get_by_role('button',name='Articles',exact=True).click()
 expect(page.locator('#videos .channelClip')).to_have_count(1)
 page.locator('header .search').click()
 expect(page.locator('#videoSearch')).to_be_focused()
 page.locator('#videoSearch').fill('Quick clip')
 expect(page.locator('.postSearchLinks a')).to_have_count(1)
 page.get_by_role('button',name='Back from search').click()
 page.get_by_role('button',name='Posts',exact=True).click()
 expect(page.locator('#videos .channelClip')).to_have_count(3)
 for width in (320,390,760):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  for selector in ('.channelAccent','#videos .channelClip .media'):
   rect=page.locator(selector).first.bounding_box()
   assert abs(rect['x'])<=1 and abs(rect['width']-width)<=1,(selector,width,rect)
 page.set_viewport_size({'width':390,'height':844})
 page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path='/tmp/aempy-source-profile-mobile.png')
 page.set_viewport_size({'width':1280,'height':900})
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 expect(page.locator('.channelAccent')).to_be_visible()
 assert not errors,errors
 browser.close()
print('Source profile visitor layout: full-width cover/media, real attribution, menu, follows, search and tabs passed.')
