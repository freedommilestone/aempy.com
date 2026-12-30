"""Test the public game submission flow using a fake session and mocked endpoint."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda route:route.abort())
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('.discoverSubmitCard')).to_be_visible()
 page.locator('.discoverSubmitCard').click()
 expect(page).to_have_url(BASE+'/games/submit')
 expect(page.locator('#submitGate')).to_be_visible()
 expect(page.locator('#gameSubmitForm')).not_to_be_visible()
 expect(page.locator('#submitGate a').first).to_have_attribute('href','/account?returnTo=%2Fgames%2Fsubmit')
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps({'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':time.time()+1000}))+")")
 submissions=[]
 def handler(route):
  assert route.request.headers.get('authorization')=='Bearer mock-token'
  if route.request.method=='GET':return route.fulfill(json={'submissions':submissions})
  data=route.request.post_data_json
  assert data['platforms']==['Windows','Nintendo Switch 2']
  assert data['blockchain'] is True
  assert data['genre']=='Adventure'
  submissions.append({'id':'12345678-1234-1234-1234-123456789012','name':data['name'],'status':'pending','url':None})
  route.fulfill(status=201,json={'id':submissions[0]['id'],'status':'pending'})
 page.route(BASE+'/game-submissions',handler)
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#gameSubmitForm')).to_be_visible()
 page.locator('#gameName').fill('Example Game')
 page.locator('#developer').fill('Example Studio')
 page.locator('#official').fill('https://example.com/game')
 page.locator('#genre').select_option('Adventure')
 page.get_by_label('Windows',exact=True).check()
 page.get_by_label('Nintendo Switch 2',exact=True).check()
 page.get_by_label('This game uses blockchain or NFT features').check()
 page.locator('#description').fill('Explore a colorful fictional world, gather resources and solve puzzles with friends in this original cooperative adventure game.')
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'overflow at {width}'
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-submit-game-mobile.png',full_page=True)
 page.get_by_role('button',name='Submit game').click()
 expect(page.locator('#submitSuccess')).to_contain_text('Submitted for review')
 expect(page.locator('#submitSuccess')).to_contain_text('not public yet')
 expect(page.locator('#mySubmissionRows')).to_contain_text('pending')
 assert len(submissions)==1
 assert not errors,errors
 browser.close()
 print('Game submission browser tests passed: guest gate, form, mobile layout, authenticated mock submit and own pending status.')
