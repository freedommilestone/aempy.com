"""Own-profile editor using authenticated synthetic API responses, no live writes."""
import os,re,io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
html=Path('/tmp/aempy-member-profile-adult.html').read_text()
id=re.search('data-member-profile="([a-f0-9]{64})"',html).group(1)
url=BASE+'/profile/'+id;channel='Player abc1234'
identity={'publicId':id,'channelKey':channel,'displayName':'New Name','username':'test_creator'}
draft={'bio':'Original bio','location':'Private city','links':['https://example.com'],'showBio':True,'showLocation':False,'showLinks':True}
changes=[];cover=None;fail_first=True
buf=io.BytesIO();Image.new('RGB',(1200,800),'#42624e').save(buf,format='PNG');photo=buf.getvalue()
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({user:{id:'test'},access_token:'mock-token',expires_at:Date.now()/1000+3600}))")
 page.route(url+'*',lambda r:r.fulfill(content_type='text/html',body=html.replace('New Name',identity['displayName'])))
 page.route(BASE+'/profiles/social**',lambda r:r.fulfill(json={'followers':4,'following':7,'self':True,'canFollow':False,'discoverable':True}))
 page.route(BASE+'/interests/api**',lambda r:r.fulfill(json={'self':True,'entries':[],'invites':False}))
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 def profiles(r):
  if r.request.method=='POST':
   body=r.request.post_data_json;assert body['action']=='edit';assert body['avatar'].startswith('/9j/')
   changes.append('identity');identity.update(displayName=body['displayName'],username=body['username'],avatarUrl='/profile-avatar/'+id+'?v=1')
  r.fulfill(json={'profile':identity})
 page.route(BASE+'/profiles',profiles)
 def subscriptions(r):
  global draft
  body=r.request.post_data_json
  if body['action']=='public-profile':
   assert body['name']==channel;changes.append('bio');value=body['value'];assert set(value)=={'bio','location','website'}
   draft={**draft,'bio':value['bio'],'showBio':bool(value['bio']),'links':[value['website']] if value['website'] else [],'showLinks':bool(value['website'])}
   if value['location']:draft.update(location=value['location'],showLocation=True)
  public={k:draft[k] for k,flag in [('bio','showBio'),('location','showLocation'),('links','showLinks')] if draft[flag]}
  r.fulfill(json={'channels':[{'channel':channel,'managedByMe':True,'editable':True,'draft':draft,'profile':public}]})
 page.route(BASE+'/subscriptions',subscriptions)
 def covers(r):
  global cover,fail_first
  if r.request.method=='POST':
   if fail_first:
    fail_first=False;r.fulfill(status=503,json={'error':'Cover temporarily unavailable.'});return
   cover=r.request.post_data_json['cover'];changes.append('cover')
   r.fulfill(json={'coverUrl':'/profile-cover/'+id if cover else None})
  elif cover:r.fulfill(body=photo,content_type='image/png')
  else:r.fulfill(status=404,body='')
 page.route(BASE+'/profile-cover/'+id,covers)
 page.route(BASE+'/profile-avatar/'+id+'*',lambda r:r.fulfill(body=photo,content_type='image/png'))
 page.goto(url,wait_until='domcontentloaded')
 page.get_by_role('link',name='Edit profile').click()
 editor=page.get_by_role('dialog',name='Edit profile')
 expect(editor).to_be_visible()
 expect(editor.get_by_label('Name',exact=True)).to_have_value('New Name')
 expect(editor.get_by_label('Bio',exact=True)).to_have_value('Original bio')
 expect(editor.get_by_label('Location',exact=True)).to_have_value('')
 expect(editor.get_by_role('checkbox')).to_have_count(0)
 expect(editor.get_by_label('Website',exact=True)).to_have_value('https://example.com')
 expect(editor.get_by_text('These details appear publicly on your profile.')).to_be_visible()
 expect(editor.get_by_role('button',name='Save',exact=True)).to_be_enabled()
 assert page.url==url
 box=editor.bounding_box();assert abs(box['width']-390)<=1 and abs(box['x'])<=1
 editor.get_by_label('Cover photo',exact=True).set_input_files({'name':'cover.png','mimeType':'image/png','buffer':photo})
 expect(editor.locator('.profileEditCover img')).to_be_visible()
 editor.get_by_label('Profile picture',exact=True).set_input_files({'name':'avatar.png','mimeType':'image/png','buffer':photo})
 expect(editor.locator('.profileEditAvatar img')).to_be_visible()
 editor.get_by_label('Name',exact=True).fill('Edited name')
 editor.get_by_label('Bio',exact=True).fill('Updated bio')
 editor.get_by_label('Website',exact=True).fill('https://creator.example')
 page.screenshot(path='/tmp/aempy-profile-editor-mobile.png')
 editor.get_by_role('button',name='Save',exact=True).click()
 expect(editor.locator('.profileEditStatus')).to_contain_text('Some changes were saved.')
 assert changes==['identity','bio']
 editor.get_by_role('button',name='Save',exact=True).click()
 expect(editor).to_be_hidden()
 expect(page.get_by_role('heading',name='Edited name')).to_be_visible()
 assert changes==['identity','bio','cover'],changes
 assert draft['bio']=='Updated bio' and draft['showLocation'] is False and draft['location']=='Private city' and draft['links']==['https://creator.example'] and cover.startswith('/9j/')
 page.get_by_role('link',name='Edit profile').click()
 expect(editor.get_by_label('Bio',exact=True)).to_have_value('Updated bio')
 expect(editor.locator('.profileEditCover img')).to_be_visible()
 editor.get_by_role('button',name='Remove cover photo').click()
 editor.get_by_role('button',name='Save',exact=True).click()
 expect(editor).to_be_hidden()
 assert changes==['identity','bio','cover','cover'] and cover is None
 page.get_by_role('link',name='Edit profile').click()
 expect(editor.get_by_label('Name',exact=True)).to_have_value('Edited name')
 editor.get_by_label('Name',exact=True).fill('Discard this')
 editor.get_by_role('button',name='Cancel editing').click()
 expect(editor).to_be_hidden()
 assert identity['displayName']=='Edited name'
 page.goto(url+'?edit=1',wait_until='domcontentloaded')
 expect(editor).to_be_visible();expect(editor.get_by_label('Website',exact=True)).to_have_value('https://creator.example')
 expect(page).to_have_url(url)
 editor.get_by_role('button',name='Cancel editing').click()
 assert not errors,errors
 browser.close()
print('Profile editor browser: own profile, full-screen editor, image selection, verified save, public fields and preserved private drafts, remove cover and cancel passed.')
