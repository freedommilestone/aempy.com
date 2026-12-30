"""Authenticated badge route and public profile follow controls, using synthetic API responses."""
import os,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
KEY='sb-fyiygeejsylbthfcddgi-auth-token'
fixture=Path('/tmp/aempy-public-profile-fixture.html').read_text()
id=re.search('data-interest-profile="([a-f0-9]{64})"',fixture).group(1)
title={'key':'game:elden-ring','kind':'game','name':'Elden Ring','label':'RPG','href':'/game/elden-ring'}
path='/profile/'+id+'/badge/game%3Aelden-ring/legacy';thread='badge:'+id+':game:elden-ring:legacy'
rows=[{'ref':'a'*64,'name':'Fan','username':'fan','message':'How did you beat the boss?','amount':200,'created':1700000000000}]
state={'visible':True,'followed':False};actions=[]
def token(r):return r.request.headers.get('authorization','').split(' ')[-1]
def session(page,name):
 page.evaluate("""([key,name])=>{if(name)localStorage.setItem(key,JSON.stringify({access_token:name,user:{id:name},expires_at:Date.now()/1000+3600}));else localStorage.removeItem(key);window.dispatchEvent(new StorageEvent('storage',{key}))}""",[KEY,name])
def interests(r):
 if not state['visible']:return r.fulfill(status=404,json={'error':'Badge is private or unavailable.'})
 if 'badge=' in r.request.url:return r.fulfill(json={'id':id,'title':title,'status':'Completed','owner':{'id':id,'name':'Test Creator','username':'creator'},'self':token(r)=='owner'})
 r.fulfill(json={'entries':[{**title,'status':'Completed','badgeHref':path}],'self':token(r)=='owner','invites':False})
def follow(r):
 if r.request.method=='POST':state['followed']=r.request.post_data_json['value']
 r.fulfill(json={'followers':2+int(state['followed']),'following':5,'followed':state['followed'],'canFollow':True,'self':False})
def comments(r):
 x=r.request.post_data_json;actions.append(x);assert x['id']==thread
 owner=token(r)=='owner'
 if x['action']=='owner-reply':
  assert owner and x['ref']=='a'*64
  rows.append({'ref':'b'*64,'name':'Test Creator','username':'creator','ownerReply':True,'replyTo':'a'*64,'message':x['message'],'created':1700000001000})
 if x['action']=='checkout':
  assert not owner and x['price']==200 and x['message']=='Great guide!'
  return r.fulfill(status=409,json={'error':'Mock checkout stopped before payment.'})
 r.fulfill(json={'entries':rows,'price':200,'minimum':200,'owner':owner,'studio':False,'enabled':True,'share':70,'profile':{'displayName':'Test User','username':'tester'},'liveCheckout':True,'badge':True})
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/profile/'+id,lambda r:r.fulfill(body=fixture,content_type='text/html'))
 page.route(BASE+'/interests/api**',interests);page.route(BASE+'/profiles/social**',follow);page.route(BASE+'/comments',comments)
 page.route(BASE+'/profiles',lambda r:r.fulfill(json={'profile':{'username':'tester','displayName':'Test Viewer'}}));page.route(BASE+'/notifications/api',lambda r:r.fulfill(json={'unread':0}))
 page.goto(BASE+path,wait_until='domcontentloaded')
 expect(page.locator('#badgeStatus')).to_contain_text('Sign in')
 assert not actions
 session(page,'viewer')
 expect(page.get_by_role('heading',name='Elden Ring')).to_be_visible()
 expect(page.get_by_text('How did you beat the boss?')).to_be_visible()
 expect(page.get_by_role('button',name='Pay $2.00 & post comment')).to_be_visible()
 expect(page.get_by_role('button',name='＋ Image')).to_have_count(0)
 page.get_by_label('Ask a question').fill('Great guide!');page.get_by_role('button',name='Pay $2.00 & post comment').click()
 expect(page.get_by_text('Mock checkout stopped before payment.')).to_be_visible()
 session(page,'owner');expect(page.get_by_text('Creator comment settings')).to_be_visible()
 page.get_by_text('Creator comment settings').click()
 expect(page.get_by_label('Price per comment (USD)')).to_have_attribute('min','2')
 page.get_by_text('Reply for free').click();page.get_by_label('Your reply').fill('Use a shield and learn the attack timing.');page.get_by_role('button',name='Post reply').click()
 expect(page.get_by_text('Use a shield and learn the attack timing.')).to_be_visible()
 for width in [320,390,768,1366]:
  page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 page.set_viewport_size({'width':390,'height':844});page.evaluate('scrollTo(0,0)');page.screenshot(path='/tmp/aempy-badge-discussion-mobile.png')
 page.goto(BASE+'/profile/'+id,wait_until='domcontentloaded');session(page,'viewer')
 expect(page.locator('#profileSocialCounts')).to_contain_text('Followers')
 page.get_by_role('button',name='+ Follow').click();expect(page.get_by_role('button',name='Following',exact=True)).to_be_visible()
 expect(page.locator('#profileSocialCounts')).to_contain_text('3')
 page.get_by_role('link',name='Discussion →').click();expect(page.get_by_role('heading',name='Elden Ring')).to_be_visible()
 state['visible']=False;page.reload(wait_until='domcontentloaded');expect(page.locator('#badgeStatus')).to_have_text('Badge is private or unavailable.')
 expect(page.locator('#badgeDiscussion')).to_be_hidden()
 assert not errors,errors
 browser.close()
print('Badge browser passed: authenticated private gate, badge discussion, real-price UI without payment, owner free reply, follow, responsive layout, hidden badge.')
