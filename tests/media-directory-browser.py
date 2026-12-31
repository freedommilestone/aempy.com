"""Real server-rendered directory, rights-gated Create and public metadata. No external traffic/writes."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
SITE='https://www.aempy.com'
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 page.get_by_role('navigation',name='Discover content').get_by_role('link',name='What to watch',exact=True).click()
 expect(page).to_have_url(BASE+'/discover/watch')
 expect(page.locator('header h1')).to_have_text('Discover')
 expect(page.locator('#mediaFilters')).to_be_hidden()
 expect(page.locator('#entertainmentCategoryPicker')).not_to_have_attribute('open','')
 expect(page.locator('#mediaCards .discoverStar')).to_have_count(0)
 expect(page.locator('#mediaSearchPanel')).to_be_hidden()
 assert page.locator('.mediaTitleTile').first.bounding_box()['y']<550
 expect(page.locator('#mediaCount')).to_have_text('87 titles')
 expect(page.locator('.mediaTitleTile:visible')).to_have_count(24)
 expect(page.locator('#mediaCards .mediaTitleLink').first).to_contain_text('One Piece')
 expect(page.locator('#mediaCards .mediaTitleLink').nth(1)).to_contain_text('Toy Story')
 expect(page.locator('#mediaCards .mediaTitleLink').nth(2)).to_contain_text('Spirited Away')
 page.locator('header .search').click()
 page.locator('#entertainmentCategoryPicker summary').click()
 page.get_by_role('link',name='Anime',exact=True).click()
 expect(page).to_have_url(BASE+'/entertainment/anime')
 expect(page.locator('#mediaCount')).to_have_text('39 titles')
 page.locator('header .search').click()
 page.get_by_role('combobox',name='Search entertainment titles').fill('JJK')
 expect(page.locator('#mediaSuggestions')).to_be_visible()
 expect(page.get_by_role('option',name='Jujutsu Kaisen',exact=False)).to_be_visible()
 expect(page.locator('#mediaCount')).to_have_text('1 title')
 expect(page.locator('.mediaTitleTile:visible .mediaTitleLink')).to_have_attribute('href','/entertainment/title/jujutsu-kaisen')
 page.evaluate("localStorage.setItem('aempy-media-watchlist',JSON.stringify(['jujutsu-kaisen']))")
 page.locator('#mediaSearch').fill('')
 page.locator('#toggleMediaFilters').click()
 page.locator('#mediaSaved').click()
 expect(page.locator('#mediaCount')).to_have_text('1 title')
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#mediaCount')).to_have_text('1 title')
 page.locator('header .search').click()
 page.locator('#entertainmentCategoryPicker summary').click()
 page.get_by_role('link',name='Movies',exact=True).click()
 expect(page.locator('#mediaCount')).to_have_text('63 titles')
 page.locator('header .search').click()
 page.locator('#toggleMediaFilters').click()
 page.locator('#mediaGenre').select_option('Science fiction')
 assert int(page.locator('#mediaCount').text_content().split()[0])<63
 page.locator('#mediaSort').select_option('newest')
 years=page.locator('.mediaTitleTile:visible').evaluate_all('tiles=>tiles.map(t=>Number(t.dataset.year||0))')
 assert years==sorted(years,reverse=True)
 page.locator('#mediaGenre').select_option('')
 page.locator('#mediaSort').select_option('featured')
 page.locator('#mediaFilterDone').click()
 expect(page.locator('#mediaFilters')).to_be_hidden()
 page.locator('header .search').click()
 page.locator('#mediaSearch').fill('Dune')
 expect(page.locator('#mediaCount')).to_have_text('2 titles')
 page.locator('#mediaSearch').fill('Dune Part Two')
 expect(page.locator('#mediaCount')).to_have_text('1 title')
 page.locator('.mediaTitleTile:visible .mediaTitleLink').click()
 expect(page.locator('h1')).to_have_text('Dune: Part Two')
 expect(page.locator('main a[href^="https://"],main a[href^="/create"],.entertainmentBack')).to_have_count(0)
 expect(page.locator('.gameFeedTabs [aria-current=page]')).to_have_text('Most popular')
 expect(page.locator('.gameLogActivity')).to_have_attribute('href','/account?view=profile&section=interests&add=show%3Adune-part-two')
 expect(page.locator('.gameFindPlayers')).to_have_attribute('href','/communities/title/show%3Adune-part-two')
 expect(page.locator('.mediaAbout')).to_contain_text('2024')
 assert page.locator('iframe').count()==0
 schema=json.loads(page.locator('script[type="application/ld+json"]').text_content())
 assert schema['mainEntity']['@type']=='Movie'
 expect(page.locator('.postBottomNav a[href="/create"]')).to_be_visible()
 page.goto(BASE+'/create?topic=entertainment&title=dune-part-two&type=video',wait_until='domcontentloaded')
 expect(page.locator('#videoForm')).to_be_hidden()
 expect(page.locator('#aiSignIn')).to_have_attribute('href','/account?returnTo=%2Fcreate%3Ftype%3Dvideo%26topic%3Dentertainment%26title%3Ddune-part-two')
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps({'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':time.time()+1000}))+")")
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 set_audience(page,BASE,'adult')
 page.reload(wait_until='domcontentloaded')
 expect(page.get_by_role('button',name='Entertainment')).to_have_attribute('aria-pressed','true')
 expect(page.locator('#videoMedia')).to_have_value('dune-part-two')
 expect(page.locator('#videoGameInput')).to_be_hidden()
 expect(page.locator('#videoAIFields')).to_be_hidden()
 expect(page.locator('#originalProduction')).not_to_be_checked()
 expect(page.locator('#originalProduction')).to_be_visible()
 expect(page.locator('[data-create-topic]')).to_have_count(2)
 page.locator('#originalProduction').check()
 expect(page.get_by_role('button',name='Entertainment',exact=True)).to_have_attribute('aria-pressed','true')
 expect(page.locator('#videoAIFields')).to_be_visible()
 expect(page.locator('#videoMediaInput')).to_be_hidden()
 expect(page.locator('#aiUse')).to_have_attribute('required','')
 page.locator('#originalProduction').uncheck()
 expect(page.locator('#videoAIFields')).to_be_hidden()
 expect(page.locator('#videoMedia')).to_have_value('dune-part-two')
 expect(page.locator('#videoMediaRights')).to_be_visible()

 expect(page.locator('#videoMediaRights')).to_be_visible()
 page.locator('#videoUrl').fill('https://www.youtube.com/watch?v=Media000001')
 page.locator('#videoCategory').select_option('Reviews')
 page.locator('#videoMediaRights').check()
 requests=[]
 def publish(r):
  body=r.request.post_data_json;requests.append(body)
  assert r.request.headers['authorization']=='Bearer mock-token'
  assert body['mediaTitleId']=='dune-part-two' and body['rightsConfirmed'] is True and 'game' not in body
  if body['action']=='post':
   assert body['category']=='Reviews' and body['id']=='Media000001'
   r.fulfill(json=[{'id':'Media000001','title':'My review','mine':True,'mediaTitleId':'dune-part-two'}])
  else:
   assert body['action']=='article'
   r.fulfill(json=[{'id':'Review00001','title':'My written review','mine':True,'article':True,'mediaTitleId':'dune-part-two'}])
 page.route(BASE+'/videos',publish)
 page.locator('#publishVideo').click()
 expect(page.locator('#createSuccess')).to_be_visible()
 expect(page.locator('#successLink')).to_have_attribute('href','/watch/Media000001')
 page.goto(BASE+'/create?topic=entertainment&title=dune-part-two&type=article',wait_until='domcontentloaded')
 expect(page.locator('#articleMedia')).to_have_value('dune-part-two')
 page.locator('#articleTitle').fill('My written review');page.locator('#articleContent').fill('My original analysis about the film.')
 page.locator('#articleMediaRights').check();page.locator('#articleForm button[type=submit]').click()
 expect(page.locator('#successLink')).to_have_attribute('href','/articles/Review00001')
 assert len(requests)==2
 page.unroute(BASE+'/videos',publish)
 for path in ['/discover/watch','/entertainment/anime','/entertainment/movies','/entertainment/title/one-piece','/entertainment/ai','/create?topic=entertainment&title=dune-part-two']:
  page.goto(BASE+path,wait_until='domcontentloaded')
  for width in (320,390,768,1366):
   page.set_viewport_size({'width':width,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,width)
  if path=='/discover/watch' or path=='/entertainment/title/one-piece':
   page.set_viewport_size({'width':390,'height':844})
   page.screenshot(path='/tmp/aempy-ent-'+('directory' if path=='/discover/watch' else 'title')+'.png')
 assert not errors,errors
 nojs=b.new_page(java_script_enabled=False);nojs.route('https://**/*',lambda r:r.abort())
 for path,count in [('/discover/watch',87),('/entertainment/anime',39),('/entertainment/movies',63)]:
  nojs.goto(BASE+path,wait_until='domcontentloaded')
  expect(nojs.locator('[data-media-card]')).to_have_count(count)
  assert json.loads(nojs.locator('script[type="application/ld+json"]').text_content())['mainEntity']['numberOfItems']==count
  expect(nojs.locator('link[rel=canonical]')).to_have_attribute('href',SITE+path)
 cat=nojs.request.get(BASE+'/entertainment/directory.json').json()
 assert cat['count']==87 and len(set(t['id'] for t in cat['titles']))==87
 assert all(t['sourceUrl'].startswith('https://') and t['description'] for t in cat['titles'])
 sitemap=nojs.request.get(BASE+'/sitemap.xml').text()
 for path in ['/discover/watch','/entertainment/anime','/entertainment/movies','/entertainment/ai','/entertainment/title/one-piece','/entertainment/title/dune-part-two']:
  assert SITE+path+'</loc>' in sitemap
 assert '/entertainment/directory.json' in nojs.request.get(BASE+'/llms.txt').text()
 assert nojs.request.get(BASE+'/entertainment/title/unlisted').status==404
 redirect=nojs.request.get(BASE+'/entertainment?q=Dune',max_redirects=0)
 assert redirect.status==308 and redirect.headers['location']=='/discover/watch?q=Dune'
 assert nojs.request.get(BASE+'/entertainment?kind=anime',max_redirects=0).status==308
 b.close()
 print('Entertainment directory browser passed: 87 titles, 39 anime and 63 movies, title search/genre/watchlist, title hub and source, rights-gated review/video posts, no-JS SEO, redirects, responsive layout.')
