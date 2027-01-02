"""Check console families, blockchain catalog, source-backed canonical pages, crawlability."""
import os,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda route:route.abort())
 for endpoint,val in {'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None}}.items():page.route(BASE+'/'+endpoint+'*',(lambda v:lambda route:route.fulfill(json=v))(val))
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('355 games')
 if not page.locator('#discoverSearchPanel').is_visible():page.locator('header .search').click()
 page.locator('#discoverQuery').fill('console games')
 page.locator('#discoverSuggestions [role=option]').first.click()
 expect(page).to_have_url(BASE+'/games/console')
 expect(page.locator('h1')).to_have_text('Console games.')
 expect(page.locator('#discoverCount')).to_have_text('57 games')
 page.locator('header .search').click()
 expect(page.locator('#toggleDiscoverFilters')).to_be_hidden()
 page.get_by_role('button',name='Back from search').click()
 expect(page.locator('script[src="/gallery/games.js"]')).to_have_count(0)
 expect(page.locator('link[rel=canonical]')).to_have_attribute('href','https://www.aempy.com/games/console')
 for platform,name,href in [('PlayStation','Astro Bot','/game/astro-bot'),('Xbox','Halo Infinite','/game/halo-infinite'),('Switch','Stardew Valley','/game/413150'),('Switch 2','Donkey Kong Bananza','/game/donkey-kong-bananza')]:
  from urllib.parse import urlencode
  page.goto(BASE+'/games/console?'+urlencode({'platform':{'PlayStation':'playstation','Xbox':'xbox','Switch':'switch','Switch 2':'switch2'}[platform],'q':name}),wait_until='domcontentloaded')
  expect(page.locator('#discoverCount')).to_have_text('1 game')
  expect(page.locator('.discoverGameLink')).to_have_attribute('href',href)
 page.goto(BASE+'/games/console',wait_until='domcontentloaded')
 if not page.locator('#discoverSearchPanel').is_visible():page.locator('header .search').click()
 page.locator('#discoverQuery').fill('Stardew Valley')
 page.locator('#discoverQuery').press('Enter')
 page.locator('.discoverGameLink').click()
 expect(page.locator('.gameBanner h1')).to_have_text('Stardew Valley')
 expect(page.locator('main a[href^="https://"]')).to_have_count(0)
 expect(page.locator('.directoryFacts')).to_contain_text('Nintendo Switch')
 page.goto(BASE+'/games/crypto',wait_until='domcontentloaded')
 expect(page.locator('h1')).to_have_text('Crypto games.')
 expect(page.locator('#discoverCount')).to_have_text('14 games')
 expect(page.locator('#discoverInfo')).to_contain_text('not investment recommendations')
 expect(page.locator('#consolePlatformFilters')).to_be_hidden()
 expect(page.locator('link[rel=canonical]')).to_have_attribute('href','https://www.aempy.com/games/crypto')
 if not page.locator('#discoverSearchPanel').is_visible():page.locator('header .search').click()
 page.locator('#discoverQuery').fill('Axie Infinity')
 page.locator('#discoverQuery').press('Enter')
 expect(page.locator('#discoverCount')).to_have_text('1 game')
 page.locator('.discoverGameLink').click()
 expect(page.locator('.gameBanner h1')).to_have_text('Axie Infinity: Origins')
 expect(page.locator('.directoryFacts')).to_contain_text('Blockchain / Web3')
 expect(page.locator('.directoryFacts')).to_contain_text('Aempy does not sell tokens')
 expect(page.locator('meta[name=robots]')).to_have_count(0)
 for path in ('/games/console','/games/crypto','/game/axie-infinity-origins'):
  page.goto(BASE+path,wait_until='domcontentloaded')
  for width in (320,390,768,1366):
   page.set_viewport_size({'width':width,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'{path} overflow at {width}'
 assert not errors,errors
 browser.close()
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 nojs=browser.new_page(java_script_enabled=False)
 nojs.route('https://**/*',lambda route:route.abort())
 for path,count in [('/games/console',57),('/games/crypto',14)]:
  nojs.goto(BASE+path,wait_until='domcontentloaded')
  expect(nojs.locator('#discoverCards .discoverTile')).to_have_count(count)
  schema=json.loads(nojs.locator('script[type="application/ld+json"]').text_content())
  assert schema['mainEntity']['numberOfItems']==count
  assert schema['url']=='https://www.aempy.com'+path
 sitemap=nojs.request.get(BASE+'/sitemap.xml').text()
 for path in ['/games/console','/games/crypto','/game/astro-bot','/game/axie-infinity-origins']:
  assert 'https://www.aempy.com'+path+'</loc>' in sitemap
 cat=nojs.request.get(BASE+'/games/directory.json').json()
 assert cat['count']==355 and len(set(g['id'] for g in cat['games']))==355
 assert len([g for g in cat['games'] if g['blockchain']])==14
 assert next(g for g in cat['games'] if g['id']=='413150')['platformSources'][0].endswith('stardew-valley-switch/')
 assert next(g for g in cat['games'] if g['id']=='halo-infinite')['priceNote']=='Free multiplayer; campaign sold separately'
 llms=nojs.request.get(BASE+'/llms.txt').text()
 assert '/games/console' in llms and '/games/crypto' in llms
 browser.close()
 print('Console and crypto tests passed: 57 console titles, four console filters, 14 blockchain titles, canonical cross-platform pages, public JSON/sitemap, no-JS and responsive layout.')
