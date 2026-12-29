"""Verify public collection SSR and original creator links, no external media or writes."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
PROFILE='a'*64
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce',java_script_enabled=False)
 page.route('https://**/*',lambda r:r.abort())
 routes={'/collections/game/1245620':'/tmp/aempy-repost-topic.html','/collections/profile/'+PROFILE:'/tmp/aempy-repost-profile.html','/collections/player/abcdef0123456789abcd':'/tmp/aempy-repost-player.html'}
 for route,file in routes.items():
  page.route(BASE+route,(lambda html:lambda r:r.fulfill(content_type='text/html',body=html))(Path(file).read_text()))
  page.goto(BASE+route,wait_until='domcontentloaded')
  expect(page.locator('link[rel=canonical]')).to_have_attribute('href','https://www.aempy.com'+route)
  expect(page.locator('a.repostCardTitle[href="/watch/Video000001"]')).to_have_count(1)
  expect(page.locator('.repostCollectionCard').filter(has=page.locator('a.repostCardTitle[href="/watch/Video000001"]')).locator('.repostOriginalCreator')).to_have_attribute('href','/channel/@Creator%20channel')
  expect(page.locator('iframe')).to_have_count(0)
  schema=json.loads(page.locator('script[type="application/ld+json"]').text_content())
  assert schema['@type']=='CollectionPage' and any(x['url']=='https://www.aempy.com/watch/Video000001' for x in schema['mainEntity']['itemListElement'])
  if '/player/' in route:expect(page.locator('meta[name=robots]')).to_have_attribute('content','noindex, follow')
  else:expect(page.locator('meta[name=robots]')).to_have_count(0)
  for width in (320,390,768,1366):
   page.set_viewport_size({'width':width,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(route,width)
  if '/game/' in route:
   page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-collection-mobile.png')
 # Live local empty collection honest; no fake list or indexable empty SEO page.
 page.goto(BASE+'/collections',wait_until='domcontentloaded')
 expect(page.locator('h1')).to_have_text('Community collections.')
 expect(page.locator('meta[name=robots]')).to_have_attribute('content','noindex, follow')
 expect(page.locator('.repostTopic')).to_have_count(0)
 assert page.request.get(BASE+'/collections/player/not-valid').status==404
 b.close()
 print('Repost collections browser passed: no-JS direct canonical links, original creators, meaningful and thin index policy, empty state, mobile and desktop.')
