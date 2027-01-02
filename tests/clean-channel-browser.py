"""Standalone channel routes with mocked data/actions; no real follows or profile mutations."""
import os,re
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
CHANNEL='Example channel'
POSTS=[
 {'id':'Video000001','channel':CHANNEL,'title':'Gaming walkthrough','game':'Indie game','category':'Guides','created':1798412522002},
 {'id':'Article0001','channel':CHANNEL,'title':'Indie creator guide','game':'Indie game','category':'Articles','article':True,'description':'A short guide to building games.','minutes':1,'created':1798412522000},
 {'id':'Short000001','channel':CHANNEL,'title':'Quick gaming clip','game':'Elden Ring','category':'Highlights','short':True,'created':1798412522001},
 {'id':'Other000001','channel':'Another channel','title':'Other content','game':'Indie game','category':'Gameplay','created':1798412522003}
]
DATA={'videos':POSTS,'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'viewers':{'Video000001':24},'boosts':{'active':[],'plans':{}}}
TOP={'name':'Example supporter','username':'supporter','message':'Thanks for the guide!','amount':500,'created':100,'ref':'mock'}
def comments(route):
 body=route.request.post_data_json
 entries=[TOP] if body['id']=='Video000001' else []
 if body['action']=='preview':route.fulfill(json={'count':len(entries),'price':100,'enabled':True,'top':{k:TOP[k] for k in ('name','username','message','amount')} if entries else None})
 else:route.fulfill(json={'owner':False,'studio':False,'enabled':True,'price':100,'share':70,'entries':entries})
state={'following':False,'editable':False,'visible':False,'bio':'Gaming guides and indie projects.','location':'Austin','links':['https://example.test']}
requests=[]
def subscriptions(route):
 req=route.request.post_data_json
 requests.append(req)
 if req['action']=='follow':state['following']=req['value']
 if req['action']=='visibility':state['visible']=req['value']
 if req['action']=='profile':state.update({k:req['value'][k] for k in ['bio','location','links']})
 row={'channel':CHANNEL,'count':11+int(state['following']),'following':state['following'],'visible':state['visible'],'profile':{'bio':state['bio'],'location':state['location'],'links':state['links']},'editable':state['editable']}
 if state['editable']:row['draft']={'bio':state['bio'],'location':state['location'],'links':state['links'],'showBio':True,'showLocation':True,'showLinks':True}
 route.fulfill(json={'studio':False,'channels':[row]})
def handler(value):return lambda route:route.fulfill(json=value)
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':1366,'height':900},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for route,value in DATA.items():page.route(BASE+'/'+route+'*',handler(value))
 page.route(BASE+'/subscriptions',subscriptions)
 page.route(BASE+'/comments',comments)
 page.route('https://www.youtube.com/**',lambda route:route.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
 page.route('https://i.ytimg.com/**',lambda route:route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#29443c"/><circle cx="320" cy="180" r="42" fill="#abc16a"/></svg>',content_type='image/svg+xml'))
 page.goto(BASE+'/channel/@Example%20channel',wait_until='domcontentloaded')
 expect(page.locator('body')).to_have_class(re.compile(r'\bcleanPost cleanChannel\b'))
 expect(page.get_by_role('heading',name=CHANNEL)).to_be_visible(timeout=15000)
 expect(page.locator('#channelCount')).to_have_text('11 Aempy followers')
 expect(page.locator('.channelStats')).to_contain_text('3 posts')
 expect(page.locator('#channelAbout')).to_contain_text(state['bio'])
 expect(page.locator('#channelAbout a')).to_have_attribute('href','https://example.test')
 expect(page.locator('#channelManagement')).not_to_be_visible()
 expect(page.locator('#videos .clip')).to_have_count(3)
 expect(page.locator('#videos .clip').first).to_contain_text('Gaming walkthrough')
 first=page.locator('#videos .clip').first
 expect(first.locator('.channelClipMeta')).not_to_contain_text('Indie game')
 expect(first.locator('[data-viewers]')).to_have_text('24 views')
 expect(first.locator('.threadPreview')).to_be_visible(timeout=15000)
 expect(first.locator('.featuredAmount')).to_have_text('$5.00')
 expect(first.locator('.featuredMessage')).to_have_text('Thanks for the guide!')
 expect(first.locator('.threadToggle')).to_contain_text('View 1 comment · Support creator')
 expect(first.locator('.postEngagementRow [data-repost]')).to_be_visible()
 expect(first.locator('.homeActionMenu button[data-toggle=following]')).to_have_count(0)
 expect(page.get_by_text('Other content')).to_have_count(0)
 expect(page.locator('.postBottomNav')).not_to_be_visible()
 expect(page.locator('#profile .follow')).to_have_text('+ Follow')
 page.locator('#profile .follow').click()
 expect(page.locator('#profile .follow')).to_have_text('Following')
 expect(page.locator('#channelCount')).to_have_text('12 Aempy followers')
 assert requests[-1]['action']=='follow' and requests[-1]['name']==CHANNEL
 page.locator('#profile .follow').click()
 expect(page.locator('#channelCount')).to_have_text('11 Aempy followers')
 page.screenshot(path='/tmp/aempy-channel-desktop.png',full_page=False)
 for label,title in [('Videos','Gaming walkthrough'),('Shorts','Quick gaming clip'),('Articles','Indie creator guide')]:
  page.locator('#categories').get_by_role('button',name=label,exact=True).click()
  expect(page.locator('#videos .clip')).to_have_count(1)
  expect(page.locator('#videos .clip')).to_contain_text(title)
 page.get_by_role('button',name='All posts',exact=True).click()
 expect(page.locator('#videos .clip')).to_have_count(3)
 page.get_by_role('button',name='Search',exact=True).click()
 expect(page.locator('#contextSearchPage #videoSearch')).to_be_focused()
 expect(page.locator('.postSearchPanel')).to_be_in_viewport()
 page.locator('#videoSearch').fill('not a real match')
 expect(page.locator('#videos').get_by_text('No matching posts.')).to_be_visible()
 expect(page.locator('.postSearchHint')).to_have_text('No matching posts.')
 page.keyboard.press('Escape')
 expect(page.locator('#videos .clip')).to_have_count(3)
 expect(page.locator('#videoSearch')).not_to_be_visible()
 page.get_by_role('button',name='Search',exact=True).click()
 page.locator('#videoSearch').fill('Gaming walkthrough')
 expect(page.locator('.postSearchLinks a')).to_have_count(1)
 expect(page.locator('.postSearchLinks a')).to_contain_text('Gaming walkthrough')
 page.get_by_role('button',name='Back from search').click()
 expect(page.locator('#videoSearch')).not_to_be_visible()
 expect(page.locator('#videos .clip')).to_have_count(3)
 page.get_by_role('button',name='list view').click()
 expect(page.locator('#videos')).to_have_class('list')
 page.get_by_role('button',name='grid view').click()
 expect(page.locator('#videos')).to_have_class('grid')
 page.locator('.threadToggle').first.click()
 expect(page.locator('.threadBody')).to_contain_text('Sign in to comment')
 page.locator('.threadToggle').first.click()
 expect(page.locator('.threadBody')).to_have_count(0)
 page.locator('.postMore summary').first.click()
 expect(page.locator('.postMore[open] button[data-boost]')).to_be_visible()
 expect(page.locator('.postEngagementRow button[data-repost]').first).to_be_visible()
 expect(page.locator('.postMore[open] button[data-link]')).to_be_visible()
 page.locator('.postMore summary').first.click()
 page.set_viewport_size({'width':390,'height':844})
 page.reload(wait_until='domcontentloaded')
 expect(page.locator('#channelAboutDetails')).to_be_visible()
 expect(page.locator('#channelAboutDetails')).not_to_have_attribute('open','')
 page.locator('#channelAboutDetails summary').click()
 expect(page.locator('#channelAbout')).to_contain_text(state['bio'])
 page.locator('#channelAboutDetails summary').click()
 expect(page.locator('.channelLayouts')).not_to_be_visible()
 expect(page.locator('.postBottomNav')).to_be_visible()
 expect(page.locator('header .menu')).to_be_hidden()
 expect(page.locator('header .search')).to_be_visible()
 expect(page.locator('.channelActions')).to_be_visible()
 assert page.locator('.channelClip .media').first.evaluate('e=>Math.abs(e.getBoundingClientRect().width-innerWidth)<=1'),'mobile channel video must be full width'
 page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path='/tmp/aempy-channel-mobile.png',full_page=False)
 page.get_by_role('button',name='Search',exact=True).click()
 expect(page.locator('#contextSearchPage #videoSearch')).to_be_focused()
 assert page.evaluate('scrollY')==0,'opening search must not jump below profile'
 page.locator('#videoSearch').fill('Indie')
 expect(page.locator('.postSearchLinks a')).to_have_count(2)
 page.screenshot(path='/tmp/aempy-channel-search-mobile.png')
 page.get_by_role('button',name='Back from search').click()
 expect(page.locator('#videoSearch')).not_to_be_visible()
 expect(page.locator('#videos .clip')).to_have_count(3)
 page.locator('.channelClip .homeCommentArea').first.scroll_into_view_if_needed()
 page.screenshot(path='/tmp/aempy-channel-featured-mobile.png',full_page=False)
 for width in (320,390,768,1024):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'overflow at {width}'
 page.set_viewport_size({'width':390,'height':844})
 page.locator('#categories').get_by_role('button',name='Articles',exact=True).click()
 page.get_by_role('link',name='Indie creator guide',exact=True).click()
 expect(page.locator('.watchBody h1')).to_have_text('Indie creator guide')
 # Owner-only editing survives the redesign.
 state['editable']=True
 page.goto(BASE+'/channel/@Example%20channel',wait_until='domcontentloaded')
 expect(page.locator('#channelManagement')).to_be_visible()
 page.locator('#channelManagement summary').click()
 page.get_by_role('button',name='Edit profile',exact=True).click()
 expect(page.locator('#channelEditor')).to_be_visible()
 page.get_by_label('Bio',exact=True).fill('Updated public bio')
 page.get_by_role('button',name='Save profile',exact=True).click()
 expect(page.locator('#channelAbout')).to_contain_text('Updated public bio')
 page.get_by_label('Show subscriber count on Home').check()
 expect(page.get_by_label('Show subscriber count on Home')).to_be_checked()
 assert requests[-1]['action']=='visibility'
 page.goto(BASE+'/channel/@Nonexistent',wait_until='domcontentloaded')
 expect(page.get_by_text('This channel has no posts available on Aempy.')).to_be_visible()
 expect(page.get_by_text('No posts yet.')).to_be_visible()
 assert not errors,errors
 browser.close()
print('Clean channel browser tests passed: follow, counts, public profile, owner settings, category tabs, search, mixed content, links, desktop and mobile, featured paid comments and compact action menu.')
