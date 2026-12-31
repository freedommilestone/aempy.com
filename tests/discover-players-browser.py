"""Activity faces appear only for adult sessions with server-confirmed shared badges."""
import os,json,time,urllib.parse
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
ID='1245620'; GAME='game:'+ID
members=[{'id':'a'*64,'name':'Fixture Player','username':'fixture_player','avatar':'/profile-avatar/'+'a'*64+'?v=1','status':'Played'},{'id':'b'*64,'name':'Other Player','username':'other_player','status':'Playing'}]
requests=[]
def session(page,token,notify=True):
 page.evaluate("""([k,t,notify])=>{if(t)localStorage.setItem(k,JSON.stringify({access_token:t,user:{id:t},expires_at:Math.floor(Date.now()/1000)+3600}));else localStorage.removeItem(k);if(notify)window.dispatchEvent(new StorageEvent('storage',{key:k}))}""",[KEY,token,notify])
def feed(route):
 t=route.request.headers.get('authorization','').replace('Bearer ','')
 query=urllib.parse.parse_qs(urllib.parse.urlparse(route.request.url).query);param='viewers' if 'viewers' in query else 'players';keys=query.get(param,[''])[0].split(',')
 requests.append((t,keys))
 assert 1<=len(keys)<=24
 if t not in ('adult-one','adult-two'):return route.fulfill(status=403,json={'error':'Social discovery is available to adults.'})
 route.fulfill(json={param:{k:members if k==GAME and t=='adult-one' else [{**members[0],'status':'Watched'}] if k=='show:spirited-away' and t=='adult-one' else [] for k in keys}})
def age(route):
 token=route.request.headers.get('authorization','').replace('Bearer ','')
 route.fulfill(json={'status':'adult' if token.startswith('adult') else 'teen' if token=='teen' else 'guest'})
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/age*',age)
 page.route(BASE+'/interests/api?players=*',feed)
 page.route(BASE+'/interests/api?viewers=*',feed)
 page.route(BASE+'/boosts*',lambda r:r.fulfill(json={'active':[]}))
 page.route(BASE+'/profile-avatar/**',lambda r:r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="15" fill="#99ad79"/></svg>',content_type='image/svg+xml'))
 page.goto(BASE+'/discover?q=Elden%20Ring',wait_until='domcontentloaded')
 expect(page.locator('[data-game-players="'+GAME+'"]')).to_be_hidden()
 assert not requests
 set_audience(page,BASE,'adult','adult-one');session(page,'adult-one',False);page.reload(wait_until='domcontentloaded')
 faces=page.locator('[data-game-players="'+GAME+'"]')
 faces.scroll_into_view_if_needed() if faces.is_visible() else page.locator('.discoverGameCard').first.scroll_into_view_if_needed()
 expect(faces).to_be_visible(timeout=15000)
 expect(faces.locator('.discoverPlayerAvatar')).to_have_count(2)
 expect(faces.locator('.discoverPlayerAvatar img')).to_have_count(1)
 expect(faces.locator('.discoverPlayerAvatar').first).to_have_attribute('href','/profile/'+'a'*64)
 expect(faces.locator('.discoverPlayersLink')).to_have_attribute('href','/interests?people=game%3A1245620')
 for w in (320,390,768,1366):
  page.set_viewport_size({'width':w,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844})
 page.locator('.discoverGameCard').first.screenshot(path='/tmp/aempy-discover-player-faces.png')
 page.goto(BASE+'/game/'+ID,wait_until='domcontentloaded')
 expect(page.locator('[data-game-players="'+GAME+'"]')).to_be_visible(timeout=15000)
 actions=page.locator('.gameSocialActions')
 expect(actions.locator('.activityEmblem[data-emblem-key="'+GAME+'"]')).to_have_count(1)
 expect(actions.locator('.gameSocialIcon svg')).to_have_count(1)
 expect(actions.locator('.gameFindPlayers')).to_have_attribute('href','/communities/title/game%3A1245620')
 expect(actions.locator('.gameLogActivity')).to_contain_text('Played')
 expect(actions.locator('.gameLogActivity')).to_have_attribute('href','/account?view=profile&section=interests&add=game%3A1245620')
 expect(actions.locator('.gameSocialFaces .discoverPlayerAvatar')).to_have_count(2)
 expect(actions.locator('.gameSocialFaces .discoverPlayerAvatar img')).to_have_count(1)
 expect(actions.locator('.gameSocialFaces .discoverPlayerAvatar').first).to_have_attribute('href','/profile/'+'a'*64)
 expect(actions.locator('.gameSocialFaces .discoverPlayersLink')).to_have_count(0)
 for w in (320,390,768,1366):
  page.set_viewport_size({'width':w,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  assert actions.evaluate("el=>{const a=[...el.querySelectorAll('.gameSocialAction')].map(n=>n.getBoundingClientRect());return a.length===2&&a[0].right<=a[1].left&&a.every(r=>r.width>100)}"),w
 page.set_viewport_size({'width':390,'height':844});actions.screenshot(path='/tmp/aempy-game-social-actions-adult.png')
 page.goto(BASE+'/entertainment/title/spirited-away',wait_until='domcontentloaded')
 viewer=page.locator('.gameSocialFaces[data-show-viewers="show:spirited-away"]')
 expect(viewer).to_be_visible(timeout=15000)
 expect(viewer.locator('.discoverPlayerAvatar')).to_have_count(1)
 expect(page.locator('.gameLogActivity')).to_contain_text('Watched')
 expect(page.locator('.gameFindPlayers')).to_contain_text('Find fans')
 expect(page.locator('.gameFindPlayers')).to_have_attribute('href','/communities/title/show%3Aspirited-away')
 expect(viewer.locator('.discoverPlayersLink')).to_have_count(0)
 page.goto(BASE+'/entertainment?q=Spirited%20Away',wait_until='domcontentloaded')
 assert page.url.startswith(BASE+'/discover/watch?') # legacy redirect must stay on the authenticated origin
 viewer=page.locator('[data-show-viewers="show:spirited-away"]')
 page.locator('.mediaTitleTile:visible').scroll_into_view_if_needed()
 expect(viewer).to_be_visible(timeout=15000)
 expect(viewer.locator('.discoverPlayersLink')).to_have_text('Viewers ›')
 expect(viewer.locator('.discoverPlayerAvatar')).to_have_attribute('aria-label',__import__('re').compile('Watched'))
 # Switching accounts clears the old response and only new data may render.
 set_audience(page,BASE,'adult','adult-two');session(page,'adult-two',False);page.goto(BASE+'/discover?q=Elden%20Ring',wait_until='domcontentloaded')
 expect(page.locator('.discoverPlayerAvatar')).to_have_count(0)
 page.wait_for_timeout(900)
 expect(page.locator('[data-game-players="'+GAME+'"]')).to_be_hidden()
 assert any(t=='adult-two' for t,_ in requests)
 # A verified teen cannot see adult discovery faces or issue the request.
 before=len(requests);set_audience(page,BASE,'teen','teen');session(page,'teen',False);page.goto(BASE+'/discover?q=Elden%20Ring',wait_until='domcontentloaded')
 page.wait_for_timeout(600)
 expect(page.locator('.discoverPlayerAvatar')).to_have_count(0)
 assert all(t!='teen' for t,_ in requests[before:])
 page.context.clear_cookies();session(page,None,False);page.goto(BASE+'/discover?q=Elden%20Ring',wait_until='domcontentloaded')
 expect(page.locator('.discoverPlayerAvatar')).to_have_count(0)
 assert not errors,errors
 b.close()
print('Discover players passed: guest/teen exclusion, adult verified API, profile faces and fallback, game page, no overflow, session isolation.')
