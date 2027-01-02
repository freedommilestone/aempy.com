"""Browser workflow using server-rendered fixture and mocked authenticated API.
No network writes, signups, memberships or charges in production."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
base={'slug':'indie-devs','name':'Indie Devs','description':'A real group for developers to discuss original games.','rules':'Be kind and respect intellectual property.','category':'Gaming','mode':'free','priceCents':0,'owner':{'id':'a'*64,'name':'Indie Creator','username':'indie_creator'},'memberCount':1,'review':'approved','archived':False,'checkoutAvailable':False,'role':None,'banned':False,'posts':[],'members':[],'reports':[]}
own={'id':'b'*64,'name':'Test Viewer','username':'test_viewer'}
state=dict(base)
actions=[]
def mock(route):
    d=route.request.post_data_json
    a=d['action'];actions.append(a)
    if a=='createParty':
        assert d['titleKey']=='game:test-game' and d['visibility']=='invite' and d['mode']=='paid' and d['priceCents']==499 and d['accept'] and 'slug' not in d and d['maxMembers']==12
        state.update({'mode':'paid','priceCents':499,'name':'Paid Devs','role':'owner','slug':'indie-devs','review':'pending'})
    elif a=='mine':
        route.fulfill(json={'communities':[state] if state['role'] else [],'titleCommunities':[{'key':'game:test-game','name':'Test Game','kind':'game','label':'RPG'}],'invitations':[]});return
    elif a=='join':
        assert state['mode']=='free'
        state.update(role='member',memberCount=2)
    elif a=='leave':
        state.update(role=None,memberCount=1,posts=[])
    elif a=='post':
        state['posts'].insert(0,{'id':str(len(state['posts'])+1),'author':own,'title':d.get('title','Reply'),'body':d['body'],'replyTo':d.get('replyTo'),'created':1798574400000,'canRemove':True})
    elif a=='report':
        route.fulfill(json={'reported':True});return
    route.fulfill(json={'community':state})
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'guest'}))
 page.route(BASE+'/communities',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-directory.html').read_text()))
 page.route(BASE+'/communities/indie-devs',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-detail.html').read_text()))
 page.route(BASE+'/communities/api',mock)
 page.goto(BASE+'/communities',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Featured communities & parties')).to_be_visible()
 expect(page.locator('.communityFeatureShelf')).to_have_count(1)
 expect(page.get_by_role('heading',name='Sponsored communities & parties')).to_have_count(0)
 expect(page.locator('#featuredGroupsRail')).to_contain_text('Indie Devs')
 expect(page.locator('#featuredGroupsRail [data-sample-placement]').first).to_contain_text('Sample placement · Not paid')
 expect(page.locator('#featuredGroupsRail .communityFeatureCard:not([data-sample-placement])').first).to_be_visible()
 assert page.locator('#featuredGroupsRail .communityFeatureCard').evaluate_all('cards=>new Set(cards.map(c=>c.getAttribute("href"))).size===cards.length')
 expect(page.locator('#communityMineCards .titleCommunityCard')).to_have_count(0)
 expect(page.locator('#groupState')).to_contain_text('Sign in')
 page.locator('.mobileProfileTrigger').click()
 expect(page.locator('#mobileAccountDrawer a[href="/communities"]')).to_have_attribute('aria-current','page')
 page.get_by_role('button',name='Close account menu').click()
 expect(page.locator('#communitySearchPanel')).to_be_hidden()
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),('directory',width)
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-communities-mobile.png',full_page=True)
 page.locator('header .search').click()
 page.locator('#communitySearch').fill('unmatched')
 expect(page.locator('#communityNoResults')).to_be_visible()
 expect(page.locator('#communityBrowse')).to_be_hidden()
 expect(page.locator('#communityMine')).to_be_hidden()
 page.locator('#communitySearch').fill('GTA')
 expect(page.get_by_role('option',name='Grand Theft Auto VI Action · Community')).to_be_visible()
 page.locator('#communitySearch').fill('Test G')
 expect(page.get_by_role('option',name='Test Game RPG · Community')).to_be_visible()
 page.locator('#communitySearch').fill('Indie')
 expect(page.get_by_role('option',name='Indie Devs Gaming · Party')).to_be_visible()
 page.keyboard.press('Escape')
 expect(page.locator('#communitySearchPanel')).to_be_hidden()
 expect(page.locator('#communityBrowse')).to_be_visible()
 page.locator('header .search').click()
 page.locator('#communitySearch').fill('Indie')
 page.keyboard.press('Enter')
 expect(page.locator('#communityResultCards')).to_contain_text('Indie Devs')
 page.locator('#communitySearch').fill('Ind')
 page.keyboard.press('ArrowDown')
 expect(page.locator('#communitySearch')).to_have_attribute('aria-activedescendant','communitySuggest0')
 page.keyboard.press('Enter')
 expect(page.locator('#communityMemberArea')).to_be_hidden()
 expect(page.get_by_role('link',name='Sign in / account')).to_be_visible()
 page.evaluate("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({access_token:'mock-token',user:{id:'test-user'},expires_at:Date.now()/1000+3600}))")
 page.reload(wait_until='domcontentloaded')
 page.get_by_role('button',name='Join for free').click()
 expect(page.get_by_role('heading',name='Discussions',exact=True)).to_be_visible()
 page.locator('#communityPost input[name=title]').fill('My game question')
 page.locator('#communityPost textarea').fill('How do you prototype an indie game?')
 page.get_by_role('button',name='Publish to members').click()
 expect(page.get_by_role('heading',name='My game question')).to_be_visible()
 page.get_by_role('button',name='Reply',exact=True).click()
 page.locator('[data-reply-form] textarea').fill('A follow-up for other members.')
 page.get_by_role('button',name='Post reply').click()
 expect(page.get_by_text('A follow-up for other members.')).to_be_visible()
 page.locator('[data-report]').first.click()
 page.locator('[data-report-form]:visible select').select_option('Spam or scam')
 page.get_by_role('button',name='Send report').click()
 expect(page.locator('#communityStatus')).to_contain_text('Report sent')
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),('detail',width)
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path='/tmp/aempy-community-detail-mobile.png',full_page=True)
 page.on('dialog',lambda d:d.accept())
 page.get_by_role('button',name='Leave party').click()
 expect(page.locator('#communityMemberArea')).to_be_hidden()
 page.goto(BASE+'/communities/create',wait_until='domcontentloaded')
 expect(page.get_by_role('heading',name='Create a party.')).to_be_visible()
 page.locator('#partyTitle').select_option('game:test-game')
 page.locator('.partyOptions summary').click()
 page.locator('select[name=visibility]').select_option('invite')
 page.locator('input[name=name]').fill('Paid Devs')
 expect(page.locator('input[name=slug]')).to_have_count(0)
 page.locator('input[name=maxMembers]').fill('12')
 page.locator('textarea[name=description]').fill('A community for independent developers to learn new skills.')
 page.locator('textarea[name=rules]').fill('Be respectful and post original work.')
 page.locator('input[name=mode][value=paid]').check()
 page.locator('input[name=price]').fill('4.99')
 page.locator('input[name=accept]').check()
 page.screenshot(path='/tmp/aempy-community-create-mobile.png',full_page=True)
 page.get_by_role('button',name='Create party',exact=True).click()
 expect(page).to_have_url(BASE+'/communities/indie-devs')
 expect(page.locator('.communityDetailHero h1')).to_have_text('Paid Devs.')
 expect(page.locator('#communityOwnerSettings')).to_be_visible()
 assert 'createParty' in actions and 'join' in actions and actions.count('post')==2 and 'report' in actions and 'leave' in actions
 assert not errors,errors
 b.close()
 print('Community browser passed: responsive directory, search, guest gate, join, discussion/reply/report, leave, paid configuration and owner settings.')
