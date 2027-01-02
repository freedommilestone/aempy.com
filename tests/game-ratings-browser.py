"""Public read-only Discover ratings and individual game voting with mock APIs."""
import json,os,time,urllib.parse,re
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
ID='grand-theft-auto-vi'
NAME='Grand Theft Auto VI'
ratings={ID:{'up':7,'down':3}}
mine={}
requests=[]
reads=[]
def token(r):return r.request.headers.get('authorization','').replace('Bearer ','')
def route_rating(r):
 t=token(r)
 if r.request.method=='GET':
  reads.append((t,r.request.url))
  r.fulfill(json={'ratings':ratings,**({'mine':mine.get(t,{})} if t else {})})
  return
 requests.append((t,r.request.post_data_json))
 if t not in ['account-one','account-two']:return r.fulfill(status=401,json={'error':'Sign in'})
 data=r.request.post_data_json;ident=data['id'];vote=data['vote']
 row=ratings.setdefault(ident,{'up':0,'down':0});choices=mine.setdefault(t,{})
 previous=choices.get(ident)
 if previous:row[previous]-=1
 if vote:row[vote]+=1;choices[ident]=vote
 else:choices.pop(ident,None)
 r.fulfill(json={'id':ident,'rating':row,'vote':vote})
def store(page,t):
 page.evaluate("""([k,t])=>{if(t)localStorage.setItem(k,JSON.stringify({access_token:t,user:{id:t},expires_at:Math.floor(Date.now()/1000)+3600}));else localStorage.removeItem(k);window.dispatchEvent(new StorageEvent('storage',{key:k}))}""",[KEY,t])
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 for endpoint,value in {'age':{'status':'guest'},'boosts':{'active':[],'plans':{}},'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'profiles':{'profile':{'username':'tester','displayName':'Test Player'}},'notifications/api':{'unread':0}}.items():
  page.route(BASE+'/'+endpoint+'*',(lambda v:lambda r:r.fulfill(json=v))(value))
 page.route(BASE+'/games/ratings*',route_rating)
 page.goto(BASE+'/discover?q=GTA%20VI',wait_until='domcontentloaded')
 tile=page.locator('.discoverTile');expect(tile).to_have_count(1)
 expect(tile.locator('.gameRatingLabel')).to_have_text('70% positive · 10 votes')
 expect(tile.locator('.gameRatingBar')).to_have_attribute('aria-label','7 positive, 3 negative votes for '+NAME)
 expect(tile.locator('.gameRatingSignIn,[data-game-vote],.gameRatingActions')).to_have_count(0)
 assert not requests
 store(page,'account-one')
 expect(tile.locator('.gameRatingLabel')).to_have_text('70% positive · 10 votes')
 expect(tile.locator('.gameRatingSignIn,[data-game-vote],.gameRatingActions')).to_have_count(0)
 assert all(not tok and 'mine=' not in url for tok,url in reads),reads
 store(page,None)
 tile.locator('.discoverGameLink').click()
 expect(page).to_have_url(BASE+'/game/'+ID)
 tile=page.locator('#gameCommunityRating')
 expect(tile.locator('.gameRatingLabel')).to_have_text('70% positive · 10 votes')
 signin=tile.get_by_role('link',name='Sign in to vote for '+NAME)
 expect(signin).to_be_visible()
 assert urllib.parse.parse_qs(urllib.parse.urlparse(signin.get_attribute('href')).query)['returnTo'][0]=='/game/'+ID
 store(page,'account-one')
 up=tile.get_by_role('button',name='Recommend '+NAME,exact=True)
 down=tile.get_by_role('button',name='Not recommend '+NAME,exact=True)
 expect(up).to_be_enabled()
 up.click();expect(up).to_have_attribute('aria-pressed','true')
 expect(tile.locator('.gameRatingLabel')).to_have_text('73% positive · 11 votes')
 assert requests[-1]==('account-one',{'id':ID,'vote':'up'})
 down.click();expect(down).to_have_attribute('aria-pressed','true');expect(up).to_have_attribute('aria-pressed','false')
 expect(tile.locator('.gameRatingLabel')).to_have_text('64% positive · 11 votes')
 page.reload(wait_until='domcontentloaded')
 expect(down).to_have_attribute('aria-pressed','true')
 expect(tile.locator('.gameRatingLabel')).to_have_text('64% positive · 11 votes')
 store(page,'account-two')
 expect(down).to_have_attribute('aria-pressed','false')
 expect(up).to_be_enabled()
 up.click();expect(tile.locator('.gameRatingLabel')).to_have_text('67% positive · 12 votes')
 store(page,'account-one')
 expect(down).to_have_attribute('aria-pressed','true');down.click()
 expect(tile.locator('.gameRatingLabel')).to_have_text('73% positive · 11 votes')
 expect(down).to_have_attribute('aria-pressed','false')
 assert requests[-1][1]['vote'] is None
 # A failing POST doesn't fake a changed rating or choice.
 page.route(BASE+'/games/ratings*',lambda r:r.fulfill(status=503,json={'error':'unavailable'}) if r.request.method=='POST' else route_rating(r))
 up.click()
 expect(page.locator('#gameRatingNotice')).to_contain_text('could not be saved')
 expect(tile.locator('.gameRatingLabel')).to_have_text('73% positive · 11 votes')
 expect(up).to_have_attribute('aria-pressed','false')
 # Public summary updates after navigating back, even for a signed-in user.
 page.goto(BASE+'/discover?q=GTA%20VI',wait_until='domcontentloaded')
 tile=page.locator('.discoverTile')
 expect(tile.locator('.gameRatingLabel')).to_have_text('73% positive · 11 votes')
 expect(tile.locator('.gameRatingSignIn,[data-game-vote],.gameRatingActions')).to_have_count(0)
 page.locator('header .search').click()
 page.locator('#discoverQuery').fill('Elden Ring')
 expect(page.locator('.gameRatingLabel,.gameRatingBar,.gameRatingPrompt')).to_have_count(0)
 page.locator('#discoverQuery').fill('GTA VI')
 expect(tile.locator('.gameRatingLabel')).to_have_text('73% positive · 11 votes')
 expect(tile.locator('.discoverGameLink')).to_have_attribute('href','/game/'+ID)
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':390,'height':844})
 page.locator('#closeDiscoverFilters').click()
 expect(tile.locator('.gameRatingLabel')).to_be_visible()
 expect(tile.locator('[data-game-vote]')).to_have_count(0)
 store(page,None)
 expect(tile.locator('.gameRatingLabel')).to_have_text('73% positive · 11 votes')
 expect(tile.locator('.gameRatingSignIn')).to_have_count(0)
 page.goto(BASE+'/game/'+ID,wait_until='domcontentloaded')
 expect(page.locator('#gameCommunityRating .gameRatingSignIn')).to_be_visible()
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-game-rating-mobile.png')
 # The first vote reveals the shared entertainment-style bar alongside buttons.
 ratings[ID]={'up':0,'down':0};mine.clear()
 page.route(BASE+'/games/ratings*',route_rating)
 store(page,'account-one')
 tile=page.locator('#gameCommunityRating')
 prompt=tile.get_by_text('Would you recommend this game?',exact=True)
 expect(tile.get_by_role('heading',name='Community rating')).to_be_visible()
 expect(prompt).to_be_visible()
 up=tile.get_by_role('button',name='Recommend '+NAME,exact=True)
 up.click()
 expect(prompt).to_be_hidden()
 expect(tile.locator('.gameRatingLabel')).to_have_text('100% positive · 1 vote')
 expect(tile.locator('#gameRatingNotice')).to_have_class('gameVoteSrOnly')
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert tile.locator('.gameRatingBar').evaluate('e=>{const bar=e.getBoundingClientRect(),a=e.closest(".gameRating").querySelector(".gameRatingActions").getBoundingClientRect(),l=e.closest(".gameRatingSummary").querySelector(".gameRatingLabel").getBoundingClientRect(),b=e.closest(".gameRating").querySelector("button").getBoundingClientRect();return Math.abs(bar.left-l.left)<2&&bar.right<=a.left&&bar.top>=a.top-1&&bar.bottom<=a.bottom+1&&b.width>=44&&b.height>=44}'),width
  expect(tile.get_by_role('heading',name='Community rating')).to_be_visible()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-game-rating-entertainment-style.png')
 up.click()
 expect(prompt).to_be_visible()
 expect(tile.locator('.gameRatingBar')).to_have_count(0)
 expect(tile.locator('#gameRatingNotice')).to_have_class('gameVoteSrOnly')
 expect(up).to_have_attribute('aria-pressed','false')
 assert not errors,errors
 browser.close()
print('Game rating browser tests passed: public-only Discover, individual game voting, account isolation, switch/remove, reload, errors, unrated, mobile/grid.')
