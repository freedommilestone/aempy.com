"""Signup answers and private account settings using synthetic auth and API data."""
import os,time,json
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
USER={'id':'22000000-0000-0000-0000-000000000001','email':'tester@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'access_token':'mock-access-token','refresh_token':'mock-refresh-token','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}
CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
signups=[];requests=[];answer={'gender':'non_binary'}
def auth(route):
    if route.request.method=='OPTIONS':return route.fulfill(status=200,headers=CORS,body='')
    if '/signup' in route.request.url:
        signups.append(route.request.post_data_json['data'])
        return route.fulfill(status=200,headers=CORS,json={'user':USER,'session':None})
    return route.fulfill(status=200,headers=CORS,json=USER)
def gender(route):
    requests.append(route.request.method)
    assert route.request.headers['authorization']=='Bearer mock-access-token'
    if route.request.method=='POST':
        payload=route.request.post_data_json
        assert payload['accountId']==USER['id']
        assert payload['gender'] in ('female',None)
        answer['gender']=payload['gender']
    route.fulfill(json=answer)
with sync_playwright() as p:
    def browser():
        return p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
    for selection in ('male',''):
        b=browser();page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
        page.route('https://**/*',lambda r:r.abort());page.route('https://account-test.supabase.co/**',auth)
        page.goto(BASE+'/account?signup=1',wait_until='domcontentloaded')
        expect(page.get_by_role('heading',name='Before you create an account')).to_be_visible(timeout=25000)
        expect(page.locator('select[name=gender]')).to_have_count(0)
        page.get_by_label('Date of birth').fill('1990-02-28')
        page.get_by_role('button',name='Continue').click()
        expect(page.get_by_role('heading',name='Create account')).to_be_visible()
        field=page.locator('select[name=gender]')
        expect(field).to_have_value('')
        expect(field.locator('option')).to_have_text(['Prefer not to say','Female','Male','Non-binary','Another identity'])
        assert not field.evaluate('e=>e.required')
        if selection:field.select_option(selection)
        for width in (320,390,1024):
            page.set_viewport_size({'width':width,'height':844})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        page.set_viewport_size({'width':390,'height':844})
        if selection:page.screenshot(path='/tmp/aempy-gender-signup.png',full_page=True)
        page.get_by_label('Display name').fill('Fixture Person')
        page.get_by_label('Username').fill('fixture_person')
        page.get_by_label('Email address').fill(USER['email'])
        page.get_by_label('Password',exact=True).fill('test-only-password')
        page.get_by_role('button',name='Create account',exact=True).click()
        expect(page.get_by_text('Check your email for a confirmation link.',exact=False)).to_be_visible(timeout=15000)
        if selection:assert signups[-1]['aempy_gender']==selection
        else:assert 'aempy_gender' not in signups[-1]
        assert signups[-1]['aempy_birth_date']=='1990-02-28'
        b.close()
    b=browser();page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://**/*',lambda r:r.abort());page.route('https://account-test.supabase.co/**',auth)
    page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(SESSION))+")")
    set_audience(page,BASE,'adult','mock-access-token')
    for endpoint,data in {'age':{'status':'adult'},'profiles':{'profile':{'username':'fixture_person','displayName':'Fixture Person','publicId':'a'*64}},'preferences**':{'preferences':{'topics':[],'games':[],'completed':True}},'profiles/social**':{'following':0,'followers':0,'people':[]},'notifications/api':{'unread':0,'preferences':{}},'credits/balance':{'availableCredits':0,'mode':'demo_only','checkoutAvailable':False}}.items():
        page.route(BASE+'/'+endpoint,(lambda data:lambda r:r.fulfill(json=data))(data))
    page.route(BASE+'/account/gender',gender)
    page.goto(BASE+'/account?settings=1',wait_until='domcontentloaded')
    expect(page.get_by_role('heading',name='Account settings',exact=True)).to_be_visible(timeout=25000)
    assert not requests,'Gender does not load with dashboard or collapsed settings'
    page.get_by_text('Sign-in & security',exact=True).click()
    page.locator('.privateGenderSettings summary').click()
    field=page.get_by_label('Gender (optional)',exact=True)
    expect(field).to_have_value('non_binary')
    field.select_option('female')
    page.get_by_role('button',name='Save gender').click()
    expect(page.get_by_text('Private details saved.',exact=True)).to_be_visible()
    assert answer['gender']=='female'
    page.screenshot(path='/tmp/aempy-gender-settings.png',full_page=True)
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('heading',name='Account settings',exact=True)).to_be_visible(timeout=25000)
    page.get_by_text('Sign-in & security',exact=True).click()
    page.locator('.privateGenderSettings summary').click()
    expect(field).to_have_value('female')
    field.select_option('')
    page.get_by_role('button',name='Save gender').click()
    expect(page.get_by_text('Gender answer cleared.',exact=True)).to_be_visible()
    assert answer['gender'] is None
    assert requests==['GET','POST','GET','POST'],requests
    page.goto(BASE+'/privacy',wait_until='domcontentloaded')
    expect(page.get_by_text('Optional gender helps Aempy understand its audience.',exact=False)).to_be_visible()
    assert not errors,errors
    b.close()
print('Private gender browser passed: optional signup field, explicit answers and skip, responsive form, lazy private settings, persistence and clearing.')
