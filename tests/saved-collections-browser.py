"""Local browser fixture for saved collections; only mocked state, no live writes.
Run node tests/saved-collections.cjs first to produce the SSR fixture."""
import os,json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
BASE='https://aempy.test'
root=Path(__file__).parent.parent
posts=[{'id':'Saved00000'+str(i),'key':'Saved00000'+str(i)+'-1','title':'Guide '+str(i),'channel':'Creator '+str(i%2),'href':'/watch/Saved00000'+str(i)} for i in range(1,4)]
state=[]
calls=[]
def api(body):
    action=body['action'];calls.append(action)
    if action=='mine':return {'collections':state,'saves':posts[:2],'candidate':posts[2]}
    if action=='create':
        c={'id':'a'*32,'name':body['name'],'description':body['description'],'status':'private','items':[],'canPublish':False};state.append(c);return {'collection':c}
    c=state[0];assert body['id']==c['id']
    if action=='add':c['items'].append(next(p for p in posts if p['key']==body['key']))
    elif action=='remove':c['items']=[p for p in c['items'] if p['key']!=body['key']]
    elif action=='publish':assert body['accept'] and body['showOnProfile'];c['status']='pending'
    elif action=='private':c['status']='private'
    elif action=='edit':c['name']=body['name'];c['description']=body['description'];c['status']='private'
    elif action=='delete':state.clear();return {'deleted':True}
    c['canPublish']=len(c['items'])>=3
    return {'collection':c}
def route(r):
    path=urlparse(r.request.url).path
    if path=='/collections/manage':return r.fulfill(content_type='text/html',body=Path('/tmp/aempy-saved-manage.html').read_text())
    if path=='/collections/saved-api':
        assert r.request.headers['authorization']=='Bearer mock-token'
        return r.fulfill(json=api(r.request.post_data_json))
    if path=='/notifications/api':return r.fulfill(json={'unread':0})
    if path.startswith('/gallery/'):
        file=root/'public'/path.lstrip('/')
        if file.is_file():return r.fulfill(path=str(file))
    r.fulfill(status=404,body='')
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
    page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',route)
    page.goto(BASE+'/collections/manage?post=Saved000003&key=Saved000003-1',wait_until='domcontentloaded')
    expect(page.get_by_role('link',name='Sign in',exact=True).last).to_be_visible()
    assert not calls
    page.evaluate("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({access_token:'mock-token',user:{id:'tester'},expires_at:Date.now()/1000+3600}))")
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#savedWorkspace')).to_be_visible()
    page.locator('#savedNew').click()
    page.locator('#savedCreate input').fill('Favorite game guides')
    page.locator('#savedCreate textarea').fill('Helpful guides from different creators.')
    page.get_by_role('button',name='Create private collection').click()
    expect(page.locator('#savedVisibility')).to_have_text('Private · Only you')
    expect(page.locator('#savedPublish button')).to_be_disabled()
    page.get_by_role('button',name='Add to collection',exact=True).click()
    expect(page.locator('#savedItems')).to_contain_text('Guide 3')
    page.locator('.savedFromLibrary summary').click()
    for i in (0,1):
        page.locator('#savedLibrary').select_option(posts[i]['key'])
        page.get_by_role('button',name='Add selected post').click()
        expect(page.locator('#savedItems')).to_contain_text(posts[i]['title'])
    expect(page.locator('#savedCount')).to_have_text('(3/50)')
    expect(page.locator('#savedPublish button')).to_be_enabled()
    for width in (320,390,768,1366):
        page.set_viewport_size({'width':width,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-saved-collections-mobile.png',full_page=True)
    page.locator('#savedSettings summary').click()
    page.locator('#savedPublish input[name=accept]').check()
    page.locator('#savedPublish input[name=showOnProfile]').check()
    page.get_by_role('button',name='Make public · Submit for review').click()
    expect(page.locator('#savedVisibility')).to_contain_text('Pending safety review')
    page.get_by_role('button',name='Make private').click()
    expect(page.locator('#savedVisibility')).to_have_text('Private · Only you')
    page.locator('#savedItems button').first.click()
    expect(page.locator('#savedCount')).to_have_text('(2/50)')
    expect(page.locator('#savedPublish button')).to_be_disabled()
    page.locator('#savedEdit input').fill('Updated guides')
    page.locator('#savedEdit button').click()
    expect(page.locator('#savedDetailTitle')).to_have_text('Updated guides')
    page.on('dialog',lambda d:d.accept())
    page.get_by_role('button',name='Delete collection').click()
    expect(page.locator('#savedEditor')).to_be_hidden()
    assert not errors,errors
    b.close()
    print('Saved collection browser passed: private creation, add current post and private saves, consent, publish pending, revoke/edit/remove/delete, narrow/mobile layout.')
