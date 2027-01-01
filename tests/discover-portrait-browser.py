"""Verify the requested League of Legends-style title row on the actual directory."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 cover=Path('/tmp/aempy-lol-reference-cover.jpg')
 if cover.exists():page.route('https://static-cdn.jtvnw.net/ttv-boxart/League%20of%20Legends-285x380.jpg',lambda r:r.fulfill(path=str(cover),content_type='image/jpeg'))
 else:page.route('https://static-cdn.jtvnw.net/ttv-boxart/League%20of%20Legends-285x380.jpg',lambda r:r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="285" height="380"><rect width="285" height="380" fill="#315376"/></svg>',content_type='image/svg+xml'))
 page.route(BASE+'/boosts*',lambda r:r.fulfill(json={'active':[]}))
 page.route(BASE+'/games/ratings*',lambda r:r.fulfill(json={'ratings':{}}))
 page.goto(BASE+'/discover?q=League+of+Legends',wait_until='domcontentloaded')
 row=page.locator('.discoverGameCard').filter(has=page.get_by_text('League of Legends',exact=True)).first
 expect(row.locator('.discoverGameText>strong')).to_have_text('League of Legends')
 expect(row.locator('.discoverMeta')).to_have_text('Riot Games · MOBA')
 expect(row.locator('.discoverGameSlide img').first).to_have_attribute('src','https://static-cdn.jtvnw.net/ttv-boxart/League%20of%20Legends-285x380.jpg')
 expect(row.locator('.discoverFact-posts')).to_have_count(0)
 expect(row.locator('text=Posts temporarily unavailable')).to_have_count(0)
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844});row.scroll_into_view_if_needed()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  assert row.evaluate("""el=>{const c=el.querySelector('.discoverGameRailWrap').getBoundingClientRect(),d=el.querySelector('.discoverGameHeader').getBoundingClientRect(),t=el.querySelector('.discoverGameText>strong');return Math.abs(c.width/c.height-.75)<.035&&c.right<d.left&&Math.abs(parseFloat(getComputedStyle(t).fontSize)-(innerWidth<=760?Math.min(18,Math.max(16,innerWidth*.045)):20))<.15&&c.width<el.getBoundingClientRect().width*.28}"""),width
 page.set_viewport_size({'width':390,'height':844})
 row.scroll_into_view_if_needed()
 row.locator('.discoverGameSlide img').first.evaluate('img=>img.decode()')
 row.screenshot(path='/tmp/aempy-league-portrait-row.png')
 assert not errors,errors
 browser.close()
print('Portrait reference row passed: Riot Games/MOBA, real cover, compact readable title, no invented stats, responsive layout.')
