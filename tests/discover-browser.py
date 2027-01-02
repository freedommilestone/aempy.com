"""Discover game catalog, non-Steam MMORPGs, Twitch snapshot, hidden search and Steam tools."""
import os
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
def response(value):return lambda route:route.fulfill(json=value)
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda route:route.abort())
 tracked=[]
 def chart_handler(route):
  tracked.append(route.request.url);route.fulfill(json=[] if '/activity' in route.request.url else {})
 for name in ('prices','community','activity'):page.route(BASE+'/games/'+name,chart_handler)
 for name,value in {'boosts':{'active':[],'plans':{}},'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'comments':{'count':0,'price':0,'enabled':False,'top':None}}.items():
  page.route(BASE+'/'+name+'*',response(value))
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('355 games')
 expect(page.locator('.discoverTile')).to_have_count(24)
 assert not tracked,'analytics requested before Steam tools opened'
 expect(page.locator('.postBottomNav')).to_be_visible()
 expect(page.locator('.postBottomNav a[href="/discover"]')).to_have_attribute('aria-current','page')
 assert page.locator('.discoverCards').evaluate('e=>getComputedStyle(e).gridTemplateColumns.split(" ").length')==1
 page.screenshot(path='/tmp/aempy-discover-mobile.png',full_page=False)
 page.goto(BASE+'/discover?collection=twitch',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('37 games')
 expect(page.locator('#discoverInfo')).to_contain_text('not live rankings')
 expect(page.locator('.discoverTile',has=page.locator('a[href="/game/grand-theft-auto-vi"]'))).to_be_visible()
 expect(page.locator('.discoverTile',has_text='Just Chatting')).to_have_count(0)
 page.goto(BASE+'/discover?collection=mmorpg',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('33 games')
 expect(page.locator('.discoverTile',has=page.locator('a[href="/game/world-of-warcraft"]'))).to_be_visible()
 page.locator('header .search').click()
 page.locator('#discoverQuery').fill('OSRS')
 page.locator('#discoverQuery').press('Enter')
 expect(page.locator('#discoverCount')).to_have_text('1 game')
 expect(page.locator('.discoverTile')).to_contain_text('Old School RuneScape')
 page.locator('#discoverQuery').fill('WoW')
 page.locator('#discoverQuery').press('Enter')
 expect(page.locator('#discoverCount')).to_have_text('2 games')
 expect(page.locator('[data-discover-save]')).to_have_count(0)
 expect(page.locator('button',has_text='Watchlist')).to_have_count(0)
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('.discoverTile')).to_have_count(2)
 expect(page.locator('#discoverSearchPanel')).to_be_visible()
 page.locator('.discoverGameLink[href="/game/world-of-warcraft"]').click()
 expect(page.locator('.gameBanner h1')).to_have_text('World of Warcraft')
 expect(page.locator('meta[name=robots]')).to_have_count(0)
 expect(page.locator('.directoryFacts')).to_contain_text('Official game sources')
 expect(page.locator('.gameBanner .gameOfficial')).to_have_count(0)
 expect(page.locator('.gameFeedTabs [aria-current=page]')).to_have_text('Most popular')
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 page.locator('header .search').click()
 page.locator('#discoverQuery').fill('Guild Wars 2')
 page.locator('#discoverQuery').press('Enter')
 expect(page.locator('.discoverTile')).to_have_count(1)
 expect(page.locator('.discoverTile')).to_contain_text('MMORPG')
 page.locator('#discoverQuery').fill('')
 expect(page.locator('#steamTools')).to_have_count(0)
 page.goto(BASE+'/discover?view=charts',wait_until='domcontentloaded')
 expect(page.locator('#steamTools')).to_have_attribute('open','')
 expect(page.locator('#chartLoadStatus')).to_be_hidden(timeout=20000)
 expect(page.locator('#rows tr').first).to_be_visible()
 assert tracked
 page.locator('#steamTools summary').click()
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'overflow at {width}'
 page.set_viewport_size({'width':1366,'height':900})
 page.evaluate('scrollTo(0,0)')
 page.screenshot(path='/tmp/aempy-discover-desktop.png',full_page=False)
 assert not errors,errors
 browser.close()
print('Discover browser tests passed: 355 games, 37 Twitch picks, 33 MMORPGs, aliases, hidden search, new game page, Steam charts on demand, mobile and desktop.')
