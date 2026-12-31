from age_browser_helper import set_audience
"""Local mocked signup, existing-account onboarding and public-comment UI tests.
Start with test-only Supabase URL/key; all auth, account, and comment calls are mocked."""
import json, os, time
from urllib.parse import urlsplit,parse_qs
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
        redirect=parse_qs(urlsplit(route.request.url).query).get('redirect_to',[''])[0]
        assert parse_qs(urlsplit(redirect).query).get('onboarding')==['1']
        assert payload['data']=={'aempy_username':'game_explorer','aempy_display_name':'Game Explorer','aempy_birth_date':'1990-02-28'},payload
        route.fulfill(status=200,headers=CORS,json={'user':USER,'session':None})
    else:route.fulfill(status=200,headers=CORS,json=USER)
with sync_playwright() as p:
    kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process']}
    if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**kwargs)
    signup=browser.new_page(viewport={'width':390,'height':844})
    signup.route('https://account-test.supabase.co/**',auth_mock)
    signup.goto(BASE+'/account?signup=1',wait_until='domcontentloaded')
    expect(signup.get_by_role('heading',name='Before you create an account')).to_be_visible(timeout=25000)
    expect(signup.get_by_label('Email address')).not_to_be_visible()
    signup.get_by_label('Date of birth').fill('1990-02-28')
    signup.get_by_role('button',name='Continue').click()
    expect(signup.get_by_role('heading',name='Create account')).to_be_visible()
    signup.get_by_label('Display name').fill('Game Explorer')
    signup.get_by_label('Username').fill('Game_Explorer')
    signup.get_by_label('Email address').fill(USER['email'])
    signup.get_by_label('Password',exact=True).fill('test-only-password')
    signup.get_by_role('button',name='Create account',exact=True).click()
    expect(signup.get_by_text('Check your email for a confirmation link.',exact=False)).to_be_visible(timeout=15000)
    assert signup.evaluate('document.documentElement.scrollWidth<=innerWidth')
    browser.close()
    browser=p.chromium.launch(**kwargs)
    child=browser.new_page(viewport={'width':390,'height':844})
    requested=[]
    child.route('https://account-test.supabase.co/**',lambda route:(requested.append(route.request.url),route.abort()))
    child.goto(BASE+'/account?signup=1',wait_until='domcontentloaded')
    expect(child.get_by_role('heading',name='Before you create an account')).to_be_visible(timeout=25000)
    child.get_by_label('Date of birth').fill('2022-01-01')
    child.get_by_role('button',name='Continue').click()
    expect(child.get_by_role('heading',name='Account unavailable')).to_be_visible()
    expect(child.get_by_label('Email address')).not_to_be_visible()
    assert not any('/signup' in x for x in requested)
    browser.close()
    browser=p.chromium.launch(**kwargs)
    page=browser.new_page(viewport={'width':1280,'height':900})
    session_json=json.dumps(json.dumps(SESSION))
    page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+session_json+");localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+session_json+");")
    page.route('https://account-test.supabase.co/**',auth_mock)
    for endpoint,value in {'videos':[],'timeline':{'me':'testplayer','following':[],'shares':[],'totals':{}},'subscriptions':{'studio':False,'channels':[]},'viewers':{},'boosts':{}}.items():
        page.route(BASE+'/'+endpoint,constant(value))
    set_audience(page,BASE,'adult','mock-access-token')
    age={'status':'required'}
    def age_mock(route):
        if route.request.method=='POST':
            assert route.request.post_data_json=={'birthDate':'1990-02-28'}
            age['status']='adult'
        route.fulfill(json=age)
    page.route(BASE+'/age',age_mock)
    page.route(BASE+'/preferences*',constant({'preferences':{'topics':[],'games':[],'completed':True},'signals':{}}))
    identity={'profile':None}
    def profile_mock(route):
        if route.request.method=='POST':
            data=route.request.post_data_json
            if data['action']=='claim':
                assert data['username']=='game_explorer'
                identity['profile']={'username':data['username'],'displayName':data['displayName']}
            elif data['action']=='edit':
                assert data['username']=='new_explorer'
                assert data['displayName']=='Explorer Updated'
                assert 'channelName' not in data
                assert data['avatar'].startswith('/9j/')
                identity['profile']={'username':data['username'],'displayName':data['displayName'],'channelName':'Legacy Studio','publicId':'a'*64,'channelKey':'Player 1234567','avatarUrl':'/profile-avatar/'+'a'*64+'?v=1','trackingSince':'2026-12-29T00:00:00Z','history':{k:['2026-12-29T00:00:00Z'] for k in ['username','displayName','channelName','avatar']}}
            else:raise AssertionError(data)
        route.fulfill(json=identity)
    page.route(BASE+'/profiles',profile_mock)
    page.goto(BASE+'/account',wait_until='domcontentloaded')
    expect(page.get_by_role('heading',name='Confirm your date of birth')).to_be_visible(timeout=25000)
    page.get_by_label('Date of birth').fill('1990-02-28')
    page.get_by_role('button',name='Save and continue').click()
    expect(page.get_by_role('heading',name='Complete your profile')).to_be_visible(timeout=15000)
    page.get_by_label('Display name').fill('Game Explorer')
    page.get_by_label('Username').fill('Game_Explorer')
    page.get_by_role('button',name='Save profile').click()
    expect(page.get_by_role('heading',name='Game Explorer')).to_be_visible(timeout=15000)
    expect(page.get_by_text('@game_explorer',exact=True)).to_be_visible()
    if page.locator('.hubBottomNav').is_visible(): page.locator('.hubBottomNav a[href="/account"]').click()
    else: page.get_by_role('button',name='Open account menu').click()
    page.get_by_role('link',name='Account settings',exact=True).click()
    page.get_by_label('Display name',exact=True).fill('Explorer Updated')
    page.get_by_label('Username',exact=True).fill('new_explorer')
    expect(page.get_by_label('Channel name',exact=True)).to_have_count(0)
    import base64
    from PIL import Image
    import io
    image=io.BytesIO();Image.new('RGB',(480,240),'#527961').save(image,format='PNG')
    avatar=io.BytesIO();Image.new('RGB',(192,192),'#527961').save(avatar,format='JPEG')
    page.route(BASE+'/profile-avatar/**',lambda route:route.fulfill(body=avatar.getvalue(),content_type='image/jpeg'))
    page.locator('#profilePicture').set_input_files({'name':'test.png','mimeType':'image/png','buffer':image.getvalue()})
    expect(page.locator('.hubPictureEditor img')).to_be_visible()
    page.get_by_role('button',name='Save profile',exact=True).click()
    expect(page.get_by_role('heading',name='Explorer Updated')).to_be_visible()
    expect(page.get_by_text('Profile saved.',exact=False)).to_be_visible()
    page.locator('.hubProfileHistory summary').click()
    expect(page.locator('.hubProfileHistory').get_by_role('link',name='View public profile →')).to_have_attribute('href','/profile/'+'a'*64)
    expect(page.locator('.hubProfileHistory')).to_contain_text('1 change')
    for width in [320,390,768,1280]:
        page.set_viewport_size({'width':width,'height':844});page.wait_for_timeout(200)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width,page.evaluate("[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(e=>[e.className,e.tagName,e.getBoundingClientRect().right])"))
    page.set_viewport_size({'width':390,'height':844})
    expect(page.locator('.hubBottomNav .mobileAccountAvatar img')).to_have_attribute('src',identity['profile']['avatarUrl'])
    expect(page.locator('.hubBottomNav .mobileAccountAvatar img')).to_be_visible()
    page.screenshot(path='/tmp/aempy-profile-editor-mobile.png',full_page=True)
    page.route(BASE+'/comments',constant({'owner':False,'studio':False,'enabled':False,'share':70,'price':100,'profile':identity['profile'],'entries':[{'name':'Real player','username':'real_player','profileId':'b'*64,'message':'Hi there!','created':1000,'ref':'fake'},{'name':'Legacy name','message':'Old reply','created':1000,'ref':'old'}]}))
    page.route('https://www.youtube.com/**',lambda route:route.abort())
    page.route('https://www.youtube-nocookie.com/**',lambda route:route.abort())
    page.goto(BASE+'/watch/E3Huy2cdih0?comments=E3Huy2cdih0',wait_until='domcontentloaded')
    expect(page.locator('.commentIdentity')).to_contain_text('@new_explorer',timeout=20000)
    expect(page.locator('.reply').first).to_contain_text('Real player @real_player')
    expect(page.locator('.reply').first.get_by_role('link',name='Real player @real_player')).to_have_attribute('href','/profile/'+'b'*64)
    expect(page.locator('.reply').nth(1)).to_contain_text('Legacy name')
    assert page.locator('input[name=alias]').count()==0
    browser.close()
print('Mocked signup, existing-account profile claim, all-field editing and picture upload, and comment identity rendering passed.')
