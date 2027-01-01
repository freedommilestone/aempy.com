"""Discover's secondary sponsored rail stays visual, with optional source details and submission at the end."""
import os
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/boosts?*',lambda r:r.fulfill(json={'active':[]}))
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 chart_requests=[]
 page.on('request',lambda r:chart_requests.append(r.url) if '/games/steam-snapshot.json' in r.url else None)
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('.discoverHeading a[href="/games/submit"]')).to_have_count(0)
 expect(page.locator('#secondaryGameSponsors .featuredGame')).to_have_count(4)
 expect(page.locator('#secondaryGameSponsors .sampleGameAd .featureDisclosure')).to_have_count(4)
 assert all(t=='Sample placement · Not paid' for t in page.locator('#secondaryGameSponsors .featureDisclosure').all_text_contents())
 assert set(page.locator('#secondaryGameSponsors a').evaluate_all('els=>els.map(e=>e.href)')).isdisjoint(page.locator('#gameSponsors a').evaluate_all('els=>els.map(e=>e.href)'))
 expect(page.get_by_role('navigation',name='Discover content').get_by_role('link',name='What to watch')).to_be_visible()
 expect(page.get_by_text('Games made with AI tools',exact=True)).to_have_count(0)
 expect(page.locator('#steamTools')).to_have_count(0)
 expect(page.locator('.discoverSources')).to_have_count(0)
 assert not chart_requests
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  rail=page.locator('#secondaryGameSponsors')
  assert rail.evaluate('el=>el.scrollWidth>el.clientWidth')
  sponsored=page.locator('#gameSponsors .featuredGame').first.bounding_box()
  feature=rail.locator('.featuredGame').first.bounding_box()
  assert abs(sponsored['height']-feature['height'])<=1
  assert abs(sponsored['width']-feature['width'])<=2,(width,sponsored,feature)
  assert page.locator('.discoverSubmitCard').bounding_box()['y']>page.locator('.discoverSecondarySponsor').bounding_box()['y']
 page.set_viewport_size({'width':390,'height':844})
 page.locator('.discoverSecondarySponsor').scroll_into_view_if_needed()
 page.locator('.discoverSecondarySponsor').screenshot(path='/tmp/discover-secondary-sponsor-rail.png')
 page.locator('#secondarySponsorNext').click()
 expect(page.locator('#secondarySponsorPrev')).to_be_enabled()
 assert page.locator('#secondaryGameSponsors').evaluate('el=>el.scrollLeft')>0
 page.locator('#secondarySponsorPrev').click()
 expect(page.locator('#secondarySponsorPrev')).to_be_disabled()
 assert not chart_requests
 # Legacy direct chart bookmarks still work without adding clutter to Discover.
 page.goto(BASE+'/discover?view=charts',wait_until='domcontentloaded')
 expect(page.locator('#steamTools')).to_have_attribute('open','')
 expect(page.locator('#chartLoadStatus')).to_be_hidden(timeout=25000)
 assert chart_requests
 expect(page.locator('.discoverSources a[href="/games/directory.json"]')).to_be_visible()
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('#steamTools')).to_have_count(0)
 page.locator('.discoverSubmitCard').scroll_into_view_if_needed()
 page.locator('.discoverSubmitCard').screenshot(path='/tmp/discover-submit-card.png')
 page.locator('.discoverSubmitCard').click()
 expect(page).to_have_url(BASE+'/games/submit')
 expect(page.locator('#submitGate')).to_be_visible()
 # Two rails share one server-approved inventory response; no duplicated campaign.
 ads=[{'ad':{'title':title,'sponsor':'Fixture studio','pitch':'Example promotion','theme':'forest','url':'https://store.steampowered.com/app/'+app+'/'},'key':'key'+app,'campaign':'campaign'+app,'proof':'fixture','issued':123} for title,app in [('Top offer','413150'),('Bottom offer','620'),('Third offer','227300')]]
 page.route(BASE+'/boosts?*',lambda r:r.fulfill(json={'active':ads}))
 page.route(BASE+'/boosts',lambda r:r.fulfill(json={'counted':True}))
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('#gameSponsors .gameAd:not(.sampleGameAd)')).to_have_count(2)
 expect(page.locator('#secondaryGameSponsors .gameAd:not(.sampleGameAd)')).to_have_count(1)
 expect(page.locator('#secondaryGameSponsors .featureDisclosure')).to_have_text('Ad · Fixture studio')
 expect(page.locator('#secondaryGameSponsors a')).to_have_attribute('rel','sponsored nofollow noopener noreferrer')
 expect(page.locator('#secondaryGameSponsors .featureArtwork img')).to_have_attribute('src','/gallery/games/620.jpg')
 assert len(set(page.locator('#gameSponsors a,#secondaryGameSponsors a').evaluate_all('els=>els.map(e=>e.href)')))==3
 # Every paid card has an unambiguous, opaque label on the artwork, even
 # when the image underneath is bright, and no sample claims to be paid.
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  for label in page.locator('#gameSponsors .featureDisclosure,#secondaryGameSponsors .featureDisclosure').all():
   expect(label).to_have_text('Ad · Fixture studio')
   assert label.evaluate('el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect(),c=el.closest(".featuredGame").getBoundingClientRect();return s.color==="rgb(255, 255, 255)"&&s.backgroundColor==="rgb(10, 16, 23)"&&parseFloat(s.fontSize)>=12&&r.top>=c.top&&r.bottom<=c.bottom&&r.left>=c.left&&r.right<=c.right}'),width
 page.set_viewport_size({'width':390,'height':844})
 page.locator('#secondaryGameSponsors .featuredGame').screenshot(path='/tmp/aempy-paid-card-disclosure.png')

 page.locator('header .search').click()
 expect(page.locator('.discoverSecondarySponsor')).to_be_hidden()
 expect(page.locator('.discoverSponsored')).to_be_hidden()
 page.goto(BASE+'/games/mobile',wait_until='domcontentloaded')
 expect(page.locator('#secondaryGameSponsors')).to_have_count(0)
 expect(page.locator('#directorySources')).not_to_have_attribute('open','')
 expect(page.locator('.discoverSubmitCard')).to_have_attribute('href','/games/submit')
 page.locator('#directorySources summary').click()
 expect(page.locator('.discoverSources')).to_be_visible()
 assert not errors,errors
 browser.close()
print('Discover bottom tests passed: matched carousel dimensions, four clearly labeled sample placements, working navigation, no sources disclosure, legacy direct charts, bottom submission and category pages.')
