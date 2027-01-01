"""Content-rich fixture from the real server renderer, without production writes."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
fixture=Path('/tmp/aempy-discover-content-fixture.html').read_text()
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 # Synthetic thumbnail pixels stand in for external previews.
 page.route('https://i.ytimg.com/**',lambda r:r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#324c47"/><path d="M0 320 L190 110 L350 240 L500 85 L640 320Z" fill="#728c69"/></svg>',content_type='image/svg+xml'))
 page.route(BASE+'/discover',lambda r:r.fulfill(body=fixture,content_type='text/html'))
 page.route(BASE+'/boosts*',lambda r:r.fulfill(json={'active':[],'plans':{}}))
 page.route(BASE+'/games/ratings*',lambda r:r.fulfill(json={'ratings':{}}))
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 tile=page.locator('.discoverContentRow').first
 expect(tile.locator('.discoverGameText>strong')).to_have_text('Elden Ring')
 expect(tile.locator('.discoverPostPreview')).to_have_count(1)
 expect(tile.locator('.discoverTopLabel')).to_have_text('Top video')
 expect(tile.locator('.discoverPostPreview').first).to_have_attribute('href','/watch/TopVideo001')
 expect(page.locator('.discoverFact-posts,.discoverPosts')).to_have_count(0)
 expect(tile.locator('.discoverSteam')).to_be_visible()
 expect(tile.locator('.discoverFact-review')).to_be_visible()
 expect(tile.locator('.discoverMeta')).to_contain_text('FromSoftware')
 expect(tile.locator('.discoverGameSlide img').first).to_have_attribute('src','/gallery/games/1245620.jpg') # blocked CDN falls back to existing local artwork
 expect(tile.locator('.discoverPostPreview[href^="/articles/"]')).to_have_count(0)
 expect(page.locator('.discoverDescription,.discoverFacts,.discoverFact-change,.discoverFact-release')).to_have_count(0)
 expect(page.locator('#discoverSearchPanel')).to_be_hidden()
 assert page.locator('#discoverCards').evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length")==1
 assert tile.bounding_box()['width']>300
 assert tile.locator('.discoverTopVideo').bounding_box()['y']>tile.locator('.discoverGameHeader').bounding_box()['y']
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  image=tile.locator('.discoverGameRailWrap').bounding_box()
  details=tile.locator('.discoverGameHeader').bounding_box()
  video=tile.locator('.discoverTopVideo').bounding_box()
  # Both cover formats use the same edge-to-edge frame; no stacked card boxes.
  assert abs(image['width']/image['height']-.75)<.03,(width,image)
  assert page.locator('.discoverGameRailWrap').evaluate_all('els=>els.every(e=>Math.abs(e.getBoundingClientRect().width/e.getBoundingClientRect().height-.75)<.03)'),width
  assert page.locator('.discoverGameSlide img').evaluate_all('els=>els.every(e=>getComputedStyle(e).objectFit==="cover")'),width
  assert tile.evaluate('e=>{const s=getComputedStyle(e);return s.borderTopWidth==="0px"&&s.borderLeftWidth==="0px"&&s.borderRightWidth==="0px"&&s.borderBottomWidth==="1px"&&s.backgroundColor==="rgba(0, 0, 0, 0)"}'),width
  assert image['x']+image['width']<=details['x']+1,(width,image,details)
  assert details['y']>=image['y']-1 and details['y']<=image['y']+image['height'],(width,image,details)
  assert tile.locator('.discoverGameText>strong').evaluate('e=>Math.abs(parseFloat(getComputedStyle(e).fontSize)-(innerWidth<=760?Math.min(18,Math.max(16,innerWidth*.045)):20))<.15'),width
  assert video['y']>=details['y']+details['height']-1,(width,video,details)
  if width<=760:assert video['x']<=image['x']+5 and video['width']>image['width']*1.8,(width,video,image)

 page.set_viewport_size({'width':390,'height':844});tile.scroll_into_view_if_needed();page.screenshot(path='/tmp/aempy-discover-content-mobile.png')
 page.set_viewport_size({'width':1366,'height':900});tile.scroll_into_view_if_needed();page.screenshot(path='/tmp/aempy-discover-content-desktop.png')
 page.locator('header .search').click()
 page.locator('#toggleDiscoverFilters').click()
 page.locator('#discoverCollection').select_option('content')
 expect(page.locator('#discoverCount')).to_have_text('2 games')
 page.locator('#discoverQuery').fill('Elden Ring')
 expect(page.locator('.discoverContentRow')).to_have_count(1)
 expect(page.locator('.discoverFact-posts,.discoverPosts')).to_have_count(0)
 expect(tile.locator('.discoverPostPreview').first).to_have_attribute('href','/watch/TopVideo001')
 page.locator('#closeDiscoverFilters').click()
 expect(page.locator('#discoverSearchPanel')).to_be_hidden()
 expect(tile.locator('.discoverGameLink')).to_have_attribute('href','/game/1245620')
 assert not errors,errors
 browser.close()
print('Content-first Discover browser passed: real ranked cards, direct post links, compact creator-first cards, filtered results, compact stats and no overflow.')
