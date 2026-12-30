"""Verify handheld and TCG scopes, canonical pages, filters, public facts and SEO."""
import os,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 for endpoint,val in {'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None}}.items():
  page.route(BASE+'/'+endpoint+'*',(lambda v:lambda route:route.fulfill(json=v))(val))
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('344 games')
 if not page.locator('#discoverSearchPanel').is_visible():page.locator('header .search').click()
 page.locator('#discoverPlatformPicker summary').click()
 page.get_by_role('link',name='Game Boy games',exact=True).click()
 expect(page).to_have_url(BASE+'/games/gameboy')
 expect(page.locator('#discoverCount')).to_have_text('51 games')
 page.locator('header .search').click()
 page.locator('#toggleDiscoverFilters').click()
 expect(page.locator('#gameBoyPlatformFilters')).to_be_visible()
 for button,name,id in [('Game Boy','Pokemon Red','pokemon-red'),('Color','Oracle of Ages','zelda-oracle-of-ages'),('Advance','Pokemon Emerald','pokemon-emerald')]:
  page.locator('#gameBoyPlatformFilters').get_by_role('button',name=button,exact=True).click()
  page.locator('#discoverQuery').fill(name)
  expect(page.locator('#discoverCount')).to_have_text('1 game')
  expect(page.locator('.discoverGameLink')).to_have_attribute('href','/game/'+id)
 page.locator('.discoverGameLink').click()
 expect(page.locator('h1')).to_have_text('Pokémon Emerald Version')
 expect(page.locator('.directoryFacts')).to_contain_text('Game Boy Advance')
 expect(page.get_by_role('link',name='Official reference ↗')).to_have_attribute('href','https://www.nintendo.com/en-gb/Games/Game-Boy-Advance/Pokemon-Emerald-Version-267112.html')
 schema=json.loads(page.locator('script[type="application/ld+json"]').text_content())
 assert schema['mainEntity']['@type']=='VideoGame' and 'sameAs' not in schema['mainEntity']
 expect(page.locator('.directoryCreate').first).to_have_attribute('href','/create?type=video&game=Pok%C3%A9mon%20Emerald%20Version')
 page.goto(BASE+'/games/tcg',wait_until='domcontentloaded')
 expect(page.locator('#discoverCount')).to_have_text('24 games')
 page.locator('header .search').click()
 page.locator('#toggleDiscoverFilters').click()
 page.get_by_role('button',name='Physical cards',exact=True).click()
 expect(page.locator('#discoverCount')).to_have_text('15 games')
 expect(page).to_have_url(BASE+'/games/tcg?platform=tabletop')
 page.locator('#discoverQuery').fill('OPTCG')
 expect(page.locator('#discoverCount')).to_have_text('1 game')
 expect(page.locator('.discoverGameLink')).to_have_attribute('href','/game/one-piece-card-game')
 page.locator('.discoverGameLink').click()
 expect(page.locator('h1')).to_have_text('One Piece Card Game')
 expect(page.locator('.directoryFacts')).to_contain_text('Tabletop')
 expect(page.locator('.directoryFacts')).to_contain_text('Bandai')
 expect(page.locator('#videos')).to_contain_text('card opening')
 schema=json.loads(page.locator('script[type="application/ld+json"]').text_content())
 assert schema['mainEntity']['@type']=='Game' and 'gamePlatform' not in schema['mainEntity']
 page.goto(BASE+'/games/tcg',wait_until='domcontentloaded')
 page.locator('header .search').click()
 page.locator('#toggleDiscoverFilters').click()
 page.get_by_role('button',name='Digital games',exact=True).click()
 expect(page.locator('#discoverCount')).to_have_text('9 games')
 page.locator('#discoverQuery').fill('Pokemon TCG Live')
 expect(page.locator('.discoverGameLink')).to_have_attribute('href','/game/pokemon-tcg-live')
 page.locator('#discoverQuery').fill('')
 for path in ('/games/gameboy','/games/tcg','/game/one-piece-card-game','/game/pokemon-emerald'):
  page.goto(BASE+path,wait_until='domcontentloaded')
  for width in (320,390,768,1366):
   page.set_viewport_size({'width':width,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,width)
  if path.startswith('/games/'):
   page.set_viewport_size({'width':390,'height':844})
   page.screenshot(path='/tmp/aempy-'+path.split('/')[-1]+'.png')
 assert not errors,errors
 nojs=b.new_page(java_script_enabled=False)
 nojs.route('https://**/*',lambda r:r.abort())
 for slug,count in [('gameboy',51),('tcg',24)]:
  nojs.goto(BASE+'/games/'+slug,wait_until='domcontentloaded')
  expect(nojs.locator('#discoverCards .discoverTile')).to_have_count(count)
  schema=json.loads(nojs.locator('script[type="application/ld+json"]').text_content())
  assert schema['mainEntity']['numberOfItems']==count and schema['url']=='https://www.aempy.com/games/'+slug
 catalog=nojs.request.get(BASE+'/games/directory.json').json()
 games=catalog['games'];assert catalog['count']==344 and len({g['id'] for g in games})==344
 assert sum(g['gameBoy'] for g in games)==51 and sum(g['tradingCardGame'] for g in games)==24 and sum(g['tabletop'] for g in games)==15
 assert all(g['sources'] and g['description'] for g in games if g['gameBoy'] or g['tabletop'])
 sitemap=nojs.request.get(BASE+'/sitemap.xml').text()
 for path in ['/games/gameboy','/games/tcg','/game/pokemon-emerald','/game/one-piece-card-game']:
  assert 'https://www.aempy.com'+path+'</loc>' in sitemap
 llms=nojs.request.get(BASE+'/llms.txt').text();assert '/games/gameboy' in llms and '/games/tcg' in llms
 nojs.goto(BASE+'/games/submit',wait_until='domcontentloaded')
 expect(nojs.locator('input[value="Game Boy Advance"]')).to_have_count(1)
 expect(nojs.locator('input[value="Tabletop"]')).to_have_count(1)
 expect(nojs.locator('#genre option').filter(has_text='Trading Card Game')).to_have_count(1)
 b.close()
 print('Retro and TCG tests passed: 51 handheld, 24 card games (15 physical), distinct hubs, real sources, categories, filters, responsive UI, submissions and SEO.')
