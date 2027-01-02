"""Simplified contextual party creation, age-appropriate controls, capacity and empty sections."""
import json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='game:test-game'
TITLE={'key':KEY,'name':'Test Game','kind':'game','label':'RPG'}
URL=BASE+'/communities/create?title=game%3Atest-game'
USER={'id':'22000000-0000-0000-0000-000000000001','email':'fixture@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
session={'user':USER,'access_token':'fixture-token','refresh_token':'fixture-refresh','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer'}
for access in ('adult','teen'):
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
  page=b.new_page(viewport={'width':390,'height':844})
  errors=[];writes=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('https://**/*',lambda r:r.abort())
  page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
  page.route(BASE+'/age',lambda r:r.fulfill(json={'status':access}))
  page.route(URL,lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-party-create-context.html').read_text()))
  page.route(BASE+'/communities/friday-generated',lambda r:r.fulfill(content_type='text/html',body='<h1>Friday friends</h1>'))
  def api(r):
   x=r.request.post_data_json
   if x['action']=='mine':return r.fulfill(json={'titleCommunities':[TITLE,{'key':'show:test-show','name':'Test Show','kind':'show','label':'Anime'}],'communities':[],'invitations':[],'partyAccess':access})
   assert x['action']=='createParty' and x['titleKey']==KEY and 'slug' not in x
   assert x['mode']=='free' and x['visibility']=='public' and x['accept']
   assert not x['description'] and not x['rules']
   assert x['maxMembers']==(None if access=='adult' else 8)
   writes.append(x)
   return r.fulfill(json={'community':{'slug':'friday-generated'}})
  page.route(BASE+'/communities/api',api)
  page.goto(URL,wait_until='domcontentloaded')
  expect(page.locator('.partyCreateContext')).to_contain_text('Test Game')
  expect(page.locator('#partyTitleField')).to_be_hidden()
  expect(page.locator('#partyTitle')).to_have_value(KEY)
  expect(page.locator('#communityAuthNote')).to_be_hidden()
  expect(page.locator('input[name=slug]')).to_have_count(0)
  expect(page.locator('input[name=maxMembers]')).to_have_attribute('placeholder','Unlimited')
  expect(page.locator('.partyOptions')).not_to_have_attribute('open','')
  if access=='teen':
   page.locator('.partyOptions summary').click()
   expect(page.locator('#partyPayment')).to_be_hidden()
   expect(page.locator('#partyVisibility')).to_be_hidden()
   page.locator('.partyOptions summary').click()
   page.locator('input[name=maxMembers]').fill('8')
  page.get_by_label('Party name').fill('Friday friends')
  page.locator('input[name=accept]').check()
  for width in (320,390,768):
   page.set_viewport_size({'width':width,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.get_by_role('button',name='Create party',exact=True).click()
  expect(page).to_have_url(BASE+'/communities/friday-generated')
  assert len(writes)==1 and not errors,errors
  b.close()
print('Contextual party creation passed: no redundant selectors, name-only flow, optional capacity, teen-safe settings, responsive layout.')
