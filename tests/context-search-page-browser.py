"""Dedicated, history-aware search screen retains each page's own results."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 for path,data in {'age':{'status':'guest'},'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'ageRestricted':True},'games/ratings':{'ratings':{}},'entertainment/ratings':{'ratings':{}},'preferences':{'preferences':{'completed':True},'signals':{}}}.items():
  page.route(BASE+'/'+path+'*',(lambda v:lambda r:r.fulfill(json=v))(data))
 page.route(BASE+'/communities',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-directory.html').read_text()))
 screen=page.locator('#contextSearchPage')
 def open_search(path,input_id):
  page.goto(BASE+path,wait_until='domcontentloaded')
  page.locator('header .search').click()
  expect(screen).to_be_visible()
  expect(page).to_have_url(re.compile(r'search=1'))
  expect(screen.locator('#'+input_id)).to_be_focused()
  assert screen.evaluate('e=>e.matches(":modal")')
  assert screen.evaluate('e=>{const r=e.getBoundingClientRect();return r.width>=innerWidth-1&&r.height>=innerHeight-1}')
 def back(path):
  page.get_by_role('button',name='Back from search').click()
  expect(screen).to_have_count(0)
  expect(page).to_have_url(BASE+path)
 open_search('/discover','discoverQuery')
 screen.locator('#discoverQuery').fill('Counter-Strike 2')
 expect(screen.locator('.discoverGameText>strong').first).to_have_text('Counter-Strike 2')
 expect(screen.locator('#discoverCount')).to_have_text('1 game')
 assert screen.locator('.discoverSponsored').count()==0
 for w in (320,390,768,1366):
  page.set_viewport_size({'width':w,'height':844})
  assert screen.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),w
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-context-search-games.png')
 back('/discover')
 expect(page.locator('#discoverSearchPanel')).to_be_hidden()
 expect(page.locator('#discoverQuery')).to_have_value('')
 open_search('/discover/watch','mediaSearch')
 screen.locator('#mediaSearch').fill('Toy Story')
 expect(screen.locator('#mediaCards .mediaTitleLink:visible').first).to_contain_text('Toy Story')
 assert screen.locator('.mediaFeatureShelf').count()==0
 page.screenshot(path='/tmp/aempy-context-search-watch.png')
 back('/discover/watch')
 open_search('/communities','communitySearch')
 screen.locator('#communitySearch').fill('Indie')
 expect(screen.get_by_role('option',name='Indie Devs Gaming · Party')).to_be_visible()
 assert screen.locator('#communityMine').count()==0
 page.screenshot(path='/tmp/aempy-context-search-communities.png')
 page.go_back()
 expect(screen).to_have_count(0)
 expect(page).to_have_url(BASE+'/communities')
 open_search('/game/730','videoSearch')
 expect(screen.locator('#gameControls')).to_be_visible()
 assert screen.locator('#gameAbout').count()==0
 back('/game/730')
 page.goto(BASE+'/discover?search=1&q=Counter-Strike+2',wait_until='domcontentloaded')
 expect(screen).to_be_visible()
 expect(screen.locator('#discoverQuery')).to_have_value('Counter-Strike 2')
 expect(screen.locator('#discoverCount')).to_have_text('1 game')
 page.get_by_role('button',name='Back from search').click()
 expect(screen).to_have_count(0)
 expect(page).to_have_url(re.compile(r'/discover\?q=Counter-Strike\+2'))
 open_search('/','videoSearch')
 expect(screen.locator('#videos')).to_be_visible()
 screen.locator('#videoSearch').fill('does not exist')
 back('/')
 page.goto(BASE+'/?search=1',wait_until='domcontentloaded')
 expect(screen).to_be_visible()
 expect(screen.locator('#videoSearch')).to_be_visible()
 page.get_by_role('button',name='Back from search').click()
 expect(page).to_have_url(BASE+'/')
 page.unroute(BASE+'/videos*')
 posts=[{'id':'Video000001','title':'Gaming walkthrough','channel':'Example channel','game':'Indie game','category':'Guides','created':1798412522002,'ageSuitable':True},{'id':'Other000001','title':'Other walkthrough','channel':'Other channel','game':'Indie game','category':'Guides','created':1798412522003,'ageSuitable':True}]
 page.route(BASE+'/videos*',lambda r:r.fulfill(json=posts))
 path='/channel/@Example%20channel'
 page.goto(BASE+path,wait_until='domcontentloaded')
 expect(page.locator('.channelClip')).to_have_count(1)
 page.locator('header .search').click()
 expect(screen).to_be_visible()
 screen.locator('#videoSearch').fill('walkthrough')
 expect(screen.locator('.postSearchLinks a')).to_have_count(1)
 expect(screen.locator('.postSearchLinks a')).to_contain_text('Gaming walkthrough')
 back(path)
 assert not errors,errors
 b.close()
print('Context search passed: independent full-viewport search, scoped results and suggestions, responsive layout, history back, direct URL reload and home.')
