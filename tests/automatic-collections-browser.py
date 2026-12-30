"""Mock private collection data and test real manager markup/JS. No production writes."""
import os,json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
BASE='https://aempy.test';root=Path(__file__).parent.parent
p={'id':'Saved000001','key':'Saved000001-1','title':'Original guide','channel':'Creator A','href':'/watch/Saved000001'}
q={'id':'Saved000002','key':'Saved000002-1','title':'Original clip','channel':'Creator B','href':'/watch/Saved000002'}
saved='a'*32;repost='b'*32;custom='c'*32;other='d'*32
def shelf(id,name,kind,items):return {'id':id,'name':name,'description':'Original selected content.','kind':kind,'status':'private','items':items,'limit':500 if kind!='custom' else 50,'canPublish':bool(items)}
state=[shelf(saved,'Save history','saved',[p]),shelf(repost,'Reposted posts','reposts',[q]),shelf(custom,'Favorite guides','custom',[]),shelf(other,'More favorites','custom',[])]
calls=[]
def api(body):
 action=body['action'];calls.append(body)
 if action=='mine':return {'collections':state,'saves':[p],'reposts':[q],'candidate':None}
 if action=='create':
  c=shelf('e'*32,body['name'],'custom',[]);state.append(c);return {'collection':c}
 c=next(x for x in state if x['id']==body['id'])
 if action in ['move','copy']:
  target=next(x for x in state if x['id']==body['targetId']);entry=next(x for x in c['items'] if x['key']==body['key'])
  if not any(x['key']==entry['key'] for x in target['items']):target['items'].append(entry)
  if action=='move':c['items']=[x for x in c['items'] if x['key']!=entry['key']]
  for x in [c,target]:x['canPublish']=bool(x['items'])
  return {'collections':state,'targetId':target['id']}
 if action=='publish':assert body['accept'];c['status']='pending'
 if action=='private':c['status']='private'
 return {'collection':c}
def route(r):
 path=urlparse(r.request.url).path
 if path=='/collections/manage':return r.fulfill(content_type='text/html',body=Path('/tmp/aempy-saved-manage.html').read_text())
 if path=='/collections/saved-api':assert r.request.headers['authorization']=='Bearer mock-token';return r.fulfill(json=api(r.request.post_data_json))
 if path=='/notifications/api':return r.fulfill(json={'unread':0})
 if path.startswith('/gallery/'):
  file=root/'public'/path.lstrip('/')
  if file.is_file():return r.fulfill(path=str(file))
 r.fulfill(status=404,body='')
with sync_playwright() as playwright:
 b=playwright.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({access_token:'mock-token',user:{id:'tester'},expires_at:Date.now()/1000+3600}))")
 page.route('**/*',route)
 page.goto(BASE+'/collections/manage',wait_until='domcontentloaded')
 expect(page.locator('#savedWorkspace')).to_be_visible()
 expect(page.locator('.savedFolderCard[data-collection-id="'+saved+'"]')).to_have_count(0)
 expect(page.locator('.savedFolderCard')).to_have_count(3)
 page.get_by_role('button',name='Reposted posts 1 post · Private').click()
 expect(page.locator('#savedAutomatic')).to_contain_text('New reposts')
 expect(page.locator('#savedDelete')).to_be_hidden()
 expect(page.locator('#savedItems')).to_contain_text(q['title'])
 page.locator('.savedItemOrganize summary').click()
 dest=page.get_by_label('Destination for '+q['title'])
 dest.select_option(custom)
 page.get_by_role('button',name='Copy',exact=True).click()
 expect(page.locator('#savedStatus')).to_contain_text('copied to Favorite guides')
 expect(page.locator('#savedItems')).to_contain_text(q['title'])
 page.locator('#savedBack').click()
 page.get_by_role('button',name='Favorite guides 1 post · Private').click()
 expect(page.locator('#savedItems')).to_contain_text(q['title'])
 expect(page.locator('#savedAutomatic')).to_be_hidden()
 expect(page.locator('#savedCount')).to_have_text('(1/50)')
 page.locator('.savedItemOrganize summary').click()
 page.get_by_label('Destination for '+q['title']).select_option(other)
 page.get_by_role('button',name='Move',exact=True).click()
 expect(page.locator('#savedStatus')).to_contain_text('moved to More favorites')
 expect(page.locator('#savedCount')).to_have_text('(0/50)')
 page.locator('#savedBack').click()
 page.get_by_role('button',name='More favorites 1 post · Private').click()
 expect(page.locator('#savedItems')).to_contain_text(q['title'])
 page.locator('#savedBack').click()
 page.get_by_role('button',name='Reposted posts 1 post · Private').click()
 expect(page.locator('#savedItems')).to_contain_text(q['title'])
 expect(page.locator('#savedAutomatic')).to_contain_text('New reposts')
 page.locator('#savedSettings summary').click()
 page.locator('#savedPublish input[name=accept]').check()
 page.get_by_role('button',name='Make public · Submit for review').click()
 expect(page.locator('#savedVisibility')).to_contain_text('Pending safety review')
 page.get_by_role('button',name='Make private').click()
 expect(page.locator('#savedVisibility')).to_have_text('Private · Only you')
 page.locator('#savedSettings summary').click()
 page.locator('.savedItemOrganize summary').click()
 for w in [320,390,768,1366]:
  page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-auto-collections-mobile.png',full_page=True)
 page.locator('#savedBack').click()
 page.locator('#savedNew').click()
 page.locator('#savedCreate input').fill('New collection')
 page.locator('#savedCreate textarea').fill('More original creator posts.')
 page.get_by_role('button',name='Create private collection').click()
 expect(page.locator('#savedDetailTitle')).to_have_text('New collection')
 expect(page.locator('#savedVisibility')).to_have_text('Private · Only you')
 assert any(c['action']=='move' for c in calls) and any(c['action']=='copy' for c in calls)
 assert not errors,errors
 b.close()
print('Automatic Collections browser passed: default shelves, private visibility, move/copy, new custom collection, public review/private toggle and responsive layout.')
