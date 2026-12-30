"""Browser test for footer, support form, safety notice and status. No real reports."""
import os
from age_browser_helper import set_audience
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
REFERENCE='d1234567-1234-1234-1234-123456789012'
requests=[]
def handler(value):return lambda route:route.fulfill(json=value)
def support(route):
 if route.request.method=='POST':
  requests.append(route.request.post_data_json)
  route.fulfill(status=201,json={'id':REFERENCE,'status':'new'})
 else:
  route.fulfill(json={'id':REFERENCE,'status':'reviewing','created':1798412522000,'updated':1798412522000})
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for endpoint,value in {'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'owner':False,'studio':False,'enabled':False,'price':0,'entries':[{'name':'Commenter','username':'example','message':'A public comment','ref':'mock-reference','created':1798412522000,'amount':500}]}}.items():
  page.route(BASE+'/'+endpoint+'*',handler(value))
 page.route(BASE+'/support/requests*',support)
 page.route('https://www.youtube.com/**',lambda route:route.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
 page.goto(BASE+'/',wait_until='domcontentloaded')
 footer=page.locator('footer.siteFooter')
 for label,path in [('Help & safety','/help'),('Community guidelines','/community-guidelines'),('Privacy','/privacy'),('Terms','/terms')]:
  expect(footer.get_by_role('link',name=label,exact=True)).to_have_attribute('href',path)
 footer.get_by_role('link',name='Why Aempy',exact=True).click()
 page.get_by_role('link',name='About Aempy',exact=True).click()
 expect(page.get_by_role('heading',name='Small creators deserve a real chance.')).to_be_visible()
 page.goto(BASE+'/community-guidelines',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Keep Aempy welcoming.')).to_be_visible()
 page.goto(BASE+'/privacy',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Your information on Aempy.')).to_be_visible()
 page.goto(BASE+'/terms',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Using Aempy.')).to_be_visible()
 set_audience(page,BASE,'adult')
 page.add_init_script("try{if(location.hostname==='127.0.0.1'||location.hostname==='localhost')localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({user:{id:'test'},access_token:'mock-token',expires_at:Date.now()/1000+3600}))}catch{}")
 page.route(BASE+'/age',handler({'status':'adult'}))
 page.goto(BASE+'/watch/FYH9n37B7Yw',wait_until='domcontentloaded')
 page.locator('#postComments .threadToggle').click()
 expect(page.locator('#postComments .threadBody')).to_contain_text('A public comment')
 page.get_by_role('link',name='Report or request removal',exact=True).last.click()
 expect(page.get_by_role('heading',name="We're here to help.")).to_be_visible()
 expect(page.get_by_label('Topic')).to_have_value('content')
 expect(page.locator('input[name=location]')).to_have_value('https://www.aempy.com/watch/FYH9n37B7Yw')
 expect(page.get_by_label('Details')).to_contain_text('') # textarea value checked next
 expect(page.get_by_label('Details')).to_have_value('Comment reference: mock-reference\n')
 page.get_by_role('link',name='Request removal →').click()
 expect(page.get_by_label('Topic')).to_have_value('intimate')
 expect(page.locator('#safetyAttestation')).to_be_visible()
 page.get_by_label('Contact email').fill('example@example.test')
 page.locator('input[name=name]').fill('Example person')
 page.get_by_label('Details').fill('This is a mocked request to locate the content.')
 page.locator('[name=attested]').check()
 page.get_by_role('button',name='Submit request →').click()
 expect(page.locator('#supportResult')).to_contain_text(REFERENCE)
 assert requests[-1]['topic']=='intimate' and requests[-1]['attested'] is True
 page.get_by_role('button',name='Check status').click()
 expect(page.locator('#statusResult')).to_contain_text('Under review')
 for width in (320,390,768,1024):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'help layout overflow at {width}'
 page.set_viewport_size({'width':390,'height':844})
 page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path='/tmp/aempy-help-mobile.png',full_page=False)
 page.goto(BASE+'/studio/support',wait_until='domcontentloaded')
 expect(page).to_have_url(BASE+'/login')
 assert not errors,errors
 browser.close()
print('Trust pages passed: public footer routes, comment reporting, safety attestation, mock support intake/status, admin gate and responsive layout.')
