"""Exercise the actual mobile and desktop UI; no real credentials or content."""
import json,os,time,urllib.request
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3069')
ID='LinkVideo01';TOKEN='aempy_post_'+'T'*43
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(BASE+'/agent-access',wait_until='domcontentloaded');expect(page.get_by_role('heading',name='Agent access',exact=True)).to_be_visible();expect(page.locator('#agentGate')).to_be_visible();expect(page.locator('#agentControls')).to_be_hidden()
 page.goto(BASE+'/agents',wait_until='domcontentloaded');expect(page.get_by_role('heading',name='Your agent can post for you.')).to_be_visible();expect(page.get_by_role('link',name='Connect an agent →')).to_have_attribute('href','/agent-access')
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 spec=json.load(urllib.request.urlopen(BASE+'/api/v1/openapi.json'));assert spec['paths']['/api/v1/posts']['post']['operationId']=='prepareOrPublishPost'
 assert '/agents' in urllib.request.urlopen(BASE+'/llms.txt').read().decode()
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps({'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':time.time()+1000}))+ ")")
 state={'active':False};calls=[]
 def manage(route):
  assert route.request.headers.get('authorization')=='Bearer mock-token';method=route.request.method;calls.append(method)
  if method=='POST':
   assert route.request.post_data_json=={'confirm':True};state.update(active=True,expiresAt='2027-01-29T00:00:00Z');return route.fulfill(status=201,json={**state,'key':TOKEN})
  if method=='DELETE':state.update(active=False);return route.fulfill(json={'active':False})
  return route.fulfill(json=state)
 page.route(BASE+'/api/v1/agent-access',manage);page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}));set_audience(page,BASE,'adult')
 page.goto(BASE+'/agent-access',wait_until='domcontentloaded');expect(page.locator('#agentState')).to_have_text('No active posting key');expect(page.locator('#agentGenerate')).to_be_disabled();page.locator('#agentConsent').check();expect(page.locator('#agentGenerate')).to_be_enabled();page.locator('#agentGenerate').click();expect(page.locator('#agentSecret')).to_be_visible();expect(page.locator('#agentKey')).to_have_attribute('type','password');expect(page.locator('#agentKey')).to_have_value(TOKEN)
 page.locator('#agentReveal').click();expect(page.locator('#agentKey')).to_have_attribute('type','text');page.locator('#agentHide').click();expect(page.locator('#agentSecret')).to_be_hidden();expect(page.locator('#agentKey')).to_have_value('');expect(page.locator('#agentGenerate')).to_have_text('Replace posting key')
 page.reload(wait_until='domcontentloaded');expect(page.locator('#agentState')).to_contain_text('Connected');expect(page.locator('#agentSecret')).to_be_hidden();expect(page.locator('#agentKey')).to_have_value('');page.locator('#agentRevoke').click();expect(page.locator('#agentState')).to_have_text('No active posting key');assert calls==['GET','POST','GET','DELETE'],calls
 page.evaluate('window.scrollTo(0,0)');page.screenshot(path='/tmp/aempy-agent-access-mobile.png',full_page=True)
 page.set_viewport_size({'width':1280,'height':900});page.goto(BASE+'/agents',wait_until='domcontentloaded');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');assert page.evaluate("[...document.querySelectorAll('.agentCard')].every((el,i,a)=>i===0||el.getBoundingClientRect().top>=a[i-1].getBoundingClientRect().bottom)");assert page.evaluate("document.querySelector('.agentMain').getBoundingClientRect().bottom>=document.querySelector('.agentCard:last-child').getBoundingClientRect().bottom");page.screenshot(path='/tmp/aempy-agent-guide-desktop.png',full_page=True)
 page.route(BASE+'/create/suggestions',lambda r:r.fulfill(json={'mode':'basic','source':{'title':'Elden Ring walkthrough','channel':'Creator'},'suggestions':{'title':'Elden Ring walkthrough','description':'Elden Ring walkthrough','tags':['Elden Ring']}}));page.route('https://i.ytimg.com/**',lambda r:r.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"/>'))
 requests=[]
 def publish(route):
  body=route.request.post_data_json;requests.append(body);return route.fulfill(json=[{'id':body['id'],'title':'Elden Ring walkthrough','mine':True,'short':body['short']}])
 page.route(BASE+'/videos',publish)
 page.goto(BASE+'/create?url=https%3A%2F%2Fwww.youtube.com%2Fshorts%2F'+ID,wait_until='domcontentloaded');expect(page.locator('#videoUrl')).to_have_value('https://www.youtube.com/shorts/'+ID);expect(page.locator('[data-create-type=short]')).to_have_attribute('aria-pressed','true');expect(page.locator('#videoGame')).to_have_value('Elden Ring');expect(page.get_by_role('link',name='Post with an agent',exact=False)).to_have_attribute('href','/agent-access');page.locator('#publishVideo').click();expect(page.locator('#successLink')).to_have_attribute('href','/watch/'+ID);assert requests[0]['game']=='Elden Ring'
 assert not errors,errors
 browser.close();print('Agent access mobile/desktop UI: sign-in gate, consent, create, reveal, clear, rotate, revoke, docs/OpenAPI, URL-prefill and one-link publishing passed.')
