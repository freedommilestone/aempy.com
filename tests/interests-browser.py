"""Community-first My Profile membership view; no real users or writes."""
import os,time,json
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
profile='a'*64
game={'key':'game:1245620','name':'Elden Ring','kind':'game','label':'RPG','href':'/game/1245620','art':'/gallery/games/1245620.jpg'}
show={'key':'show:one-piece','name':'One Piece','kind':'show','label':'Anime','href':'/entertainment/title/one-piece'}
catalog=[game,show];entries={game['key']:{**game,'status':'Completed','visible':False},show['key']:{**show,'status':'Watched','visible':True}}
calls=[];invites=False;fail_next=False
def library(r):
 global invites
 if r.request.method=='POST':
  x=r.request.post_data_json;calls.append(x)
  assert x['action']=='invites','Must not create or edit badges in the member UI'
  invites=x['value']
 return r.fulfill(json={'entries':list(entries.values()),'catalog':catalog,'canShare':True,'profile':profile,'invites':invites})
def community(r):
 global fail_next
 x=r.request.post_data_json
 a=x['action']
 if a=='mine':return r.fulfill(json={'titleCommunities':[t for t in entries.values() if t['visible']],'communities':[],'invitations':[]})
 k=x['titleKey'];assert k in entries
 if a in ('joinTitle','leaveTitle'):
  calls.append(x);assert x['confirm'] and x['summary']
  if fail_next:fail_next=False;return r.fulfill(status=503,json={'error':'Unavailable'})
  entries[k]['visible']=a=='joinTitle'
 return r.fulfill(json={'title':entries[k],'joined':entries[k]['visible']})
USER={'id':'22000000-0000-0000-0000-000000000001','email':'one@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'user':USER,'access_token':'mock-token','refresh_token':'mock-refresh','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer'}
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 def auth(r):
  cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
  if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=cors,body='')
  r.fulfill(json=USER,headers=cors)
 page.route('https://account-test.supabase.co/**',auth)
 page.route(BASE+'/interests/api**',library);page.route(BASE+'/communities/api',community)
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'username':'tester','displayName':'Test Viewer','publicId':profile}}))
 for endpoint,body in {'age':{'status':'adult'},'preferences**':{'preferences':{'topics':[],'games':[],'completed':True}},'videos*':[],'timeline':{'me':'fixture','following':[],'shares':[],'totals':{}},'subscriptions':{'channels':[]},'viewers':{},'profiles/social**':{'following':0,'followers':0,'people':[]},'notifications/api':{'unread':0,'preferences':{}},'credits/balance':{'availableCredits':0,'mode':'demo_only','checkoutAvailable':False},'games/ratings*':{'ratings':{}},'boosts*':{'active':[]}}.items():
  page.route(BASE+'/'+endpoint,(lambda v:lambda r:r.fulfill(json=v))(body))
 page.goto(BASE+'/interests?people=game%3A1245620',wait_until='domcontentloaded')
 expect(page).to_have_url(BASE+'/communities/title/game%3A1245620')
 page.goto(BASE+'/interests?add=game%3A1245620',wait_until='domcontentloaded')
 expect(page).to_have_url(BASE+'/communities/title/game%3A1245620')
 assert not calls
 set_audience(page,BASE,'adult')
 page.add_init_script("localStorage.setItem("+json.dumps(KEY)+","+json.dumps(json.dumps(SESSION))+")")
 page.goto(BASE+'/account?view=profile&section=interests',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='My Profile')).to_be_visible(timeout=25000)
 expect(page.get_by_role('heading',name='My communities')).to_be_visible()
 expect(page.locator('.myCommunityRow')).to_have_count(1)
 expect(page.locator('.myCommunityRow')).to_contain_text('One Piece')
 expect(page.locator('.myCommunityRow')).not_to_contain_text('Elden Ring')
 expect(page.locator('.myCommunityIdentity')).to_have_attribute('href','/communities/title/show%3Aone-piece')
 expect(page.locator('.activityEmblem,.myBadgeUnlock')).to_have_count(0)
 page.goto(BASE+game['href'],wait_until='domcontentloaded')
 action=page.locator('.gameLogActivity')
 expect(action).to_contain_text('Playing')
 expect(action).to_have_attribute('aria-pressed','false')
 assert not entries[game['key']]['visible']
 fail_next=True;action.click()
 expect(page.locator('.gameActivityNotice')).to_contain_text('Could not join community')
 expect(action).to_have_attribute('aria-pressed','false')
 action.click();expect(action).to_have_attribute('aria-pressed','true')
 expect(action).to_contain_text('Community member')
 expect(page.locator('.activityEmblem')).to_have_count(0)
 page.goto(BASE+'/account?view=profile&section=interests',wait_until='domcontentloaded')
 expect(page.locator('.myCommunityRow')).to_have_count(2)
 expect(page.locator('.myCommunityRow')).to_contain_text(['Elden Ring','One Piece'])
 page.get_by_role('button',name='Leave Elden Ring community').click()
 expect(page.locator('.myCommunityRow')).to_have_count(1)
 assert entries[game['key']]['visible'] is False and entries[game['key']]['status']=='Completed'
 page.get_by_text('Community invitations & privacy',exact=True).click()
 page.get_by_label('Allow party invitations').click()
 expect(page.get_by_label('Allow party invitations')).to_be_checked()
 assert invites
 for w in (320,390,768,1280):
  page.set_viewport_size({'width':w,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-my-communities-profile.png',full_page=False)
 assert all(x['action'] in ('joinTitle','leaveTitle','invites') for x in calls)
 assert not errors,errors
 b.close()
print('User community membership browser passed: joined-only My Profile, private history preserved, one-tap join/leave, public consent, failure, invitation preference and legacy redirects.')
