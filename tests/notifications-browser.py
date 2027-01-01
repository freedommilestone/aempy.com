"""Local browser checks for the notification inbox and bell. No live writes."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
now=int(time.time()*1000)
items=[
 {'id':'a'*64,'kind':'engagement','type':'like','title':'Game guide','message':'2 people liked your post.','href':'/watch/FYH9n37B7Yw','at':now-1000,'count':2,'unread':True},
 {'id':'b'*64,'kind':'communities','type':'community-reply','title':'Indie Devs','message':'1 new reply in your community.','href':'/communities/indie-devs','at':now-2000,'count':1,'direct':True,'unread':True},
 {'id':'c'*64,'kind':'engagement','type':'save','title':'My guide','message':'Your post reached 3 total saves. Saver identities are private.','href':'/watch/FYH9n37B7Yw','at':now-2*86400000,'count':3,'unread':False},
 {'id':'e'*64,'kind':'mentions','type':'mention','title':'A new public post','message':'Creator D mentioned you in a post.','href':'/watch/Example0001','at':now-3*86400000,'count':1,'direct':True,'unread':False,'actor':{'name':'Creator D','username':'creator_d','avatar':'https://external.invalid/track.jpg'}}
]
prefs={'follows':True,'engagement':True,'comments':True,'communities':True,'mentions':True}
calls=[]
def mock(route):
 d=route.request.post_data_json;calls.append(d)
 if route.request.headers.get('authorization')=='Bearer other-token':
  return route.fulfill(json={'unread':1,'preferences':prefs,'through':now,**({} if d.get('summary') else {'items':[{'id':'d'*64,'kind':'follows','type':'profile-follow','title':'Other account activity','message':'A new follower','href':'/account','at':now,'unread':True}]})})
 if d['action']=='mark':
  for item in items:
   if item['id']==d['id']:item['unread']=False
 elif d['action']=='markAll':
  for item in items:item['unread']=False
 elif d['action']=='preferences':
  prefs.update(d['preferences'])
 current=[x for x in items if prefs[x['kind']]]
 data={'unread':sum(x['unread'] for x in current),'preferences':prefs,'through':now}
 if not d.get('summary'):data['items']=current
 route.fulfill(json=data)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/notifications/api',mock)
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'guest'}))
 page.goto(BASE+'/notifications',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Sign in to see your notifications.')).to_be_visible()
 expect(page.locator('.noticeBell')).to_be_hidden()
 assert not calls,'Guest sent private notification request'
 token={'user':{'id':'test-account'},'expires_at':int(time.time())+3600,'access_token':'mock-token'}
 page.evaluate("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(token))+")")
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#noticeList .noticeRow')).to_have_count(4)
 expect(page.locator('#noticeOptionsPanel')).to_be_hidden()
 expect(page.locator('.noticeDay')).to_have_count(0)
 expect(page.locator('.noticeMobileTitle')).to_be_visible()
 expect(page.locator('#noticeOptions')).to_be_visible()
 expect(page.locator('header .brand')).to_be_hidden()
 expect(page.locator('.noticeTabs button')).to_have_count(3)
 page.locator('#noticeMentions').click()
 expect(page.locator('#noticeList .noticeRow')).to_have_count(2)
 expect(page.locator('#noticeList')).to_contain_text('Indie Devs')
 expect(page.locator('#noticeList')).to_contain_text('@creator_d')
 expect(page.locator('.noticeActorAvatar img')).to_have_count(0)
 page.locator('#noticeAll').click()
 # Simulated touch gestures use the same handlers as mobile swipes and refresh.
 def swipe(dx,dy):
  page.evaluate("""([dx,dy])=>{const target=document.querySelector('.noticeTarget');const initial=new Touch({identifier:1,target,clientX:160,clientY:140});const end=new Touch({identifier:1,target,clientX:160+dx,clientY:140+dy});target.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[initial]}));target.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[end]}))}""",[dx,dy])
 swipe(-100,0)
 expect(page.locator('#noticeMentions')).to_have_attribute('aria-pressed','true')
 swipe(100,0)
 expect(page.locator('#noticeAll')).to_have_attribute('aria-pressed','true')
 count_before=len(calls);swipe(0,100)
 page.wait_for_timeout(300)
 assert len(calls)>count_before and calls[-1]['action']=='read'
 expect(page.locator('#noticeCount')).to_have_text('2')
 expect(page.locator('.noticeBell')).to_be_hidden()
 expect(page.locator('.postBottomNav a[href="/notifications"] .mobileNoticeBadge')).to_have_text('2')
 expect(page.locator('.postBottomNav a[href="/notifications"]')).to_have_attribute('aria-current','page')
 expect(page.locator('.postBottomNav a[href="/notifications"]')).to_have_attribute('aria-label','Notifications, 2 unread')
 expect(page.locator('header .menu')).to_be_hidden()
 expect(page.locator('header .search')).to_be_hidden()
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),('inbox',width)
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-notification-mobile.png',full_page=True)
 page.locator('#noticeUnread').click()
 expect(page.locator('#noticeList .noticeRow')).to_have_count(2)
 page.get_by_role('button',name='Mark Game guide as read').click()
 expect(page.locator('#noticeCount')).to_have_text('1')
 expect(page.locator('#noticeList .noticeRow')).to_have_count(1)
 page.locator('#noticeAll').click()
 expect(page.locator('#noticeList .noticeRow')).to_have_count(4)
 page.locator('#noticeOptions').click()
 expect(page.locator('#noticeOptionsPanel')).to_be_visible()
 page.locator('#noticeKind').select_option('communities')
 expect(page.locator('#noticeOptions')).to_have_attribute('data-filtered','')
 expect(page.locator('#noticeList .noticeRow')).to_have_count(1)
 page.get_by_text('Notification preferences',exact=True).click()
 page.locator('#noticePrefs input[name=communities]').uncheck()
 page.get_by_role('button',name='Save preferences').click()
 expect(page.locator('#noticeEmpty')).to_be_visible()
 expect(page.locator('#noticeCount')).to_have_text('0')
 page.locator('#noticePrefs input[name=communities]').check()
 page.get_by_role('button',name='Save preferences').click()
 expect(page.locator('#noticeCount')).to_have_text('1')
 page.get_by_role('button',name='Mark all as read').click()
 expect(page.locator('#noticeCount')).to_have_text('0')
 assert any(d['action']=='mark' and d['id']=='a'*64 and d['at']==items[0]['at'] for d in calls)
 assert any(d['action']=='markAll' and d['through']==now for d in calls)
 page.locator('#noticeKind').select_option('')
 page.keyboard.press('Escape')
 expect(page.locator('#noticeOptionsPanel')).to_be_hidden()
 # Home bell shows current unread state and leads to private inbox.
 items[0]['unread']=True
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.locator('header .noticeBell')).to_have_attribute('href','/notifications')
 expect(page.locator('.homeBottomNav a[href="/notifications"] .mobileNoticeBadge')).to_have_text('1')
 expect(page.locator('header .noticeBell')).to_be_hidden()
 expect(page.locator('#homeRefresh')).to_be_hidden()
 expect(page.locator('header .menu')).to_be_hidden()
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),('home',width)
 expect(page.locator('header .noticeBell')).to_be_visible()
 expect(page.locator('header .noticeBell .noticeBadge')).to_have_text('1')
 page.locator('header .noticeBell').click()
 expect(page).to_have_url(BASE+'/notifications')
 expect(page.locator('#noticeCount')).to_have_text('1')
 page.locator('[data-notice-open="'+items[0]['id']+'"]').click()
 expect(page).to_have_url(BASE+'/watch/FYH9n37B7Yw')
 assert not items[0]['unread']
 # A long timeline incrementally loads more rows, not a pile of cards.
 additional=[{'id':str(i).zfill(64),'kind':'engagement','type':'like','title':'Older notification '+str(i),'message':'1 person liked your post.','href':'/watch/FYH9n37B7Yw','at':now-4*86400000-i*60000,'count':1,'unread':False} for i in range(1,66)]
 items.extend(additional)
 page.goto(BASE+'/notifications',wait_until='domcontentloaded')
 expect(page.locator('#noticeList .noticeRow')).to_have_count(30)
 expect(page.locator('#noticeMore')).to_be_visible()
 page.locator('#noticeMore').scroll_into_view_if_needed()
 # Infinite-scroll sentinel loads another page automatically; the button
 # remains as an accessible fallback when IntersectionObserver is absent.
 expect(page.locator('#noticeList .noticeRow')).to_have_count(60)
 page.locator('#noticeMore').scroll_into_view_if_needed()
 expect(page.locator('#noticeList .noticeRow')).to_have_count(69)
 expect(page.locator('#noticeMore')).to_be_hidden()
 del items[-len(additional):]
 # An account switch must remove the old account's notification text from the DOM.
 page.goto(BASE+'/notifications',wait_until='domcontentloaded')
 expect(page.locator('#noticeList')).to_contain_text('Game guide')
 other={**token,'user':{'id':'other-account'},'access_token':'other-token'}
 page.evaluate("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(other))+");window.dispatchEvent(new StorageEvent('storage',{key:'sb-fyiygeejsylbthfcddgi-auth-token'}))")
 expect(page.locator('#noticeList')).to_contain_text('Other account activity')
 expect(page.locator('#noticeList')).not_to_contain_text('Game guide')
 page.evaluate("localStorage.removeItem('sb-fyiygeejsylbthfcddgi-auth-token');window.dispatchEvent(new StorageEvent('storage',{key:'sb-fyiygeejsylbthfcddgi-auth-token'}))")
 expect(page.locator('#noticeSignedOut')).to_be_visible()
 expect(page.locator('#noticeList')).to_be_empty()
 expect(page.locator('#noticeOptions')).to_be_hidden()
 assert not errors,errors
 b.close()
 print('Notification browser passed: signed-out privacy, badge, responsive inbox, filters, synced read, settings, home navigation and open post.')
