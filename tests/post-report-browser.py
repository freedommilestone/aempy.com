"""Exercise report entry points and mobile form; no real reports or account writes."""
import os,json,time
from age_browser_helper import set_audience
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
PICK='E3Huy2cdih0'
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda route:route.abort())
 session={'user':{'id':'mock-report-user'},'access_token':'mock-token','expires_at':int(time.time())+3600}
 page.add_init_script("try{if(location.hostname==='127.0.0.1'||location.hostname==='localhost')localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")}catch{}")
 set_audience(page,BASE,'adult')
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 for endpoint,val in {'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None}}.items():page.route(BASE+'/'+endpoint+'*',(lambda v:lambda route:route.fulfill(json=v))(val))
 page.goto(BASE+'/',wait_until='domcontentloaded')
 page.locator('.postMore summary').first.click()
 expect(page.locator('.postMore[open] .reportPostLink')).to_be_visible()
 expect(page.locator('.postMore[open] .reportPostLink')).to_have_text('Report')
 expect(page.locator('.postMore[open] .reportPostLink svg')).to_be_visible()
 href=page.locator('.postMore[open] .reportPostLink').get_attribute('href')
 assert href.startswith('/report/')
 page.goto(BASE+'/watch/'+PICK,wait_until='domcontentloaded')
 expect(page.locator('.watchActionRow')).to_be_visible()
 page.locator('.postMore summary').click()
 expect(page.locator('.postMore[open] .reportPostLink')).to_have_text('Report')
 expect(page.locator('.postMore[open] .reportPostLink')).to_have_attribute('href','/report/'+PICK)
 page.locator('.postMore[open] .reportPostLink').click()
 expect(page).to_have_url(BASE+'/report/'+PICK)
 expect(page.get_by_role('heading',name='Report post.')).to_be_visible()
 expect(page.get_by_text('No account is required',exact=False)).to_be_visible()
 expect(page.get_by_role('radio')).to_have_count(11)
 expect(page.get_by_role('link',name='Copyright concern')).to_have_attribute('href','/help?topic=copyright&location=https%3A%2F%2Fwww.aempy.com%2Fwatch%2F'+PICK+'#contact')
 expect(page.locator('meta[name=robots]')).to_have_attribute('content','noindex,nofollow')
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-report-post.png',full_page=True)
 requests=[]
 def submit(route):
  if route.request.method=='GET':return route.continue_()
  data=parse_qs(route.request.post_data)
  assert data['reason']==['copyright']
  assert data['details']==['Original work and relevant timestamp.']
  requests.append(data)
  route.fulfill(status=201,content_type='text/html',body='<h1>Report received</h1><p>Private reference: mock</p>')
 page.route(BASE+'/report/'+PICK,submit)
 page.get_by_role('button',name='Submit report').click()
 assert not requests,'native form must require a reason'
 page.get_by_role('radio',name='Copyright infringement / intellectual property').check()
 page.get_by_label('Additional details').fill('Original work and relevant timestamp.')
 page.get_by_role('button',name='Submit report').click()
 expect(page.get_by_role('heading',name='Report received')).to_be_visible()
 assert len(requests)==1
 page.unroute(BASE+'/report/'+PICK,submit)
 page.goto(BASE+'/channel/@Xbox',wait_until='domcontentloaded')
 page.locator('.postMore summary').first.click()
 expect(page.locator('.postMore[open] .reportPostLink')).to_be_visible()
 expect(page.locator('.postMore[open] .reportPostLink')).to_have_text('Report')
 expect(page.locator('.postMore[open] .reportPostLink svg')).to_be_visible()
 page.goto(BASE+'/articles/ai-tools-for-indie-game-developers',wait_until='domcontentloaded')
 expect(page.get_by_role('link',name='Report post',exact=True)).to_have_attribute('href','/report/ai-tools-for-indie-game-developers')
 page.goto(BASE+'/report/ai-tools-for-indie-game-developers',wait_until='domcontentloaded')
 expect(page.get_by_text('5 AI tools every indie game developer should know',exact=True)).to_be_visible()
 response=page.request.get(BASE+'/studio/post-reports',max_redirects=0)
 assert response.status==303 and response.headers['location']=='/login'
 assert page.request.get(BASE+'/report/not-foundx').status==404
 assert not errors,errors
 browser.close()
 print('Post report browser tests passed: feed, video, channel and editorial entry points, 11 reasons, native form, copyright path, mock receipt, mobile layout, admin gate and noindex.')
