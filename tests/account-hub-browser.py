"""Mocked account/browser test. Run against a local server with
NEXT_PUBLIC_SUPABASE_URL=https://account-test.supabase.co and a test-only key.
Never points at production or creates real accounts."""
from age_browser_helper import set_audience
import hashlib, json, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE = os.environ.get("AEMPY_TEST_URL", "http://127.0.0.1:3010")
USER_ID = "22000000-0000-0000-0000-000000000001"
NAME = "Player " + hashlib.sha256(("aempy-player:user:" + USER_ID).encode()).hexdigest()[:7]
USER = {"id":USER_ID,"email":"creator@example.test","aud":"authenticated","role":"authenticated","app_metadata":{"provider":"email"},"user_metadata":{},"created_at":"2026-12-28T00:00:00Z"}
SESSION = {"access_token":"mock-access-token","refresh_token":"mock-refresh-token","token_type":"bearer","expires_in":3600,"expires_at":int(time.time())+3600,"user":USER}
ARTICLE = {"id":"Article0001","title":"My Elden Ring guide","channel":NAME,"game":"Elden Ring","category":"Articles","created":100,"article":True,"mine":True,"description":"Learn how to defeat the boss."}
VIDEO = {"id":"Video000001","title":"Browser-only shared clip","channel":"External channel","game":"Elden Ring","category":"Gameplay","created":200,"mine":True}
PICK = json.loads((Path(__file__).parent.parent / "lib/curated-posts.json").read_text())[1]
DATA = {"profiles":{"profile":{"username":"game_explorer","displayName":"Game Explorer"}},"videos?catalog=1":[ARTICLE,VIDEO,PICK],"timeline":{"me":"ffffffffffffffffffff","following":["abcdefgh123456789012"],"shares":[{"id":ARTICLE["id"],"key":ARTICLE["id"]+"-100","player":"a"*20,"time":101},{"id":ARTICLE["id"],"key":ARTICLE["id"]+"-100","player":"b"*20,"time":102},{"id":ARTICLE["id"],"key":ARTICLE["id"]+"-100","player":"a"*20,"time":103},{"id":ARTICLE["id"],"key":ARTICLE["id"]+"-99","player":"c"*20,"time":100},{"id":VIDEO["id"],"key":VIDEO["id"]+"-200","player":"a"*20,"time":200},{"id":PICK["id"],"key":PICK["id"],"player":"ffffffffffffffffffff","time":300}],"totals":{ARTICLE["id"]+"-100":{"liked":5,"videos":2,"myLike":True,"mySave":False},PICK["id"]:{"liked":3,"videos":4,"myLike":False,"mySave":True}}},"subscriptions":{"studio":False,"channels":[{"channel":NAME,"count":12,"following":False,"managedByMe":True,"profile":{"bio":"Guides and builds","links":["https://example.test"]}},{"channel":"Xbox","count":5,"following":True}]},"viewers":{VIDEO["id"]:100}}
def handler_for(value):
    def handler(route): route.fulfill(json=value)
    return handler

with sync_playwright() as p:
    kwargs = {"headless":True,"args":["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--single-process"]}
    if os.environ.get("CHROMIUM_PATH"): kwargs["executable_path"] = os.environ["CHROMIUM_PATH"]
    browser = p.chromium.launch(**kwargs)
    page = browser.new_page(viewport={"width":1280,"height":900})
    errors = []
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(SESSION))+");localStorage.setItem("+json.dumps("aempy-"+USER_ID+"-opened")+",JSON.stringify(['"+ARTICLE["id"]+"']));localStorage.setItem("+json.dumps("aempy-"+USER_ID+"-watched")+",JSON.stringify(['"+PICK["id"]+"']));")
    def auth_mock(route):
        cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS"}
        if route.request.method=="OPTIONS": route.fulfill(status=200,headers=cors,body="")
        else: route.fulfill(status=200,headers=cors,json=USER)
    page.route("https://account-test.supabase.co/**",auth_mock)
    page.route(BASE+'/age',handler_for({'status':'adult'}))
    page.route(BASE+'/notifications/api',handler_for({'unread':3,'preferences':{}}))
    page.route(BASE+'/credits/balance',handler_for({'availableCredits':0,'mode':'demo_only','checkoutAvailable':False}))
    page.route(BASE+'/profiles/social',handler_for({'following':1,'followers':3,'people':[{'id':'a'*64,'name':'Shared Fan','username':'shared_fan'}]}))
    page.route(BASE+'/interests/api?summary=1',handler_for({'entries':[{'key':'game:elden-ring','name':'Elden Ring','kind':'game','label':'RPG','href':'/game/elden-ring','status':'Completed','visible':True,'badgeHref':'/profile/'+'a'*64+'/badge/game%3Aelden-ring/legacy'},{'key':'show:one-piece','name':'One Piece','kind':'show','label':'Anime','href':'/entertainment/title/one-piece','status':'Watching','visible':False}]}))
    page.route(BASE+'/preferences*',handler_for({'preferences':{'topics':[],'games':[],'completed':True},'signals':{}}))
    set_audience(page,BASE,'adult','mock-access-token')
    for endpoint,value in DATA.items(): page.route(BASE+"/"+endpoint,handler_for(value))
    from datetime import datetime,timedelta,timezone
    daily=[{'day':(datetime.now(timezone.utc)-timedelta(days=29-i)).date().isoformat(),'gross':0,'estimated':0,'comments':0} for i in range(30)]
    daily[-1].update(gross=1000,estimated=700,comments=2)
    page.route(BASE+'/account/earnings',handler_for({'currency':'usd','periodDays':30,'gross':1000,'estimated':700,'comments':2,'earningItems':1,'partial':False,'daily':daily,'top':[{'title':'My Elden Ring guide','href':'/articles/Article0001','kind':'post','gross':1000,'estimated':700,'comments':2}]}))
    def menu(label):
        if page.locator('.hubBottomNav').is_visible(): page.locator('.hubBottomNav a[href="/account"]').click()
        else: page.get_by_role('button',name='Open account menu').click()
        page.locator('#mobileAccountDrawer').get_by_role('link',name=label,exact=True).click()
    page.goto(BASE+"/account",wait_until="domcontentloaded")
    expect(page.get_by_role("heading",name="Estimated creator earnings")).to_be_visible(timeout=25000)
    expect(page.locator('.earningsAmount')).to_have_text('$7.00')
    expect(page.locator('.earningsMetrics')).to_contain_text('$10.00')
    expect(page.locator('.earningsTopList')).to_contain_text('My Elden Ring guide')
    expect(page.locator('.hubNav')).to_have_count(0)
    page.screenshot(path="/tmp/account-creator-desktop.png",full_page=True)
    menu('My library')
    expect(page.get_by_role("heading",name="Your gaming library")).to_be_visible(timeout=25000)
    expect(page.locator(".hubSiteNav").get_by_role("link",name="Discover")).to_have_attribute("href","/discover")
    expect(page.locator(".hubHeaderCreate")).to_have_attribute("href","/create")
    expect(page.get_by_role("link",name="Notifications, 3 unread")).to_have_attribute("href","/notifications")
    expect(page.locator(".hubLibraryGrid button")).to_have_count(5)
    expect(page.locator(".hubBottomNav")).not_to_be_visible()
    expect(page.get_by_role("heading",name="Game Explorer")).to_be_visible()
    expect(page.locator(".hubSocialStats")).to_contain_text("3Followers")
    expect(page.locator(".hubInterestBadge").filter(has_text="Elden Ring")).to_have_attribute("href","/profile/"+"a"*64+"/badge/game%3Aelden-ring/legacy")
    expect(page.locator(".hubInterestBadge").filter(has_text="One Piece")).to_contain_text("Private")
    expect(page.get_by_text("@game_explorer",exact=True)).to_be_visible()
    expect(page.get_by_text(PICK["title"],exact=True)).to_be_visible(timeout=15000)
    expect(page.get_by_role("link",name="View public collection →")).to_have_attribute("href","/collections/player/ffffffffffffffffffff")
    page.get_by_role("button",name="Liked",exact=True).click()
    expect(page.get_by_text(ARTICLE["title"],exact=True)).to_be_visible()
    page.get_by_role("button",name="Recently opened",exact=True).click()
    expect(page.get_by_text(ARTICLE["title"],exact=True)).to_be_visible()
    page.get_by_role("button",name="Playback history",exact=True).click()
    expect(page.get_by_text(PICK["title"],exact=True)).to_be_visible()
    page.get_by_role("button",name="Following",exact=True).click()
    expect(page.get_by_text("Xbox",exact=True)).to_be_visible()
    expect(page.locator(".hubFollow").filter(has_text="Shared Fan")).to_be_visible()
    menu("Earnings dashboard")
    expect(page.get_by_role("heading",name="Creator performance")).to_be_visible()
    expect(page.locator(".hubStats .hubStat")).to_have_count(5)
    expect(page.locator(".hubStats .hubStat",has_text="Reposts received").locator("strong")).to_have_text("2")
    expect(page.get_by_role("progressbar",name="Creator checklist progress")).to_have_attribute("aria-valuenow","3")
    menu("My posts")
    expect(page.get_by_role("heading",name="Shared from this browser")).to_be_visible()
    expect(page.get_by_text("Browser-only shared clip")).to_be_visible()
    menu("Earnings dashboard")
    for width in [320,390,768,1024,1440]:
        page.set_viewport_size({"width":width,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"Overflow at {width}"
    page.set_viewport_size({"width":390,"height":844})
    expect(page.locator(".hubBottomNav")).to_be_visible()
    expect(page.locator(".hubBottomNav a[aria-current=page]")).to_have_accessible_name("Account")
    expect(page.locator('.hubBottomNav a').nth(2)).to_have_text('Create')
    expect(page.locator('.hubBottomNav a').nth(3)).to_have_attribute('href','/notifications')
    expect(page.locator('.hubBottomNav .mobileNoticeBadge')).to_have_text('3')
    expect(page.locator('.hubNoticeBell')).to_be_hidden()
    expect(page.locator('.hubBottomNav .mobileAccountInitial')).to_have_text('G')
    page.locator('.hubBottomNav a[href="/account"]').click()
    expect(page.locator('#mobileAccountDrawer')).to_be_visible()
    expect(page.locator('#mobileAccountDrawer a[href="/communities"]')).to_be_visible()
    expect(page.locator('#mobileAccountDrawer a[href="/credits"]')).to_contain_text("0 credits")
    page.keyboard.press('Escape')
    expect(page.locator('#mobileAccountDrawer')).to_be_hidden()
    page.locator('.hubBottomNav a[href="/account"]').click()
    expect(page.get_by_role("link",name="Save history",exact=True)).to_have_attribute("href","/save-history")
    page.keyboard.press("Escape")
    menu("My library")
    page.get_by_role("button",name="Saved",exact=True).click()
    expect(page.locator('#mobileAccountDrawer')).to_be_hidden()
    expect(page.get_by_role("navigation",name="Library filters").get_by_role("button",name="Saved")).to_have_attribute("aria-pressed","true")
    expect(page.locator("#hubSavedPosts")).to_contain_text(PICK["title"])
    menu("Earnings dashboard")
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path="/tmp/account-creator-mobile.png",full_page=True)
    menu("My library")
    page.get_by_role("button",name="Saved",exact=True).click()
    page.screenshot(path="/tmp/account-viewer-mobile.png",full_page=True)
    menu("Account settings")
    expect(page.get_by_text("creator@example.test").last).to_be_visible()
    expect(page.get_by_role("heading",name="Sign-in & security")).to_be_visible()
    expect(page.locator(".hubAdvanced").filter(has_text="Account ID & legacy source access")).not_to_have_attribute("open","")
    page.get_by_text("Account ID & legacy source access").click()
    expect(page.get_by_text(USER_ID,exact=True)).to_be_visible()
    expect(page.get_by_role("button",name="Sign out",exact=True)).to_be_visible()
    page.screenshot(path="/tmp/account-settings-mobile.png",full_page=True)
    page.evaluate("localStorage.setItem('aempy-"+USER_ID+"-hub-mode','creator')")
    page.goto(BASE+"/account?library=saved",wait_until="domcontentloaded")
    expect(page.get_by_role("heading",name="Your gaming library")).to_be_visible(timeout=25000)
    expect(page.get_by_role("navigation",name="Library filters").get_by_role("button",name="Saved")).to_have_attribute("aria-pressed","true")
    expect(page.locator("#hubSavedPosts")).to_contain_text(PICK["title"])
    zero={'currency':'usd','periodDays':30,'gross':0,'estimated':0,'comments':0,'earningItems':0,'partial':False,'daily':[dict(day=x['day'],gross=0,estimated=0,comments=0) for x in daily],'top':[]}
    page.route(BASE+'/account/earnings',handler_for(zero))
    page.goto(BASE+'/account',wait_until='domcontentloaded')
    expect(page.locator('.earningsAmount')).to_have_text('$0.00',timeout=25000)
    expect(page.get_by_text('Your first paid comment will start this chart.')).to_be_visible()
    page.route(BASE+'/account/earnings',handler_for(dict(zero,partial=True)))
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_text('Some records are unavailable.',exact=False)).to_be_visible(timeout=25000)
    expect(page.locator('.earningsAmount')).to_have_text('—')
    page.route(BASE+'/account/earnings',lambda r:r.fulfill(status=503,json={'error':'outage'}))
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_text('Could not refresh earnings.',exact=False)).to_be_visible(timeout=25000)
    expect(page.locator('.earningsAmount')).to_have_text('—')
    assert not errors,errors
    browser.close()
print("Account hub browser tests passed: authenticated mock, saved/liked/history/following, creator metrics and channel, account settings, mobile layout.")
