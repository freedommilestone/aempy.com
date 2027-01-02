"""Local mocked avatar navigation checks. No production requests or real accounts."""
import io,json,os,time
from PIL import Image
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
key='sb-fyiygeejsylbthfcddgi-auth-token'
rev='aempy-profile-revision'
photo='/profile-avatar/'+'a'*64+'?v=1'
photo2='/profile-avatar/'+'a'*64+'?v=2'
other_photo='/profile-avatar/'+'b'*64+'?v=2'
profile={'username':'player','displayName':'Jake Example','publicId':'a'*64,'avatarUrl':photo}
current={'profile':profile,'status':200}
calls=[];images=[];credit_calls=[];count_calls=[]
counts={'following':5,'followers':7,'followersLowerBound':False}
def count_api(route):
 count_calls.append(route.request.headers.get('authorization'));route.fulfill(json=counts)
def credit_api(route):
 credit_calls.append(route.request.headers.get('authorization'));route.fulfill(json={'availableCredits':0,'mode':'demo_only','checkoutAvailable':False})
avatar=io.BytesIO()
Image.new('RGB',(192,192),'#527961').save(avatar,format='JPEG')
def mock(body):
 return lambda route:route.fulfill(json=body)
def profile_api(route):
 calls.append(route.request.headers.get('authorization'))
 route.fulfill(status=current['status'],json={'profile':current['profile']})
def photo_api(route):
 images.append(route.request.url)
 if route.request.url.endswith('v=3'):route.fulfill(status=404,body='')
 else:route.fulfill(body=avatar.getvalue(),content_type='image/jpeg')
def store(page,value):
 page.evaluate("""([k,v])=>{v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));window.dispatchEvent(new StorageEvent('storage',{key:k}))}""",[key,value])
def revised(page):
 page.evaluate("(key)=>{localStorage.setItem(key,String(Date.now()));window.dispatchEvent(new StorageEvent('storage',{key}))}",rev)
session={'access_token':'fake-one','user':{'id':'first-test-account'},'expires_at':int(time.time())+3600}
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/profiles',profile_api)
 page.route(BASE+'/profiles/social',lambda r:r.fulfill(json={'following':3,'followers':7,'people':[{'channelKey':'member-channel'}]}))
 page.route(BASE+'/credits/balance',credit_api)
 page.route(BASE+'/profiles/connection-counts',count_api)
 page.route(BASE+'/profile-avatar/**',photo_api)
 page.route(BASE+'/profile/'+'a'*64,lambda r:r.fulfill(content_type='text/html',body='<h1>First account public profile</h1>'))
 page.route(BASE+'/profile/'+'b'*64,lambda r:r.fulfill(content_type='text/html',body='<h1>Second account public profile</h1>'))
 for endpoint,body in {'age':{'status':'guest'},'videos':[],'timeline':{'me':'guest','following':['private-collection'],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[{'channel':'member-channel','following':True},{'channel':'source','following':True}]},'boosts':{'active':[],'plans':{}},'viewers':{},'comments':{'ageRestricted':True},'notifications/api':{'unread':0},'preferences':{'preferences':{'completed':True},'signals':{}}}.items():
  page.route(BASE+'/'+endpoint+'*',mock(body))
 page.goto(BASE+'/',wait_until='domcontentloaded')
 link=page.locator('.mobileProfileTrigger')
 expect(link.locator('svg')).to_be_visible();expect(link.locator('.mobileAccountAvatar')).to_be_hidden()
 assert not calls and not count_calls
 expect(page.locator('.drawerIdentity')).not_to_have_attribute('href',__import__('re').compile('.+'))
 store(page,session)
 expect(link.locator('.mobileAccountAvatar img')).to_be_visible()
 expect(link.locator('svg')).to_be_hidden()
 assert calls[-1]=='Bearer fake-one'
 expect(page.locator('.drawerConnections a[href="/following"] strong')).to_have_text('5')
 assert 1<=len(count_calls)<=2 and set(count_calls)=={'Bearer fake-one'},count_calls
 page.wait_for_function("()=>{const e=document.querySelector('.mobileProfileTrigger .mobileAccountAvatar img');return e?.complete&&e.naturalWidth>0}")
 # On a signed-in hard navigation, deliberately delay BOTH profile identity
 # and image bytes. Neither guest silhouette nor initials may paint.
 page.add_init_script("""window.wrongAvatarFrame=false;function avatarFrame(){const trigger=document.querySelector('.mobileProfileTrigger');const visible=e=>e&&e.getBoundingClientRect().width>0&&getComputedStyle(e).visibility==='visible'&&getComputedStyle(e).display!=='none';if(trigger&&visible(trigger)&&(visible(trigger.querySelector('svg'))||(visible(trigger.querySelector('.mobileAccountInitial'))&&!trigger.querySelector('img')?.naturalWidth)))window.wrongAvatarFrame=true;requestAnimationFrame(avatarFrame)}requestAnimationFrame(avatarFrame)""")
 for path in ['/', '/discover']:
  pending_profile=[];pending_photo=[]
  def hold_profile(route):
   if pending_profile:route.fulfill(json={'profile':profile})
   else:pending_profile.append(route)
  def hold_photo(route):
   if pending_photo:route.fulfill(body=avatar.getvalue(),content_type='image/jpeg')
   else:pending_photo.append(route)
  page.route(BASE+'/profiles',hold_profile)
  page.route(BASE+'/profile-avatar/**',hold_photo)
  page.goto(BASE+path,wait_until='domcontentloaded')
  expect(link).to_have_attribute('data-avatar-state','pending')
  expect(link.locator('svg')).to_be_hidden()
  expect(link.locator('.mobileAccountAvatar')).to_be_hidden()
  for _ in range(40):
   if pending_profile:break
   page.wait_for_timeout(100)
  assert pending_profile,path
  pending_profile[0].fulfill(json={'profile':profile})
  for _ in range(40):
   if pending_photo:break
   page.wait_for_timeout(100)
  assert pending_photo,path
  expect(link).to_have_attribute('data-avatar-state','pending')
  expect(link.locator('.mobileAccountInitial')).to_have_count(0)
  expect(page.locator('.drawerIdentity')).to_have_attribute('href','/profile/'+'a'*64)
  assert not page.evaluate('window.wrongAvatarFrame'),path
  pending_photo[0].fulfill(body=avatar.getvalue(),content_type='image/jpeg')
  expect(link).to_have_attribute('data-avatar-state','member')
  expect(link.locator('.mobileAccountAvatar img')).to_be_visible()
  assert not page.evaluate('window.wrongAvatarFrame'),path
  page.unroute(BASE+'/profiles',hold_profile);page.unroute(BASE+'/profile-avatar/**',hold_photo)
 # Same-account token rotation must keep the previously verified photo.
 held=[]
 def hold_refresh(route):held.append(route)
 page.route(BASE+'/profiles',hold_refresh)
 store(page,{**session,'access_token':'fake-renewed'})
 expect(link.locator('.mobileAccountAvatar img')).to_be_visible()
 expect(link.locator('svg')).to_be_hidden()
 for _ in range(40):
  if held:break
  page.wait_for_timeout(100)
 assert held
 held[0].fulfill(json={'profile':profile})
 page.unroute(BASE+'/profiles',hold_refresh)
 # Return to Home before the detail navigation test below.
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(link.locator('.mobileAccountAvatar img')).to_be_visible()
 expect(link).to_have_accessible_name('Open account menu')
 before_counts=len(count_calls)
 link.click();expect(page.locator('#mobileAccountDrawer')).to_be_visible()
 assert page.locator('.drawerConnections strong').all_text_contents()==['5','7']
 assert len(count_calls)==before_counts,'Opening drawer must not fetch fresh counts'
 expect(page.get_by_role('link',name='Saved & Collections')).to_be_visible()
 expect(page.locator('#mobileAccountTitle')).to_have_text(profile['displayName'])
 expect(page.locator('.drawerHandle')).to_have_text('@player')
 expect(page.get_by_role('link',name='View your public profile')).to_have_attribute('href','/profile/'+'a'*64)
 expect(page.locator('.mobileAccountClose')).to_be_focused()
 assert page.locator('.drawerIdentity').evaluate('e=>getComputedStyle(e).outlineStyle')=='none'
 page.keyboard.press('Shift+Tab')
 expect(page.locator('.drawerIdentity')).to_be_focused()
 assert page.locator('.drawerIdentity').evaluate('e=>getComputedStyle(e).outlineStyle')=='none'
 assert 'underline' in page.locator('#mobileAccountTitle').evaluate('e=>getComputedStyle(e).textDecorationLine')
 page.keyboard.press('Tab')
 expect(page.locator('.mobileAccountClose')).to_be_focused()

 expect(page.locator('.drawerConnections a[href="/following"] strong')).to_have_text('5')
 expect(page.locator('.drawerConnections a[href="/following?view=followers"] strong')).to_have_text('7')
 page.wait_for_function('()=>Math.abs(document.querySelector("#mobileAccountDrawer").getBoundingClientRect().left)<1')
 assert link.evaluate('e=>e.getBoundingClientRect().left<30')
 page.screenshot(path='/tmp/aempy-profile-drawer-mobile.png')
 expect(page.locator('#mobileAccountDrawer a[href="/credits"] .accountCreditBadge')).to_contain_text('0 credits')
 expect(page.locator('#mobileAccountDrawer a[href="/credits"] .accountCreditBadge')).to_contain_text('Demo only')
 assert credit_calls[-1].startswith('Bearer fake-')
 page.keyboard.press('Escape')
 link.click();assert page.locator('.drawerConnections strong').all_text_contents()==['5','7']
 assert len(count_calls)==before_counts
 # Refresh after a confirmed mutation without blanking the current figures.
 held_counts=[]
 def hold_counts(route):held_counts.append(route)
 page.route(BASE+'/profiles/connection-counts',hold_counts)
 page.evaluate('window.aempyConnectionsChanged()')
 for _ in range(40):
  if held_counts:break
  page.wait_for_timeout(100)
 assert held_counts
 assert page.locator('.drawerConnections strong').all_text_contents()==['5','7']
 counts.update(following=6,followers=8)
 held_counts[0].fulfill(json=counts)
 expect(page.locator('.drawerConnections strong').first).to_have_text('6')
 page.unroute(BASE+'/profiles/connection-counts',hold_counts)
 page.keyboard.press('Escape')
 # Cache survives a same-account navigation before a deliberately slow refresh.
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(link.locator('.mobileAccountAvatar img')).to_be_visible()
 link.click();assert page.locator('.drawerConnections strong').all_text_contents()==['6','8']
 page.keyboard.press('Escape')
 counts.update(following=5,followers=7)
 page.evaluate('window.aempyConnectionsChanged()')
 expect(page.locator('.drawerConnections strong').first).to_have_text('5')
 profile['avatarUrl']=photo2;revised(page)
 expect(link.locator('.mobileAccountAvatar img')).to_have_attribute('src',photo2)
 profile['avatarUrl']='/profile-avatar/'+'a'*64+'?v=3';revised(page)
 expect(link.locator('.mobileAccountAvatar img')).to_have_count(0)
 expect(link.locator('.mobileAccountInitial')).to_have_text('J')
 # Never follow arbitrary profile image URLs or reveal the previous account.
 profile['avatarUrl']='https://external.example/track.png';profile['displayName']='Other Viewer';profile['publicId']='b'*64;profile['username']='other_viewer'
 counts.update(following=1,followers=2)
 store(page,{**session,'access_token':'fake-two','user':{'id':'second'}})
 expect(page.locator('.drawerConnections strong').first).not_to_have_text('5')
 expect(page.locator('.drawerConnections strong').first).to_have_text('1')
 expect(link.locator('.mobileAccountInitial')).to_have_text('O')
 expect(link.locator('.mobileAccountAvatar img')).to_have_count(0)
 assert calls[-1]=='Bearer fake-two'
 expect(page.locator('.drawerIdentity')).to_have_attribute('href','/profile/'+'b'*64)
 current['status']=401;revised(page)
 expect(link.locator('svg')).to_be_visible();expect(link.locator('.mobileAccountAvatar')).to_be_hidden()
 expect(page.locator('.drawerIdentity')).not_to_have_attribute('href',__import__('re').compile('.+'))
 current['status']=200;profile['avatarUrl']=other_photo;revised(page)
 expect(link.locator('.mobileAccountAvatar img')).to_have_attribute('src',other_photo)
 # A detail page has the back arrow in the same slot; returning to
 # the original Home page restores the verified account drawer.
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(link.locator('.mobileAccountAvatar img')).to_be_visible()
 page.goto(BASE+'/watch/FYH9n37B7Yw',wait_until='domcontentloaded')
 expect(page.locator('.mobileContextBack')).to_be_visible()
 expect(page.locator('.mobileProfileTrigger')).to_be_hidden()
 page.locator('.mobileContextBack').click()
 expect(page).to_have_url(BASE+'/')
 expect(link.locator('.mobileAccountAvatar img')).to_have_attribute('src',other_photo)
 link.click();expect(page.locator('#mobileAccountDrawer')).to_be_visible()
 expect(page.locator('#mobileAccountTitle')).to_have_text(profile['displayName'])
 expect(page.locator('.drawerConnections a[href="/following"] strong')).to_have_text('1')
 # Both text targets navigate to the matching public profile.
 page.locator('#mobileAccountTitle').click();expect(page).to_have_url(BASE+'/profile/'+'b'*64)
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(link.locator('.mobileAccountAvatar')).to_be_visible();link.click()
 page.locator('.drawerHandle').click();expect(page).to_have_url(BASE+'/profile/'+'b'*64)
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(link.locator('.mobileAccountAvatar')).to_be_visible()
 store(page,None)
 expect(link.locator('.mobileAccountAvatar')).to_be_hidden();expect(link.locator('svg')).to_be_visible()
 page.reload(wait_until='domcontentloaded')
 expect(link).to_have_attribute('data-mounted','true')
 assert page.evaluate("sessionStorage.getItem('aempy-drawer-counts-v1')===null")
 link.click();expect(page.locator('.drawerIdentity')).not_to_have_attribute('href',__import__('re').compile('.+'));expect(page.locator('#mobileAccountDrawer .accountCreditBadge')).to_be_hidden();expect(page.locator('.drawerConnections')).to_be_hidden();expect(page.locator('.drawerSignIn')).to_be_visible();page.keyboard.press('Escape')
 calls_before=len(calls)
 store(page,{**session,'expires_at':int(time.time())-5})
 expect(link.locator('svg')).to_be_visible()
 assert len(calls)==calls_before
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 assert not errors,errors
 b.close()
print('Account avatar: guest icon, verified photo, revision refresh, initial fallback, invalid URLs, account switch, logout, expired token, detail navigation.')
