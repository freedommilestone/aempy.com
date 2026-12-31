"""Actual directory HTML and mocked account ratings; no production changes."""
import json,os,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
title='Spirited Away';title_id='title-spirited-away'
fixture=Path('/tmp/aempy-entertainment-fixture.html').read_text()
series_fixture=Path('/tmp/aempy-entertainment-series-fixture.html').read_text()
series_id=Path('/tmp/aempy-entertainment-series-id.txt').read_text().strip()
ai_ids=set(re.findall(r'data-rating-id="([^"]+)"',fixture))
title_ids={'title-'+x['id'] for x in json.loads((Path(__file__).parent.parent/'app/entertainment/title-directory.json').read_text())['titles']}
assert len(ai_ids)==6,ai_ids
original_id=next(x for x in ai_ids if x.startswith('ai-Anime000001-'))
series_rating='series-'+series_id
counts={title_id:{'up':3,'down':1},original_id:{'up':2,'down':0}}
mine={};requests=[]
def auth(r):return r.request.headers.get('authorization','').replace('Bearer ','')
def ratings(r):
 t=auth(r);ids=ai_ids if 'scope=ai' in r.request.url else title_ids
 if r.request.method=='GET':
  r.fulfill(json={'eligible':list(ids),'ratings':{i:v for i,v in counts.items() if i in ids},'canVote':t in ['account-one','account-two'],**({'mine':{i:v for i,v in mine.get(t,{}).items() if i in ids}} if t else {})})
  return
 data=r.request.post_data_json;ident=data['id'];vote=data['vote']
 requests.append((t,ident,vote))
 assert t in ['account-one','account-two'] and ident in ids
 row=counts.setdefault(ident,{'up':0,'down':0});choices=mine.setdefault(t,{})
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
 for path,v in {'age':{'status':'guest'},'notifications/api':{'unread':0},'profiles':{'profile':{'username':'tester','displayName':'Test Viewer'}},'comments':{'count':0,'price':0,'enabled':False},'boosts':{'active':[],'plans':{}}}.items():
  page.route(BASE+'/'+path+'*',(lambda x:lambda r:r.fulfill(json=x))(v))
 page.route(BASE+'/entertainment/ratings*',ratings)
 page.goto(BASE+'/entertainment/anime?q=Spirited%20Away',wait_until='domcontentloaded')
 tile=page.locator('.mediaTitleTile:visible')
 expect(tile).to_have_count(1)
 expect(tile.locator('.gameRatingLabel')).to_have_text('75% positive · 4 votes')
 expect(tile.locator('.gameRatingSignIn,[data-game-vote]')).to_have_count(0)
 assert not requests
 store(page,'account-one')
 expect(tile.locator('.gameRatingLabel')).to_have_text('75% positive · 4 votes')
 expect(tile.locator('[data-game-vote]')).to_have_count(0)
 tile.locator('.mediaTitleLink').click()
 expect(page.locator('#gameCommunityRating').get_by_role('button',name='Recommend '+title,exact=True)).to_be_enabled()
 page.locator('#gameCommunityRating').get_by_role('button',name='Recommend '+title,exact=True).click()
 expect(page.locator('#gameCommunityRating .gameRatingLabel')).to_have_text('80% positive · 5 votes')
 page.goto(BASE+'/entertainment/movies?q=Spirited%20Away',wait_until='domcontentloaded')
 expect(tile.locator('.gameRatingLabel')).to_have_text('80% positive · 5 votes')
 expect(tile.locator('[data-game-vote]')).to_have_count(0)
 page.screenshot(path='/tmp/aempy-entertainment-ratings-mobile.png')
 tile.locator('.mediaTitleLink').click()
 expect(page.locator('#gameCommunityRating').get_by_role('button',name='Recommend '+title,exact=True)).to_have_attribute('aria-pressed','true')
 page.locator('#gameCommunityRating').get_by_role('button',name='Not recommend '+title,exact=True).click()
 expect(page.locator('#gameCommunityRating .gameRatingLabel')).to_have_text('60% positive · 5 votes')
 page.locator('#gameCommunityRating').get_by_role('button',name='Not recommend '+title,exact=True).click()
 expect(page.locator('#gameCommunityRating .gameRatingLabel')).to_have_text('75% positive · 4 votes')
 # Real AI fixture contains one exact-version score per eligible original plus series scores.
 page.route(BASE+'/entertainment/ai',lambda r:r.fulfill(content_type='text/html',body=fixture))
 page.route(BASE+'/series/'+series_id,lambda r:r.fulfill(content_type='text/html',body=series_fixture))
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
 set_audience(page,BASE,'adult','account-one')
 page.goto(BASE+'/entertainment/ai',wait_until='domcontentloaded')
 original=page.locator('[data-rating-id="'+original_id+'"]')
 series=page.locator('[data-rating-id="'+series_rating+'"]')
 expect(original.locator('.gameRatingLabel')).to_have_text('100% positive · 2 votes')
 expect(series.locator('.gameRatingLabel')).to_have_text('No votes yet')
 original.locator('[data-game-vote=down]').click()
 expect(original.locator('.gameRatingLabel')).to_have_text('67% positive · 3 votes')
 series.locator('[data-game-vote=up]').click()
 expect(series.locator('.gameRatingLabel')).to_have_text('100% positive · 1 vote')
 expect(original.locator('[data-game-vote=down]')).to_have_attribute('aria-pressed','true')
 for w in [320,390,768,1366]:
  page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-ai-ratings-mobile.png')
 page.goto(BASE+'/series/'+series_id,wait_until='domcontentloaded')
 expect(page.locator('.entertainmentSeriesHero .gameRatingLabel')).to_have_text('100% positive · 1 vote')
 expect(original.locator('.gameRatingLabel')).to_have_text('67% positive · 3 votes')
 # Adult content reloads when the authenticated identity changes. Wait for
 # that security transition before inspecting the next account's votes.
 with page.expect_navigation(wait_until='domcontentloaded'):
  store(page,'account-two')
 expect(original.locator('[data-game-vote=down]')).to_have_attribute('aria-pressed','false')
 with page.expect_navigation(wait_until='domcontentloaded'):
  store(page,'age-required')
 expect(original.get_by_role('link',name=re.compile('Confirm age to vote'))).to_be_visible()
 expect(original.locator('[data-game-vote]')).to_have_count(0)
 assert not errors,errors
 browser.close()
print('Entertainment rating browser passed: common anime/movie title score across filters and title pages, private vote state, independent AI original and series scores, age prompt, mobile layout.')
