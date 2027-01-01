"""Test real public routes, footer links and responsive information pages."""
import os
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
def handler(value):return lambda route:route.fulfill(json=value)
with sync_playwright() as p:
 kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
 if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**kwargs)
 page=browser.new_page(viewport={'width':1366,'height':900},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for endpoint,value in {'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'count':0,'price':0,'enabled':False,'top':None,'owner':False,'studio':False,'entries':[]}}.items():page.route(BASE+'/'+endpoint+'*',handler(value))
 page.route('https://www.youtube.com/**',lambda route:route.abort())
 page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
 page.goto(BASE+'/',wait_until='domcontentloaded')
 footer=page.locator('footer.siteFooter')
 expected=['/why-aempy','/how-it-works','/advertise','/help','/developers','/community-guidelines','/privacy','/terms']
 assert footer.locator('nav a').evaluate_all('(links)=>links.map(a=>a.getAttribute("href"))')==expected
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert footer.evaluate('el=>el.scrollWidth<=el.clientWidth'),f'Footer overflows at {width}'
  expect(footer.get_by_role('link',name='Privacy',exact=True)).to_be_visible()
 page.set_viewport_size({'width':1366,'height':900})
 expect(footer.get_by_role('link',name='Advertise',exact=True)).to_have_attribute('href','/advertise')
 expect(footer.get_by_role('link',name='How it works',exact=True)).to_have_attribute('href','/how-it-works')
 footer.get_by_role('link',name='Advertise',exact=True).click()
 expect(page.get_by_role('heading',name='Reach the right gaming audience.')).to_be_visible()
 expect(page.get_by_role('heading',name='Paid comments',exact=True)).to_be_visible()
 expect(page.get_by_role('heading',name='Boost a post',exact=True)).to_be_visible()
 expect(page.get_by_role('heading',name='Sponsor a game',exact=True)).to_be_visible()
 expect(page.get_by_text('Up to three distinct paid games rotate across Discover’s Featured Games shelves for eligible adult viewers.')).to_be_visible()
 expect(page.locator('.pricePlan')).to_have_count(3)
 expect(page.locator('.pricePlan')).to_contain_text(['250 impressions$2','1,000 impressions$7','2,500 impressions$15'])
 expect(page.get_by_role('link',name='Prepare a game campaign →')).to_have_attribute('href','/ads?new=game')
 expect(page.locator('.formatPreview')).to_have_count(3)
 expect(page.locator('.availability')).to_have_count(2)
 page.screenshot(path='/tmp/aempy-advertise-desktop.png',full_page=False)
 page.locator('footer.siteFooter').get_by_role('link',name='How it works').click()
 expect(page.get_by_role('heading',name='Watch. Create. Support.')).to_be_visible()
 expect(page.locator('.howHeroPhoto img,.howSplit img')).to_have_count(3)
 for photo in page.locator('.howHeroPhoto img,.howSplit img').all():
  photo.scroll_into_view_if_needed()
  photo.evaluate('img=>img.decode()')
  assert photo.evaluate('img=>img.naturalWidth>=800&&img.naturalHeight>0&&!!img.alt')
 expect(page.locator('.howCommentBadge')).to_have_text('Illustration · not a real payment')
 expect(page.locator('.howAdExample figcaption small')).to_have_text('Example placement · Not paid')
 for role in ('viewers','creators','advertisers'):
  expect(page.locator('.howJump a[href="#'+role+'"]')).to_be_visible()
  expect(page.locator('#'+role)).to_be_attached()
 page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path='/tmp/aempy-how-desktop.png',full_page=False)
 expect(page.get_by_role('heading',name='One $5 paid comment')).to_be_visible()
 expect(page.locator('.moneyNumbers')).to_contain_text('$3.50')
 expect(page.locator('.moneyNumbers')).to_contain_text('$1.50')
 expect(page.get_by_role('link',name='Explore advertising →')).to_have_attribute('href','/advertise')
 expect(page.get_by_text('Eligible adults can promote a game in Discover’s rotating Featured Games shelves when available.',exact=False)).to_be_visible()
 expect(page.get_by_role('link',name='Start creating →')).to_have_attribute('href','/account?signup=1')
 page.get_by_text('Is Aempy free to use?',exact=True).click()
 expect(page.get_by_text('Watching eligible public content is free. Eligible signed-in adults can read comments for free.',exact=False)).to_be_visible()
 page.evaluate('window.scrollTo(0,0)')
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'How page overflow at {width}'
 page.set_viewport_size({'width':390,'height':844})
 expect(page.locator('.postBottomNav')).to_be_visible()
 assert page.locator('.howHeroPhoto').bounding_box()['y']<page.locator('.howHeroCopy>p').bounding_box()['y']
 page.evaluate('window.scrollTo(0,0)')
 page.screenshot(path='/tmp/aempy-how-mobile.png',full_page=False)
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 page.locator('footer.siteFooter').get_by_role('link',name='Advertise').click()
 expect(page.get_by_role('heading',name='Reach the right gaming audience.')).to_be_visible()
 page.screenshot(path='/tmp/aempy-advertise-mobile.png',full_page=False)
 for width in (320,390,768,1024):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'Advertise overflow at {width}'
 page.goto(BASE+'/channel/@Xbox',wait_until='domcontentloaded')
 expect(page.locator('footer.siteFooter a[href="/advertise"]')).to_be_attached()
 page.goto(BASE+'/watch/E3Huy2cdih0',wait_until='domcontentloaded')
 expect(page.locator('footer.siteFooter a[href="/how-it-works"]')).to_be_attached()
 page.goto(BASE+'/articles/ai-tools-for-indie-game-developers',wait_until='domcontentloaded')
 expect(page.locator('footer.siteFooter a[href="/advertise"]')).to_be_attached()
 page.goto(BASE+'/discover',wait_until='domcontentloaded')
 expect(page.locator('footer.siteFooter a[href="/advertise"]')).to_be_attached()
 page.goto(BASE+'/creator-spotlight',wait_until='domcontentloaded')
 expect(page.locator('footer.siteFooter a[href="/how-it-works"]')).to_be_attached()
 page.goto(BASE+'/newsletter',wait_until='domcontentloaded')
 expect(page.locator('footer.siteFooter a[href="/advertise"]')).to_be_attached()
 assert not errors,errors
 browser.close()
print('Public information browser tests passed: homepage footer, advertising formats and real packages, how it works, payment split, FAQ, responsive layout and public-page footer links.')
