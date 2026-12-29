"""Mocked replay of actual repost attribution and independent follow controls."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
ME='11111111111111111111'
REPOSTER='abcdef0123456789abcd'
OTHER='22222222222222222222'
VIDEO={'id':'Video000001','title':'A walkthrough worth sharing','channel':'Creator channel','game':'Elden Ring','category':'Gameplay','created':1798412522000}
OWN={'id':'Short000001','title':'A clip I reposted','channel':'Other creator','game':'Elden Ring','category':'Highlights','created':1798412522001,'short':True}
POSTS=[VIDEO,OWN]
state={'me':ME,'following':[],'shares':[
 {'id':VIDEO['id'],'key':VIDEO['id']+'-'+str(VIDEO['created']),'player':REPOSTER,'time':1798412523000},
 {'id':VIDEO['id'],'key':VIDEO['id']+'-'+str(VIDEO['created']),'player':OTHER,'time':1798412522000},
 {'id':OWN['id'],'key':OWN['id']+'-'+str(OWN['created']),'player':ME,'time':1798412522000}
 ],'totals':{}}
requests=[]
creator={'channel':'Creator channel','count':2,'following':False,'visible':True}
def timeline(route):
 body=route.request.post_data_json
 requests.append(body)
 if body['action']=='follow':
  if body['value']:state['following']=[body['id']]
  else:state['following']=[]
 route.fulfill(json=state)
def subscriptions(route):
 body=route.request.post_data_json
 if body['action']=='follow':creator['following']=body['value']
 route.fulfill(json={'studio':False,'channels':[creator]})
def handler(value):return lambda route:route.fulfill(json=value)
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route(BASE+'/videos*',handler(POSTS))
 page.route(BASE+'/timeline',timeline)
 page.route(BASE+'/collections/player/'+REPOSTER,lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-repost-player.html').read_text()))
 page.route(BASE+'/subscriptions',subscriptions)
 page.route(BASE+'/viewers',handler({}))
 page.route(BASE+'/boosts',handler({'active':[],'plans':{}}))
 page.route(BASE+'/comments',handler({'owner':False,'studio':False,'enabled':False,'price':0,'entries':[]}))
 page.route('https://www.youtube.com/**',lambda route:route.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
 page.route('https://i.ytimg.com/**',lambda route:route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#29443c"/></svg>',content_type='image/svg+xml'))
 page.goto(BASE+'/',wait_until='domcontentloaded')
 clip=page.locator('.homeClip').filter(has=page.locator('[data-viewers="Video000001"]'))
 # For you shows the original creator, without a competing reposter row.
 expect(clip.locator('.repostAttribution')).to_have_count(0)
 expect(clip.locator('.reposterFollow')).to_have_count(0)
 expect(clip.locator('.homeMetaGrid .follow')).not_to_be_visible()
 clip.locator('.homeActionMenu summary').click()
 expect(clip.locator('.homeMetaGrid .follow')).to_have_text('+ Follow')
 clip.locator('.homeMetaGrid .follow').click()
 expect(clip.locator('.homeMetaGrid .follow')).to_have_text('Following')
 # Following explains the repost and links to the reposter; their follow action is on their timeline.
 page.locator('#sections [data-section="following"]').click()
 expect(clip.locator('.repostAttribution')).to_contain_text('Reposted by Player abcdef0')
 expect(clip.locator('.repostOthers')).to_have_text('+ 1 more')
 expect(clip.locator('.repostBy a')).to_have_attribute('href','/collections/player/'+REPOSTER)
 expect(clip.locator('.reposterFollow')).to_have_count(0)
 for width in (320,390,768,1024):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'overflow at {width}'
 page.set_viewport_size({'width':390,'height':844})
 clip.locator('.homePostMeta').scroll_into_view_if_needed()
 page.screenshot(path='/tmp/aempy-repost-mobile.png',full_page=False)
 clip.locator('.repostBy a').click()
 expect(page.locator('h1')).to_have_text('Player abcdef0.')
 expect(page.locator('.repostCollectionCard')).to_have_count(1)
 expect(page.locator('.repostCardTitle')).to_have_attribute('href','/watch/Video000001')
 page.locator('#collectionFollow').click()
 expect(page.locator('#collectionFollow')).to_have_text('Following player')
 assert requests[-1]['action']=='follow' and requests[-1]['id']==REPOSTER
 assert not errors,errors
 browser.close()
print('Repost credit browser tests passed: For you clean, Following attribution, creator and reposter follow independent, profile link and viewport widths.')
