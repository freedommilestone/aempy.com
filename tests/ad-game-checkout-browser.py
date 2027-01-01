"""Existing game checkout can prefill a private dashboard draft, while disabled."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
USER={'id':'22000000-0000-0000-0000-000000000001','email':'fixture@example.test','aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
SESSION={'access_token':'mock-access-token','refresh_token':'mock-refresh-token','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}
ID='a0000000-0000-4000-8000-000000000001'
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844});errors=[];calls=[];page.on('pageerror',lambda error:errors.append(str(error)))
 page.add_init_script('localStorage.setItem('+json.dumps(KEY)+','+json.dumps(json.dumps(SESSION))+')')
 cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
 page.route('https://account-test.supabase.co/**',lambda r:r.fulfill(status=200,headers=cors,json=USER))
 def game(route):
  calls.append(route.request.post_data_json['action'])
  route.fulfill(json={'draft':None,'plans':{'250':200,'1000':700,'2500':1500},'enabled':False,'campaigns':[]})
 page.route(BASE+'/game-ads',game)
 page.route(BASE+'/ads/api',lambda r:r.fulfill(json={'drafts':[{'id':ID,'kind':'game','archived':False,'title':'Dashboard game','sponsor':'Studio','pitch':'Try the new game','theme':'night','url':'https://studio.itch.io/demo','quantity':'1000'}]}))
 page.goto(BASE+'/games/sponsor?draft='+ID)
 expect(page.get_by_label('Game title')).to_have_value('Dashboard game',timeout=15000)
 expect(page.get_by_label('Public sponsor name')).to_have_value('Studio')
 expect(page.get_by_label('Impression package')).to_have_value('1000')
 expect(page.get_by_role('button',name='Continue to Stripe · US$7')).to_be_disabled()
 assert calls==['read']
 page.goto(BASE+'/games/sponsor?draft=another-account')
 expect(page.get_by_text('This campaign draft is not available.')).to_be_visible()
 assert calls==['read','read']
 assert not errors,errors
 b.close()
print('Game checkout handoff: own saved draft prefilled, unknown/other draft denied, payment button disabled.')
