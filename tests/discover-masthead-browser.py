"""Compact shared Discover header, touch targets, tabs and search."""
import os,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.route('https://**/*',lambda r:r.abort())
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for path,tab,panel,query,suggestions,example,count in [('/discover','What to play','#discoverSearchPanel','#discoverQuery','#discoverSuggestions','GTA VI',344),('/discover/watch','What to watch','#mediaSearchPanel','#mediaSearch','#mediaSuggestions','JJK',87)]:
  page.goto(BASE+path,wait_until='domcontentloaded')
  expect(page.locator('h1')).to_have_count(1)
  expect(page.locator('header h1')).to_have_text('Discover')
  expect(page.locator('.discoverHeading')).to_have_count(0)
  expect(page.locator('.discoverWorlds [aria-current=page]')).to_have_text(tab)
  expect(page.locator(panel)).to_be_hidden()
  assert json.loads(page.locator('script[type="application/ld+json"]').text_content())['mainEntity']['numberOfItems']==count
  for w in (320,390,430,768,1366):
   page.set_viewport_size({'width':w,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,w)
   if w<=430:
    a,t,s=[page.locator(x).bounding_box() for x in ('header .brand','header h1','header .search')]
    assert a['x']+a['width']<s['x'] and abs(a['x']+a['width']/2-w/2)<=1 and s['x']+s['width']>=w-16,(path,w,a,s)
    assert t['width']<=1 and t['height']<=1 and page.locator('header h1').evaluate("e=>getComputedStyle(e).clipPath==='inset(50%)'"),(path,w,t)
    assert s['height']>=44 and s['width']>=44
    assert page.locator('header').bounding_box()['height']<=56
    assert page.locator('.discoverWorlds').bounding_box()['y']<=57
    for el in page.locator('.discoverWorlds a').all():assert el.bounding_box()['height']>=44
  page.set_viewport_size({'width':390,'height':844})
  page.screenshot(path='/tmp/aempy-discover-masthead-'+('play' if path=='/discover' else 'watch')+'.png')
  page.locator('header .search').click()
  expect(page.locator(panel)).to_be_visible()
  page.locator(query).fill(example)
  expect(page.locator(suggestions)).to_be_visible()
  page.locator('#closeDiscoverFilters' if path=='/discover' else '#mediaFilterDone').click()
  expect(page.locator(panel)).to_be_hidden()
  page.locator('.discoverWorlds a:not([aria-current=page])').click()
  expect(page).to_have_url(BASE+('/discover/watch' if path=='/discover' else '/discover'))
 assert not errors,errors
 nojs=b.new_page(viewport={'width':390,'height':844},java_script_enabled=False)
 nojs.route('https://**/*',lambda r:r.abort())
 for path,selector,count in [('/discover','#discoverCards .discoverTile',344),('/discover/watch','#mediaCards [data-media-card]',87)]:
  nojs.goto(BASE+path,wait_until='domcontentloaded')
  expect(nojs.locator('h1')).to_have_text('Discover')
  expect(nojs.locator(selector)).to_have_count(count)
  expect(nojs.locator('link[rel=canonical]')).to_have_attribute('href','https://www.aempy.com'+path)
  assert nojs.locator('.discoverWorlds').bounding_box()['y']<=57
 for path,title in [('/games/mobile','Mobile games.'),('/entertainment/anime','Anime.')]:
  nojs.goto(BASE+path,wait_until='domcontentloaded')
  expect(nojs.locator('main h1')).to_have_text(title)
  expect(nojs.locator('header .discoverPageTitle')).to_have_count(0)
 b.close()
print('Discover masthead passed: shared single heading, uncluttered mobile masthead, touch targets, tabs, search suggestions, responsive layouts and SEO.')
