"""Browser behavior for private interest badges, shared profile and invitations with mock data."""
import os,time,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
game={'key':'game:1245620','name':'Elden Ring','kind':'game','label':'RPG','href':'/game/1245620','art':'/gallery/games/1245620.jpg'}
show={'key':'show:one-piece','name':'One Piece','kind':'show','label':'Anime','href':'/entertainment/title/one-piece'}
catalog=[game,show];shelves={'one':[],'two':[]};invites={'one':False,'two':False};calls=[];fail_next={'value':False}
fixture=Path('/tmp/aempy-public-profile-fixture.html').read_text()
import re
profile=re.search('data-interest-profile="([a-f0-9]{64})"',fixture).group(1)
def token(r):return r.request.headers.get('authorization','').replace('Bearer ','')
def library(r):
 t=token(r);calls.append((t,r.request.method,r.request.url));added=None
 if r.request.method=='POST':
  x=r.request.post_data_json;rows=shelves[t]
  if fail_next['value']:
   fail_next['value']=False;return r.fulfill(status=503,json={'error':'Library temporarily unavailable. Try again.' if x['action'] in ('add','delete') else 'Activity temporarily unavailable.'})
  if x['action']=='add':
   if not any(a['key']==x['key'] for a in rows):
    added=x['key'];shelves[t]=[{**next(a for a in catalog if a['key']==x['key']),'status':'Played' if x['key'].startswith('game:') else 'Watched','visible':x.get('visible',False)}]+rows
  elif x['action']=='upsert':
   added=x['key'] if not any(a['key']==x['key'] for a in rows) else None
   shelves[t]=[{**next(a for a in catalog if a['key']==x['key']),'status':x['status'],'visible':x['visible']}]+[a for a in rows if a['key']!=x['key']]
  elif x['action']=='visibility':shelves[t]=[{**a,'visible':x['visible']} if a['key']==x['key'] else a for a in rows]
  elif x['action']=='delete':shelves[t]=[a for a in rows if a['key']!=x['key']]
  elif x['action']=='invites':invites[t]=x['value']
 if '?profile=' in r.request.url:return r.fulfill(json={'entries':[{k:v for k,v in a.items() if k!='visible'} for a in shelves['one'] if a['visible']],'self':t=='one','invites':invites['one'],**({'privateEntries':[a for a in shelves['one'] if not a['visible']],'canShare':True} if t=='one' else {})})
 if '?people=' in r.request.url:return r.fulfill(json={'title':game,'people':[{'id':profile,'name':'Test creator','username':'creator','status':'Completed'}]})
 r.fulfill(json={'entries':shelves[t],'catalog':catalog,'canShare':True,'profile':profile,'invites':invites[t],'addedKey':added})
def community(r):
 x=r.request.post_data_json;calls.append(x)
 if x['action']=='mine':return r.fulfill(json={'communities':[{'slug':'club','name':'Gaming Club','role':'owner','review':'approved','archived':False,'mode':'free'}]})
 assert x=={'action':'invite','slug':'club','target':profile}
 r.fulfill(json={'invited':True})
def user(t):
 return {'id':'22000000-0000-0000-0000-00000000000'+('1' if t=='one' else '2'),'email':t+'@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
def session(page,t):
 value={'access_token':t,'refresh_token':'refresh-'+t,'token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':user(t)} if t else None
 page.evaluate("""([key,value])=>{if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);window.dispatchEvent(new StorageEvent('storage',{key}))}""",[KEY,value])
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 def auth(r):
  cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
  if r.request.method=='OPTIONS':return r.fulfill(status=200,headers=cors,body='')
  r.fulfill(json=user(token(r)),headers=cors)
 page.route('https://account-test.supabase.co/**',auth)
 page.route(BASE+'/interests/api**',library);page.route(BASE+'/communities/api',community)
 page.route(BASE+'/profile/'+profile,lambda r:r.fulfill(body=fixture,content_type='text/html'))
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'username':'tester','displayName':'Test Viewer','publicId':profile}}))
 for endpoint,body in {'age':{'status':'adult'},'preferences**':{'preferences':{'topics':[],'games':[],'completed':False}},'videos?catalog=1':[],'timeline':{'me':'fixture','following':[],'shares':[],'totals':{}},'subscriptions':{'channels':[]},'viewers':{},'profiles/social**':{'following':0,'followers':0,'people':[]},'notifications/api':{'unread':0,'preferences':{}},'credits/balance':{'availableCredits':0,'mode':'demo_only','checkoutAvailable':False}}.items():
  page.route(BASE+'/'+endpoint,(lambda v:lambda r:r.fulfill(json=v))(body))
 page.goto(BASE+'/interests?add=game%3A1245620',wait_until='domcontentloaded')
 expect(page).to_have_url(BASE+'/account?view=profile&section=interests&add=game%3A1245620')
 expect(page.get_by_role('heading',name='Sign in',exact=True)).to_be_visible(timeout=25000);assert not calls
 session(page,'one');page.reload(wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='My Profile')).to_be_visible(timeout=25000)
 expect(page.get_by_role('searchbox')).to_have_value('Elden Ring')
 expect(page.locator('#myInterestSearch')).to_be_visible()
 expect(page.get_by_label('Activity for Elden Ring')).to_have_value('Played')
 assert not any(isinstance(call,tuple) and call[1]=='POST' for call in calls)
 fail_next['value']=True
 page.locator('.myBadgeResults').get_by_role('button',name='＋ Add').click()
 expect(page.locator('.myProfileInterests [role=alert]')).to_contain_text('Activity temporarily unavailable.')
 expect(page.locator('.myBadgeUnlock')).to_have_count(0)
 page.locator('.myBadgeResults').get_by_role('button',name='＋ Add').click()
 unlock=page.locator('.myBadgeUnlock')
 expect(unlock).to_be_visible();expect(unlock).to_contain_text('Elden Ring');expect(unlock).to_contain_text('Played · Private badge')
 assert unlock.evaluate("el=>getComputedStyle(el).animationName")=='none'
 expect(page.locator('.myBadgeSrOnly')).to_contain_text('Activity badge added: Elden Ring')
 page.screenshot(path='/tmp/aempy-activity-badge-reduced-motion.png')
 page.get_by_role('button',name='Dismiss activity badge confirmation').click()
 expect(unlock).to_have_count(0)
 card=page.locator('.myBadgeCard').filter(has_text='Elden Ring')
 expect(card).to_contain_text('Elden Ring')
 card.get_by_text('Manage badge').click()
 expect(card.get_by_role('button',name='Show on profile')).to_be_visible()
 card.get_by_label('Status for Elden Ring').select_option('Completed')
 expect(card).to_contain_text('Completed')
 expect(page.locator('.myBadgeUnlock')).to_have_count(0)
 card.get_by_role('button',name='Show on profile').click()
 expect(card.get_by_role('button',name='Hide from profile')).to_be_visible()
 page.get_by_text('Badge privacy & community invitations').click()
 page.get_by_label('Allow community invitations').click();expect(page.get_by_role('status').filter(has_text='Invitation preference saved.')).to_be_visible();expect(page.get_by_label('Allow community invitations')).to_be_checked()
 page.emulate_media(reduced_motion='no-preference')
 page.goto(BASE+'/entertainment/title/one-piece',wait_until='domcontentloaded')
 action=page.locator('.gameLogActivity')
 expect(action).to_contain_text('Watched')
 expect(action).to_contain_text('Join community · Public')
 emblem=action.locator('.activityEmblem');expect(emblem).to_have_attribute('data-emblem-key','show:one-piece');show_hue=emblem.evaluate("el=>el.style.getPropertyValue('--badge-hue')")
 before=len([call for call in calls if isinstance(call,tuple) and call[1]=='POST'])
 fail_next['value']=True
 action.click()
 expect(page.locator('.gameActivityNotice')).to_contain_text('Badge storage unavailable. Try again later.')
 assert not any(a['key']==show['key'] for a in shelves['one'])
 expect(action).not_to_have_class(re.compile('activityAdded'))
 action.click()
 expect(action).to_have_class(re.compile('activityAdded'))
 expect(page.locator('.gameActivityNotice')).to_be_empty()
 expect(page).to_have_url(BASE+'/entertainment/title/one-piece')
 assert action.evaluate("el=>getComputedStyle(el).animationName")=='titleBadgeGlow'
 assert len([call for call in calls if isinstance(call,tuple) and call[1]=='POST'])==before+2
 assert shelves['one'][0]['status']=='Watched' and shelves['one'][0]['visible']
 expect(action).to_have_attribute('aria-pressed','true')
 expect(page.locator('.activityStarParticle')).to_have_count(7)
 page.wait_for_timeout(230)
 page.screenshot(path='/tmp/aempy-title-star-animation.png')
 # Failed removal keeps selection and never celebrates.
 fail_next['value']=True
 action.click()
 expect(page.locator('.gameActivityNotice')).to_contain_text('Badge storage unavailable')
 expect(action).to_have_attribute('aria-pressed','true')
 expect(page.locator('.activityStarBurst')).to_have_count(0)
 action.click()
 expect(action).to_have_attribute('aria-pressed','false')
 expect(page.locator('.gameActivityNotice')).to_be_empty()
 assert not any(a['key']==show['key'] for a in shelves['one'])
 expect(page).to_have_url(BASE+'/entertainment/title/one-piece')
 assert len([call for call in calls if isinstance(call,tuple) and call[1]=='POST'])==before+4
 page.reload(wait_until='domcontentloaded')
 expect(action).to_have_attribute('aria-pressed','false')
 action.click()
 expect(action).to_have_attribute('aria-pressed','true')
 expect(page.locator('.gameActivityNotice')).to_be_empty()
 page.reload(wait_until='domcontentloaded')
 expect(action).to_contain_text('Added · Public')
 expect(page.locator('.gameActivityNotice')).to_be_empty()
 # A saved badge remains selected after returning, but can be removed with one tap.
 action.click()
 expect(action).to_have_attribute('aria-pressed','false')
 expect(page.locator('.gameActivityNotice')).to_be_empty()
 expect(page).to_have_url(BASE+'/entertainment/title/one-piece')
 expect(action).to_have_attribute('aria-pressed','false')
 action.click()
 expect(action).to_have_attribute('aria-pressed','true')
 assert len([call for call in calls if isinstance(call,tuple) and call[1]=='POST'])==before+7
 page.goto(BASE+'/account?view=profile&section=interests&add=show%3Aone-piece',wait_until='domcontentloaded')
 expect(page.locator('.myBadgeGrid')).to_contain_text('One Piece')
 # Newly clicked title is public, but user can hide it without changing status.
 show_card=page.locator('.myBadgeCard').filter(has_text='One Piece');show_card.get_by_text('Manage badge').click();show_card.get_by_role('button',name='Hide from profile').click()
 expect(show_card.get_by_role('button',name='Show on profile')).to_be_visible()
 assert not shelves['one'][0]['visible']
 expect(page.get_by_role('heading',name='What do you enjoy?')).to_have_count(0)
 expect(page.locator('.myBadgeUnlock')).to_have_count(0)
 expect(page.locator('#myInterestSearch')).to_be_visible()
 page.get_by_label('Filter activity').select_option('show');expect(page.locator('.myBadgeGrid')).not_to_contain_text('Elden Ring')
 page.get_by_label('Filter activity').select_option('all')
 page.get_by_role('button',name='＋ Add badge').click();expect(page.locator('#myInterestSearch')).to_be_hidden()
 page.goto(BASE+'/account?view=profile',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Posts',exact=True)).to_be_visible()
 expect(page.locator('.myBadgeGrid')).to_contain_text('One Piece')
 expect(page.locator('.myBadgeCard').filter(has_text='One Piece')).to_contain_text('Private')
 expect(page.locator('.myBadgeGrid')).to_contain_text('Elden Ring')
 expect(page.locator('.myProfileTabs,.myProfileBadgeStrip,.earningsHero,.earningsHome')).to_have_count(0)
 expect(page.locator('#myInterestSearch')).to_be_hidden()
 original_rows=shelves['one'][:]
 shelves['one'] += [{**game,'key':'game:sample-'+str(i),'name':'Fixture game '+str(i),'status':'Played','visible':False} for i in range(4)]
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('.myBadgeCard')).to_have_count(4)
 expect(page.get_by_role('heading',name='Posts',exact=True)).to_be_visible()
 page.get_by_role('button',name='Show all 6 badges',exact=False).click()
 expect(page.locator('.myBadgeCard')).to_have_count(6)
 page.get_by_role('button',name='Show fewer badges',exact=False).click()
 expect(page.locator('.myBadgeCard')).to_have_count(4)
 shelves['one']=original_rows
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('.myBadgeCard')).to_have_count(2)
 for w in [320,390,768,1366]:
  page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844});page.evaluate('scrollTo(0,0)');page.screenshot(path='/tmp/aempy-my-profile-interests.png')
 page.goto(BASE+'/game/1245620',wait_until='domcontentloaded')
 expect(page.locator('.gameLogActivity')).to_contain_text('Added · Public')
 expect(page.locator('.gameLogActivity')).to_have_attribute('aria-pressed','true')
 emblem=page.locator('.gameLogActivity .activityEmblem');expect(emblem).to_have_attribute('data-emblem-key','game:1245620');assert emblem.evaluate("el=>el.style.getPropertyValue('--badge-hue')")!=show_hue
 expect(emblem.locator('img')).to_have_count(1)
 session(page,'two')
 expect(page.locator('.gameLogActivity')).to_contain_text('Join community · Public')
 page.emulate_media(reduced_motion='reduce')
 page.locator('.gameLogActivity').click()
 expect(page.locator('.gameLogActivity')).to_have_attribute('aria-pressed','true')
 expect(page.locator('.gameActivityNotice')).to_be_empty()
 assert page.locator('.gameLogActivity').evaluate("el=>getComputedStyle(el).animationName")=='none'
 expect(page.locator('.activityStarBurst')).to_have_count(0)
 assert shelves['two'][0]['status']=='Played' and shelves['two'][0]['visible']
 assert shelves['one'][1]['status']=='Completed' and shelves['one'][1]['visible']
 page.locator('.gameLogActivity').focus();page.keyboard.press('Space')
 expect(page.locator('.gameLogActivity')).to_have_attribute('aria-pressed','false')
 expect(page.locator('.gameActivityNotice')).to_be_empty()
 assert not shelves['two']
 expect(page.locator('.gameLogActivity')).to_have_attribute('aria-pressed','false')
 assert shelves['one'][1]['status']=='Completed'
 session(page,'one')
 page.goto(BASE+'/profile/'+profile+'#profileInterests',wait_until='domcontentloaded')
 expect(page.locator('#interestPublic .memberPrivateBadges')).to_contain_text('One Piece')
 private=page.locator('#interestPublic .memberPrivateBadges .memberBadge').filter(has_text='One Piece')
 expect(private).to_contain_text('Private · only you');private.get_by_role('button',name='Show on profile').click()
 expect(page.locator('#interestPublic .memberPrivateBadges')).to_have_count(0)
 shared=page.locator('#interestPublic .memberBadge').filter(has_text='One Piece');expect(shared).to_contain_text('Public')
 shared.get_by_role('button',name='Hide from profile').click()
 expect(page.locator('#interestPublic .memberPrivateBadges')).to_contain_text('One Piece')
 page.goto(BASE+'/game/1245620',wait_until='domcontentloaded')
 session(page,None)
 expect(page.locator('.gameLogActivity')).to_contain_text('Public badge joins community')
 page.locator('.gameLogActivity').click()
 expect(page.get_by_role('heading',name='Sign in',exact=True)).to_be_visible(timeout=25000)
 shelves['two']=[]
 session(page,'two');page.goto(BASE+'/profile/'+profile,wait_until='domcontentloaded')
 page.get_by_role('tab',name='Activity').click();expect(page.locator('#interestPublic')).to_contain_text('Elden Ring');expect(page.locator('#interestPublic')).not_to_contain_text('One Piece')
 page.get_by_role('button',name='Send invitation').click();expect(page.locator('#interestInvite')).to_contain_text('Invitation sent')
 assert calls[-1]['action']=='invite'
 page.goto(BASE+'/interests?people=game%3A1245620',wait_until='domcontentloaded')
 expect(page.locator('#interestPeopleList')).to_contain_text('Test creator')
 page.locator('#interestPeopleList').get_by_role('link',name='View profile').click();expect(page.locator('#interestPublic')).to_contain_text('Elden Ring')
 page.goto(BASE+'/interests',wait_until='domcontentloaded')
 expect(page).to_have_url(BASE+'/account?view=profile&section=interests')
 expect(page.get_by_text('No titles here yet')).to_be_visible(timeout=25000)
 session(page,'one');page.reload(wait_until='domcontentloaded');expect(page.locator('.myBadgeGrid')).to_contain_text('Elden Ring')
 card=page.locator('.myBadgeCard').filter(has_text='Elden Ring');card.get_by_text('Manage badge').click()
 card.get_by_role('button',name='Hide from profile').click();expect(card).to_contain_text('Private')
 other=page.locator('.myBadgeCard').filter(has_text='One Piece');other.get_by_text('Manage badge').click()
 other.get_by_role('button',name='Remove One Piece').click();expect(page.locator('.myBadgeGrid')).not_to_contain_text('One Piece')
 session(page,None);page.reload(wait_until='domcontentloaded');expect(page.get_by_role('heading',name='Sign in',exact=True)).to_be_visible(timeout=25000);expect(page.locator('.myBadgeGrid')).to_have_count(0)
 assert not errors,errors
 browser.close()
print('Interest library browser passed: deep link, search/add, status, visibility, opt-in, filters, profile privacy, invite, matching social discovery, remove, logout, responsive layout.')
