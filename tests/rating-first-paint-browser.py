"""Ensure the whole rating row is painted before auth/ratings requests settle."""
import os,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
with sync_playwright() as p:
 def launch():return p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 for route,id,endpoint,rid,label,totals in [
  ('/game/grand-theft-auto-vi','grand-theft-auto-vi','/games/ratings','grand-theft-auto-vi','67% positive · 3 votes',{'up':2,'down':1}),
  ('/entertainment/title/one-piece','one-piece','/entertainment/ratings','title-one-piece','100% positive · 1 vote',{'up':1,'down':0}),
  ('/game/catan','catan','/games/ratings','catan',None,{'up':0,'down':0})]:
  html=Path('/tmp/aempy-first-rating-'+id+'.html').read_text()
  b=launch();q=b.new_page(viewport={'width':390,'height':844},java_script_enabled=False)
  q.route('https://**/*',lambda r:r.abort())
  q.route(BASE+route,lambda r:r.fulfill(content_type='text/html',body=html))
  q.goto(BASE+route,wait_until='domcontentloaded')
  expect(q.locator('#gameCommunityRating')).to_be_visible()
  if label:expect(q.locator('.gameRatingLabel')).to_have_text(label)
  else:expect(q.locator('.gameRatingLabel,.gameRatingBar')).to_have_count(0)
  expect(q.locator('[data-game-vote]')).to_have_count(2)
  b.close()
  b=launch();q=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
  pending=[];writes=[]
  q.route('https://**/*',lambda r:r.abort())
  q.route(BASE+route,lambda r:r.fulfill(content_type='text/html',body=html))
  def intercept(r):
   if r.request.method=='POST':
    writes.append(r.request.post_data_json);r.fulfill(json={'id':rid,'rating':totals,'vote':None})
   else:pending.append(r)
  q.route(BASE+endpoint+'*',intercept)
  def release(**kwargs):
   # Auth restoration may supersede the first in-flight read. Release all
   # held reads; the client accepts only the latest request generation.
   held=pending[:];pending.clear()
   for r in held:
    try:r.fulfill(**kwargs)
    except Exception:pass
  q.route(BASE+'/videos*',lambda r:r.fulfill(json=[]))
  q.route(BASE+'/boosts*',lambda r:r.fulfill(json={'active':[]}))
  q.goto(BASE+route,wait_until='domcontentloaded')
  row=q.locator('#gameCommunityRating')
  expect(row).to_be_visible()
  expect(row.locator('.gameRatingSignIn')).to_be_visible()
  assert not pending,'No redundant guest aggregate read when HTML includes totals'
  q.evaluate("""([k])=>{localStorage.setItem(k,JSON.stringify({access_token:'fixture-account',user:{id:'fixture-member'},expires_at:Math.floor(Date.now()/1000)+3600}));window.dispatchEvent(new StorageEvent('storage',{key:k}))}""",[KEY])
  expect(row.locator('[data-game-vote=up]')).to_be_disabled()
  before=row.bounding_box();below=q.locator('.gameSocialActions').bounding_box()
  if label:expect(row.locator('.gameRatingLabel')).to_have_text(label)
  else:expect(row.locator('.gameRatingBar')).to_have_count(0)
  q.wait_for_timeout(800)
  assert pending,'Expected delayed private read'
  assert row.bounding_box()==before and q.locator('.gameSocialActions').bounding_box()==below
  release(json={'ratings':{rid:totals},'mine':{rid:'up'} if label else {}})
  expect(row.locator('[data-game-vote=up]')).to_be_enabled()
  expect(row.locator('[data-game-vote=up]')).to_have_attribute('aria-pressed','true' if label else 'false')
  assert abs(row.bounding_box()['height']-before['height'])<1
  assert abs(q.locator('.gameSocialActions').bounding_box()['y']-below['y'])<1
  assert not writes
  # A failed personalized fetch preserves public totals, without the old
  # account's selection or silently recording an unintended vote.
  q.evaluate("""([k])=>{localStorage.setItem(k,JSON.stringify({access_token:'fixture-other',user:{id:'other'},expires_at:Math.floor(Date.now()/1000)+3600}));window.dispatchEvent(new StorageEvent('storage',{key:k}))}""",[KEY])
  expect(row.locator('[data-game-vote=up]')).to_have_attribute('aria-pressed','false')
  q.wait_for_timeout(500);assert pending
  release(status=503,json={'error':'unavailable'})
  expect(row).to_be_visible()
  if label:expect(row.locator('.gameRatingLabel')).to_have_text(label)
  row.locator('[data-game-vote=up]').click()
  q.wait_for_timeout(500)
  assert not writes and pending
  release(json={'ratings':{rid:totals},'mine':{}})
  expect(row.locator('[data-game-vote=up]')).to_be_enabled()
  for w in (320,390,768,1366):
   q.set_viewport_size({'width':w,'height':844})
   assert row.is_visible() and q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  b.close()
print('Rating first paint passed: actual SSR aggregates, zero without fabricated metrics, no guest duplicate fetch, stable layout while signed-in request is delayed, retry without accidental write, both title types.')
