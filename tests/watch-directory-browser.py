"""Server-rendered Entertainment cards with mock creator posts; no real traffic."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
fixture=Path('/tmp/aempy-watch-fixture.html').read_text()
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route('https://i.ytimg.com/**',lambda r:r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#3e5060"/><path d="M0 140 L100 60 L180 130 L260 40 L320 140Z" fill="#789680"/></svg>',content_type='image/svg+xml'))
 page.route(BASE+'/discover/watch',lambda r:r.fulfill(body=fixture,content_type='text/html'))
 page.route(BASE+'/entertainment/ratings*',lambda r:r.fulfill(json={'ratings':{'title-spirited-away':{'up':3,'down':1}}}))
 page.goto(BASE+'/discover/watch',wait_until='domcontentloaded')
 expect(page.locator('header h1')).to_have_text('Discover')
 expect(page.get_by_role('navigation',name='Discover content').get_by_role('link',name='What to watch')).to_have_attribute('aria-current','page')
 tile=page.locator('[data-media-card][data-id="spirited-away"]')
 expect(tile.locator('.mediaPostPreview')).to_have_count(1)
 expect(page.locator('.mediaCreatorCount')).to_have_count(0)
 expect(tile.locator('.mediaTitleInfo small')).to_have_text('Anime film · 2001 · Fantasy')
 expect(tile.locator('.mediaPostPreview')).to_have_attribute('href','/watch/Media001001')
 expect(tile.locator('.mediaTopLabel')).to_have_text('Top video')
 expect(tile.locator('.gameRatingLabel')).to_have_text('75% positive · 4 votes')
 expect(tile.locator('[data-game-vote],.gameRatingSignIn')).to_have_count(0)
 expect(tile.locator('[data-show-viewers]')).to_be_hidden()
 for w in (320,390,768,1366):
  page.set_viewport_size({'width':w,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  assert tile.evaluate("el=>{const a=el.querySelector('.mediaBrowseCover').getBoundingClientRect(),b=el.querySelector('.mediaBrowseDetails').getBoundingClientRect(),s=getComputedStyle(el);return Math.abs(a.width/a.height-.75)<.02&&a.right<b.left&&s.borderTopWidth==='0px'&&s.borderLeftWidth==='0px'&&s.borderRadius==='0px'}"),w
  assert page.locator('#mediaCards').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==1
 page.set_viewport_size({'width':390,'height':844})
 tile.scroll_into_view_if_needed();page.screenshot(path='/tmp/aempy-watch-preview-mobile.png')
 page.set_viewport_size({'width':1366,'height':900})
 tile.scroll_into_view_if_needed();page.screenshot(path='/tmp/aempy-watch-preview-desktop.png')
 page.locator('header .search').click()
 page.locator('#mediaSearch').fill('Spirited Away')
 page.locator('#mediaSearch').press('Enter')
 expect(page.locator('#mediaCount')).to_have_text('1 title')
 expect(tile.locator('.mediaPostPreview')).to_be_visible()
 assert not errors,errors
 b.close()
print('Entertainment browser passed: renamed navigation, one-card rows, top creator video, read-only ratings, hidden social data, search, responsive.')
