"""Local mocked signup, existing-account onboarding and public-comment UI tests.
Start with test-only Supabase URL/key; all auth, account, and comment calls are mocked."""
import json, os, time
from playwright.sync_api import sync_playwright, expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
USER={'id':'22000000-0000-0000-0000-000000000001','email':'creator@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'access_token':'mock-access-token','refresh_token':'mock-refresh-token','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}
CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
def constant(value):
    return lambda route:route.fulfill(json=value)
def auth_mock(route):
    if route.request.method=='OPTIONS':route.fulfill(status=200,headers=CORS,body='')
    elif '/signup' in route.request.url:
        payload=route.request.post_data_json
        assert payload['data']=={'aempy_username':'game_explorer','aempy_display_name':'Game Explorer'},payload
        route.fulfill(status=200,headers=CORS,json={'user':USER,'session':None})
    else:route.fulfill(status=200,headers=CORS,json=USER)
with sync_playwright() as p:
    kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
    if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**kwargs)
    signup=browser.new_page(viewport={'width':390,'height':844})
    signup.route('https://account-test.supabase.co/**',auth_mock)
    signup.goto(BASE+'/account?signup=1',wait_until='domcontentloaded')
    expect(signup.get_by_role('heading',name='Create account')).to_be_visible(timeout=25000)
    signup.get_by_label('Display name').fill('Game Explorer')
    signup.get_by_label('Username').fill('Game_Explorer')
    signup.get_by_label('Email address').fill(USER['email'])
    signup.get_by_label('Password',exact=True).fill('test-only-password')
    signup.get_by_role('button',name='Create account',exact=True).click()
    expect(signup.get_by_text('Check your email for a confirmation link.',exact=False)).to_be_visible(timeout=15000)
    assert signup.evaluate('document.documentElement.scrollWidth<=innerWidth')
    browser.close()
    browser=p.chromium.launch(**kwargs)
    page=browser.new_page(viewport={'width':1280,'height':900})
    session_json=json.dumps(json.dumps(SESSION))
    page.add_init_script("localStorage.setItem('sb-account-test-auth-token',"+session_json+");localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+session_json+");")
    page.route('https://account-test.supabase.co/**',auth_mock)
    for endpoint,value in {'videos':[],'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{}}.items():
        page.route(BASE+'/'+endpoint,constant(value))
    identity={'profile':None}
    def profile_mock(route):
        if route.request.method=='POST':
            data=route.request.post_data_json
            if data['action']=='claim':
                assert data['username']=='game_explorer'
                identity['profile']={'username':data['username'],'displayName':data['displayName']}
            elif data['action']=='display':identity['profile']['displayName']=data['displayName']
            else:raise AssertionError(data)
        route.fulfill(json=identity)
    page.route(BASE+'/profiles',profile_mock)
    page.goto(BASE+'/account',wait_until='domcontentloaded')
    expect(page.get_by_role('heading',name='Complete your profile')).to_be_visible(timeout=25000)
    page.get_by_label('Display name').fill('Game Explorer')
    page.get_by_label('Username').fill('Game_Explorer')
    page.get_by_role('button',name='Save profile').click()
    expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=15000)
    expect(page.get_by_text('@game_explorer',exact=True)).to_be_visible()
    page.get_by_role('button',name='Account settings').click()
    page.get_by_role('button',name='Edit',exact=True).click()
    page.get_by_label('New display name').fill('Explorer Updated')
    page.get_by_role('button',name='Save',exact=True).click()
    expect(page.get_by_role('heading',name='Explorer Updated')).to_be_visible()
    page.route(BASE+'/comments',constant({'owner':False,'studio':False,'enabled':False,'share':70,'price':100,'profile':identity['profile'],'entries':[{'name':'Real player','username':'real_player','message':'Hi there!','created':1000,'receipt':'fake'},{'name':'Legacy name','message':'Old reply','created':1000,'receipt':'old'}]}))
    page.route('https://www.youtube.com/**',lambda route:route.abort())
    page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
    page.goto(BASE+'/watch/E3Huy2cdih0?comments=E3Huy2cdih0',wait_until='domcontentloaded')
    expect(page.locator('.commentIdentity')).to_contain_text('@game_explorer',timeout=20000)
    expect(page.locator('.reply').first).to_contain_text('Real player @real_player')
    expect(page.locator('.reply').nth(1)).to_contain_text('Legacy name')
    assert page.locator('input[name=alias]').count()==0
    browser.close()
print('Mocked signup, existing-account profile claim, display-name editing, and comment identity rendering passed.')
