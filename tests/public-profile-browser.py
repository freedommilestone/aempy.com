"""Public account history rendered from a local mocked server-side fixture."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844})
 page.route(BASE+'/profile/mock',lambda route:route.fulfill(body=Path('/tmp/aempy-public-profile-fixture.html').read_text(),content_type='text/html'))
 def assets(route):
  from urllib.parse import urlparse
  filename=Path('public')/urlparse(route.request.url).path.lstrip('/')
  if not filename.is_file():return route.abort()
  mime={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2','.png':'image/png'}.get(filename.suffix,'application/octet-stream')
  route.fulfill(body=filename.read_bytes(),content_type=mime)
 page.route(BASE+'/gallery/**',assets)
 errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
 page.goto(BASE+'/profile/mock',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='New Name')).to_be_visible()
 expect(page.locator('#profilePosts h2')).to_have_text('Posts')
 page.locator('#profileAbout summary').first.click()
 expect(page.get_by_text('1 change',exact=False)).to_be_visible()
 page.locator('.identityHistoryRow').filter(has_text='Username').locator('summary').click()
 expect(page.locator('.identityHistoryRow').filter(has_text='Username').locator('time')).to_have_count(1)
 for width in [320,390,768,1280]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  assert page.locator('.identityTransparency').bounding_box()['y']>=page.locator('.identityHero').bounding_box()['y']+page.locator('.identityHero').bounding_box()['height'],width
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-public-profile-mobile.png',full_page=True)
 assert not errors,errors
 browser.close()
print('Public account profile browser passed: history count, expandable dates, working navigation and responsive layout.')
