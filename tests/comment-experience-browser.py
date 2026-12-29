"""Mocked viewer/creator comment experience. No real checkout or mutation."""
import os,json
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
VIDEO={'id':'Video000001','title':'Video from creator','channel':'Creator','game':'Indie game','category':'Guides','created':1798412522000}
DATA={'videos':[VIDEO],'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{VIDEO['id']+'-'+str(VIDEO['created']):{'liked':200,'videos':10,'myLike':False,'mySave':False}}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}}}
COMMENTS=[
 {'name':'Latest person','username':'latest','message':'Latest message','created':3000,'receipt':'one','amount':100},
 {'name':'Top supporter','username':'supporter','message':'Top support message','created':2000,'receipt':'two','amount':500},
 {'name':'Legacy person','message':'Legacy comment','created':1000,'receipt':'three'}
]
state={'enabled':True,'price':100,'owner':False,'profile':None,'entries':COMMENTS,'studio':False,'share':70,'creditsPreview':False}
checkout=[];previews=[]
def handler(value):return lambda route:route.fulfill(json=value)
def comments(route):
 body=route.request.post_data_json
 if body['action']=='preview':
  previews.append(body['id'])
  entries=state['entries'] if body['id']==VIDEO['id'] else []
  top=max((e for e in entries if e.get('amount')),key=lambda e:e['amount'],default=None)
  route.fulfill(json={'count':len(entries),'price':state['price'],'enabled':state['enabled'],'top':{k:top.get(k) for k in ('name','username','amount','message')} if top else None})
 elif body['action']=='checkout':
  checkout.append(body)
  route.fulfill(status=409,json={'error':'Mock checkout blocked; no charge'})
 else:
  route.fulfill(json=state)
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for endpoint,value in DATA.items():page.route(BASE+'/'+endpoint+'*',handler(value))
 page.route(BASE+'/comments',comments)
 page.route('https://www.youtube.com/**',lambda route:route.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
 page.route('https://i.ytimg.com/**',lambda route:route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#253d54"/></svg>',content_type='image/svg+xml'))
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.locator('.homeClip')).to_have_count(12)
 expect(page.locator('.homeClip').first).to_contain_text(VIDEO['title']) # authentic engagement contributes to discovery
 clip=page.locator('.homeClip').first
 assert clip.locator('.media').evaluate('e=>Math.abs(e.getBoundingClientRect().width-innerWidth)<=1')
 expect(clip.locator('.threadPreview')).to_be_visible(timeout=10000)
 expect(clip.locator('.featuredByline')).to_contain_text('Top supporter')
 expect(clip.locator('.featuredAmount')).to_have_text('$5.00')
 expect(clip.locator('.featuredMessage')).to_have_text('Top support message')
 expect(clip.locator('.threadToggle')).to_contain_text('View 3 comments · Support creator')
 assert clip.locator('.threadToggle').evaluate('e=>getComputedStyle(e).backgroundColor')=='rgba(0, 0, 0, 0)'
 expect(clip.locator('.threadPreview')).not_to_contain_text('Latest message')
 assert len(set(previews))<12,'previews must be lazy, not requested for every feed post'
 expect(clip.locator('[data-repost]')).not_to_be_visible()
 expect(clip.locator('[data-link]')).not_to_be_visible()
 expect(clip.locator('[data-toggle=following]')).not_to_be_visible()
 clip.locator('.homeActionMenu summary').click()
 expect(clip.locator('[data-repost]')).to_be_visible()
 expect(clip.locator('[data-link]')).to_be_visible()
 expect(clip.locator('[data-toggle=following]')).to_be_visible()
 clip.locator('.homeActionMenu summary').click()
 page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path='/tmp/aempy-featured-feed-mobile.png',full_page=False)
 clip.locator('.threadToggle').click()
 expect(clip.locator('.commentSupport')).to_contain_text('$1.00 per public comment')
 expect(clip.locator('.commentSupport')).to_contain_text('70% goes to the creator')
 expect(clip.locator('.threadToggle')).to_contain_text('Hide comments')
 expect(clip.locator('.threadPreview')).not_to_be_visible()
 expect(clip.locator('.reply').first).to_contain_text('Latest message')
 expect(clip.locator('.paidCommentBadge')).to_have_count(2)
 expect(clip.get_by_role('button',name='Sign in to comment')).to_be_visible()
 clip.get_by_role('button',name='Top support',exact=True).click()
 expect(clip.locator('.reply').first).to_contain_text('Top supporter @supporter')
 expect(clip.locator('.reply').first).to_contain_text('$5.00 support')
 expect(clip.locator('.reply').last).to_contain_text('Legacy comment')
 clip.get_by_role('button',name='Recent',exact=True).click()
 expect(clip.locator('.reply').first).to_contain_text('Latest message')
 clip.locator('.threadBody').scroll_into_view_if_needed()
 page.screenshot(path='/tmp/aempy-comment-experience-mobile.png',full_page=False)
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 clip.locator('.threadToggle').click()
 expect(clip.locator('.threadBody')).to_have_count(0)
 expect(clip.locator('.threadPreview')).to_be_visible()
 expect(clip.locator('.featuredAmount')).to_have_text('$5.00')
 state['profile']={'username':'tester','displayName':'Test Player'}
 session={'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':9999999999}
 page.add_init_script("try {localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+");}catch{}")
 page.goto(BASE+'/watch/Video000001?comments=Video000001',wait_until='domcontentloaded')
 expect(page.locator('.commentIdentity')).to_contain_text('@tester')
 page.get_by_role('textbox',name='Write your comment').fill('My example comment')
 expect(page.get_by_role('button',name='Pay $1.00 & post comment →')).to_be_enabled()
 page.get_by_role('button',name='Pay $1.00 & post comment →').click()
 expect(page.get_by_text('Mock checkout blocked; no charge')).to_be_visible()
 assert checkout[-1]['price']==100 and checkout[-1]['message']=='My example comment'
 state['enabled']=False
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('.commentSupport')).to_contain_text('Paid comments not open yet')
 expect(page.get_by_role('button',name='Checkout unavailable')).to_be_disabled()
 # Zero comments and checkout closed: do not imply users can pay.
 state['entries']=[]
 page.goto(BASE+'/',wait_until='domcontentloaded')
 clip=page.locator('.homeClip').filter(has=page.locator('[data-viewers="Video000001"]'))
 expect(clip.locator('.threadToggle')).to_have_attribute('data-payable','false')
 expect(clip.locator('.threadToggle')).to_have_text('View comments›')
 expect(clip.locator('.threadPreview')).not_to_be_visible()
 state['enabled']=True
 page.reload(wait_until='domcontentloaded')
 expect(clip.locator('.threadToggle')).to_contain_text('Be the first to support · $1.00')
 expect(clip.locator('.threadPreview')).not_to_be_visible()
 assert not errors,errors
 browser.close()
print('Comment experience passed: full width, public reading, exact price, verified totals and sorting, authentic engagement, mock checkout, unavailable payment state.')
