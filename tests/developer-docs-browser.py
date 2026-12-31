"""Developer hub: real local pages, mobile/desktop layout and private support form.
No real user, post or support request is created."""
import os,json,urllib.request
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3077')
REFERENCE='d1234567-1234-1234-1234-123456789012'
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 assert page.goto(BASE+'/developers',wait_until='domcontentloaded').status==200
 expect(page.get_by_role('heading',name='Developer documentation',exact=True)).to_be_visible()
 expect(page.locator('head link[rel=canonical]')).to_have_attribute('href','https://www.aempy.com/developers')
 for width in (320,390,768,1280):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
  assert page.evaluate("[...document.querySelectorAll('.developerSection')].every((el,i,a)=>i===0||el.getBoundingClientRect().top>=a[i-1].getBoundingClientRect().bottom)"),width
  assert page.evaluate("document.querySelector('.developerMain').getBoundingClientRect().bottom>=document.querySelector('.developerSection:last-child').getBoundingClientRect().bottom")
  page.screenshot(path=f'/tmp/aempy-developers-{width}.png',full_page=True)
 expect(page.locator('footer a[href="/developers"]')).to_be_visible()
 for link in ('/api/v1/openapi.json','/games/directory.json','/entertainment/directory.json','/llms.txt'):
  assert page.locator(f'main a[href="{link}"]').count()>=1,link
  assert page.request.get(BASE+link).status==200,link
 assert '/developers' in page.request.get(BASE+'/llms.txt').text()
 assert '/developers' in page.request.get(BASE+'/sitemap.xml').text()
 page.get_by_role('link',name='Contact developer support →').click()
 expect(page.get_by_label('Topic')).to_have_value('developer')
 expect(page.get_by_label('Contact email')).to_be_visible()
 calls=[]
 def request(route):
  calls.append(route.request.post_data_json)
  return route.fulfill(status=201,json={'id':REFERENCE,'status':'new'})
 page.route(BASE+'/support/requests',request)
 page.get_by_label('Contact email').fill('fixture@example.test')
 page.get_by_label('Details').fill('POST /api/v1/posts returned 503; redacted response.')
 page.get_by_role('button',name='Submit request →').click()
 expect(page.locator('#supportResult')).to_contain_text(REFERENCE)
 assert calls[0]['topic']=='developer'
 assert not errors,errors
 browser.close()
 print('Developer documentation: canonical, sitemap and agent discovery links, 320–1280px layout, API resources and developer support category passed.')
