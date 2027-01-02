"""Verify decision-ready Discover cards and clearly separated sponsored placement.
All ad and vote activity uses local fixtures, never real campaigns or payments."""
import os,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.route('https://**/*',lambda r:r.abort())
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 impressions=[]
 ads=[{'ad':{'title':'Fixture game','sponsor':'Fixture studio','pitch':'A cooperative adventure for friends.','theme':'forest','url':'https://store.steampowered.com/app/413150/'},'key':'fixture-key','campaign':'fixture-campaign','proof':'fixture-proof','issued':123}]
 state={'ads':ads,'unavailable':False,'rating_error':False}
 def offer(r):
  if r.request.method=='POST':
   impressions.append(r.request.post_data_json);r.fulfill(json={'counted':True})
  elif state['unavailable']:r.fulfill(status=503,json={'error':'unavailable'})
  else:r.fulfill(json={'active':state['ads'],'plans':{}})
 def rating(r):
  if state['rating_error']: r.fulfill(status=503,json={'error':'unavailable'})
  else:r.fulfill(json={'ratings':{'730':{'up':9,'down':1}}})
 page.route(BASE+'/boosts*',offer)
 page.route(BASE+'/games/ratings*',rating)
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Featured games',exact=True)).to_be_visible()
 expect(page.locator('#gameSponsors .gameAd')).to_have_count(1)
 expect(page.locator('#gameSponsors .gameAd .featureDisclosure')).to_have_text('Ad · Fixture studio')
 expect(page.locator('#gameSponsors .gameAd .featureDisclosure')).to_be_visible()
 expect(page.locator('#gameSponsors .gameAd .featureArtwork img')).to_have_attribute('src','/gallery/games/413150.jpg')
 expect(page.locator('#gameSponsors a')).to_have_attribute('rel','sponsored nofollow noopener noreferrer')
 assert page.locator('.discoverSponsored').bounding_box()['y']<page.locator('.discoverListHeading').bounding_box()['y']
 expect(page.locator('#discoverSearchPanel')).to_be_hidden()
 expect(page.locator('#discoverCount')).to_have_text('355 games')
 assert page.locator('#discoverCards').get_by_text('Fixture game',exact=True).count()==0
 page.wait_for_timeout(2500)
 assert len(impressions)==1 and impressions[0]['campaign']=='fixture-campaign',impressions
 page.locator('header .search').click()
 expect(page.locator('#discoverSearchPanel')).to_be_visible()
 expect(page.locator('#discoverFilters')).to_be_hidden()
 expect(page.locator('#toggleDiscoverFilters')).to_be_hidden()
 expect(page.locator('.discoverSponsored')).to_be_hidden()
 page.locator('#discoverQuery').fill('Counter-Strike 2')
 page.locator('#discoverQuery').press('Enter')
 tile=page.locator('.discoverTile').first
 expect(tile.locator('.discoverGameText > strong')).to_have_text('Counter-Strike 2')
 expect(tile.locator('.discoverDescription')).to_have_count(0)
 expect(tile.locator('.discoverFact-price')).to_have_count(0)
 expect(tile.locator('.discoverFact-review')).to_contain_text('Steam reviews')
 expect(tile.locator('.discoverFact-steam')).to_contain_text('Steam players')
 expect(tile.locator('.discoverFact-change,.discoverFact-recent,.discoverFact-release,.discoverDevice')).to_have_count(0)
 expect(tile.locator('.gameRatingLabel')).to_have_text('90% positive · 10 votes')
 # Rating text starts at the same left edge as title and developer metadata,
 # matching the entertainment directory rather than right-aligning the label.
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert tile.locator('.gameRatingLabel').evaluate('e=>{const r=document.createRange();r.selectNodeContents(e);const title=e.closest(".discoverGameHeader").querySelector(".discoverGameText > strong");return getComputedStyle(e).textAlign==="left"&&Math.abs(r.getBoundingClientRect().left-title.getBoundingClientRect().left)<2}'),width
 page.set_viewport_size({'width':390,'height':844})
 page.locator('#discoverQuery').fill('GTA VI')
 page.locator('#discoverQuery').press('Enter')
 expect(page.locator('.discoverTile')).to_have_count(1)
 expect(tile.locator('.discoverDescription')).to_have_count(0)
 expect(tile.locator('.discoverFact-price')).to_have_count(0)
 expect(tile.locator('.discoverFact-release')).to_have_count(0)
 expect(tile.locator('.discoverFact-steam')).to_have_count(0)
 expect(tile.locator('.discoverFact-review')).to_have_count(0)
 expect(tile.locator('.gameRatingBar')).to_have_count(0)
 expect(tile.locator('.gameRatingLabel')).to_have_count(0)
 expect(tile.locator('.gameRatingSignIn,[data-game-vote]')).to_have_count(0)
 page.locator('#discoverQuery').clear()
 page.locator('#closeDiscoverFilters').click()
 expect(page.locator('#discoverSearchPanel')).to_be_hidden()
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  assert page.evaluate("()=>document.querySelector('.discoverSponsored').getBoundingClientRect().bottom<=document.querySelector('.discoverListHeading').getBoundingClientRect().top"),width
 page.set_viewport_size({'width':390,'height':844});page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path='/tmp/discover-decision-sponsored-mobile.png')
 page.set_viewport_size({'width':1366,'height':900});page.screenshot(path='/tmp/discover-decision-sponsored-desktop.png')
 state['ads']=[];state['rating_error']=True
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#gameSponsors .sampleGameAd')).to_have_count(4)
 expect(page.locator('#gameSponsors .sampleGameAd .featureDisclosure').first).to_have_text('Sample placement · Not paid')
 expect(page.locator('#gameSponsors .sampleGameAd .featureArtwork img')).to_have_count(4)
 expect(page.locator('#sponsoredDisclosure')).to_contain_text('No paid sponsorship')
 expect(page.locator('#gameSponsors a[rel~=sponsored]')).to_have_count(0)
 expect(page.locator('#gameRatingNotice')).to_contain_text('temporarily unavailable')
 expect(page.locator('.gameRatingBar')).to_have_count(0)
 expect(page.locator('.discoverDash')).to_have_count(0)
 expect(page.get_by_role('link',name='Promote a game',exact=True)).to_have_count(0)
 expect(page.locator('.discoverSponsored,.discoverSecondarySponsor').locator('.discoverSponsorLink')).to_have_count(0)
 state['unavailable']=True
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#gameSponsors .sampleGameAd')).to_have_count(4)
 expect(page.locator('#sponsoredDisclosure')).to_contain_text('No paid sponsorship')
 expect(page.locator('#gameSponsors a[rel~=sponsored]')).to_have_count(0)
 page.set_viewport_size({'width':390,'height':844})
 expect(page.locator('#sponsorNext')).to_be_enabled()
 page.locator('#sponsorNext').click()
 page.wait_for_function("document.querySelector('#gameSponsors').scrollLeft>0")
 expect(page.locator('#sponsorPrev')).to_be_enabled()
 page.locator('#sponsorPrev').click()
 page.wait_for_function("document.querySelector('#gameSponsors').scrollLeft<4")
 page.screenshot(path='/tmp/discover-decision-mobile.png')
 page.locator('header .search').click()
 expect(page.locator('#discoverQuery')).to_be_focused()
 expect(page.locator('header .search')).to_have_attribute('aria-expanded','true')
 page.keyboard.press('Escape')
 expect(page.locator('#discoverSearchPanel')).to_be_hidden()
 expect(page.locator('header .search')).to_have_attribute('aria-expanded','false')
 page.evaluate("localStorage.setItem('aempy-watch','[730]')")
 page.goto(BASE+'/discover?collection=saved',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('355 games')
 expect(page.locator('[data-discover-save]')).to_have_count(0)
 assert page.evaluate("localStorage.getItem('aempy-watch')")=='[730]'
 assert len(impressions)==1
 assert not errors,errors
 b.close()
print('Discover decision guide passed: real sponsored offers, labeled sample carousel, isolated inventory, no fake impressions or missing-data metrics, positive votes, dated decision facts, sparse records, and responsive layout.')
