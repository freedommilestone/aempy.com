"""Test local mocked server-rendered pages with scripts off and after hydration."""
import os,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
POSTS=json.loads(Path('/tmp/aempy-search-comment-posts.json').read_text())
ROUTES={'article':'/articles/DemoArt0001','video':'/watch/FYH9n37B7Yw','short':'/watch/DemoShort01','editorial':'/articles/ai-tools-for-indie-game-developers'}
TEXT='Use early planting for the spring festival and keep seasonal seeds for next year.'
def mock(value):return lambda route:route.fulfill(json=value)
def fixture_response(fixture):
 return lambda route:route.fulfill(content_type='text/html',body=Path('/tmp/aempy-search-comment-'+fixture+'.html').read_text())
with sync_playwright() as p:
 for scripts in (False,True):
  b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
  context=b.new_context(viewport={'width':390,'height':844},java_script_enabled=scripts,reduced_motion='reduce')
  page=context.new_page()
  page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({user:{id:'test'},access_token:'mock-token',expires_at:Date.now()/1000+3600}))")
  page.route('https://**/*',lambda route:route.abort())
  for fixture,url in ROUTES.items():
   page.route(BASE+url,fixture_response(fixture))
  for endpoint,result in {'videos':POSTS,'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'ageRestricted':True,'enabled':False},'age':{'status':'adult'}}.items():
   page.route(BASE+'/'+endpoint+'*',mock(result))
  for fixture,url in ROUTES.items():
   page.goto(BASE+url,wait_until='domcontentloaded')
   if scripts and fixture!='editorial':
    expect(page.locator('#postComments .threadToggle')).to_be_visible(timeout=20000)
   block=page.locator('#publicSearchComments')
   expect(block).to_be_visible()
   expect(block.locator('.publicSearchComment')).to_have_count(1)
   expect(block).to_contain_text(TEXT)
   expect(block.locator('.publicSearchSponsor')).to_have_attribute('rel','sponsored ugc nofollow noopener noreferrer')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),url
   if scripts and fixture=='short':expect(page.locator('.watchBody .media.portrait')).to_be_visible()
  b.close()
print('Reviewed comment browser: approved text and qualified link are visible to adult sessions before and after hydration on videos, Shorts and articles.')
