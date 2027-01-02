"""Verify community-first title membership, party discovery, invites and creation UI."""
import os,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='game:test-game'; URL=BASE+'/communities/title/game%3Atest-game'
title={'key':KEY,'name':'Test Game','kind':'game','label':'RPG','href':'/game/test-game'}
show={'key':'show:test-show','name':'Test Show','kind':'show','label':'Anime','href':'/entertainment/title/test-show'}
party={'slug':'test-party','name':'Friends raid party','description':'A smaller group for playing together.','category':'Gaming','mode':'free','priceCents':0,'memberCount':1,'visibility':'invite','titleKey':KEY,'role':'owner','review':'pending','archived':False}
gta={'key':'game:grand-theft-auto-vi','name':'Grand Theft Auto VI','kind':'game','label':'Action','href':'/game/grand-theft-auto-vi'}
onepiece={'key':'show:one-piece','name':'One Piece','kind':'show','label':'Anime','href':'/entertainment/title/one-piece'}
catalog={t['key']:t for t in (title,show,gta,onepiece)}
entries={KEY:dict(title,status='Played',visible=True),show['key']:dict(show,status='Watched',visible=True)}
sent=[];writes=[];fail_next=False
def library(route):
 assert route.request.method=='GET','No badge writes from membership controls'
 return route.fulfill(json={'entries':list(entries.values()),'catalog':list(catalog.values()),'canShare':True,'invites':True})
def mock(route):
 global fail_next
 body=route.request.post_data_json
 a=body['action'];sent.append(body)
 if a=='mine':
  return route.fulfill(json={'titleCommunities':[catalog[k] for k,r in entries.items() if r['visible']],'communities':[party],'invitations':[dict(party,slug='invited-party',name='Private invitation',role=None,invited=True)]})
 if a=='roster':
  assert body['titleKey']==KEY
  return route.fulfill(json={'title':title,'memberCount':32,'people':[{'id':'c'*64,'name':'New player','username':'new_player'}] if not body.get('after') else [{'id':'d'*64,'name':'Another player','username':'another_player'}],'nextCursor':'c'*64 if not body.get('after') else None})
 if a=='invite':
  assert body['slug']=='test-party' and body['target']=='b'*64
  return route.fulfill(json={'invited':True})
 if a in ('title','joinTitle','leaveTitle'):
  k=body['titleKey']
  if a!='title':
   writes.append(body)
   assert body['confirm'] is True and body['summary'] is True
   if fail_next:
    fail_next=False
    return route.fulfill(status=503,json={'error':'Community service unavailable.'})
   if a=='joinTitle':entries[k]=dict(entries.get(k,catalog[k]),status='Playing' if k.startswith('game:') else 'Watching',visible=True)
   else:entries[k]['visible']=False
  entry=entries.get(k);joined=bool(entry and entry['visible'])
  if body.get('summary'):return route.fulfill(json={'title':catalog[k],'joined':joined})
  return route.fulfill(json={'title':catalog[k],'joined':joined,'hasPrivateBadge':bool(entry and not entry['visible']),'memberCount':33 if k==KEY and joined else 2 if joined else 1,'people':[{'id':'b'*64,'name':'Teammate','username':'teammate','status':'Played','invites':True}],'parties':[party] if k==KEY else []})
 raise AssertionError('Unexpected community action: '+a)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 user={'id':'22000000-0000-0000-0000-000000000001','email':'fixture@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
 session={'user':user,'access_token':'mock-token','refresh_token':'fixture-refresh','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer'}
 page.route('https://**/*',lambda r:r.abort())
 def auth(r):
  cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
  if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=cors,body='')
  r.fulfill(json=user,headers=cors)
 page.route('https://account-test.supabase.co/**',auth)
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")")
 set_audience(page,BASE,'adult')
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 page.route(BASE+'/communities',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-directory.html').read_text()))
 page.route(URL,lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-title-community.html').read_text()))
 page.route(BASE+'/communities/api',mock)
 page.route(BASE+'/interests/api**',library)
 page.route(BASE+'/communities/title/game%3Agrand-theft-auto-vi',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-title-community-gta.html').read_text()))
 page.route(BASE+'/communities/title/show%3Aone-piece',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-title-community-show.html').read_text()))
 page.goto(BASE+'/communities',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Featured communities & parties')).to_be_visible()
 expect(page.locator('#communityMineCards')).to_contain_text('Test Game')
 expect(page.locator('#communityMineCards')).to_contain_text('Test Show')
 expect(page.locator('#partyMineCards')).to_contain_text('Friends raid party')
 expect(page.locator('#partyInvitations')).to_contain_text('Private invitation')
 expect(page.locator('#communityBrowse')).to_be_visible()
 page.locator('header .search').click()
 page.locator('#communitySearch').fill('Friends raid')
 expect(page.get_by_role('option',name='Friends raid party Test Game · Party')).to_be_visible()
 page.locator('#communitySearch').fill('Private invitation')
 expect(page.get_by_role('option',name='Private invitation Test Game · Party')).to_be_visible()
 page.keyboard.press('Escape')
 expect(page.locator('#communityMineCards')).to_be_visible()
 page.locator('#communityMineCards').get_by_text('Test Game',exact=True).click()
 expect(page.locator('#titleMembershipText')).to_contain_text('You’re in this community')
 expect(page.locator('#titleMemberCount')).to_have_text('32 other members')
 expect(page.locator('#titleMemberFaces .communityMemberFace')).to_have_count(1)
 expect(page.locator('#titleMembersDialog')).to_be_hidden()
 expect(page.locator('#createTitleParty img')).to_be_visible()
 expect(page.locator('#titleParties')).to_contain_text('Friends raid party')
 page.locator('#titlePeople').click()
 expect(page.locator('#titleMembersDialog')).to_be_visible()
 expect(page.locator('#titlePeopleCards')).to_contain_text('@teammate')
 page.locator('#titleRosterMore').click()
 expect(page.locator('#titlePeopleCards')).to_contain_text('@new_player')
 page.locator('#titleRosterMore').click()
 expect(page.locator('#titlePeopleCards')).to_contain_text('@another_player')
 expect(page.locator('#titleRosterMore')).to_be_hidden()
 page.get_by_text('Invite to party').click()
 page.get_by_role('button',name='Send invite').click()
 expect(page.locator('#titleRosterStatus')).to_contain_text('Invitation sent')
 page.locator('#closeTitleMembers').click()
 expect(page.locator('#titleMembersDialog')).to_be_hidden()
 expect(page.locator('#titlePeople')).to_be_focused()
 action=page.locator('.gameLogActivity')
 expect(action).to_have_attribute('aria-pressed','true')
 expect(action).to_contain_text('Community member')
 fail_next=True
 action.click()
 expect(page.locator('.gameActivityNotice')).to_contain_text('Could not leave community')
 expect(action).to_have_attribute('aria-pressed','true')
 assert KEY in entries
 action.click()
 expect(action).to_have_attribute('aria-pressed','false')
 expect(page.locator('#createTitleParty')).to_be_hidden()
 expect(page.locator('#titleParties')).to_contain_text('Friends raid party')
 assert not entries[KEY]['visible']
 assert writes[-1]=={'action':'leaveTitle','titleKey':KEY,'confirm':True,'summary':True}
 action.click()
 expect(page.locator('#titleMembershipText')).to_contain_text('You’re in this community')
 expect(action).to_have_attribute('aria-pressed','true')
 expect(page.locator('#createTitleParty')).to_have_attribute('href','/communities/create?title=game%3Atest-game')
 assert writes[-1]=={'action':'joinTitle','titleKey':KEY,'confirm':True,'summary':True}
 # Existing private activity stays private until explicit membership opt-in.
 entries[KEY]['visible']=False
 page.reload(wait_until='domcontentloaded')
 expect(action).to_contain_text('Join community · Public')
 expect(page.locator('#titleMembershipText')).to_contain_text('Join this community')
 expect(page.locator('#createTitleParty')).to_be_hidden()
 before=len(writes)
 assert not page.locator('.titleBadgeShare').count()
 action.click()
 expect(action).to_contain_text('Community member')
 expect(page.locator('#createTitleParty')).to_be_visible()
 assert len(writes)==before+1 and writes[-1]=={'action':'joinTitle','titleKey':KEY,'confirm':True,'summary':True}
 # Real title hub and title community use the same key, display and one-write
 # action. Back and forth, including entertainment, reflects stored state.
 for t in (gta,onepiece):
  page.goto(BASE+t['href'],wait_until='domcontentloaded')
  action=page.locator('.gameLogActivity')
  expect(action).to_have_attribute('data-activity-key',t['key'])
  expect(action).to_contain_text('Join community · Public')
  before=len(writes);action.click()
  expect(action).to_have_attribute('aria-pressed','true')
  assert len(writes)==before+1 and entries[t['key']]['visible']
  community_href=page.locator('.gameFindPlayers').get_attribute('href')
  page.goto(BASE+'/communities',wait_until='domcontentloaded')
  expect(page.locator('#communityMineCards')).to_contain_text(t['name'])
  page.locator('#communityMineCards').get_by_text(t['name'],exact=True).click()
  expect(page).to_have_url(BASE+community_href)
  expect(action).to_have_attribute('aria-pressed','true')
  expect(page.locator('#titleMembershipText')).to_have_text('You’re in this community.')
  expect(page.locator('#titleMemberCount')).to_have_text('1 other member')
  expect(page.locator('#titlePartyHeading')).to_be_hidden()
  expect(page.locator('#titlePartyEmpty')).to_be_hidden()
  expect(page.locator('#createTitleParty img')).to_be_visible()
  expect(action.locator('.activityEmblem')).to_have_count(0)
  expect(action.locator('.titleMembershipIcon svg')).to_be_visible()
  before=len(writes);action.click()
  expect(action).to_have_attribute('aria-pressed','false')
  expect(page.locator('#createTitleParty')).to_be_hidden()
  assert len(writes)==before+1 and not entries[t['key']]['visible']
  page.goto(BASE+'/communities',wait_until='domcontentloaded')
  expect(page.locator('#communityMineCards')).to_contain_text('Test Game')
  expect(page.locator('#communityMineCards')).not_to_contain_text(t['name'])
  page.goto(BASE+t['href'],wait_until='domcontentloaded')
  expect(action).to_contain_text('Join community · Public')
 assert any(x['action']=='joinTitle' for x in sent) and any(x['action']=='leaveTitle' for x in sent)
 page.goto(URL,wait_until='domcontentloaded')
 expect(page.locator('.gameLogActivity')).to_contain_text('Community member')
 for width in [320,390,1024]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-title-community-mobile.png',full_page=True)
 assert not errors,errors
 b.close()
print('Title community browser passed: joined groups, invitations, one-tap GTA/One Piece join/leave, private history, failed write recovery, responsive layout.')
