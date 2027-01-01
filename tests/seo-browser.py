"""Check live local HTTP responses and server-rendered pages with JS disabled; no external requests."""
import os,json
from urllib.parse import urljoin,urlsplit,parse_qs
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
SITE='https://www.aempy.com'
POST='FYH9n37B7Yw'
def mock(value):return lambda route:route.fulfill(json=value)
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 context=browser.new_context(java_script_enabled=False,viewport={'width':390,'height':844})
 page=context.new_page()
 page.route('https://**/*',lambda route:route.abort())
 for route,title in [('/', 'Aempy | Gaming videos'),('/watch/'+POST,'Official announce trailer'),('/channel/@Xbox','Xbox source videos and posts'),('/game/1245620','Elden Ring | Game directory'),('/articles/ai-tools-for-indie-game-developers','5 AI tools'),('/discover','Game directory'),('/advertise','Advertise on Aempy'),('/how-it-works','How Aempy works'),('/about','About Aempy'),('/privacy','Privacy notice'),('/terms','Terms of use')]:
  response=page.goto(BASE+route,wait_until='domcontentloaded')
  assert response.status==200,route
  assert title in page.title(),(route,page.title())
  expect(page.locator('link[rel=canonical]')).to_have_attribute('href',SITE+route)
  expect(page.locator('meta[name=description]')).to_have_count(1)
  expect(page.locator('meta[property="og:title"]')).to_have_count(1)
  if route=='/':
   expect(page.locator('a[href="/watch/'+POST+'"]').first).to_be_visible()
  elif route.startswith('/watch/'):
   expect(page.locator('.watchBody h1')).to_have_text('Official announce trailer')
   expect(page.locator('.watchBody iframe')).to_be_visible()
   data=json.loads(page.locator('script[type="application/ld+json"]').text_content())
   assert data['mainEntity']['@type']=='VideoObject'
  elif route=='/channel/@Xbox':
   expect(page.locator('a[href="/watch/FYH9n37B7Yw"]').first).to_be_visible()
  elif route=='/game/1245620':
   data=json.loads(page.locator('script[type="application/ld+json"]').text_content())
   assert data['mainEntity']['@type']=='VideoGame'
   expect(page.locator('.directoryFacts')).to_contain_text('Windows, PlayStation')
   expect(page.locator('.gameBanner h1')).to_have_text('Elden Ring')
   expect(page.locator('a[href="/watch/E3Huy2cdih0"]')).to_have_count(0)
  elif route=='/discover':
   expect(page.locator('#rows a[href="/game/1245620"]')).to_be_attached()
   expect(page.locator('#discoverCards .discoverGameLink[href="/game/world-of-warcraft"]')).to_be_visible()
   expect(page.locator('#discoverCards .discoverTile')).to_have_count(355)
   data=json.loads(page.locator('script[type="application/ld+json"]').text_content())
   assert data['mainEntity']['numberOfItems']==355
   expect(page.locator('.discoverSubmitCard')).to_have_attribute('href','/games/submit')
 # HTTP response, not just DOM rendering.
 response=context.request.get(BASE+'/sitemap.xml')
 assert response.ok and '<video:video>' in response.text()
 assert SITE+'/watch/'+POST in response.text()
 assert '/account</loc>' not in response.text()
 assert SITE+'/game/730</loc>' in response.text()
 assert SITE+'/game/world-of-warcraft</loc>' in response.text()
 assert SITE+'/game/world-of-warcraft-classic</loc>' not in response.text()
 assert '/games/submit</loc>' not in response.text()
 assert SITE+'/discover</loc>' in response.text()
 assert SITE+'/games</loc>' not in response.text()
 for category in ('mobile','console','crypto','gameboy','tcg','board-games'):
  assert SITE+'/games/'+category+'</loc>' in response.text()
 query='?q=Elden%20Ring&category=all&view=charts'
 legacy=context.request.get(BASE+'/games'+query,max_redirects=0)
 assert legacy.status==308,(legacy.status,legacy.headers)
 target=urlsplit(urljoin(BASE,legacy.headers['location']))
 assert target.path=='/discover' and parse_qs(target.query)==parse_qs(query[1:]),legacy.headers
 final=urlsplit(context.request.get(BASE+'/games'+query).url)
 assert final.path=='/discover' and parse_qs(final.query)==parse_qs(query[1:]),final
 assert context.request.get(BASE+'/games/directory.json').json()['count']==355
 assert '/games/directory.json' in context.request.get(BASE+'/llms.txt').text()
 assert 'application/xml' in response.headers['content-type']
 assert 'Sitemap: '+SITE+'/sitemap.xml' in context.request.get(BASE+'/robots.txt').text()
 assert context.request.get(BASE+'/og.png').headers['content-type'].startswith('image/png')
 assert 'noindex' in context.request.get(BASE+'/account').headers['x-robots-tag']
 assert 'noindex' in context.request.get(BASE+'/gallery/videos.html').headers['x-robots-tag']
 browser.close()
 browser=p.chromium.launch(**kwargs)
 # Verify client hydration preserves the original player element and comment UI.
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.add_init_script("""new MutationObserver(()=>{const frame=document.querySelector('.seoWatch iframe');if(frame&&!window.__serverFrame)window.__serverFrame=frame}).observe(document,{childList:true,subtree:true})""")
 page.route('https://**/*',lambda route:route.abort())
 for endpoint,result in {'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None}}.items():
  page.route(BASE+'/'+endpoint+'*',mock(result))
 page.goto(BASE+'/watch/'+POST,wait_until='domcontentloaded')
 expect(page.locator('#postComments .threadToggle')).to_be_visible(timeout=20000)
 assert page.evaluate('window.__serverFrame===document.querySelector(".watchBody iframe")'),'server player was replaced'
 assert page.locator('.watchBody iframe').count()==1
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 browser.close()
print('SEO browser test passed: JS-free titles, canonical, actual links and player; sitemap, robots, social image, noindex, preserved hydrated player.')
