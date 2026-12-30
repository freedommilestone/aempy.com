"""Verify age-bound public routes without real accounts, external embeds or payments."""
import os
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844})
 for pattern in ['https://www.youtube.com/**','https://www.youtube-nocookie.com/**','https://i.ytimg.com/**']:
  page.route(pattern,lambda route:route.abort())
 calls=[]
 page.on('request',lambda req:calls.append(req.url))
 def handler(data):return lambda route:route.fulfill(json=data)
 for endpoint,data in {'/viewers':{},'/timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'/subscriptions':{'studio':False,'channels':[]},'/boosts':{'active':[],'enabled':False},'/comments':{'ageRestricted':True,'enabled':False}}.items():
  page.route(BASE+endpoint,handler(data))
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.get_by_text('Age-appropriate feed')).to_have_count(0)
 assert 'E3Huy2cdih0' not in page.content()
 assert page.locator('.threadPreview:visible').count()==0
 for width in [320,390,768,1280]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 res=page.goto(BASE+'/watch/E3Huy2cdih0',wait_until='domcontentloaded')
 assert res.status==403
 expect(page.get_by_text('Age-restricted content',exact=True)).to_be_visible()
 assert page.locator('iframe').count()==0
 assert 'youtube-nocookie.com/embed/E3Huy2cdih0' not in page.content()
 assert page.goto(BASE+'/watch/FYH9n37B7Yw',wait_until='domcontentloaded').status==200
 expect(page.locator('#postComments .threadToggle')).to_be_visible()
 expect(page.locator('#postComments .threadBody')).to_have_count(0)
 page.locator('#postComments .threadToggle').click()
 expect(page.get_by_text('Sign in and confirm your age to view comments.',exact=True)).to_be_visible()
 expect(page.get_by_role('link',name='Sign in to view comments →')).to_be_visible()
 assert page.locator('.threadPreview:visible,.reply').count()==0
 assert BASE+'/comments' not in calls, 'guest should never request comment data'
 assert not any('/member-session/sdk' in url for url in calls),'guest should not load auth SDK'
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({user:{id:'test'},access_token:'mock-token',expires_at:Date.now()/1000+3600}))")
 current={'status':'teen'}
 page.route(BASE+'/age',lambda route:route.fulfill(json=current))
 set_audience(page,BASE,'teen')
 assert page.goto(BASE+'/watch/E3Huy2cdih0',wait_until='domcontentloaded').status==403
 expect(page.get_by_text('This post is not available with your current content preferences.')).to_be_visible()
 # Preserve signed-in test cookie during client refresh; no real sign-in.
 current['status']='adult'
 set_audience(page,BASE,'adult')
 assert page.goto(BASE+'/watch/E3Huy2cdih0',wait_until='domcontentloaded').status==200
 expect(page.locator('.watchBody h1')).to_contain_text('Official gameplay reveal')
 browser.close()
print('Age content browser passed: guest feed, teen/direct post restrictions, no restricted embed, eligible adult viewing, responsive layout.')
