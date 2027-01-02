"""Shared title hub with fixture posts. No real content or engagement written."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
PATH='/entertainment/title/one-piece';now=1798560000000
def post(id,title,created=now,**extra):
 return dict(id=id,title=title,channel='Example creator',game='One Piece',mediaTitleId='one-piece',category='Reviews',created=created,description='Test review',ageSuitable=True,**extra)
fixture=[post('MediaTop001','One Piece review'),post('MediaNew001','One Piece new Short',now+2000,short=True),dict(post('MediaArt001','One Piece article',now+1000),article=True,category='Articles',minutes=2),dict(post('MediaElse01','Other title'),mediaTitleId='jujutsu-kaisen'),dict(post('MediaGame01','Unrelated game'),mediaTitleId=None),dict(post('MediaAI0001','AI original despite title'),ai={'type':'clip','aiUse':'generated'})]
state={'posts':[],'unavailable':True,'rating_unavailable':True}
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 def videos(r):r.fulfill(status=503,json={'error':'fixture unavailable'}) if state['unavailable'] else r.fulfill(json=state['posts'])
 def ratings(r):r.fulfill(status=503,json={'error':'fixture unavailable'}) if state['rating_unavailable'] else r.fulfill(json={'ratings':{'title-one-piece':{'up':7,'down':3}},'eligible':['title-one-piece'],'canVote':True})
 page.route(BASE+'/videos*',videos);page.route(BASE+'/entertainment/ratings*',ratings)
 for endpoint,val in {'timeline':{'me':'guest','following':[],'shares':[],'totals':{'MediaTop001-'+str(now):{'liked':10,'videos':2}}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':2,'price':200,'enabled':True,'top':{'name':'Example fan','amount':500,'message':'Thanks for the review!','hasMedia':False}}}.items():page.route(BASE+'/'+endpoint+'*',(lambda v:lambda r:r.fulfill(json=v))(val))
 assert page.goto(BASE+PATH,wait_until='domcontentloaded').status==200
 expect(page.locator('h1')).to_have_text('One Piece');expect(page.locator('.gameByline')).to_contain_text('Toei Animation');expect(page.locator('.gameByline')).to_contain_text('Anime series')
 expect(page.locator('.gameCover.portrait')).to_be_visible();expect(page.locator('#gameCommunityRating')).to_be_hidden()
 expect(page.locator('#gamePostCount')).to_be_hidden();expect(page.locator('#videos')).to_be_empty()
 expect(page.locator('.gameFeedTabs')).to_be_hidden();expect(page.locator('#gameAbout')).to_have_attribute('open','')
 expect(page.locator('main a[href^="/create"],main a[href^="https://"],.directoryBack,.entertainmentBack')).to_have_count(0)
 expect(page.locator('.gameLogActivity')).to_have_attribute('href','/account?returnTo=%2Fentertainment%2Ftitle%2Fone-piece')
 expect(page.locator('.gameFindPlayers')).to_have_attribute('href','/communities/title/show%3Aone-piece')
 expect(page.locator('.gameFindPlayers')).to_contain_text('Community')
 expect(page.locator('.gameSocialIcon svg')).to_have_count(2)
 expect(page.locator('.gameLogActivity .activityEmblem')).to_have_count(0)
 expect(page.locator('.gameLogActivity .titleMembershipIcon svg')).to_be_visible()
 expect(page.locator('.postBottomNav a[href="/discover/watch"]')).to_have_attribute('aria-current','page')
 expect(page.locator('.gameAboutLink')).to_be_hidden();expect(page.locator('.mediaAbout')).to_contain_text('Anime series');expect(page.locator('.gameSummary')).to_be_visible()
 expect(page.get_by_text('Posts temporarily unavailable',exact=True)).to_have_count(0)
 for w in (320,390,768,1366):
  page.set_viewport_size({'width':w,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  assert page.locator('#gameAbout').evaluate('e=>Math.abs(e.getBoundingClientRect().width-e.closest(".gameSide").getBoundingClientRect().width)<2'),w
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-media-title-empty.png',full_page=True)
 state.update(posts=fixture,unavailable=False,rating_unavailable=False)
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#gamePostCount')).to_have_text('3 posts on Aempy');expect(page.locator('.gameClip')).to_have_count(3)
 expect(page.locator('.gameFeedTabs')).to_be_visible();expect(page.locator('#gameAbout')).not_to_have_attribute('open','')
 expect(page.locator('#gameCommunityRating .gameRatingLabel')).to_have_text('70% positive · 10 votes')
 expect(page.locator('.gameClip .title').first).to_have_text('One Piece review')
 expect(page.locator('.gameClip').first.locator('.threadToggle')).to_be_visible()
 expect(page.get_by_text('Other title',exact=True)).to_have_count(0)
 expect(page.get_by_text('Unrelated game',exact=True)).to_have_count(0)
 expect(page.get_by_text('AI original despite title',exact=True)).to_have_count(0)
 page.get_by_role('link',name='Recent',exact=True).click()
 expect(page.locator('.gameClip .title').first).to_have_text('One Piece new Short')
 expect(page).to_have_url(BASE+PATH+'?sort=recent')
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('.gameFeedTabs [aria-current=page]')).to_have_text('Recent')
 expect(page.locator('.gameClip .title').first).to_have_text('One Piece new Short')
 page.get_by_role('link',name='Most popular',exact=True).click()
 expect(page.locator('.gameClip .title').first).to_have_text('One Piece review')
 page.locator('header .search').click()
 expect(page.locator('#gameControls')).to_be_visible()
 expect(page.locator('#categories')).to_be_hidden()
 page.locator('#videoSearch').fill('article')
 expect(page.locator('.gameClip')).to_have_count(1)
 expect(page.locator('.gameClip .title')).to_have_text('One Piece article')
 page.locator('#videoSearch').fill('new Short');expect(page.locator('.gameClip')).to_have_count(1)
 page.locator('#videoSearch').fill('');page.get_by_role('button',name='Back from search').click()
 state['posts']=[]
 page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
 expect(page.locator('.gameFeedTabs')).to_be_hidden();expect(page.locator('#gameAbout')).to_have_attribute('open','')
 state['posts']=fixture
 page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
 expect(page.locator('.gameFeedTabs')).to_be_visible();expect(page.locator('#gameAbout')).not_to_have_attribute('open','')
 page.evaluate('window.scrollTo(0,0)');page.screenshot(path='/tmp/aempy-media-title-populated.png',full_page=True)
 assert not errors,errors
 b.close()
print('Individual entertainment hub passed: same visual actions, hidden failed reads, exact title association, engagement and recent sorting, filter/search, age-safe page and no outbound CTA.')
