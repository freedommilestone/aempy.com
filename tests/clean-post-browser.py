"""Test the actual local video, Short, article and editorial routes; mock all writes/reads."""
import os,json,time
from age_browser_helper import set_audience
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
POSTS=[
 {'id':'Video000001','title':'A useful gaming walkthrough','channel':'Example channel','game':'Indie game','category':'Guides','created':1798412522000,'description':'Helpful video notes.','tags':['indie']},
 {'id':'Article0001','title':'Indie creator guide','channel':'Example channel','game':'Indie game','category':'Articles','created':1798412522000,'article':True,'description':'A short guide to building games.','minutes':1},
 {'id':'Short000001','title':'Quick gaming clip','channel':'Example channel','game':'Indie game','category':'Highlights','created':1798412522001,'short':True},
]
DATA={'videos':POSTS,'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'owner':False,'studio':False,'enabled':False,'price':0,'entries':[{'name':'Reader','username':'reader','message':'Great post','created':1798412522000,'ref':'test','amount':500}]}}
def handler(value):return lambda route:route.fulfill(json=value)
def comments(route):
 if route.request.post_data_json.get('id')=='FYH9n37B7Yw':
  return route.fulfill(json={'count':0,'price':0,'enabled':False,'top':None,'entries':[]})
 if route.request.post_data_json.get('action')=='preview':
  return route.fulfill(json={'count':1,'price':100,'enabled':True,'top':{'name':'Reader','username':'reader','message':'Great post','amount':500}})
 return route.fulfill(json={**DATA['comments'],'price':100,'enabled':True,'share':70})
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':1366,'height':900},reduced_motion='reduce')
 # The full video/comment fixture is for an eligible adult account.
 session={'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':int(time.time())+3600}
 page.add_init_script("try{if(location.hostname==='127.0.0.1'||location.hostname==='localhost')localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")}catch{}")
 set_audience(page,BASE,'adult')
 page.route(BASE+'/age',handler({'status':'adult'}))
 page.route(BASE+'/preferences*',handler({'preferences':{'completed':True},'signals':{}}))
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for route,value in DATA.items():page.route(BASE+'/'+route+'*',comments if route=='comments' else handler(value))
 page.route('https://www.youtube.com/**',lambda route:route.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
 page.route('https://i.ytimg.com/**',lambda route:route.abort())
 page.goto(BASE+'/watch/Video000001',wait_until='domcontentloaded')
 expect(page.locator('.watchBody h1')).to_have_text(POSTS[0]['title'],timeout=15000)
 expect(page.locator('#postRelated')).to_be_visible()
 assert page.locator('#postComments').bounding_box()['y']>=page.locator('.watchBody').bounding_box()['y']+page.locator('.watchBody').bounding_box()['height']
 expect(page.locator('#postComments .threadPreview')).to_contain_text('Great post')
 expect(page.locator('.threadBody')).to_have_count(0)
 expect(page.locator('.threadCta')).to_have_text('Comment · $1.00')
 page.locator('.watchCommentAction').click()
 expect(page.locator('.watchCommentAction')).to_have_attribute('aria-expanded','true')
 expect(page.locator('.threadBody')).to_contain_text('Great post')
 expect(page.locator('.threadBody')).to_contain_text('70% goes to the creator')
 expect(page.get_by_role('button',name='Top support')).to_have_attribute('aria-pressed','true')
 page.locator('.threadToggle').click()
 expect(page.locator('.threadBody')).to_have_count(0)
 expect(page.locator('.videoText')).to_have_text('Helpful video notes.')
 expect(page.locator('#videoDetails .watchDescriptionDisclosure')).not_to_have_attribute('open','')
 expect(page.locator('.videoText')).to_be_hidden()
 assert page.locator('#postComments').bounding_box()['y']+page.locator('#postComments').bounding_box()['height']<=page.locator('#videoDetails').bounding_box()['y']+1
 page.locator('.watchDescriptionDisclosure summary').click()
 expect(page.locator('.videoText')).to_be_visible()
 expect(page.locator('#videoDetails .videoTags')).to_be_visible()
 page.locator('.watchDescriptionDisclosure summary').click()
 expect(page.locator('.videoText')).to_be_hidden()
 expect(page.locator('.watchMetaGrid button[data-toggle=liked]')).to_be_visible()
 expect(page.locator('.watchCreatorRow button[data-toggle=following]')).to_be_visible()
 expect(page.locator('#postComments .threadPreview')).to_be_visible()
 expect(page.locator('#postComments .featuredAmount')).to_have_text('$5.00')
 expect(page.locator('.postBottomNav')).not_to_be_visible()
 expect(page.locator('.suggestion').first).to_contain_text('Indie creator guide')
 expect(page.locator('.suggestion').nth(1)).to_contain_text('Quick gaming clip')
 expect(page.locator('.suggestion a[href="/articles/Article0001"]').first).to_be_visible()
 expect(page.locator('.suggestion')).to_have_count(5)
 page.locator('.showRelated').click()
 expect(page.locator('.suggestion')).to_have_count(10)
 page.locator('.postMore summary').click()
 expect(page.locator('.postMore[open] .reportPostLink')).to_be_visible()
 expect(page.locator('.watchMetaGrid button[data-toggle=liked]')).to_be_visible()
 expect(page.locator('.postSafetyLink')).to_be_visible()
 expect(page.locator('[data-boost="Video000001"]')).to_be_visible()
 page.locator('.watchBody h1').click()
 expect(page.locator('.postMore')).not_to_have_attribute('open','')
 page.screenshot(path='/tmp/aempy-post-desktop.png',full_page=False)
 page.set_viewport_size({'width':390,'height':844})
 expect(page.locator('.postBottomNav')).to_be_visible()
 expect(page.locator('header .menu')).to_be_hidden()
 expect(page.locator('header .search')).to_be_visible()
 assert page.locator('.watchBody .media').evaluate('e=>Math.abs(e.getBoundingClientRect().width-innerWidth)<=1')
 expect(page.locator('#postComments')).to_be_visible()
 expect(page.locator('#postRelated')).to_be_visible()
 assert page.locator('#postRelated').bounding_box()['y']>=page.locator('#postComments').bounding_box()['y']+page.locator('#postComments').bounding_box()['height']
 assert page.locator('.watchBody h1').bounding_box()['y']<page.locator('.watchCreatorRow').bounding_box()['y']
 assert page.locator('.suggestion .thumb').first.evaluate('e=>Math.abs(e.getBoundingClientRect().width-innerWidth)<=1')
 page.screenshot(path='/tmp/aempy-watch-mobile.png',full_page=False)
 page.locator('.threadToggle').click()
 expect(page.locator('.threadBody')).to_contain_text('Great post')
 expect(page.locator('#postRelated')).to_be_visible()
 page.locator('.threadToggle').click()
 page.evaluate('window.scrollTo(0,0)')
 page.get_by_role('button',name='Search',exact=True).click()
 expect(page.locator('#contextSearchPage #videoSearch')).to_be_focused()
 expect(page.locator('header .search')).to_have_attribute('aria-expanded','true')
 assert page.evaluate('scrollY')==0,'opening search must not jump past video'
 expect(page.locator('.postSearchPanel')).to_be_in_viewport()
 expect(page.locator('.watchBody .media')).to_be_in_viewport()
 page.locator('#videoSearch').fill('Indie creator')
 expect(page.locator('.suggestion')).to_have_count(1)
 expect(page.locator('.postSearchLinks a')).to_have_count(1)
 expect(page.locator('.postSearchLinks a')).to_contain_text('Indie creator guide')
 page.get_by_role('button',name='Back from search').click()
 expect(page.locator('#contextSearchPage[open]')).to_have_count(0)
 expect(page.locator('header .search')).to_be_focused()
 expect(page.locator('.suggestion')).to_have_count(5)
 page.get_by_role('button',name='Search',exact=True).click()
 page.locator('#videoSearch').fill('Indie creator')
 page.screenshot(path='/tmp/aempy-watch-search-mobile.png')
 page.locator('.postSearchLinks a[href="/articles/Article0001"]').click()
 expect(page.locator('.watchBody h1')).to_have_text(POSTS[1]['title'])
 expect(page.locator('.articleText')).to_have_text(POSTS[1]['description'])
 expect(page.locator('#postComments')).to_be_visible()
 page.screenshot(path='/tmp/aempy-post-mobile-article.png',full_page=False)
 page.goto(BASE+'/watch/Short000001',wait_until='domcontentloaded')
 expect(page.locator('.watchBody h1')).to_have_text(POSTS[2]['title'])
 expect(page.locator('.media.portrait iframe')).to_be_visible()
 assert 'mute=1' in page.locator('.media iframe').get_attribute('src')
 page.screenshot(path='/tmp/aempy-post-mobile-short.png',full_page=False)
 for width in (320,390,768,1024):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'overflow at {width}'
 page.set_viewport_size({'width':390,'height':844})
 page.locator('.postBottomNav a',has_text='Post').click()
 expect(page.get_by_role('heading',name='Post',exact=True)).to_be_visible()
 expect(page).to_have_url(BASE+'/create?type=video')
 # Jake's exact example: the redundant trailer description is subordinate to the conversation.
 page.goto(BASE+'/watch/FYH9n37B7Yw',wait_until='domcontentloaded')
 expect(page.locator('.watchMetaGrid h1')).to_contain_text('Official announce trailer')
 expect(page.locator('#postComments .watchCommentHint')).to_have_text('No comments yet')
 expect(page.locator('#postComments .threadToggle')).to_have_attribute('data-payable','false')
 expect(page.locator('#videoDetails .watchDescriptionDisclosure')).not_to_have_attribute('open','')
 assert page.locator('#videoDetails').bounding_box()['height']<=48
 assert page.locator('#postComments').bounding_box()['y']<page.locator('#videoDetails').bounding_box()['y']
 assert page.locator('#postComments').bounding_box()['y']<page.locator('#postRelated').bounding_box()['y']
 page.screenshot(path='/tmp/aempy-forza-comments-first.png',full_page=False)
 page.goto(BASE+'/articles/ai-tools-for-indie-game-developers',wait_until='domcontentloaded')
 expect(page.locator('.editorialPost h1')).to_be_visible()
 expect(page.locator('.postBottomNav')).to_be_visible()
 expect(page.locator('.story details')).to_have_attribute('open','')
 expect(page.locator('#articleComments')).to_contain_text('Great post')
 expect(page.locator('#articleComments .threadPreview')).to_be_visible()
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),'editorial overflow'
 page.get_by_role('button',name='Search',exact=True).click()
 expect(page.locator('#videoSearch')).to_be_visible()
 assert not errors,errors
 nojs=browser.new_page(java_script_enabled=False)
 nojs.route('https://**/*',lambda route:route.abort())
 nojs.goto(BASE+'/watch/FYH9n37B7Yw',wait_until='domcontentloaded')
 expect(nojs.locator('h1')).to_contain_text('Official announce trailer')
 expect(nojs.locator('#videoDetails details')).not_to_have_attribute('open','')
 expect(nojs.locator('.seoDescription')).to_have_count(1)
 expect(nojs.locator('link[rel=canonical]')).to_have_attribute('href','https://www.aempy.com/watch/FYH9n37B7Yw')
 browser.close()
print('Clean post browser tests passed: video, Short, article, editorial, comments, related search, navigation, viewport widths.')
