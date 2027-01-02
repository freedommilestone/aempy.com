"""Synthetic feed and watch follow flow. No production accounts or writes."""
import os,time
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
PID='a'*64
VIDEO={'id':'Profile0001','title':'Creator gameplay guide','channel':'Player abc1234','channelLabel':'Example Player','username':'example_player','profileId':PID,'sourceChannel':'Original YouTube Studio','game':'Elden Ring','category':'Guides','created':int(time.time()*1000)}
followed=False;actions=[]
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("try{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({user:{id:'viewer'},access_token:'mock-token',expires_at:Date.now()/1000+3600}))}catch{}")
 set_audience(page,BASE,'adult')
 def mock(data):return lambda r:r.fulfill(json=data)
 for endpoint,value in {'age':{'status':'adult'},'videos':[VIDEO],'viewers':{},'subscriptions':{'studio':False,'channels':[]},'boosts':{'active':[],'enabled':False},'comments':{'count':0,'price':0,'enabled':False},'preferences':{'signals':{}},'notifications/api':{'unread':0}}.items():page.route(BASE+'/'+endpoint+'*',mock(value))
 page.route(BASE+'/timeline',lambda r:r.fulfill(json={'me':'f'*20,'following':[],'profileFollowing':[PID] if followed else [],'shares':[],'totals':{}}))
 def follow(r):
  global followed
  body=r.request.post_data_json;assert body['profile']==PID
  followed=body['value'];actions.append(body)
  r.fulfill(json={'followed':followed,'following':0,'followers':int(followed),'canFollow':True})
 page.route(BASE+'/profiles/social',follow)
 page.route('https://**/*',lambda r:r.abort())
 page.goto(BASE+'/',wait_until='domcontentloaded')
 card=page.locator('.homeClip').filter(has_text=VIDEO['title'])
 expect(card.locator('.homeChannelLink')).to_have_text('Example Player')
 expect(card.locator('.homeCreatorHandle')).to_have_text('@example_player')
 expect(card.locator('.homeCreatorHandle')).to_have_attribute('href','/profile/'+PID)
 expect(card.locator('.homeChannelLink')).to_have_attribute('href','/profile/'+PID)
 expect(card.locator('.subscriberBadge')).to_have_count(0)
 card.locator('.homeActionMenu summary').click()
 expect(card.locator('[data-toggle=following],.addCollectionLink')).to_have_count(0)
 expect(card.locator('.postEngagementRow [data-repost]')).to_be_visible()
 card.locator('.homePostTitle').click()
 follow_control=page.locator('.watchCreatorRow button[data-toggle=following]')
 expect(follow_control).to_be_visible()
 follow_control.click()
 expect(follow_control).to_have_attribute('aria-pressed','true')
 assert actions==[{'profile':PID,'value':True}]
 page.goto(BASE+'/',wait_until='domcontentloaded')
 page.locator('#sections').get_by_role('button',name='Following',exact=True).click()
 expect(card).to_be_visible()
 page.goto(BASE+'/watch/'+VIDEO['id'],wait_until='domcontentloaded')
 expect(page.locator('.watchChannelLink')).to_have_attribute('href','/profile/'+PID)
 expect(page.get_by_text('YouTube source: Original YouTube Studio')).to_be_visible()
 expect(page.locator('.watchCreatorRow button[data-toggle=following]')).to_have_attribute('aria-pressed','true')
 page.locator('.watchCreatorRow button[data-toggle=following]').click()
 expect(page.locator('.watchCreatorRow button[data-toggle=following]')).to_have_attribute('aria-pressed','false')
 assert actions[-1]=={'profile':PID,'value':False}
 assert not errors,errors
 b.close()
print('Unified profile browser: username links, one follow relationship, Following feed, source credit, and unfollow passed.')
