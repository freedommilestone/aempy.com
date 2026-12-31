"""Shared footer is compact, crawlable, and retains access to public information."""
import os
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
LINKS=['/why-aempy','/how-it-works','/advertise','/help','/developers','/community-guidelines','/privacy','/terms']
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':390,'height':844},java_script_enabled=False)
 for path in ('/','/discover','/game/grand-theft-auto-vi','/articles/ai-tools-for-indie-game-developers','/why-aempy','/help'):
  response=page.goto(BASE+path,wait_until='domcontentloaded')
  assert response.status==200,(path,response.status)
  footer=page.locator('footer.siteFooter')
  expect(footer).to_have_count(1)
  assert footer.locator('nav a').evaluate_all('(links)=>links.map(a=>a.getAttribute("href"))')==LINKS
  for width in (320,390,768,1366):
   page.set_viewport_size({'width':width,'height':844})
   assert footer.evaluate('el=>el.scrollWidth<=el.clientWidth'),(path,width)
   expect(footer.locator('a[href="/terms"]')).to_be_visible()
  page.set_viewport_size({'width':390,'height':844})
  if path=='/discover':
   footer.scroll_into_view_if_needed()
   footer.screenshot(path='/tmp/aempy-footer-mobile.png')
   page.set_viewport_size({'width':1366,'height':900})
   footer.screenshot(path='/tmp/aempy-footer-desktop.png')
   page.set_viewport_size({'width':390,'height':844})
 for path in LINKS:
  assert page.goto(BASE+path,wait_until='domcontentloaded').status==200,path
 page.goto(BASE+'/why-aempy',wait_until='domcontentloaded')
 page.get_by_role('link',name='About Aempy',exact=True).click()
 expect(page).to_have_url(BASE+'/about')
 for old in ('/creator-spotlight','/newsletter'):
  expect(page.locator('main a[href="'+old+'"]')).to_be_visible()
  assert page.request.get(BASE+old).status==200
 browser.close()
print('Footer tests passed: eight essential links, six public routes, 320-1366px, no-JS access and retained editorial pages.')
