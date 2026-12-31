"""Mocked feed navigation test. Run against a locally started Aempy server.
No real views, follows, comments, boosted posts or sign-ins are created."""
import os,json,time
from age_browser_helper import set_audience
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
POSTS=[
 {'id':'Article0001','title':'Indie creator guide','channel':'Example channel','game':'Indie game','category':'Articles','created':1798412522000,'article':True,'description':'A short guide to building games.','minutes':1},
 {'id':'Short000001','title':'Quick gaming clip','channel':'Example channel','game':'Elden Ring','category':'Highlights','created':1798412522001,'short':True}
]
DATA={'videos':POSTS,'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[{'channel':'Xbox','count':4,'following':True,'visible':True}]},'viewers':{'FYH9n37B7Yw':24},'boosts':{'active':[],'plans':{}},'comments':{'owner':False,'studio':False,'enabled':False,'price':0,'entries':[]}}
def handler(value):return lambda route:route.fulfill(json=value)
def adult(page):
 session={'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':int(time.time())+3600}
 page.add_init_script("try{if(location.hostname==='127.0.0.1'||location.hostname==='localhost')localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")}catch{}")
 set_audience(page,BASE,'adult')
 page.route(BASE+'/age',handler({'status':'adult'}))
 page.route(BASE+'/preferences*',handler({'preferences':{'completed':True,'topics':[],'games':[]},'signals':{}}))
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':1366,'height':900},reduced_motion='reduce');adult(page)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for route,value in DATA.items():page.route(BASE+'/'+route+'*',handler(value))
 page.route('https://www.youtube.com/**',lambda route:route.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
 page.goto(BASE+'/',wait_until='domcontentloaded')
 expect(page.locator('body')).to_have_class('cleanHome')
 expect(page.locator('#videos .clip')).to_have_count(13,timeout=15000)
 expect(page.locator('#rail')).not_to_be_visible()
 expect(page.locator('#right')).not_to_be_visible()
 expect(page.locator('#sections button')).to_have_count(4)
 expect(page.locator('.homeBottomNav')).not_to_be_visible()
 expect(page.locator('.composer')).not_to_be_visible()
 expect(page.locator('.homeCreate')).to_be_visible()
 expect(page.locator('header nav a',has_text='Discover')).to_be_visible()
 meta=page.locator('.homeClip').filter(has=page.locator('[data-viewers="FYH9n37B7Yw"]')).locator('.homeMetaGrid')
 expect(meta.locator('.homeAvatarLink')).to_have_attribute('href','/channel/@Xbox')
 expect(meta.locator('.homePostTitle')).to_be_visible()
 expect(meta.locator('.homeChannelLink')).to_have_text('Xbox')
 expect(meta.locator('.subscriberBadge')).to_have_text('4 followers')
 expect(meta.locator('.homeGame')).to_have_count(0)
 expect(meta.locator('.curatedTag')).to_have_count(0)
 expect(meta).not_to_contain_text('Forza Horizon 5')
 expect(meta).not_to_contain_text('Curated')
 expect(meta.locator('[data-viewers]')).to_have_text('24 views')
 expect(meta.locator('time')).to_have_attribute('datetime',__import__('re').compile('^20'))
 expect(page.locator('.homeClip [data-viewers="Short000001"]')).to_have_text('0 views')
 mark=page.locator('.homeClip .thumb .aempyPlayMark').first
 expect(mark).to_be_visible()
 expect(mark).to_have_attribute('aria-hidden','true')
 expect(mark.locator('svg path')).to_have_count(1)
 assert mark.evaluate('e=>{const r=e.getBoundingClientRect(),t=e.closest(".thumb").getBoundingClientRect();return Math.abs(r.x+r.width/2-(t.x+t.width/2))<1&&Math.abs(r.y+r.height/2-(t.y+t.height/2))<1&&r.width>=60&&r.height>=44}'), 'brand play control must be centered'
 expect(page.locator('.homeArticle .aempyPlayMark')).to_have_count(0)
 expect(page.locator('.homeClip .thumb').first).to_have_attribute('aria-label',__import__('re').compile('^Play '))
 expect(page.locator('.homeArticle [data-viewers]')).to_have_count(0)
 assert page.locator('.homeClip .threadToggle').first.evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight'), 'primary support action should remain visible beneath a wide video'
 page.screenshot(path='/tmp/aempy-clean-home-desktop.png',full_page=False)
 page.get_by_role('button',name='Search',exact=True).click()
 expect(page.locator('#videoSearch')).to_be_visible()
 page.locator('#videoSearch').fill('Elden Ring')
 expect(page.locator('#videos .clip')).to_have_count(3)
 page.get_by_role('button',name='Search',exact=True).click()
 expect(page.locator('#videos .clip')).to_have_count(13)
 # The default feed includes every content type without filter or Options controls.
 expect(page.get_by_role('combobox',name='Content filter')).to_have_count(0)
 expect(page.get_by_text('Options',exact=True)).to_have_count(0)
 expect(page.get_by_text('Quick gaming clip',exact=True)).to_be_visible()
 expect(page.get_by_text('Indie creator guide',exact=True)).to_be_visible()
 page.locator('#sections').get_by_role('button',name='Following',exact=True).click()
 expect(page.locator('#videos .clip')).to_have_count(1)
 expect(page.get_by_text('Xbox',exact=True)).to_be_visible()
 page.get_by_role('button',name='For you',exact=True).click()
 expect(page.locator('#videos .clip')).to_have_count(13)
 # Retired Picks deep link falls back to the full feed.
 page.goto(BASE+'/?feed=picks',wait_until='domcontentloaded')
 expect(page.locator('#videos .clip')).to_have_count(13)
 expect(page.locator('#homeScope')).not_to_be_visible()
 expect(page.locator('#autoplayToggle')).to_have_count(0)
 page.get_by_role('button',name='Menu',exact=True).click()
 expect(page.locator('#autoplayToggle')).to_have_count(0)
 expect(page.get_by_role('button',name='grid view')).to_have_count(0)
 expect(page.locator('header nav')).not_to_contain_text('Personalize feed')
 expect(page.locator('header nav')).not_to_contain_text('Aempy picks')
 expect(page.locator('#videos')).to_have_class('list')
 page.get_by_role('button',name='Menu',exact=True).click()
 page.locator('.homeCreate').click()
 expect(page).to_have_url(BASE+'/create?type=video')
 expect(page.get_by_role('heading',name='Post',exact=True)).to_be_visible()
 expect(page.locator('#videoForm')).to_be_visible()
 expect(page.locator('[data-create-type=short]')).to_be_visible()
 expect(page.locator('[data-create-type=article]')).to_be_visible()
 assert page.locator('dialog[open]').count()==0
 page.get_by_role('link',name='Back to Home',exact=False).click()
 expect(page.locator('#videos .clip')).to_have_count(13)
 page.locator('.postMore summary').first.click()
 expect(page.locator('.postMore[open] button[data-boost]')).to_be_visible()
 expect(page.locator('.postMore[open] button[data-toggle=following],.postMore[open] button[data-repost],.postMore[open] .addCollectionLink')).to_have_count(0)
 expect(page.locator('.postMore[open] .postMoreMenu > *')).to_have_count(5)
 for selector in ('[data-toggle=liked]','[data-toggle=videos]','[data-link]','[data-boost]','.reportPostLink'):
  expect(page.locator('.postMore[open] '+selector)).to_be_visible()
 page.locator('.postMore summary').first.click()
 page.set_viewport_size({'width':390,'height':844})
 expect(page.locator('.homeBottomNav')).to_be_visible()
 expect(page.locator('header .homeCreate')).not_to_be_visible()
 expect(page.locator('header .menu')).to_be_hidden()
 expect(page.locator('header #homeRefresh')).to_be_hidden()
 expect(page.locator('header .search')).to_be_visible()
 expect(page.locator('header .noticeBell')).to_be_hidden()
 expect(page.locator('header nav')).to_be_hidden()
 for width in (320,390,768,1024):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'overflow at {width}'
 page.set_viewport_size({'width':390,'height':844})
 assert meta.locator('.homePostTitle').evaluate('(e)=>e.getBoundingClientRect().top < e.closest(".homeMetaGrid").querySelector(".homeChannelIdentity").getBoundingClientRect().top'),'title should come first'
 expect(page.locator('.homeBottomNav a',has_text='Discover')).to_have_attribute('href','/discover')
 expect(page.locator('.homeBottomNav a',has_text='Account')).to_have_attribute('href','/account')
 assert page.locator('.homeBottomNav a').evaluate_all("els=>els.map(e=>e.getAttribute('href'))")==['/','/discover','/create','/notifications','/account']
 page.locator('.homeBottomNav a[href="/account"]').click()
 expect(page.locator('#mobileAccountDrawer')).to_be_visible()
 expect(page.locator('#mobileAccountDrawer a[href="/communities"]')).to_be_visible()
 expect(page.locator('#mobileAccountDrawer a[href="/save-history"]')).to_be_visible()
 assert page.locator('#mobileAccountDrawer').evaluate('e=>Math.abs(e.getBoundingClientRect().right-innerWidth)<1')
 page.screenshot(path='/tmp/aempy-mobile-account-drawer.png')
 page.keyboard.press('Escape')
 expect(page.locator('#mobileAccountDrawer')).to_be_hidden()
 expect(page.locator('.homeBottomNav a[href="/account"]')).to_be_focused()
 page.evaluate('window.scrollTo(0,0)')
 first=page.locator('.homeClip .media:not(.portrait)').first
 assert first.evaluate('e=>Math.abs(e.getBoundingClientRect().width-innerWidth)<=1'), 'video must be full device width'
 expect(page.locator('.homeClip .threadToggle').first).to_contain_text('View comments')
 expect(page.locator('.homeClip .thumb .aempyPlayMark').first).to_be_visible()
 first_mark=page.locator('.homeClip .thumb .aempyPlayMark').first
 assert first_mark.evaluate('e=>{const r=e.getBoundingClientRect(), t=e.closest(".thumb").getBoundingClientRect();return Math.abs(r.x+r.width/2-(t.x+t.width/2))<1 && Math.abs(r.y+r.height/2-(t.y+t.height/2))<1}')
 page.screenshot(path='/tmp/aempy-clean-home-mobile.png',full_page=False)
 page.locator('.homeActionMenu summary').first.click()
 expect(page.locator('.postMore[open] .postMoreMenu > *')).to_have_count(5)
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 page.screenshot(path='/tmp/aempy-home-menu-mobile.png',full_page=False)
 page.locator('.homeActionMenu summary').first.click()
 page.locator('.homeBottomNav .homeMobileCreate').click()
 expect(page.get_by_role('heading',name='Post',exact=True)).to_be_visible()
 expect(page).to_have_url(BASE+'/create?type=video')
 page.goto(BASE+'/watch/E3Huy2cdih0',wait_until='domcontentloaded')
 expect(page.locator('main.watchPage')).to_be_visible(timeout=15000)
 expect(page.locator('.related h2')).to_have_text('Up next')
 expect(page.locator('.watchGame')).to_contain_text('Elden Ring')
 expect(page.locator('.watchCreatorRow [data-toggle=following]')).to_be_visible()
 page.locator('.watchActionRow .homeActionMenu summary').click()
 expect(page.locator('.watchActionRow .postMore[open] [data-repost]')).to_be_visible()
 expect(page.locator('.watchActionRow .postMore[open] .addCollectionLink')).to_be_visible()
 expect(page.locator('.postBottomNav')).to_be_visible()
 expect(page.locator('header .menu')).to_be_hidden()
 expect(page.locator('header .search')).to_be_visible()
 expect(page.locator('header .noticeBell')).to_be_hidden()
 assert page.locator('.homeBottomNav').count()==0
 page.goto(BASE+'/channel/@Xbox',wait_until='domcontentloaded')
 source_card=page.locator('.channelClip').first
 source_card.locator('.homeActionMenu summary').click()
 expect(source_card.locator('[data-repost]')).to_be_visible()
 expect(source_card.locator('.addCollectionLink')).to_be_visible()
 page.goto(BASE+'/game/1245620',wait_until='domcontentloaded')
 expect(page.locator('#sections')).not_to_contain_text('Aempy picks')
 expect(page.locator('#socialBar')).not_to_contain_text('Tune your feed')
 assert not errors,errors
 # Autoplay remains enabled even for a legacy browser that previously turned it off.
 auto=browser.new_page(viewport={'width':1366,'height':900},reduced_motion='no-preference');adult(auto)
 auto.on('pageerror',lambda e:errors.append(str(e)))
 auto.add_init_script("try{localStorage.setItem('aempy-home-autoplay','off')}catch{};window.playEvents=[]")
 for route,value in DATA.items():auto.route(BASE+'/'+route+'*',handler(value))
 auto.route('https://www.youtube-nocookie.com/**',lambda route:route.fulfill(body='<html></html>',content_type='text/html'))
 auto.route('https://www.youtube.com/iframe_api',lambda route:route.fulfill(content_type='text/javascript',body="""
 (function(){
   window.YT={Player:class{
     constructor(frame,{events}){this.frame=frame;this.events=events;setTimeout(()=>events.onReady({target:this}),0)}
     mute(){this.muted=true}
     playVideo(){window.playEvents.push({id:this.frame.parentNode.id,muted:this.muted});this.events.onStateChange({target:this,data:1})}
     getCurrentTime(){return 0}
     getPlayerState(){return 1}
     destroy(){}
   }};
   window.onYouTubeIframeAPIReady();
 })()
 """))
 auto.goto(BASE+'/',wait_until='domcontentloaded')
 expect(auto.locator('#videos .clip')).to_have_count(13)
 auto.wait_for_function('playEvents.length>=1',timeout=15000)
 assert auto.evaluate('playEvents.every(e=>e.muted)')
 expect(auto.locator('.feedPlayer')).to_have_count(1)
 initial=auto.evaluate('playEvents.at(-1).id')
 auto.locator('.clip .media').last.scroll_into_view_if_needed()
 auto.wait_for_function('(initial)=>playEvents.some(e=>e.id!==initial)',arg=initial,timeout=15000)
 expect(auto.locator('.feedPlayer')).to_have_count(1)
 assert not errors,errors
 browser.close()
print('Clean home browser tests passed: desktop/mobile layout, search, mixed feed, always-on muted autoplay, create and post actions, detail navigation.')
