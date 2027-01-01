"""Local dashboard browser exercise with synthetic accounts and confirmed-receipt fixture.
No payment API, production account or real advertising spend is used."""
import os,time,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
states={'one':[],'two':[]}
calls=[]
legacy={'kind':'game','title':'My old campaign','sponsor':'Old Studio','pitch':'An adventure','url':'https://studio.itch.io/adventure','theme':'night','quantity':'250'}
def api(route):
 token=route.request.headers.get('authorization','').replace('Bearer ','')
 data=route.request.post_data_json;act=data['action'];calls.append((token,act))
 if token=='teen':return route.fulfill(status=403,json={'error':'Advertising requires an adult account.'})
 if token not in states:return route.fulfill(status=401,json={'error':'Sign in first.'})
 rows=states[token]
 if act=='opportunities':
  return route.fulfill(json={'asOf':'2027-01-01T00:00:00Z','historyComplete':False,'auction':False,'placements':[{'kind':'game','label':'Discover game sponsorship','checkoutAvailable':False,'activeCampaigns':None},{'kind':'boost','label':'Home feed post boost','checkoutAvailable':False,'activeCampaigns':None}],'packages':[{'quantity':2500,'priceCents':1500,'cpmCents':600},{'quantity':1000,'priceCents':700,'cpmCents':700},{'quantity':250,'priceCents':200,'cpmCents':800}],'comments':[],'videos':[],'commentSample':0,'commentPartial':False})
 if act=='read':
  return route.fulfill(json={'drafts':rows,'delivery':[{'id':'receipt','kind':'game','title':'Confirmed sample','total':250,'delivered':20,'remaining':230,'paidCents':200,'clicks':4}] if token=='one' else [],'plans':{'250':200,'1000':700,'2500':1500},'legacyDraft':legacy if token=='one' else None,'historyComplete':False,'gameCheckoutAvailable':False})
 assert act in ['create','edit','archive','restore'],act
 existing=next((r for r in rows if r['id']==data['id']),None)
 if act=='create':
  assert existing is None
  row={**data['draft'],'id':data['id'],'createdAt':int(time.time()*1000),'updatedAt':int(time.time()*1000),'version':1,'archived':False}
  rows.insert(0,row)
 else:
  assert existing and existing['version']==data['version']
  row={**existing,**(data.get('draft') or {}),'version':existing['version']+1,'archived':act=='archive' or existing['archived'] and act!='restore'}
  rows[rows.index(existing)]=row
 return route.fulfill(json={'draft':row})
def change(page,token):
 page.evaluate("""([key,token])=>{if(token)localStorage.setItem(key,JSON.stringify({access_token:token,user:{id:token},expires_at:Math.floor(Date.now()/1000)+3600}));else localStorage.removeItem(key);window.dispatchEvent(new StorageEvent('storage',{key}))}""",[KEY,token])
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/ads/api',api)
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'username':'fixture','displayName':'Fixture'}}))
 page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 page.goto(BASE+'/ads?new=game',wait_until='domcontentloaded')
 expect(page.locator('#adsGate')).to_be_visible()
 expect(page.locator('#adsSignIn')).to_have_attribute('href','/account?returnTo=%2Fads%3Fnew%3Dgame')
 assert not calls
 change(page,'one')
 expect(page.locator('#adsEditor')).to_be_visible()
 expect(page.locator('#adTitle')).to_be_visible()
 page.locator('#adTitle').fill('New indie title')
 page.locator('#adSponsor').fill('Indie Studio')
 page.locator('#adUrl').fill('https://indie.itch.io/game')
 page.locator('#adPitch').fill('Explore a colorful world.')
 page.locator('input[name=package][value="1000"]').check()
 expect(page.locator('#adPreviewTitle')).to_have_text('New indie title')
 expect(page.locator('#adPreviewLabel')).to_have_text('Ad · Indie Studio')
 page.screenshot(path='/tmp/aempy-ad-editor-mobile.png',full_page=True)
 page.locator('#adSave').click()
 expect(page.locator('#adsWorkspace')).to_be_visible()
 expect(page.locator('#adsList')).to_contain_text('New indie title')
 expect(page.locator('#adsStatus')).to_contain_text('No ad has been run')
 expect(page.locator('#adsPaid')).to_have_text('1')
 expect(page.locator('#adsImpressions')).to_have_text('20')
 expect(page.locator('#adsClicks')).to_have_text('4')
 expect(page.locator('#adsSpend')).to_have_text('$2.00')
 expect(page.locator('#adsHistoryNote')).to_be_visible()
 assert states['one'][0]['quantity']=='1000'
 page.screenshot(path='/tmp/aempy-ad-dashboard-mobile.png',full_page=True)
 row=page.locator('.adsRow',has_text='New indie title')
 row.get_by_role('button',name='Edit').click()
 expect(page.locator('#adTitle')).to_have_value('New indie title')
 page.locator('#adTitle').fill('Renamed campaign');page.locator('#adSave').click()
 expect(page.locator('#adsList')).to_contain_text('Renamed campaign')
 page.locator('.adsRow',has_text='Renamed campaign').get_by_role('button',name='Archive').click()
 expect(page.locator('#adsList')).not_to_contain_text('Renamed campaign')
 page.locator('[data-ad-filter=archived]').click()
 expect(page.locator('#adsList')).to_contain_text('Renamed campaign')
 page.get_by_role('button',name='Restore',exact=True).click()
 expect(page.locator('#adsEmpty')).to_be_visible()
 page.locator('[data-ad-filter=all]').click();expect(page.locator('#adsList')).to_contain_text('Renamed campaign')
 page.locator('#adsImport').click();expect(page.locator('#adTitle')).to_have_value('My old campaign')
 page.locator('#adSave').click();expect(page.locator('#adsList')).to_contain_text('My old campaign')
 expect(page.locator('#adsLegacy')).to_be_hidden()
 page.locator('#newCampaign').click();page.locator('[data-ad-kind=entertainment]').click()
 expect(page.locator('#adPackageField')).to_be_hidden()
 page.locator('#adTitle').fill('Anime pilot');page.locator('#adSponsor').fill('AI Studio');page.locator('#adUrl').fill('https://studio.com/pilot');page.locator('#adPitch').fill('An original episode');page.locator('#adSave').click()
 expect(page.locator('#adsList')).to_contain_text('Anime pilot')
 page.goto(BASE+'/ads',wait_until='domcontentloaded')
 expect(page.locator('#adsList')).to_contain_text('Anime pilot')
 for width in (320,390,768,1280):
  page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.screenshot(path='/tmp/aempy-ad-dashboard-desktop.png',full_page=True)
 page.set_viewport_size({'width':390,'height':844})
 page.locator('.mobileProfileTrigger').click();expect(page.locator('#mobileAccountDrawer a[href="/ads"]')).to_be_visible();page.keyboard.press('Escape')
 change(page,'two')
 expect(page.locator('#adsPaid')).to_have_text('0')
 expect(page.locator('#adsEmpty')).to_be_visible()
 expect(page.locator('#adsList')).not_to_contain_text('Anime pilot')
 change(page,None);expect(page.locator('#adsGate')).to_be_visible();expect(page.locator('#adsWorkspace')).to_be_hidden()
 change(page,'teen');expect(page.locator('#adsRestricted')).to_be_visible();expect(page.locator('#adsWorkspace')).to_be_hidden()
 assert not errors,errors
 assert set(act for _,act in calls)<= {'read','opportunities','create','edit','archive','restore'}
 b.close()
print('Ads dashboard browser: sign in return, creative preview, packages, delivery metric display, draft edit/archive/restore, legacy import, reload, responsive layouts, account isolation and age gate passed.')
