"""No-money lab smoke test against the local app. No real accounts, payment
methods, network calls to Stripe, public comments, or other live data."""
import os
from playwright.sync_api import sync_playwright, expect
BASE = os.environ.get("AEMPY_TEST_URL", "http://127.0.0.1:3010")
with sync_playwright() as p:
    kwargs={"headless":True,"args":["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--single-process"]}
    if os.environ.get("CHROMIUM_PATH"): kwargs["executable_path"]=os.environ["CHROMIUM_PATH"]
    browser=p.chromium.launch(**kwargs)
    page=browser.new_page(viewport={"width":1280,"height":900})
    errors=[];unexpected=[];page.on("pageerror",lambda error:errors.append(str(error)))
    def check(route):
        if route.request.url.startswith(BASE+"/"):route.continue_()
        else:unexpected.append(route.request.url);route.abort()
    page.route("**/*",check)
    response=page.goto(BASE+"/credits",wait_until="domcontentloaded")
    assert response.status==200
    expect(page.locator("#balance")).to_have_text("0")
    expect(page.locator("#send")).to_be_disabled()
    page.locator("#recharge").click()
    expect(page.locator("#balance")).to_have_text("500")
    expect(page.locator("#live-credit-balance")).to_have_text("0 credits")
    page.locator("#comment").fill("Great gameplay!")
    page.locator("#send").click()
    expect(page.locator("#balance")).to_have_text("450")
    expect(page.locator("#earnings")).to_have_text("$0.35")
    page.locator("[data-model=recharge]").click()
    expect(page.locator("#balance")).to_have_text("0")
    expect(page.locator("#quote-total")).to_have_text("$6.00")
    page.locator("#recharge").click()
    expect(page.locator("#balance")).to_have_text("500")
    expect(page.locator("#live-credit-balance")).to_have_text("0 credits")
    page.get_by_role("button",name="Highlighted 100 credits",exact=False).click()
    page.locator("#comment").fill("How did you beat that boss?")
    page.locator("#send").click()
    expect(page.locator("#balance")).to_have_text("400")
    expect(page.locator("#earnings")).to_have_text("$1.00")
    expect(page.locator("#contribution")).to_have_text("$0.53")
    page.locator("[data-model=split]").click()
    expect(page.locator("#balance")).to_have_text("450")
    page.set_viewport_size({"width":390,"height":844})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),"Mobile overflow"
    page.screenshot(path="/tmp/credits-live-demo-mobile.png",full_page=True)
    page.reload()
    expect(page.locator("#balance")).to_have_text("0")
    page.locator("[data-model=recharge]").click()
    expect(page.locator("#balance")).to_have_text("0")
    assert not errors,errors
    assert not unexpected,unexpected
    assert page.evaluate("Object.keys(localStorage).length") == 0
    browser.close()
print("Credit demo browser tests passed: both fee models, mobile, no persistent storage or external requests.")
