"""Browser regression for the reusable on-demand browsing search control."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.route('https://**/*',lambda r:r.abort());errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route(BASE+'/collections',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-public-saved-collections.html').read_text()))
 for name,panel,input in [('/collections','publicCollectionSearchPanel','savedCollectionSearch'),('/discover/watch','mediaSearchPanel','mediaSearch'),('/entertainment/ai','aiSearchPanel','entertainmentSearch')]:
  page.goto(BASE+name,wait_until='domcontentloaded')
  expect(page.locator('#'+panel)).to_be_hidden()
  page.locator('header .search').click()
  expect(page.locator('#'+panel)).to_be_visible()
  expect(page.locator('#'+input)).to_be_focused()
  expect(page.locator('header .search')).to_have_attribute('aria-expanded','true')
  page.locator('#'+input).fill('invalid-match-zz399')
  for width in [320,390,768,1366]:
   page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,width)
  page.get_by_role('button',name='Done searching' if panel=='mediaSearchPanel' else 'Close search').click()
  expect(page.locator('#'+panel)).to_be_hidden()
  expect(page.locator('header .search')).to_have_attribute('aria-expanded','false')
  page.locator('header .search').click()
  expect(page.locator('#'+input)).to_have_value('invalid-match-zz399')
  page.keyboard.press('Escape');expect(page.locator('#'+panel)).to_be_hidden()
 assert not errors,errors
 b.close()
print('Compact search passed: public collections, media titles, AI directory open/close, persistence, keyboard and responsive widths.')
