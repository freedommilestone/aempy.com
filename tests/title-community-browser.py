"""Verify badge-driven title membership, party discovery, invites and creation UI."""
import os,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='game:test-game'; URL=BASE+'/communities/title/game%3Atest-game'
title={'key':KEY,'name':'Test Game','kind':'game','label':'RPG','href':'/game/test-game'}
show={'key':'show:test-show','name':'Test Show','kind':'show','label':'Anime','href':'/entertainment/title/test-show'}
party={'slug':'test-party','name':'Friends raid party','description':'A smaller group for playing together.','category':'Gaming','mode':'free','priceCents':0,'memberCount':1,'visibility':'invite','titleKey':KEY,'role':'owner','review':'pending','archived':False}
joined=True;sent=[]
def mock(route):
 global joined
 body=route.request.post_data_json
 a=body['action'];sent.append(body)
 if a=='mine':
  return route.fulfill(json={'titleCommunities':[title,show] if joined else [show],'communities':[party],'invitations':[dict(party,slug='invited-party',name='Private invitation',role=None,invited=True)]})
 if a=='leaveTitle':
  assert body['confirm'] is True;joined=False
 if a=='joinTitle':
  assert body['confirm'] is True;joined=True
 if a=='invite':
  assert body['slug']=='test-party' and body['target']=='b'*64
  return route.fulfill(json={'invited':True})
 if a in ['title','joinTitle','leaveTitle']:
  return route.fulfill(json={'title':title,'joined':joined,'hasPrivateBadge':not joined,'memberCount':2 if joined else 1,'people':[{'id':'b'*64,'name':'Teammate','username':'teammate','status':'Played','invites':True}],'parties':[party]})
 raise AssertionError(a)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 session={'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':int(time.time())+3600}
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
 set_audience(page,BASE,'adult')
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 page.route(BASE+'/communities',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-directory.html').read_text()))
 page.route(URL,lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-title-community.html').read_text()))
 page.route(BASE+'/communities/api',mock)
 page.goto(BASE+'/communities',wait_until='domcontentloaded')
 expect(page.locator('[data-title-card]').first).to_be_visible()
 page.get_by_role('button',name='Entertainment',exact=True).click()
 expect(page.locator('[data-title-card][data-kind=show]').first).to_be_visible()
 expect(page.locator('[data-title-card][data-kind=game]').first).to_be_hidden()
 page.get_by_role('button',name='My groups').click()
 expect(page.locator('#communityMineCards')).to_contain_text('Test Game')
 expect(page.locator('#communityMineCards')).to_contain_text('Test Show')
 expect(page.locator('#partyMineCards')).to_contain_text('Friends raid party')
 expect(page.locator('#partyInvitations')).to_contain_text('Private invitation')
 expect(page.locator('#communityBrowse')).to_be_hidden()
 page.get_by_role('button',name='Explore',exact=True).click()
 expect(page.locator('#partyInvitations')).to_be_hidden()
 page.get_by_role('button',name='My groups').click()
 expect(page.locator('#partyInvitations')).to_be_visible()
 expect(page.locator('#communityMineCards')).to_be_visible()
 page.locator('#communityMineCards').get_by_text('Test Game',exact=True).click()
 expect(page.locator('#titleMembershipText')).to_contain_text('You’re in this community')
 expect(page.locator('#titleMemberCount')).to_have_text('2 members with shared badges')
 expect(page.locator('#titleParties')).to_contain_text('Friends raid party')
 page.get_by_text('Invite to party').click()
 page.get_by_role('button',name='Send invite').click()
 expect(page.locator('#communityStatus')).to_contain_text('Invitation sent')
 page.get_by_role('button',name='Make badge private & leave').click()
 expect(page.locator('#titleMembershipText')).to_contain_text('Your badge is private')
 expect(page.locator('#createTitleParty')).to_be_hidden()
 expect(page.locator('#titleParties')).to_contain_text('Friends raid party')
 page.get_by_role('button',name='Make badge public & join').click()
 expect(page.locator('#titleMembershipText')).to_contain_text('You’re in this community')
 expect(page.locator('#createTitleParty')).to_have_attribute('href','/communities/create?title=game%3Atest-game')
 for width in [320,390,1024]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-title-community-mobile.png',full_page=True)
 assert not errors,errors
 b.close()
print('Title community browser passed: title browse, my communities/parties, members, invitation, badge privacy join/leave and responsive layout.')
