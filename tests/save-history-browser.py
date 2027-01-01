"""Dedicated Save history UI with mocked account records; no real account or votes."""
import os,time,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
def post(id,title,kind,created=1,**extra):
 return {'id':id,'key':id+'-'+str(created),'title':title,'kind':kind,'channel':'Gaming Studio','game':'Elden Ring','category':'Guides','href':('/articles/' if kind=='article' else '/watch/')+id,'image':'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg',**extra}
a=post('Saved000001','Boss guide','video',savedAt=int(time.time()*1000)-100000)
b=post('Saved000002','Boss short','short')
c=post('Saved000003','Build article','article')
d=post('Saved000004','Other account private post','video')
data={'account-one':[a,b,c],'account-two':[d]};calls=[]
def get_token(r):return r.request.headers.get('authorization','').replace('Bearer ','')
def auth_route(r):
 token=get_token(r);calls.append(('read',token))
 if token not in data:return r.fulfill(status=401,json={'error':'Sign in'})
 r.fulfill(json={'posts':data[token]})
def unsave(r):
 token=get_token(r);x=r.request.post_data_json;calls.append(('unsave',token,x))
 assert token in data and x['action']=='videos' and x['value'] is False
 target=next(p for p in data[token] if p['id']==x['id'])
 data[token]=[p for p in data[token] if p['id']!=x['id']]
 r.fulfill(json={'totals':{target['key']:{'mySave':False}}})
def set_session(page,t):
 page.evaluate("""([key,t])=>{if(t)localStorage.setItem(key,JSON.stringify({access_token:t,user:{id:t},expires_at:Date.now()/1000+3600}));else localStorage.removeItem(key);window.dispatchEvent(new StorageEvent('storage',{key}))}""",[KEY,t])
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/save-history/api',auth_route);page.route(BASE+'/timeline',unsave)
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'username':'tester','displayName':'Test Viewer'}}))
 page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 page.goto(BASE+'/save-history',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Saved & Collections.')).to_be_visible()
 expect(page.locator('#historyGate')).to_be_visible()
 assert not calls
 expect(page.locator('#historyList article')).to_have_count(0)
 expect(page.get_by_role('heading',name='Creator dashboard')).to_have_count(0)
 set_session(page,'account-one')
 expect(page.locator('#historyCount')).to_have_text('3 posts')
 expect(page.locator('.saveHistoryCard')).to_have_count(3)
 expect(page.get_by_text('Always private · Only you can see this list.')).to_be_visible()
 expect(page.locator('.saveHistoryDate')).to_have_count(1)
 expect(page.locator('#historySearchPanel')).to_be_hidden()
 page.locator('header .search').click()
 expect(page.locator('#historySearch')).to_be_focused()
 page.get_by_role('button',name='Articles',exact=True).click()
 expect(page.locator('.saveHistoryCard')).to_have_count(1)
 expect(page.locator('.saveHistoryTitle')).to_have_text('Build article')
 page.get_by_role('button',name='All',exact=True).click()
 page.get_by_role('searchbox',name='Search save history').fill('Boss')
 expect(page.locator('.saveHistoryCard')).to_have_count(2)
 page.locator('#historySearch').fill('')
 page.get_by_role('button',name='Back from search').click()
 expect(page.locator('#historySearchPanel')).to_be_hidden()
 expect(page.locator('.saveHistoryCollection').first).to_have_attribute('href','/save-history?tab=collections&post=Saved000001&key=Saved000001-1')
 for w in [320,390,768,1366]:
  page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844});page.evaluate('scrollTo(0,0)');page.screenshot(path='/tmp/aempy-save-history-mobile.png')
 page.get_by_role('button',name='Unsave Boss short').click()
 expect(page.locator('#historyCount')).to_have_text('2 posts')
 expect(page.locator('.saveHistoryTitle',has_text='Boss short')).to_have_count(0)
 assert calls[-1][0]=='unsave'
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#historyCount')).to_have_text('2 posts')
 page.locator('header .search').click();page.locator('#historySearch').fill('Boss')
 page.get_by_role('button',name='Back from search').click()
 set_session(page,'account-two')
 expect(page.locator('.saveHistoryTitle')).to_have_text(d['title'])
 expect(page.locator('#historyRefine')).to_be_hidden();expect(page.locator('#historySearch')).to_have_value('')
 assert a['title'] not in page.locator('#historyList').text_content()
 set_session(page,None)
 expect(page.locator('#historyGate')).to_be_visible()
 expect(page.locator('.saveHistoryCard')).to_have_count(0)
 assert not errors,errors
 browser.close()
print('Save history browser passed: dedicated private layout, guest gate, search/type filters, dates, unsave, collection links, account isolation, reload and mobile/desktop layout.')
