"""Browser behavior for private interest badges, shared profile and invitations with mock data."""
import os,time,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
game={'key':'game:elden-ring','name':'Elden Ring','kind':'game','label':'RPG','href':'/game/elden-ring'}
show={'key':'show:one-piece','name':'One Piece','kind':'show','label':'Anime','href':'/entertainment/title/one-piece'}
catalog=[game,show];shelves={'one':[],'two':[]};invites={'one':False,'two':False};calls=[]
fixture=Path('/tmp/aempy-public-profile-fixture.html').read_text()
import re
profile=re.search('data-interest-profile="([a-f0-9]{64})"',fixture).group(1)
def token(r):return r.request.headers.get('authorization','').replace('Bearer ','')
def library(r):
 t=token(r);calls.append((t,r.request.method,r.request.url))
 if r.request.method=='POST':
  x=r.request.post_data_json;rows=shelves[t]
  if x['action']=='upsert':shelves[t]=[{**next(a for a in catalog if a['key']==x['key']),'status':x['status'],'visible':x['visible']}]+[a for a in rows if a['key']!=x['key']]
  elif x['action']=='delete':shelves[t]=[a for a in rows if a['key']!=x['key']]
  elif x['action']=='invites':invites[t]=x['value']
 if '?profile=' in r.request.url:return r.fulfill(json={'entries':[{k:v for k,v in a.items() if k!='visible'} for a in shelves['one'] if a['visible']],'self':t=='one','invites':invites['one']})
 if '?people=' in r.request.url:return r.fulfill(json={'title':game,'people':[{'id':profile,'name':'Test creator','username':'creator','status':'Completed'}]})
 r.fulfill(json={'entries':shelves[t],'catalog':catalog,'canShare':True,'profile':profile,'invites':invites[t]})
def community(r):
 x=r.request.post_data_json;calls.append(x)
 if x['action']=='mine':return r.fulfill(json={'communities':[{'slug':'club','name':'Gaming Club','role':'owner','review':'approved','archived':False,'mode':'free'}]})
 assert x=={'action':'invite','slug':'club','target':profile}
 r.fulfill(json={'invited':True})
def session(page,t):
 page.evaluate("""([key,t])=>{if(t)localStorage.setItem(key,JSON.stringify({access_token:t,user:{id:t},expires_at:Date.now()/1000+3600}));else localStorage.removeItem(key);window.dispatchEvent(new StorageEvent('storage',{key}))}""",[KEY,t])
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/interests/api**',library);page.route(BASE+'/communities/api',community)
 page.route(BASE+'/profile/'+profile,lambda r:r.fulfill(body=fixture,content_type='text/html'))
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'username':'tester','displayName':'Test Viewer'}}));page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 page.goto(BASE+'/interests?add=game%3Aelden-ring',wait_until='domcontentloaded')
 expect(page.locator('#interestSignIn')).to_be_visible();assert not calls
 session(page,'one')
 expect(page.locator('#interestSearch')).to_have_value('Elden Ring')
 expect(page.locator('#interestSearchPanel')).to_be_visible()
 page.locator('#interestResults').get_by_role('button',name='＋ Add').click()
 expect(page.locator('#interestList')).to_contain_text('Elden Ring')
 expect(page.locator('#interestList').get_by_role('button',name='Private · Show')).to_be_visible()
 page.get_by_label('Status for Elden Ring').select_option('Completed')
 expect(page.locator('#interestList')).to_contain_text('Completed')
 page.locator('#interestList').get_by_role('button',name='Private · Show').click()
 expect(page.locator('#interestList').get_by_role('button',name='Public · Hide')).to_be_visible()
 page.locator('#allowInvites').check();expect(page.locator('#interestStatus')).to_have_text('Invitation preference saved.')
 page.locator('#interestSearch').fill('One Piece');page.locator('#interestResults').get_by_role('button',name='＋ Add').click()
 expect(page.locator('#interestList')).to_contain_text('One Piece')
 page.get_by_role('button',name='Shows & movies').click();expect(page.locator('#interestList')).not_to_contain_text('Elden Ring')
 page.get_by_role('button',name='All',exact=True).click()
 for w in [320,390,768,1366]:
  page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844});page.evaluate('scrollTo(0,0)');page.screenshot(path='/tmp/aempy-interests-mobile.png')
 session(page,'two');page.goto(BASE+'/profile/'+profile,wait_until='domcontentloaded')
 page.get_by_role('tab',name='Badges').click();expect(page.locator('#interestPublic')).to_contain_text('Elden Ring');expect(page.locator('#interestPublic')).not_to_contain_text('One Piece')
 page.get_by_role('button',name='Send invitation').click();expect(page.locator('#interestInvite')).to_contain_text('Invitation sent')
 assert calls[-1]['action']=='invite'
 page.goto(BASE+'/interests?people=game%3Aelden-ring',wait_until='domcontentloaded')
 expect(page.locator('#interestPeopleList')).to_contain_text('Test creator')
 page.locator('#interestPeopleList').get_by_role('link',name='View profile').click();expect(page.locator('#interestPublic')).to_contain_text('Elden Ring')
 page.goto(BASE+'/interests',wait_until='domcontentloaded');expect(page.locator('#interestList')).to_contain_text('No titles')
 session(page,'one');expect(page.locator('#interestList')).to_contain_text('Elden Ring')
 page.get_by_role('button',name='Public · Hide').click();expect(page.locator('#interestList').get_by_role('button',name='Private · Show')).to_have_count(2)
 page.get_by_role('button',name='Remove One Piece').click();expect(page.locator('#interestList')).not_to_contain_text('One Piece')
 session(page,None);expect(page.locator('#interestSignIn')).to_be_visible();expect(page.locator('#interestList')).to_be_empty()
 assert not errors,errors
 browser.close()
print('Interest library browser passed: deep link, search/add, status, visibility, opt-in, filters, profile privacy, invite, matching social discovery, remove, logout, responsive layout.')
