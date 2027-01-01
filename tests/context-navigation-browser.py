"""Mobile native-style contextual navigation with real routes, no production writes."""
import os
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
    page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://**/*',lambda r:r.abort())
    for endpoint,data in {'age':{'status':'guest'},'videos':[],'timeline':{'me':'guest','following':[],'shares':[],'totals':{}},'subscriptions':{'channels':[]},'viewers':{},'boosts':{'active':[],'plans':{}},'comments':{'ageRestricted':True},'games/ratings':{'ratings':{}},'notifications/api':{'unread':0},'preferences':{'preferences':{'completed':True},'signals':{}}}.items():
        page.route(BASE+'/'+endpoint+'*',(lambda v:lambda r:r.fulfill(json=v))(data))
    # Fresh deep link goes to its semantic parent, not external history.
    page.goto(BASE+'/game/730',wait_until='domcontentloaded')
    back=page.get_by_role('link',name='Go back',exact=True)
    expect(back).to_be_visible();expect(back).to_have_attribute('href','/discover')
    expect(page.locator('.mobileProfileTrigger')).to_be_hidden()
    assert back.bounding_box()['x']<30 and back.bounding_box()['width']>=44
    back.click();expect(page).to_have_url(BASE+'/discover')
    expect(page.locator('.mobileProfileTrigger')).to_be_visible()
    # Real drill-down restores the actual catalog page and scroll position.
    target=page.locator('.discoverGameLink').nth(9)
    target.scroll_into_view_if_needed()
    before=page.evaluate('scrollY')
    detail=target.get_attribute('href')
    target.click();expect(page).to_have_url(BASE+detail)
    expect(back).to_be_visible();back.click()
    expect(page).to_have_url(BASE+'/discover')
    page.wait_for_function('(n)=>Math.abs(scrollY-n)<150',arg=before,timeout=10000)
    # Contextual back follows the actual previous route instead of a fixed parent.
    page.goto(BASE+'/game/grand-theft-auto-vi',wait_until='domcontentloaded')
    page.locator('.gameFindPlayers').click()
    expect(back).to_be_visible(timeout=15000)
    expect(back).to_have_attribute('href','/communities')
    back.click();expect(page).to_have_url(BASE+'/game/grand-theft-auto-vi')
    # Long secondary content: header tucks away on sustained downward scroll;
    # scrolling up brings back the same accessible arrow, bottom nav intact.
    page.goto(BASE+'/why-aempy',wait_until='domcontentloaded')
    expect(back).to_be_visible()
    expect(page.locator('main .backHome')).to_be_hidden()
    assert page.evaluate('document.documentElement.scrollHeight>innerHeight+200')
    page.mouse.wheel(0,900)
    page.wait_for_function("()=>document.querySelector('header').classList.contains('aempyHeaderHidden')")
    assert page.locator('header').bounding_box()['y']<0
    expect(page.locator('.postBottomNav')).to_be_visible()
    page.mouse.wheel(0,-100)
    page.wait_for_function("()=>!document.querySelector('header').classList.contains('aempyHeaderHidden')")
    assert abs(page.locator('header').bounding_box()['y'])<=2
    page.screenshot(path='/tmp/aempy-context-back.png')
    # Search and focus must hold the toolbar in view.
    page.goto(BASE+'/games/board-games',wait_until='domcontentloaded')
    expect(back).to_be_visible()
    page.locator('header .search').click()
    expect(page.locator('#discoverSearchPanel')).to_be_visible()
    page.mouse.wheel(0,500);page.wait_for_timeout(220)
    assert not page.locator('header').evaluate("e=>e.classList.contains('aempyHeaderHidden')")
    page.locator('#closeDiscoverFilters').click()
    # Desktop retains the original breadcrumb and normal menu.
    page.goto(BASE+'/why-aempy',wait_until='domcontentloaded')
    page.set_viewport_size({'width':1280,'height':900})
    expect(back).to_be_hidden();expect(page.locator('main .backHome')).to_be_visible()
    page.set_viewport_size({'width':320,'height':844})
    expect(back).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.locator('header .brand').evaluate('e=>getComputedStyle(e).fontSize')=='24px'
    # Returning from a direct footer page follows its previous in-site page.
    back.click();expect(page).to_have_url(BASE+'/games/board-games')
    assert not errors,errors
    b.close()
print('Context navigation passed: deep-link fallback, actual prior page/scroll restoration, scroll-aware header, search lock, desktop breadcrumbs and mobile touch targets.')
