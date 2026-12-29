"""Mocked account/browser test. Run against a local server with
NEXT_PUBLIC_SUPABASE_URL=https://account-test.supabase.co and a test-only key.
Never points at production or creates real accounts."""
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
PICK = json.loads((Path(__file__).parent.parent / "public/gallery/picks.json").read_text())[1]
DATA = {"profiles":{"profile":{"username":"game_explorer","displayName":"Game Explorer"}},"videos":[ARTICLE,VIDEO],"timeline":{"me":"testplayer","following":["abcdefgh123456789012"],"shares":[],"totals":{ARTICLE["id"]+"-100":{"liked":5,"videos":2,"myLike":True,"mySave":False},PICK["id"]:{"liked":3,"videos":4,"myLike":False,"mySave":True}}},"subscriptions":{"studio":False,"channels":[{"channel":NAME,"count":12,"following":False,"managedByMe":True,"profile":{"bio":"Guides and builds","links":["https://example.test"]}},{"channel":"Xbox","count":5,"following":True}]},"viewers":{VIDEO["id"]:100}}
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
    page.add_init_script("localStorage.setItem('sb-account-test-auth-token',"+json.dumps(json.dumps(SESSION))+");localStorage.setItem("+json.dumps("aempy-"+USER_ID+"-opened")+",JSON.stringify(['"+ARTICLE["id"]+"']));localStorage.setItem("+json.dumps("aempy-"+USER_ID+"-watched")+",JSON.stringify(['"+PICK["id"]+"']));")
    def auth_mock(route):
        cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS"}
        if route.request.method=="OPTIONS": route.fulfill(status=200,headers=cors,body="")
        else: route.fulfill(status=200,headers=cors,json=USER)
    page.route("https://account-test.supabase.co/**",auth_mock)
    for endpoint,value in DATA.items(): page.route(BASE+"/"+endpoint,handler_for(value))
    page.goto(BASE+"/account",wait_until="domcontentloaded")
    expect(page.get_by_role("heading",name="Your gaming library")).to_be_visible(timeout=25000)
    expect(page.get_by_role("heading",name="Game Explorer")).to_be_visible()
    expect(page.get_by_text("@game_explorer",exact=True)).to_be_visible()
    expect(page.get_by_role("link",name="Try credits · Demo →")).to_have_attribute("href","/credits")
    expect(page.get_by_text(PICK["title"],exact=True)).to_be_visible(timeout=15000)
    page.get_by_role("button",name="Liked",exact=True).click()
    expect(page.get_by_text(ARTICLE["title"],exact=True)).to_be_visible()
    page.get_by_role("button",name="Recently opened",exact=True).click()
    expect(page.get_by_text(ARTICLE["title"],exact=True)).to_be_visible()
    page.get_by_role("button",name="Playback history",exact=True).click()
    expect(page.get_by_text(PICK["title"],exact=True)).to_be_visible()
    page.get_by_role("button",name="Following",exact=True).click()
    expect(page.get_by_text("Xbox",exact=True)).to_be_visible()
    page.get_by_role("button",name="Creator dashboard").click()
    expect(page.get_by_role("heading",name="Build your channel")).to_be_visible()
    expect(page.get_by_text("12 Aempy subscribers")).to_be_visible()
    expect(page.get_by_text("Guides and builds")).to_be_visible()
    expect(page.get_by_role("heading",name="Shared from this browser")).to_be_visible()
    expect(page.get_by_text("Browser-only shared clip")).to_be_visible()
    page.screenshot(path="/tmp/account-creator-desktop.png",full_page=True)
    page.set_viewport_size({"width":390,"height":844})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), "Mobile overflow"
    page.screenshot(path="/tmp/account-creator-mobile.png",full_page=True)
    page.get_by_role("button",name="My library").click()
    page.get_by_role("button",name="Saved",exact=True).click()
    page.screenshot(path="/tmp/account-viewer-mobile.png",full_page=True)
    page.get_by_role("button",name="Account settings").click()
    expect(page.get_by_text("creator@example.test").last).to_be_visible()
    assert not errors,errors
    browser.close()
print("Account hub browser tests passed: authenticated mock, saved/liked/history/following, creator metrics and channel, account settings, mobile layout.")
