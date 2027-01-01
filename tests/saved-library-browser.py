"""Unified saved hub with synthetic records only; no live account or network mutations."""
import os,time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
BASE='https://aempy.test'
ROOT=Path(__file__).parent.parent
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
def post(i,title,kind='video'):
 id='Saved00000'+str(i)
 return {'id':id,'key':id+'-1','title':title,'channel':'Fixture Creator','kind':kind,'game':'Game','href':'/watch/'+id,'image':'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg','savedAt':int(time.time()*1000)-1000}
a,b,c=post(1,'Private boss guide'),post(2,'Public repost'),post(3,'Other member post')
def folder(id,name,kind,items,status='private'):
 return {'id':id*32,'name':name,'description':'Useful collection of gaming clips.','kind':kind,'items':items,'status':status,'canPublish':kind!='saved' and bool(items)}
state={'one':[folder('a','Save history','saved',[a]),folder('b','Reposted posts','reposts',[b]),folder('c','My guides','custom',[])],
       'two':[folder('d','Second library','custom',[c])]}
saves={'one':[a],'two':[c]};calls=[];fail_collections=False
def route(r):
 path=urlparse(r.request.url).path
 if urlparse(r.request.url).hostname=='i.ytimg.com':return r.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#769b70"/></svg>')
 if path in ['/save-history','/collections/manage']:
  return r.fulfill(content_type='text/html',body=Path('/tmp/aempy-saved-manage.html' if path=='/collections/manage' else '/tmp/aempy-save-history.html').read_text())
 if path.startswith('/gallery/'):
  file=ROOT/'public'/path.lstrip('/')
  if file.is_file():return r.fulfill(path=str(file))
 t=r.request.headers.get('authorization','').replace('Bearer ','')
 if path=='/save-history/api':
  calls.append(('history',t));return r.fulfill(json={'posts':saves[t]})
 if path=='/collections/saved-api':
  x=r.request.post_data_json;calls.append((x['action'],t))
  if fail_collections:return r.fulfill(status=503,json={'error':'Collections temporarily unavailable.'})
  if x['action']=='mine':
   candidate=next((p for p in [a,b,c] if p['key']==x.get('key') and p['id']==x.get('postId')),None)
   return r.fulfill(json={'collections':state[t],'saves':saves[t],'reposts':[b] if t=='one' else [],'candidate':candidate})
  target=next(z for z in state[t] if z['id']==x['id'])
  assert x['action']=='add' and t=='one' and target['id']=='c'*32 and x['key']==a['key']
  target['items'].append(a);return r.fulfill(json={'collection':target})
 if path=='/timeline':
  if r.request.post_data_json['action']=='read':return r.fulfill(json={'following':[],'shares':[],'totals':{}})
  assert t=='one' and r.request.post_data_json['value'] is False
  saves[t]=[];state[t][0]['items']=[];return r.fulfill(json={'totals':{a['key']:{'mySave':False}}})
 if path=='/profiles/social':return r.fulfill(json={'following':2,'followers':4,'people':[]})
 if path=='/subscriptions':return r.fulfill(json={'channels':[]})
 if path=='/profiles':return r.fulfill(json={'profile':{'username':'fixture','displayName':'Fixture'}})
 if path=='/age':return r.fulfill(json={'status':'adult'})
 if path=='/notifications/api':return r.fulfill(json={'unread':0})
 r.fulfill(status=404,body='')
def session(page,t):
 page.evaluate("""([key,t])=>{if(t)localStorage.setItem(key,JSON.stringify({access_token:t,user:{id:t},expires_at:Date.now()/1000+3600}));else localStorage.removeItem(key);window.dispatchEvent(new StorageEvent('storage',{key}))}""",[KEY,t])
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',route)
 page.goto(BASE+'/save-history')
 expect(page.get_by_role('tab',name='Save history')).to_have_attribute('aria-selected','true')
 expect(page.locator('#historyGate')).to_be_visible();assert not calls
 session(page,'one')
 page.locator('.mobileProfileTrigger').click()
 expect(page.locator('#mobileAccountDrawer').get_by_role('link',name='Saved & Collections')).to_be_visible()
 expect(page.locator('#mobileAccountDrawer a[href="/collections/manage"]')).to_have_count(0)
 page.keyboard.press('Escape')
 expect(page.locator('.saveHistoryTitle')).to_have_text(a['title']);assert calls==[('history','one')]
 expect(page.locator('#historySearchPanel')).to_be_hidden()
 page.locator('header .search').click();expect(page.locator('#historySearch')).to_be_focused()
 page.get_by_role('button',name='Back from search').click();expect(page.locator('#historySearchPanel')).to_be_hidden()
 page.evaluate('window.hubIdentity=1')
 page.get_by_role('link',name='Add to collection').click()
 expect(page.get_by_role('tab',name='Collections')).to_have_attribute('aria-selected','true')
 expect(page.locator('#savedCandidatePrompt')).to_contain_text(a['title'])
 expect(page.locator('.savedFolderCard')).to_have_count(2)
 expect(page.locator('.savedFolderCard[data-collection-id="'+'a'*32+'"]')).to_have_count(0)
 expect(page.locator('.savedFolderCard[data-collection-id="'+'b'*32+'"] img')).to_have_count(1)
 page.get_by_role('button',name='My guides 0 posts · Private').click()
 page.get_by_role('button',name='Add to collection',exact=True).click()
 expect(page.locator('#savedItems')).to_contain_text(a['title'])
 expect(page.locator('#savedVisibility')).to_have_text('Private · Only you')
 page.get_by_role('tab',name='Save history').click()
 expect(page.locator('.saveHistoryTitle')).to_have_text(a['title']);assert page.evaluate('window.hubIdentity')==1
 page.get_by_role('button',name='Unsave '+a['title']).click()
 expect(page.locator('#historyEmpty')).to_be_visible()
 page.get_by_role('tab',name='Collections').click()
 expect(page.get_by_role('button',name='My guides 1 post · Private')).to_be_visible()
 for w in [320,390,768,1366]:
  page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-saved-library-folders.png')
 session(page,'two')
 expect(page.locator('.savedFolderCard')).to_have_count(1)
 expect(page.locator('.savedFolderCard')).to_contain_text('Second library')
 assert a['title'] not in page.locator('#savedItems').text_content() and a['title'] not in page.locator('#historyList').text_content()
 page.get_by_role('tab',name='Save history').click()
 expect(page.locator('.saveHistoryTitle')).to_have_text(c['title'])
 session(page,None)
 expect(page.locator('#historyGate')).to_be_visible();expect(page.locator('.saveHistoryCard')).to_have_count(0)
 page.get_by_role('tab',name='Collections').click()
 expect(page.locator('#savedSignIn')).to_be_visible();expect(page.locator('.savedFolderCard')).to_have_count(0)
 fail_collections=True;session(page,'two')
 expect(page.locator('#savedRetry')).to_be_visible();expect(page.locator('#savedSignIn')).to_be_hidden()
 fail_collections=False;page.locator('#savedRetry').click()
 expect(page.locator('.savedFolderCard')).to_contain_text('Second library')
 page.goto(BASE+'/collections/manage')
 expect(page.get_by_role('tab',name='Collections')).to_have_attribute('aria-selected','true')
 expect(page.locator('.savedFolderCard')).to_contain_text('Second library')
 assert not errors,errors
 browser.close()
print('Unified library passed: same document tabs, private history, direct add, no duplicate saved folder, unsave independent of folders, responsive, account isolation, retry and legacy URL.')
