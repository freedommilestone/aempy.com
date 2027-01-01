"""Verify the five mobile destinations and shared Discover wordmark size."""
import os
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
expected=['/','/discover','/create','/communities','/notifications']
pages=['/discover','/discover/watch','/','/watch/FYH9n37B7Yw','/game/730','/communities','/communities/title/game%3A730','/create','/notifications','/ads','/save-history','/why-aempy']
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.route('https://**/*',lambda r:r.abort())
 for endpoint,body in {'age':{'status':'guest'},'videos':[],'timeline':{'following':[],'shares':[],'totals':{}},'subscriptions':{'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'ageRestricted':True},'notifications/api':{'unread':0},'preferences':{'preferences':{'completed':True},'signals':{}}}.items():
  page.route(BASE+'/'+endpoint+'*',(lambda b:lambda r:r.fulfill(json=b))(body))
 logo=None
 for path in pages:
  page.goto(BASE+path,wait_until='domcontentloaded')
  expect(page.locator('.homeBottomNav,.postBottomNav')).to_be_visible(timeout=15000)
  nav=page.locator('.homeBottomNav,.postBottomNav')
  if path in ['/discover','/discover/watch','/','/communities','/notifications','/ads','/save-history']:
   expect(page.locator('.mobileProfileTrigger')).to_be_visible()
   expect(page.locator('.mobileContextBack')).to_have_count(0)
  else:
   expect(page.locator('.mobileContextBack')).to_be_visible()
   expect(page.locator('.mobileProfileTrigger')).to_be_hidden()
  for width in [320,390,430]:
   page.set_viewport_size({'width':width,'height':844})
   links=nav.locator('a')
   expect(links).to_have_count(5)
   hrefs=links.evaluate_all("els=>els.map(e=>e.getAttribute('href'))")
   assert hrefs[0]=='/' and hrefs[1] in ['/discover','/discover/watch'] and hrefs[2:]==expected[2:],(path,hrefs)
   assert abs(links.nth(2).evaluate('e=>{const r=e.getBoundingClientRect();return r.x+r.width/2}')-width/2)<=1,(path,width)
   for a in links.all():
    assert a.bounding_box()['height']>=44,(path,width)
    assert a.evaluate('e=>{const s=e.querySelector("span:not(.mobileNoticeBadge)");const r=s.getBoundingClientRect(),b=e.getBoundingClientRect();return r.left>=b.left-1&&r.right<=b.right+1}'),(path,width,a.text_content())
   assert page.locator('header .brand').evaluate('e=>getComputedStyle(e).fontSize')=='24px',path
   if path.startswith('/discover'):
    assert abs(page.locator('header .brand').evaluate('e=>{const r=e.getBoundingClientRect();return r.x+r.width/2}')-width/2)<=1,(path,width)
  if path.startswith('/communities'):expect(nav.locator('a[href="/communities"]')).to_have_attribute('aria-current','page')
  if path=='/notifications':expect(nav.locator('a[href="/notifications"]')).to_have_attribute('aria-current','page')
  page.set_viewport_size({'width':1280,'height':900})
  expect(nav).to_be_hidden()
  assert page.locator('header .brand').evaluate('e=>getComputedStyle(e).fontSize')=='30px',path
  page.set_viewport_size({'width':390,'height':844})
  if path=='/':page.screenshot(path='/tmp/aempy-balanced-mobile.png')
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 page.locator('.postBottomNav a[href="/communities"]').click()
 expect(page).to_have_url(BASE+'/communities')
 expect(page.locator('.postBottomNav a[href="/communities"]')).to_have_attribute('aria-current','page')
 page.goto(BASE+'/account',wait_until='domcontentloaded')
 brand=page.locator('.authBrand')
 expect(brand).to_be_visible()
 expect(brand).to_have_css('font-size','24px')
 page.set_viewport_size({'width':1280,'height':900})
 expect(brand).to_have_css('font-size','30px')
 browser.close()
print('Five mobile links, equal central Post, Community navigation and active state, compact 24px/30px wordmark, responsive touch targets verified.')
