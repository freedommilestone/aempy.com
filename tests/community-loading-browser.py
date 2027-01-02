"""Regression: membership loading, same-account token renewal, failed read and retry."""
import json, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
user='fixture-user'
session={'user':{'id':user},'access_token':'first-token','refresh_token':'fixture-refresh','expires_at':int(time.time())+3600}
fixture={'titleCommunities':[{'key':'game:test-game','name':'Test Game','kind':'game','label':'RPG','href':'/game/test-game'}], 'communities':[], 'invitations':[], 'memberPreviews':None}
mode='renew'
calls=[]
def api(route):
 global mode
 assert route.request.post_data_json['action']=='mine'
 token=route.request.headers.get('authorization')
 calls.append(token)
 if mode=='renew':
  mode='failed'
  # Token renews during the request, but the account is unchanged.
  route.fulfill(status=401,json={'error':'Session expired'})
 elif mode=='failed':
  mode='ok'
  route.fulfill(status=503,json={'error':'Temporary failure'})
 elif mode=='background-fail':
  mode='ok'
  route.fulfill(status=503,json={'error':'Temporary failure'})
 else:route.fulfill(json=fixture)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/communities',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-directory.html').read_text()))
 page.route(BASE+'/gallery/member-session.js*',lambda r:r.fulfill(content_type='application/javascript',body=f"""
 window.aempyMemberSession=()=>JSON.parse(localStorage.getItem({json.dumps(KEY)})||'null');
 window.aempyMemberReady=new Promise(resolve=>setTimeout(resolve,500));
 window.aempyRestoreMember=async()=>{{const s=window.aempyMemberSession();if(s){{s.access_token='renewed-token';localStorage.setItem({json.dumps(KEY)},JSON.stringify(s))}}return s}};
 """))
 page.route(BASE+'/gallery/age-client.js*',lambda r:r.fulfill(content_type='application/javascript',body='window.aempyAgeReady=Promise.resolve()'))
 page.add_init_script("if(!sessionStorage.getItem('initial')){sessionStorage.setItem('initial','1');localStorage.setItem("+json.dumps(KEY)+","+json.dumps(json.dumps(session))+")}")
 page.route(BASE+'/communities/api',api)
 page.goto(BASE+'/communities',wait_until='domcontentloaded')
 expect(page.locator('#groupState')).to_contain_text('Loading your communities')
 expect(page.locator('#groupState')).not_to_contain_text('Sign in')
 expect(page.locator('#groupState')).to_contain_text('Could not load your communities')
 assert calls[:2]==['Bearer first-token','Bearer renewed-token'],calls
 expect(page.locator('#groupState')).not_to_contain_text('No communities joined')
 page.locator('#groupState').get_by_role('button',name='Try again').click()
 expect(page.locator('#communityMineCards')).to_contain_text('Test Game')
 expect(page.locator('#groupState')).to_have_text('')
 expect(page.locator('#communityMineCards [data-community-members]')).to_have_count(0)
 expect(page.locator('#communityMineCards .communityMemberEmpty')).to_have_count(0)
 mode='background-fail'
 page.evaluate("dispatchEvent(new StorageEvent('storage',{key:'aempy-membership-refresh'}))")
 expect(page.locator('#groupState')).to_contain_text('Showing your last loaded list')
 expect(page.locator('#communityMineCards')).to_contain_text('Test Game')
 page.locator('#groupState').get_by_role('button',name='Try again').click()
 expect(page.locator('#groupState')).to_have_text('')
 expect(page.locator('#communityMineCards')).to_contain_text('Test Game')
 # Signing out clears previous membership from the next document.
 page.evaluate(f"localStorage.removeItem({json.dumps(KEY)});dispatchEvent(new StorageEvent('storage',{{key:{json.dumps(KEY)}}}))")
 expect(page.locator('#groupState')).to_contain_text('Sign in to see your communities')
 expect(page.locator('#communityMineCards .joinedCommunityRow')).to_have_count(0)
 assert not errors,errors
 b.close()
print('Community loading passed: neutral initial state, one renewal retry, explicit failure/retry, preserved list on temporary refresh failure and signout isolation.')
