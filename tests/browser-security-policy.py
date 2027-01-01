"""Exercise actual enforcement of the configured policy in local Chromium.

All URLs are intercepted with synthetic fixtures. No requests reach Aempy,
Supabase, YouTube or a third party, and no real form/API mutation is made.
"""
import json, os, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
headers=json.loads(subprocess.check_output(['node','tests/browser-security.cjs','--fixture'],cwd=root,text=True))
origin='https://aempy.fixture.invalid'
allowed='https://account-test.supabase.co'
unapproved='https://unapproved.fixture.invalid'
html="""<!doctype html><html><head>
<script>
window.checks={inline:true};
window.cspEvents=[];
window.addEventListener('securitypolicyviolation',e=>cspEvents.push([e.disposition,e.effectiveDirective,e.blockedURI]));
try {eval("window.checks.eval=true")}catch(e){checks.evalBlocked=true}
</script>
<script src="/local.js"></script>
<script src="https://www.youtube.com/iframe_api"></script>
<script src="https://unapproved.fixture.invalid/blocked.js"></script>
</head><body>
<iframe id="video" src="https://www.youtube-nocookie.com/embed/fixture"></iframe>
<iframe id="blockedFrame" src="https://unapproved.fixture.invalid/blocked-frame"></iframe>
<form id="badForm" action="https://unapproved.fixture.invalid/blocked-form" method="POST"><button>Submit</button></form>
<script>
Promise.all([
  fetch('https://account-test.supabase.co/auth/v1/health').then(r=>r.ok).then(ok=>checks.auth=ok).catch(()=>checks.auth=false),
  fetch('https://unapproved.fixture.invalid/blocked-fetch').then(()=>checks.externalFetch=true).catch(()=>checks.externalFetch=false),
  fetch('/same-origin').then(r=>r.ok).then(ok=>checks.sameOrigin=ok)
]).then(()=>checks.done=true);
</script></body></html>"""
admin_html="""<!doctype html><html><body><script>window.adminInline=true</script>
<script src="/local.js"></script><form method="post" action="/admin"><button>Submit</button></form></body></html>"""
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
    page=browser.new_page()
    seen=[]
    def handle(route):
        url=route.request.url
        seen.append((route.request.method,url))
        if url==origin+'/':
            route.fulfill(status=200,headers={**headers['/'],'content-type':'text/html'},body=html)
        elif url==origin+'/admin':
            route.fulfill(status=200,headers={**headers['/admin'],'content-type':'text/html'},body=admin_html)
        elif url==origin+'/local.js':
            route.fulfill(status=200,content_type='text/javascript',body='window.checks.localScript=true')
        elif url=='https://www.youtube.com/iframe_api':
            route.fulfill(status=200,content_type='text/javascript',body='window.checks.youtubeScript=true')
        elif url=='https://www.youtube-nocookie.com/embed/fixture':
            route.fulfill(status=200,content_type='text/html',body='<title>Video fixture</title>')
        elif url==allowed+'/auth/v1/health':
            route.fulfill(status=200,headers={'access-control-allow-origin':origin,'content-type':'application/json'},body='{}')
        elif url==origin+'/same-origin':
            route.fulfill(status=200,content_type='application/json',body='{}')
        else:
            route.abort()
    page.route('**/*',handle)
    page.goto(origin+'/')
    page.wait_for_function('window.checks?.done')
    checks=page.evaluate('checks')
    assert checks['inline'] and checks['localScript'] and checks['youtubeScript'],checks
    assert checks['auth'] and checks['sameOrigin'],checks
    assert checks['evalBlocked'] and 'eval' not in checks and not checks['externalFetch'],checks
    assert any(url=='https://www.youtube-nocookie.com/embed/fixture' for _,url in seen),seen
    page.evaluate("document.getElementById('badForm').requestSubmit()")
    page.wait_for_timeout(400)
    assert not any(url.startswith(unapproved) for _,url in seen),seen
    events=page.evaluate('cspEvents')
    assert any(d=='report' and directive.startswith('script-src') for d,directive,_ in events),events
    assert any(d=='enforce' and directive=='connect-src' for d,directive,_ in events),events
    assert any(d=='enforce' and directive=='frame-src' for d,directive,_ in events),events
    assert any(d=='enforce' and directive=='form-action' for d,directive,_ in events),events
    seen.clear()
    page.goto(origin+'/admin')
    page.wait_for_timeout(100)
    assert not page.evaluate('Boolean(window.adminInline)')
    assert not any(url==origin+'/local.js' for _,url in seen),seen
    assert page.locator('form button').is_visible()
    browser.close()
print('Browser policy passed: permitted same-origin/YouTube/Auth fixtures, blocked unapproved script/fetch/frame/form and eval, report-only inline migration, admin scripts refused.')
