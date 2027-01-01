"""Local synthetic practice auction, no payment or live inventory."""
import os,time,json
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
now=int(time.time()*1000)
roundid='2027-01-04'
round={'id':roundid,'closesAt':now+86400000,'endsAt':now+8*86400000,'reserve':200,'maxOffer':50000,'increment':100,'slots':3}
states={'alpha':[],'beta':[]};calls=[]
def api(route):
 token=route.request.headers.get('authorization','').replace('Bearer ','');d=route.request.post_data_json;action=d['action'];calls.append((token,action))
 if token=='teen':return route.fulfill(status=403,json={'error':'Adult account required'})
 if token not in states:return route.fulfill(status=401,json={'error':'Sign in'})
 rows=states[token]
 if action=='auction-read':
  return route.fulfill(json={'mode':'nonbinding-preview','serverNow':int(time.time()*1000),'round':round,'lots':[{'lot':'game','approved':0,'slots':3,'reserve':200},{'lot':'entertainment','approved':1,'slots':3,'reserve':200}],'bids':rows,'paymentAvailable':False})
 old=next((r for r in rows if r['lot']==d['lot']),None)
 if action=='auction-submit':
  assert d['nonbinding'] is True;assert d['version']==(old['version'] if old else 0)
  row={'id':('a' if d['lot']=='game' else 'b')*36,'lot':d['lot'],'round':roundid,'creative':d['creative'],'maxCents':d['maxCents'],'version':d['version']+1,'review':'pending','note':'','updatedAt':int(time.time()*1000)}
  if old:rows.remove(old)
  rows.append(row)
 elif action=='auction-withdraw':
  assert old and d['version']==old['version'];old['review']='withdrawn';old['version']+=1
 else:raise AssertionError('Unexpected action '+action)
 return route.fulfill(json={'success':True})
def account(page,token):
 page.evaluate("([key,t])=>{if(t)localStorage.setItem(key,JSON.stringify({access_token:t,user:{id:t},expires_at:Math.floor(Date.now()/1000)+3600}));else localStorage.removeItem(key);dispatchEvent(new StorageEvent('storage',{key}))}",[KEY,token])
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort());page.route(BASE+'/ads/api',api)
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'username':'fixture','displayName':'Fixture'}}))
 page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 page.goto(BASE+'/ads/auctions',wait_until='domcontentloaded')
 expect(page.locator('#auctionGate')).to_be_visible();assert not calls
 account(page,'alpha')
 expect(page.locator('#auctionLots .opportunityCard')).to_have_count(2)
 expect(page.locator('#auctionLots')).to_contain_text('No approved offers yet')
 expect(page.locator('#auctionLots')).to_contain_text('Fewer reviewed offers than slots')
 page.screenshot(path='/tmp/aempy-weekly-auctions-mobile.png',full_page=True)
 page.locator('#auctionLots .opportunityCard',has_text='Featured games').get_by_role('button',name='Make offer').click()
 expect(page.locator('#auctionEditor')).to_be_visible()
 page.locator('#auctionTitle').fill('Indie launch');page.locator('#auctionSponsor').fill('Studio');page.locator('#auctionUrl').fill('https://studio.itch.io/game')
 page.locator('#auctionPitch').fill('Discover a new adventure');page.locator('#auctionMax').fill('5')
 page.locator('#auctionConsent').check();page.locator('#auctionSave').click()
 expect(page.locator('#auctionBids')).to_contain_text('Indie launch')
 expect(page.locator('#auctionBids')).to_contain_text('$5.00 maximum')
 expect(page.locator('#auctionBids')).to_contain_text('Awaiting review')
 page.locator('#auctionBids .adsRow',has_text='Indie launch').get_by_role('button',name='Edit').click()
 expect(page.locator('#auctionMax')).to_have_value('5');page.locator('#auctionMax').fill('6');page.locator('#auctionConsent').check();page.locator('#auctionSave').click()
 expect(page.locator('#auctionBids')).to_contain_text('$6.00 maximum')
 page.locator('#auctionLots .opportunityCard',has_text='Featured entertainment').get_by_role('button',name='Make offer').click()
 expect(page.locator('#auctionThemeField')).to_be_hidden()
 page.locator('#auctionTitle').fill('Original anime');page.locator('#auctionSponsor').fill('Studio');page.locator('#auctionUrl').fill('https://studio.com/title')
 page.locator('#auctionPitch').fill('See our new original episode');page.locator('#auctionMax').fill('8');page.locator('#auctionConsent').check();page.locator('#auctionSave').click()
 expect(page.locator('#auctionBids')).to_contain_text('Original anime')
 page.once('dialog',lambda d:d.accept());page.locator('#auctionBids .adsRow',has_text='Original anime').get_by_role('button',name='Withdraw').click()
 expect(page.locator('#auctionBids .adsRow',has_text='Original anime')).to_contain_text('Withdrawn')
 for width in (320,390,768,1280):
  page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.screenshot(path='/tmp/aempy-weekly-auctions-desktop.png',full_page=True)
 account(page,'beta');expect(page.locator('#auctionBids')).to_contain_text('You have no offers yet');expect(page.locator('#auctionBids')).not_to_contain_text('Indie launch')
 account(page,'teen');expect(page.locator('#auctionRestricted')).to_be_visible();expect(page.locator('#auctionWorkspace')).to_be_hidden()
 account(page,None);expect(page.locator('#auctionGate')).to_be_visible()
 assert not errors,errors
 assert set(act for _,act in calls)<= {'auction-read','auction-submit','auction-withdraw'}
 b.close()
print('Auction browser passed: guest/adult gates, distinct lots, editing/withdrawal, own offers, practice consent and responsive layout.')
