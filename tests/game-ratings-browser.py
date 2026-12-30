"""Guest and authenticated Discover voting with mocked APIs, no live votes."""
import json,os,time,urllib.parse,re
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
ID='grand-theft-auto-vi'
NAME='Grand Theft Auto VI'
ratings={ID:{'up':7,'down':3}}
mine={}
requests=[]
def token(r):return r.request.headers.get('authorization','').replace('Bearer ','')
def route_rating(r):
 t=token(r)
 if r.request.method=='GET':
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
 expect(tile.get_by_role('link',name='Sign in to vote for '+NAME)).to_be_visible()
 expect(tile.locator('[data-game-vote]')).to_have_count(0)
 href=tile.get_by_role('link',name='Sign in to vote for '+NAME).get_attribute('href')
 assert '/discover?q=' in urllib.parse.parse_qs(urllib.parse.urlparse(href).query)['returnTo'][0]
 assert not requests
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
 page.locator('#discoverQuery').fill('Elden Ring')
 expect(page.locator('.gameRatingLabel')).to_have_count(0)
 expect(page.locator('.gameRatingBar')).to_have_count(0)
 expect(page.locator('.gameRatingPrompt')).to_have_text('Recommend this game?')
 assert page.locator('.gameRatingBar.has-votes').count()==0
 page.locator('#discoverQuery').fill('GTA VI')
 expect(tile.locator('.gameRatingLabel')).to_have_text('73% positive · 11 votes')
 # Watchlist, navigation, grid and narrow mobile remain usable.
 expect(tile.get_by_role('link',name=re.compile(NAME)).first).to_have_attribute('href','/game/'+ID)
 page.get_by_role('button',name='Save '+NAME).click()
 expect(page.get_by_role('button',name='Remove '+NAME+' from watchlist')).to_be_visible()
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-discover-ratings-mobile.png')
 page.locator('#toggleDiscoverFilters').click()
 page.get_by_role('button',name='Grid view').click()
 page.locator('#closeDiscoverFilters').click()
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 expect(up).to_be_visible()
 store(page,None);expect(tile.get_by_role('link',name='Sign in to vote for '+NAME)).to_be_visible()
 expect(tile.locator('[data-game-vote]')).to_have_count(0)
 assert not errors,errors
 browser.close()
print('Discover rating browser tests passed: guest sign-in, authentic count/ratio, switch/remove, account swap, reload, errors, unrated, mobile/grid and watchlist.')
