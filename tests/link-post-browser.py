"""Exercise link composer, Home and post detail with local mock member/storage."""
import os, json, time
from playwright.sync_api import sync_playwright, expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
POST={'id':'LinkPost001','title':'My game development update','game':'Elden Ring','category':'Links','channel':'Example creator','created':1798412522000,'article':True,'description':'Original thoughts on this game update and what changed.','externalUrl':'https://x.com/example/status/123456','relatedUrl':'https://example.org/game','mine':True,'canDelete':True,'minutes':1}
received=[]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 session={'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':int(time.time())+3600}
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
 set_audience(page,BASE,'adult')
 def handler(value):return lambda route:route.fulfill(json=value)
 page.route(BASE+'/age',handler({'status':'adult'}))
 page.route(BASE+'/preferences*',handler({'preferences':{'completed':True},'signals':{}}))
 for route,value in {'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None,'entries':[]}}.items():
  page.route(BASE+'/'+route+'*',handler(value))
 def videos(route):
  if route.request.method=='POST':
   data=route.request.post_data_json;received.append(data)
   assert route.request.headers.get('authorization')=='Bearer mock-token'
   assert data['action']=='article'
   assert data['externalUrl']=='https://x.com/example/status/123456'
   assert data['relatedUrl']=='https://example.org/game'
   assert data['rightsConfirmed'] is True
  route.fulfill(json=[POST])
 page.route(BASE+'/videos*',videos)
 page.goto(BASE+'/create',wait_until='domcontentloaded')
 page.get_by_role('button',name='Link',exact=True).click()
 expect(page.locator('#articleForm')).to_be_visible()
 expect(page.locator('#externalUrl')).to_be_visible()
 expect(page.locator('#linkRights')).to_be_visible()
 page.locator('#externalUrl').fill(POST['externalUrl'])
 expect(page.locator('#linkHostHint')).to_contain_text('x.com')
 page.locator('#articleGame').fill(POST['game'])
 page.locator('#articleTitle').fill(POST['title'])
 page.locator('#articleContent').fill(POST['description'])
 page.locator('#linkRights').check()
 page.locator('#articleForm details').filter(has_text='Related website').locator('summary').click()
 page.locator('#articleRelated').fill(POST['relatedUrl'])
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.screenshot(path='/tmp/aempy-link-composer-mobile.png',full_page=True)
 page.get_by_role('button',name='Post link',exact=False).click()
 expect(page.locator('#successTitle')).to_have_text('Link published!')
 expect(page.locator('#successLink')).to_have_attribute('href','/articles/LinkPost001')
 assert len(received)==1
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.locator('.linkStoryCard')).to_be_visible()
 expect(page.locator('.linkStoryCard')).to_contain_text('X POST')
 page.locator('.linkStoryCard').click()
 expect(page.locator('.watchBody h1')).to_have_text(POST['title'])
 expect(page.locator('.articleText')).to_have_text(POST['description'])
 expect(page.locator('.postExternalLink')).to_have_count(2)
 for link,key in zip(page.locator('.postExternalLink').all(),['externalUrl','relatedUrl']):
  expect(link).to_have_attribute('href',POST[key])
  assert {'ugc','nofollow','noopener'} <= set(link.get_attribute('rel').split())
 expect(page.locator('#postComments')).to_be_visible()
 expect(page.locator('.watchBody iframe')).to_have_count(0)
 page.screenshot(path='/tmp/aempy-link-post-mobile.png',full_page=True)
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.get_by_role('button',name='Edit post').click()
 expect(page.locator('#writeForm [name=externalUrl]')).to_have_value(POST['externalUrl'])
 expect(page.locator('#writeForm [name=relatedUrl]')).to_have_value(POST['relatedUrl'])
 assert not errors, errors
 browser.close()
print('Link composer, publishing request, Home card, post links and Comments verified on mobile; no external fetch or real writes.')
