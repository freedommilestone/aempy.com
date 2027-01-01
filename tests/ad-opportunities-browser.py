"""Synthetic advertiser fixtures, no real payments or accounts."""
import os,time,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
packages=[{'quantity':2500,'priceCents':1500,'cpmCents':600},{'quantity':1000,'priceCents':700,'cpmCents':700},{'quantity':250,'priceCents':200,'cpmCents':800}]
model={'asOf':'2027-01-01T12:00:00Z','historyComplete':False,'auction':False,'placements':[{'kind':'game','label':'Discover game sponsorship','checkoutAvailable':False,'activeCampaigns':None},{'kind':'boost','label':'Home feed post boost','checkoutAvailable':False,'activeCampaigns':None}],'packages':packages,'comments':[],'videos':[],'commentSample':0,'commentPartial':False}
calls=[]
def api(route):
 act=route.request.post_data_json['action'];calls.append(act)
 if act=='read':return route.fulfill(json={'drafts':[],'reviews':[],'delivery':[],'plans':{'250':200,'1000':700,'2500':1500},'legacyDraft':None,'historyComplete':False,'gameCheckoutAvailable':False})
 if act=='opportunities':return route.fulfill(json=model)
 raise AssertionError('Unexpected write '+act)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/ads/api',api)
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'displayName':'Fixture','username':'fixture'}}))
 page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 page.goto(BASE+'/ads',wait_until='domcontentloaded')
 expect(page.locator('#adsGate')).to_be_visible();assert not calls
 page.evaluate("([key,s])=>{localStorage.setItem(key,JSON.stringify(s));dispatchEvent(new StorageEvent('storage',{key}))}",[KEY,{'access_token':'fake','user':{'id':'fake-user'},'expires_at':int(time.time())+3600}])
 expect(page.locator('#oppCards .opportunityCard')).to_have_count(2)
 expect(page.locator('#oppCards')).to_contain_text('$6.00')
 expect(page.locator('#oppCards')).to_contain_text('$2.00')
 expect(page.locator('#oppState')).to_contain_text('competition is unknown')
 page.screenshot(path='/tmp/aempy-opportunities-empty-mobile.png',full_page=True)
 page.locator('[data-opportunity=comments]').click();expect(page.locator('#oppState')).to_contain_text('No qualifying')
 page.locator('[data-opportunity=videos]').click();expect(page.locator('#oppState')).to_contain_text('No videos meet')
 model['videos']=[{'kind':'video','signal':'Verified like growth','title':'A growing gaming guide','creator':'Creator','topic':'Elden Ring','href':'/watch/Video000001','recent':15,'prior':5,'growthPercent':200}]
 model['comments']=[{'kind':'comment','signal':'Below peer asking prices','title':'A useful game guide','creator':'Creator','topic':'Elden Ring','href':'/watch/Video000002','priceCents':100,'peerMedianCents':300,'recentPaidComments':4,'recent':4}]
 model['commentSample']=6
 page.locator('#oppRefresh').click()
 expect(page.locator('#oppCards')).to_contain_text('+200%')
 expect(page.locator('#oppCards')).to_contain_text('15 vs 5')
 page.screenshot(path='/tmp/aempy-opportunities-growth-mobile.png',full_page=True)
 page.get_by_role('button',name='Plan boost',exact=True).click()
 expect(page.locator('#adsEditor')).to_be_visible()
 expect(page.locator('#adUrl')).to_have_value('https://www.aempy.com/watch/Video000001')
 expect(page.locator('input[name=package][value="250"]')).to_be_checked()
 page.locator('#adCancel').click()
 page.locator('[data-opportunity=comments]').click()
 expect(page.locator('#oppCards')).to_contain_text('$1.00')
 expect(page.locator('#oppCards')).to_contain_text('$3.00 peer median')
 page.get_by_role('button',name='Plan comment',exact=True).click()
 expect(page.locator('#adUrl')).to_have_value('https://www.aempy.com/watch/Video000002')
 expect(page.locator('#adPitch')).to_have_value('')
 page.locator('#adCancel').click()
 for w in (320,390,768,1280):
  page.set_viewport_size({'width':w,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.screenshot(path='/tmp/aempy-opportunities-comments-desktop.png',full_page=True)
 page.evaluate("(key)=>{localStorage.removeItem(key);dispatchEvent(new StorageEvent('storage',{key}))}",KEY)
 expect(page.locator('#adsGate')).to_be_visible();expect(page.locator('#adsWorkspace')).to_be_hidden()
 assert set(calls)=={'read','opportunities'},calls
 browser.close()
print('Opportunity tabs, cold-start disclosure, real-price display, growth and comment presets, responsive layout and auth isolation passed.')
