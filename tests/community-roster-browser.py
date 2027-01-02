"""Community avatar stacks and full member roster, no production reads or writes."""
import os,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
title=dict(key='game:test-game',name='Test Game',kind='game',label='RPG',href='/game/test-game')
members=[dict(id=f'{i+1:064x}',name=f'Member {i+1}',username=f'member_{i+1}',avatar=f'/profile-avatar/{i+1:064x}?v=1') for i in range(35)]
show=dict(key='show:test-show',name='Test Show',kind='show',label='Anime',href='/entertainment/title/test-show')
calls=[]
show_member_count=0
def api(route):
 x=route.request.post_data_json;calls.append(x)
 if x['action']=='mine':
  assert x.get('withMemberPreviews') is True
  return route.fulfill(json={'titleCommunities':[title,show],'communities':[],'invitations':[],'memberPreviews':{title['key']:{'memberCount':35,'people':members[:4]},show['key']:{'memberCount':show_member_count,'people':members[:show_member_count]}}})
 if x['action']=='roster':
  assert x['titleKey'] in (title['key'],show['key'])
  if x['titleKey']==show['key']:return route.fulfill(json={'title':show,'memberCount':show_member_count,'people':members[:show_member_count],'nextCursor':None})
  if x.get('after'):
   assert x['after']==members[29]['id']
   return route.fulfill(json={'title':title,'memberCount':35,'people':members[30:],'nextCursor':None})
  return route.fulfill(json={'title':title,'memberCount':35,'people':members[:30],'nextCursor':members[29]['id']})
 raise AssertionError(x)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 user={'id':'22000000-0000-0000-0000-000000000001','email':'fixture@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
 session={'user':user,'access_token':'fixture-token','refresh_token':'fixture-refresh','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer'}
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
 def auth(r):
  cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
  if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=cors,body='')
  r.fulfill(json=user,headers=cors)
 page.route('https://account-test.supabase.co/**',auth)
 set_audience(page,BASE,'adult')
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 page.route(BASE+'/communities',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-directory.html').read_text()))
 page.route(BASE+'/communities/api',api)
 page.route(BASE+'/profile-avatar/**',lambda r:r.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#547f73"/><circle cx="32" cy="24" r="13" fill="#d2e5a2"/><rect x="9" y="42" width="46" height="30" rx="12" fill="#d2e5a2"/></svg>'))
 page.route(BASE+'/profile/'+members[34]['id'],lambda r:r.fulfill(content_type='text/html',body='<h1>Member 35</h1>'))
 page.goto(BASE+'/communities',wait_until='domcontentloaded')
 joined=page.locator('#communityMineCards .joinedCommunityRow')
 expect(joined).to_have_count(2)
 expect(page.locator('#partyMine')).to_be_hidden()
 row=joined.first
 expect(row).not_to_contain_text('RPG · Community')
 expect(row.locator('.joinedCommunityTitle')).to_have_attribute('href','/communities/title/game%3Atest-game')
 button=row.get_by_role('button',name='View members of Test Game')
 expect(button).to_contain_text('35 other members')
 expect(button.locator('.communityMemberFace img')).to_have_count(4)
 assert button.locator('.communityMemberFace').evaluate_all('els=>els[1].getBoundingClientRect().left<els[0].getBoundingClientRect().right')
 expect(joined.nth(1)).to_contain_text('No other members yet')
 expect(joined.nth(1).locator('.communityMemberFace')).to_have_count(0)
 page.locator('#communityMine').scroll_into_view_if_needed()
 page.screenshot(path='/tmp/aempy-community-member-stack.png')
 button.click()
 dialog=page.get_by_role('dialog',name='Test Game members')
 expect(dialog).to_be_visible()
 expect(dialog.locator('.communityMemberListRow')).to_have_count(30)
 expect(dialog.locator('#communityMembersCount')).to_have_text('35 other members')
 dialog.get_by_role('button',name='Show more members').click()
 expect(dialog.locator('.communityMemberListRow')).to_have_count(35)
 expect(dialog.get_by_role('button',name='Show more members')).to_be_hidden()
 expect(dialog.locator('.communityMemberListRow').last).to_have_attribute('href','/profile/'+members[34]['id'])
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert dialog.evaluate('e=>e.getBoundingClientRect().width<=innerWidth&&e.getBoundingClientRect().height<=innerHeight'),width
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-community-member-roster.png')
 page.keyboard.press('Escape')
 expect(dialog).to_be_hidden()
 expect(button).to_be_focused()
 # A zero-other-member community still opens from its title/cover, but
 # the count is plain text and cannot open an empty roster.
 empty=joined.nth(1).locator('.communityMemberEmpty')
 expect(empty).to_have_text('No other members yet')
 expect(joined.nth(1).locator('[data-community-members]')).to_have_count(0)
 expect(joined.nth(1).locator('.joinedCommunityTitle')).to_have_attribute('href','/communities/title/show%3Atest-show')
 before=len(calls)
 empty.click()
 expect(page.locator('#communityMembersDialog')).to_be_hidden()
 assert len(calls)==before
 expect(page).to_have_url(BASE+'/communities')
 # Empty roster stays plain text; separate Invite opens a shareable link.
 page.evaluate("Object.defineProperty(navigator,'share',{value:undefined,configurable:true})")
 invite=joined.nth(1).get_by_role('button',name='Invite friends to Test Show')
 invite.click()
 share=page.get_by_role('dialog',name='Invite to Test Show')
 expect(share).to_be_visible()
 expect(share.locator('#communityInviteUrl')).to_have_value(BASE+'/communities/title/show%3Atest-show?invite=1')
 assert len(calls)==before
 page.get_by_role('button',name='Close invitation').click()
 expect(invite).to_be_focused()
 show_member_count=1
 page.evaluate("dispatchEvent(new StorageEvent('storage',{key:'aempy-membership-refresh'}))")
 show_button=joined.nth(1).get_by_role('button',name='View members of Test Show')
 expect(show_button).to_contain_text('1 other member')
 expect(joined.nth(1).locator('[data-community-invite]')).to_have_count(0)
 show_button.click()
 expect(page.get_by_role('dialog',name='Test Show members').locator('.communityMemberListRow')).to_have_count(1)
 page.get_by_role('button',name='Close members').click()
 button.click()
 expect(dialog.locator('.communityMemberListRow')).to_have_count(30)
 dialog.get_by_role('button',name='Show more members').click()
 expect(dialog.locator('.communityMemberListRow')).to_have_count(35)
 dialog.locator('.communityMemberListRow').last.click()
 expect(page).to_have_url(BASE+'/profile/'+members[34]['id'])
 assert not errors,errors
 b.close()
print('Community roster browser passed: four stacked profile avatars, complete paginated list, profile navigation, responsive modal and focus restoration.')
