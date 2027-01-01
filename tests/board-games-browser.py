"""Board game discovery: mobile search scope, physical titles, badge route and SEO."""
import os,json,re
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 for endpoint,val in {'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None},'age':{'status':'guest'},'games/ratings':{'ratings':{}}}.items():
  page.route(BASE+'/'+endpoint+'*',(lambda v:lambda r:r.fulfill(json=v))(val))
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('355 games')
 page.locator('header .search').click()
 page.locator('#discoverQuery').fill('board games')
 expect(page.locator('#discoverCount')).to_have_text('12 games')
 expect(page.locator('#discoverSuggestions').get_by_role('option',name=re.compile('Board Game Genre'))).to_be_visible()
 page.locator('#clearDiscoverSearch').click()
 page.locator('#discoverPlatformPicker summary').click()
 page.get_by_role('link',name='Board games',exact=True).click()
 expect(page).to_have_url(BASE+'/games/board-games')
 expect(page.locator('#discoverCount')).to_have_text('12 games')
 expect(page.locator('.discoverSponsored')).to_be_hidden()
 expect(page.locator('.discoverInlineFact')).to_have_count(0)
 expect(page.locator('a.discoverGameLink[href="/game/chess"]')).to_have_count(1)
 expect(page.locator('a.discoverGameLink[href="/game/one-piece-card-game"]')).to_have_count(0)
 page.locator('header .search').click()
 page.locator('#discoverQuery').fill('Settlers of Catan')
 expect(page.locator('#discoverCount')).to_have_text('1 game')
 expect(page.locator('#discoverSuggestions').get_by_role('option').first).to_contain_text('CATAN')
 page.locator('#discoverSuggestions').get_by_role('option').first.click()
 expect(page).to_have_url(BASE+'/game/catan')
 expect(page.locator('h1')).to_have_text('CATAN')
 expect(page.locator('.directoryFacts')).to_contain_text('Tabletop')
 expect(page.locator('.directoryFacts')).to_contain_text('CATAN Studio')
 expect(page.locator('.gameLogActivity')).to_have_attribute('data-activity-key','game:catan')
 expect(page.locator('.gameFindPlayers')).to_have_attribute('href','/communities/title/game%3Acatan')
 schema=json.loads(page.locator('script[type="application/ld+json"]').text_content())
 assert schema['mainEntity']['@type']=='Game' and 'gamePlatform' not in schema['mainEntity']
 assert schema['mainEntity']['sameAs']=='https://www.catan.com/catan'
 for path in ('/games/board-games','/game/catan','/game/chess'):
  page.goto(BASE+path,wait_until='domcontentloaded')
  for width in (320,390,768,1366):
   page.set_viewport_size({'width':width,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,width)
  if path=='/games/board-games':
   page.set_viewport_size({'width':390,'height':844})
   page.screenshot(path='/tmp/aempy-board-games.png')
 assert not errors,errors
 nojs=b.new_page(java_script_enabled=False)
 nojs.route('https://**/*',lambda r:r.abort())
 nojs.goto(BASE+'/games/board-games',wait_until='domcontentloaded')
 expect(nojs.locator('#discoverCards .discoverTile')).to_have_count(12)
 schema=json.loads(nojs.locator('script[type="application/ld+json"]').text_content())
 assert schema['mainEntity']['numberOfItems']==12 and schema['url']=='https://www.aempy.com/games/board-games'
 data=nojs.request.get(BASE+'/games/directory.json').json()
 rows=[g for g in data['games'] if g['boardGame']]
 assert len(rows)==12 and len({g['id'] for g in rows})==12
 assert all(g['tabletop'] and not g['tradingCardGame'] and g['sources'] and g['description'] for g in rows)
 sitemap=nojs.request.get(BASE+'/sitemap.xml').text()
 for path in ['/games/board-games','/game/catan','/game/chess']:
  assert 'https://www.aempy.com'+path+'</loc>' in sitemap
 assert '/games/board-games' in nojs.request.get(BASE+'/llms.txt').text()
 nojs.goto(BASE+'/games/submit',wait_until='domcontentloaded')
 expect(nojs.locator('#genre option').filter(has_text='Board Game')).to_have_count(1)
 b.close()
 print('Board games browser passed: standalone category, aliases and autosuggestions, 12 source-backed physical titles, metadata, badge links, responsive layout, submissions and SEO.')
