"""Local mocked avatar navigation checks. No production requests or real accounts."""
import io,json,os,time
from PIL import Image
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
key='sb-fyiygeejsylbthfcddgi-auth-token'
rev='aempy-profile-revision'
photo='/profile-avatar/'+'a'*64+'?v=1'
photo2='/profile-avatar/'+'a'*64+'?v=2'
profile={'username':'player','displayName':'Jake Example','publicId':'a'*64,'avatarUrl':photo}
current={'profile':profile,'status':200}
calls=[];images=[];credit_calls=[]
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
 page.route(BASE+'/profile-avatar/**',photo_api)
 for endpoint,body in {'age':{'status':'guest'},'videos':[],'timeline':{'me':'guest','following':['private-collection'],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[{'channel':'member-channel','following':True},{'channel':'source','following':True}]},'boosts':{'active':[],'plans':{}},'viewers':{},'comments':{'ageRestricted':True},'notifications/api':{'unread':0},'preferences':{'preferences':{'completed':True},'signals':{}}}.items():
  page.route(BASE+'/'+endpoint+'*',mock(body))
 page.goto(BASE+'/',wait_until='domcontentloaded')
 link=page.locator('.mobileProfileTrigger')
 expect(link.locator('svg')).to_be_visible();expect(link.locator('.mobileAccountAvatar')).to_be_hidden()
 assert not calls
 store(page,session)
 expect(link.locator('.mobileAccountAvatar img')).to_be_visible()
 expect(link.locator('svg')).to_be_hidden()
 assert calls[-1]=='Bearer fake-one'
 page.wait_for_function("()=>{const e=document.querySelector('.mobileProfileTrigger .mobileAccountAvatar img');return e?.complete&&e.naturalWidth>0}")
 expect(link).to_have_accessible_name('Open account menu')
 link.click();expect(page.locator('#mobileAccountDrawer')).to_be_visible()
 expect(page.get_by_role('link',name='Saved & Collections')).to_be_visible()
 expect(page.locator('#mobileAccountTitle')).to_have_text(profile['displayName'])
 expect(page.locator('.drawerHandle')).to_have_text('@player')
 expect(page.locator('.drawerConnections a[href="/following"] strong')).to_have_text('5')
 expect(page.locator('.drawerConnections a[href="/following?view=followers"] strong')).to_have_text('7')
 page.wait_for_function('()=>Math.abs(document.querySelector("#mobileAccountDrawer").getBoundingClientRect().left)<1')
 assert link.evaluate('e=>e.getBoundingClientRect().left<30')
 page.screenshot(path='/tmp/aempy-profile-drawer-mobile.png')
 expect(page.locator('#mobileAccountDrawer a[href="/credits"] .accountCreditBadge')).to_contain_text('0 credits')
 expect(page.locator('#mobileAccountDrawer a[href="/credits"] .accountCreditBadge')).to_contain_text('Demo only')
 assert credit_calls[-1].startswith('Bearer fake-')
 page.keyboard.press('Escape')
 profile['avatarUrl']=photo2;revised(page)
 expect(link.locator('.mobileAccountAvatar img')).to_have_attribute('src',photo2)
 profile['avatarUrl']='/profile-avatar/'+'a'*64+'?v=3';revised(page)
 expect(link.locator('.mobileAccountAvatar img')).to_have_count(0)
 expect(link.locator('.mobileAccountInitial')).to_have_text('J')
 # Never follow arbitrary profile image URLs or reveal the previous account.
 profile['avatarUrl']='https://external.example/track.png';profile['displayName']='Other Viewer'
 store(page,{**session,'access_token':'fake-two','user':{'id':'second'}})
 expect(link.locator('.mobileAccountInitial')).to_have_text('O')
 expect(link.locator('.mobileAccountAvatar img')).to_have_count(0)
 assert calls[-1]=='Bearer fake-two'
 current['status']=401;revised(page)
 expect(link.locator('svg')).to_be_visible();expect(link.locator('.mobileAccountAvatar')).to_be_hidden()
 current['status']=200;profile['avatarUrl']=photo2;revised(page)
 expect(link.locator('.mobileAccountAvatar img')).to_have_attribute('src',photo2)
 page.goto(BASE+'/watch/FYH9n37B7Yw',wait_until='domcontentloaded')
 link=page.locator('.mobileProfileTrigger')
 expect(link.locator('.mobileAccountAvatar img')).to_have_attribute('src',photo2)
 link.click();expect(page.locator('#mobileAccountDrawer')).to_be_visible()
 expect(page.get_by_role('link',name='Saved & Collections')).to_be_visible()
 expect(page.locator('#mobileAccountTitle')).to_have_text(profile['displayName'])
 expect(page.locator('.drawerHandle')).to_have_text('@player')
 expect(page.locator('.drawerConnections a[href="/following"] strong')).to_have_text('5')
 expect(page.locator('.drawerConnections a[href="/following?view=followers"] strong')).to_have_text('7')
 page.wait_for_function('()=>Math.abs(document.querySelector("#mobileAccountDrawer").getBoundingClientRect().left)<1')
 assert link.evaluate('e=>e.getBoundingClientRect().left<30')
 page.screenshot(path='/tmp/aempy-profile-drawer-mobile.png')
 expect(page.locator('#mobileAccountDrawer a[href="/credits"] .accountCreditBadge')).to_contain_text('0 credits')
 expect(page.locator('#mobileAccountDrawer a[href="/credits"] .accountCreditBadge')).to_contain_text('Demo only')
 assert credit_calls[-1].startswith('Bearer fake-')
 page.keyboard.press('Escape')
 store(page,None)
 expect(link.locator('.mobileAccountAvatar')).to_be_hidden();expect(link.locator('svg')).to_be_visible()
 link.click();expect(page.locator('#mobileAccountDrawer .accountCreditBadge')).to_be_hidden();expect(page.locator('.drawerConnections')).to_be_hidden();expect(page.locator('.drawerSignIn')).to_be_visible();page.keyboard.press('Escape')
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
