"""Entertainment featured and sample sponsor shelves: responsive, no paid events."""
import os,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.route('https://**/*',lambda r:r.abort())
 errors=[];events=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('request',lambda r:events.append(r.url) if '/boosts' in r.url else None)
 page.goto(BASE+'/discover/watch',wait_until='domcontentloaded')
 expect(page.get_by_text('Directory information',exact=True)).to_have_count(0)
 expect(page.locator('.discoverSubmitSection')).to_have_count(1)
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  for selector in ('header.discoverPageHeader','.discoverWorlds','.mediaFeatureShelf'):
   assert page.locator(selector).first.evaluate('e=>getComputedStyle(e).borderBottomWidth==="0px"'),(selector,width)
  assert page.locator('.discoverWorlds a[aria-current=page]').evaluate('e=>parseFloat(getComputedStyle(e).borderBottomWidth)>0')
 page.set_viewport_size({'width':390,'height':844})
 expect(page.get_by_role('heading',name='Featured titles',exact=True)).to_be_visible()
 expect(page.get_by_role('heading',name='Sponsored titles',exact=True)).to_have_count(1)
 expect(page.locator('#featuredTitlesRail .mediaFeatureCard')).to_have_count(4)
 expect(page.locator('#featuredTitlesRail [data-sample-placement]')).to_have_count(1)
 expect(page.locator('#sponsoredTitlesRail .mediaFeatureCard')).to_have_count(3)
 for tile in page.locator('[data-sample-placement]').all():
  expect(tile.locator('.featureDisclosure')).to_have_text('Sample placement · Not paid')
  expect(tile).to_have_attribute('data-nosnippet','')
  assert tile.get_attribute('href').startswith('/entertainment/title/')
 expect(page.locator('#featuredTitlesRail .mediaFeatureCard').first).to_have_attribute('href','/entertainment/title/one-piece')
 expect(page.locator('#mediaCount')).to_have_text('87 titles')
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  assert page.locator('#featuredTitlesRail').evaluate('e=>e.scrollWidth>e.clientWidth'),width
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-watch-features-mobile.png')
 page.get_by_role('button',name='Next featured titles').click()
 assert page.locator('#featuredTitlesRail').evaluate('e=>e.scrollLeft>0')
 page.locator('header .search').click()
 page.locator('#mediaSearch').fill('JJK')
 expect(page.locator('[data-media-feature-shelf]:visible')).to_have_count(0)
 expect(page.locator('#mediaCount')).to_have_text('1 title')
 expect(page.locator('#mediaCards')).to_be_hidden()
 expect(page.locator('#toggleMediaFilters')).to_be_hidden()
 page.locator('#clearMediaSearch').click()
 expect(page.locator('[data-media-feature-shelf]:visible')).to_have_count(0)
 page.locator('#mediaFilterDone').click()
 expect(page.locator('[data-media-feature-shelf]:visible')).to_have_count(2)
 expect(page.locator('[data-media-feature-shelf] .discoverSponsorLink')).to_have_count(0)
 expect(page.get_by_role('link',name='Promote a title',exact=True)).to_have_count(0)
 assert not events,events
 page.goto(BASE+'/advertise#entertainment-placements',wait_until='domcontentloaded')
 expect(page.locator('#entertainment-placements')).to_contain_text('entertainment sponsorship checkout is not open yet')
 page.goto(BASE+'/entertainment/anime',wait_until='domcontentloaded')
 expect(page.locator('[data-media-feature-shelf]')).to_have_count(0)
 assert not errors,errors
 nojs=b.new_page(java_script_enabled=False);nojs.route('https://**/*',lambda r:r.abort())
 nojs.goto(BASE+'/discover/watch',wait_until='domcontentloaded')
 expect(nojs.locator('[data-media-card]')).to_have_count(87)
 expect(nojs.locator('[data-sample-placement]')).to_have_count(4)
 expect(nojs.locator('[data-media-feature-shelf] .discoverSponsorLink')).to_have_count(0)
 assert json.loads(nojs.locator('script[type="application/ld+json"]').text_content())['mainEntity']['numberOfItems']==87
 b.close()
print('Watch features passed: clearly disclosed sponsorship samples, editorial cards, scroll, title links, filtering, public SEO and no paid impression events.')
