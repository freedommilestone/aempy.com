"""Test real local Create/Discover UI plus server-rendered mocked AI fixture.
No production posts, payments, signups, or media playback."""
import os,json,time
from age_browser_helper import set_audience
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
series_id=Path('/tmp/aempy-entertainment-series-id.txt').read_text().strip()
fixture=Path('/tmp/aempy-entertainment-fixture.html').read_text()
series=Path('/tmp/aempy-entertainment-series-fixture.html').read_text()
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/boosts*',lambda r:r.fulfill(json={'active':[],'plans':{}}))
 page.route(BASE+'/comments*',lambda r:r.fulfill(json={'count':1,'price':200,'enabled':True,'top':{'name':'Example fan','amount':500,'message':'Great episode!'}}))
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.get_by_role('navigation',name='Discover content').get_by_role('link',name='What to play',exact=True)).to_have_attribute('aria-current','page')
 page.get_by_role('navigation',name='Discover content').get_by_role('link',name='What to watch').click()
 page.locator('header .search').click()
 page.locator('#mediaSearch').fill('AI originals')
 page.locator('#mediaSuggestions [role=option]').first.click()
 expect(page).to_have_url(BASE+'/entertainment/ai')
 expect(page.get_by_role('heading',name='AI Originals.')).to_be_visible()
 expect(page.locator('#aiFilters')).to_be_hidden()
 expect(page.locator('#entertainmentCategoryPicker')).not_to_have_attribute('open','')
 expect(page.get_by_role('navigation',name='Discover content').get_by_role('link',name='What to watch')).to_have_attribute('aria-current','page')
 expect(page.get_by_role('link',name='Create AI post')).to_have_count(0)
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'empty AI page overflow {width}'
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-ai-discover-mobile.png',full_page=False)
 page.goto(BASE+'/create?topic=ai&type=video',wait_until='domcontentloaded')
 expect(page.locator('#aiGate')).to_be_visible()
 expect(page.locator('#videoForm')).to_be_hidden()
 expect(page.locator('[data-create-topic-select]:visible')).to_have_count(0)
 expect(page.locator('[data-create-topic]')).to_have_count(0)
 expect(page.locator('button[data-create-type="article"]')).to_be_visible()
 expect(page.locator('#aiSignIn')).to_have_attribute('href','/account?returnTo=%2Fcreate%3Ftype%3Dvideo%26topic%3Dai')
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps({'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':time.time()+1000}))+")")
 page.route(BASE+"/age",lambda route:route.fulfill(json={"status":"adult"}))
 set_audience(page,BASE,"adult")
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#aiGate')).to_be_hidden()
 expect(page.locator('#videoAIFields')).to_be_visible()
 expect(page.locator('#originalProduction')).to_be_checked()
 expect(page.locator('#videoTopic')).to_have_value('entertainment')
 expect(page.locator('#videoGameFields')).to_be_hidden()
 expect(page.locator('form#videoForm')).to_be_visible()
 page.locator('#videoUrl').fill('https://www.youtube.com/watch?v=Anime000004')
 page.locator('#aiType').select_option('anime')
 page.locator('#aiUse').select_option('generated')
 page.locator('#videoAIFields details summary').click()
 page.locator('#aiSeries').fill('Moon Valley')
 page.locator('#aiEpisode').fill('3')
 page.locator('#aiRights').check()
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'AI Create overflow {width}'
 page.set_viewport_size({'width':390,'height':844})
 requests=[]
 def post_mock(r):
  assert r.request.method=='POST'
  assert r.request.headers['authorization']=='Bearer mock-token'
  body=r.request.post_data_json
  assert body['game']=='AI Entertainment' and body['id']=='Anime000004'
  assert body['ai']=={'type':'anime','aiUse':'generated','rightsConfirmed':True,'seriesTitle':'Moon Valley','episode':3}
  requests.append(body)
  r.fulfill(status=200,json=[{'id':'Anime000004','title':'Original AI work','mine':True,'ai':{'seriesId':series_id}}])
 page.route(BASE+'/videos',post_mock)
 page.locator('#publishVideo').click()
 expect(page.locator('#createSuccess')).to_be_visible()
 expect(page.locator('#successLink')).to_have_attribute('href','/watch/Anime000004')
 expect(page.locator('#successSeries')).to_have_attribute('href','/series/'+series_id)
 assert len(requests)==1
 page.unroute(BASE+'/videos',post_mock)
 page.route(BASE+'/entertainment/ai',lambda r:r.fulfill(status=200,content_type='text/html',body=fixture))
 page.route(BASE+'/series/'+series_id,lambda r:r.fulfill(status=200,content_type='text/html',body=series))
 page.goto(BASE+'/entertainment/ai',wait_until='domcontentloaded')
 expect(page.locator('#entertainmentCards article:visible')).to_have_count(4)
 expect(page.locator('#entertainmentSeries article:visible')).to_have_count(2)
 expect(page.locator('#entertainmentCount')).to_have_text('4 posts')
 page.route(BASE+'/entertainment/ai?*',lambda r:r.fulfill(status=200,content_type='text/html',body=fixture))
 page.goto(BASE+'/entertainment/ai?kind=anime',wait_until='domcontentloaded')
 expect(page.locator('#entertainmentCards article:visible')).to_have_count(3)
 page.goto(BASE+'/entertainment/ai?kind=film',wait_until='domcontentloaded')
 expect(page.locator('#entertainmentCards article:visible')).to_have_count(1)
 expect(page.locator('#entertainmentSeries')).to_be_hidden()
 expect(page.locator('.entertainmentTag:visible')).to_have_text('AI-assisted')
 page.goto(BASE+'/entertainment/ai',wait_until='domcontentloaded')
 expect(page.locator('#aiFilters')).to_be_hidden()
 page.locator('header .search').click()
 page.locator('#entertainmentSearch').fill('impossible match')
 expect(page.locator('#entertainmentNoResults')).to_be_visible()
 page.locator('#clearEntertainmentSearch').click()
 expect(page.locator('#entertainmentCards article:visible')).to_have_count(4)
 page.locator('#entertainmentCards .threadToggle').first.scroll_into_view_if_needed()
 expect(page.locator('#entertainmentCards .featuredAmount').first).to_have_text('$5.00')
 if page.locator('#aiSearchPanel').is_hidden():page.locator('header .search').click()
 page.get_by_role('button',name='Series',exact=True).click()
 page.goto(BASE+'/entertainment/ai',wait_until='domcontentloaded')
 expect(page.locator('#entertainmentPosts')).to_be_hidden()
 expect(page.locator('#entertainmentSeries article:visible')).to_have_count(2)
 page.locator('.seriesCard a.entertainmentTitle[href="/series/'+series_id+'"]').click()
 expect(page).to_have_url(BASE+'/series/'+series_id)
 expect(page.get_by_role('heading',name='Moon Valley',exact=True)).to_be_visible()
 links=page.locator('.entertainmentTitle').evaluate_all('es=>es.map(e=>e.getAttribute("href"))')
 assert links==['/watch/Anime000001','/watch/Anime000002']
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'series overflow {width}'
 page.set_viewport_size({'width':1366,'height':900})
 page.goto(BASE+'/entertainment/ai',wait_until='domcontentloaded')
 page.screenshot(path='/tmp/aempy-ai-discover-populated.png',full_page=False)
 assert not errors,errors
 browser.close()
 print('AI Entertainment browser passed: discover navigation, guest gate, account mock publication, series link, real SSR fixture filters/search, paid comment preview, ordered episodes and responsive layout.')
