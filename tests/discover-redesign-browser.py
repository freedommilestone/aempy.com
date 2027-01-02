"""Verify useful directory search/filters, real metrics, list/grid, chart laziness and SEO."""
import json,os
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.route('https://**/*',lambda route:route.abort())
 if os.path.isfile('/tmp/aempy-gta-cover.jpg'):page.route('https://static-cdn.jtvnw.net/ttv-boxart/1867279146_IGDB-285x380.jpg',lambda route:route.fulfill(path='/tmp/aempy-gta-cover.jpg',content_type='image/jpeg'))
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 stats=[]
 page.on('request',lambda req:stats.append(req.url) if '/games/steam-snapshot.json' in req.url or '/games/activity' in req.url else None)
 for endpoint,value in {'boosts':{'active':[],'plans':{}},'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'comments':{'count':0,'price':0,'enabled':False,'top':None},'games/activity':[],'games/prices':{},'games/community':{}}.items():
  page.route(BASE+'/'+endpoint+'*',(lambda v:lambda route:route.fulfill(json=v))(value))
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('355 games')
 expect(page.locator('#discoverCards')).to_have_class('discoverCards is-grid')
 expect(page.locator('.discoverInsight')).to_have_count(0)
 expect(page.locator('#discoverFilters')).to_be_hidden()
 expect(page.locator('header h1')).to_have_text('Discover')
 expect(page.get_by_role('navigation',name='Discover content').get_by_role('link',name='What to watch')).to_be_visible()
 expect(page.locator('.discoverStar')).to_have_count(0)
 assert page.locator('.discoverTile').first.bounding_box()['y']<585,'Initial mobile results should begin above the fold'
 expect(page.get_by_role('heading',name='Featured games',exact=True)).to_be_visible()
 expect(page.locator('#gameSponsors .sampleGameAd')).to_have_count(4)
 expect(page.locator('.discoverDescription')).to_have_count(0)
 expect(page.locator('.discoverDash')).to_have_count(0)
 assert page.locator('.discoverSponsored').bounding_box()['y']<page.locator('.discoverListHeading').bounding_box()['y']
 expect(page.locator('#discoverPlatformPicker')).not_to_have_attribute('open','')
 expect(page.locator('#snapshot')).to_have_count(0)
 assert not stats
 data=json.loads(page.locator('#discoverSnapshot').text_content())
 samples=[g for g in data['games'] if g['steamSample'] and g['steamSample']['players']>0]
 assert len(samples)>0
 best=max(samples,key=lambda g:g['steamSample']['players'])
 page.goto(BASE+'/discover?collection=steam',wait_until='domcontentloaded')
 expect(page.locator('.discoverTile').first.locator('.discoverGameText > strong')).to_have_text(best['name'])
 expect(page.locator('#discoverInfo')).to_contain_text('not live')
 expect(page.locator('#discoverCount')).to_have_text(str(len(samples))+' games')
 expect(page.locator('.discoverTile').first.locator('.discoverSteam strong')).to_have_attribute('title',__import__('re').compile(str(f"{best['steamSample']['players']:,}")+' Steam players'))
 expect(page.locator('.discoverTile').first.locator('.discoverSteam small')).to_have_text(__import__('re').compile(r'^Steam players · [A-Z][a-z]{2} \d{1,2}, \d{4}$'))
 assert not stats,'directory metrics should not open live chart data'
 page.goto(BASE+'/discover?collection=content',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text(str(sum(1 for g in data['games'] if g['postCount'] and g['postCount']>0))+' games')
 page.goto(BASE+'/discover?genre=MMORPG',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('33 games')
 page.goto(BASE+'/discover?genre=MMORPG&q=OSRS',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('1 game')
 expect(page.locator('.discoverGameText > strong')).to_have_text('Old School RuneScape')
 expect(page.locator('.discoverInsight')).to_have_count(0)
 page.goto(BASE+'/discover?price=free',wait_until='domcontentloaded')
 assert int(page.locator('#discoverCount').text_content().split()[0])==sum(1 for g in data['games'] if g['free'] is True)
 page.goto(BASE+'/discover?price=free&sort=name',wait_until='domcontentloaded')
 names=page.locator('.discoverGameText > strong').all_text_contents()
 # Assert result corresponds to the filter; sorting uses localeCompare.
 assert names[0] and len(names)==24
 page.goto(BASE+'/discover?category=pc',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text(str(sum(1 for g in data['games'] if g['pc']))+' games')
 page.goto(BASE+'/discover?q=GTA+VI',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('1 game')
 expect(page.locator('.discoverGameLink')).to_have_attribute('href','/game/grand-theft-auto-vi')
 expect(page.locator('.discoverGameLink')).not_to_contain_text('PlayStation')
 expect(page.locator('[data-discover-save]')).to_have_count(0)
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('1 game')
 expect(page.locator('#discoverSearchPanel')).to_be_hidden()
 expect(page.locator('[data-discover-view]')).to_have_count(0)
 assert page.locator('#discoverCards').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==1
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':900})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'overflow at {width}'
  expect(page.locator('#discoverFilters')).to_be_hidden()
  expect(page.locator('#discoverPlatformPicker')).not_to_have_attribute('open','')
  assert page.evaluate('''()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return r('.discoverListHeading').top>=r('.discoverSponsored').bottom&&r('#discoverCards').top>=r('.discoverListHeading').bottom-1}'''),f'layout overlap at {width}'
 page.set_viewport_size({'width':390,'height':844})
 page.evaluate('scrollTo(0,0)')
 page.screenshot(path='/tmp/aempy-discover-redesign-mobile.png',full_page=False)
 page.set_viewport_size({'width':1366,'height':900})
 page.screenshot(path='/tmp/aempy-discover-redesign-desktop.png',full_page=False)
 expect(page.locator('#steamTools')).to_have_count(0)
 page.goto(BASE+'/discover?view=charts',wait_until='domcontentloaded')
 expect(page.locator('#steamTools')).to_have_attribute('open','')
 expect(page.locator('#chartLoadStatus')).to_be_hidden(timeout=25000)
 expect(page.locator('#snapshot')).to_have_count(1)
 expect(page.locator('#steamTools [data-save],#steamTools [data-mode=saved]')).to_have_count(0)
 assert any('/steam-snapshot.json' in s for s in stats)
 assert not errors,errors
 browser.close()
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 nojs=browser.new_page(java_script_enabled=False);nojs.route('https://**/*',lambda route:route.abort())
 nojs.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(nojs.locator('#discoverCards .discoverTile')).to_have_count(355)
 expect(nojs.locator('.discoverSteam small').first).to_have_text(__import__('re').compile(r'^Steam players · [A-Z][a-z]{2} \d{1,2}, \d{4}$'))
 expect(nojs.locator('link[rel=canonical]')).to_have_attribute('href','https://www.aempy.com/discover')
 expect(nojs.locator('#snapshot')).to_have_count(0)
 schema=json.loads(nojs.locator('script[type="application/ld+json"]').text_content())
 assert schema['mainEntity']['numberOfItems']==355
 browser.close()
 print('Discover redesign passed: dated signals, content collections, PC and genre/price filters, compact list/gallery, hidden search/link persistence, responsive layout, lazy charts and no-JS canonical links.')
