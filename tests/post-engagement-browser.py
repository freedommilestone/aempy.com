"""Check ordering and confirmed interactions across videos, shorts, articles and links."""
import json,os,time
from playwright.sync_api import sync_playwright,expect
from age_browser_helper import set_audience
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
created=int(time.time()*1000)
v={'id':'Video000001','title':'Game walkthrough','channel':'Test creator','channelLabel':'Test creator','username':'test_creator','game':'Counter-Strike 2','category':'Guides','created':created}
short=dict(v,id='Short000001',title='A short clip',short=True)
article=dict(v,id='Article0001',title='An article',article=True,description='A guide for this test game.',minutes=1,category='Articles')
link=dict(article,id='Link0000001',title='Link post',externalUrl='https://example.test/post')
own=dict(v,id='Owner000001',title='My post',mine=True)
posts=[v,short,article,link,own]
key=lambda post:post['id']+'-'+str(created)
totals={key(p):{'liked':0,'videos':0,'myLike':False,'mySave':False} for p in posts}
shares=[];writes=[]
def timeline(r):
 x=r.request.post_data_json
 if x['action'] in ('liked','videos','repost'):
  writes.append(x);p=next(p for p in posts if p['id']==x['id'])
  if x['action']=='repost':
   shares[:]=[dict(id=p['id'],key=key(p),player='testplayer',time=created)] if x['value'] else []
  else:
   t=totals[key(p)];t[x['action']]=int(x['value']);t['myLike' if x['action']=='liked' else 'mySave']=x['value']
 return r.fulfill(json={'me':'testplayer','following':[],'profileFollowing':[],'shares':shares,'totals':totals})
def comment(r):
 body=r.request.post_data_json
 if body['action']=='preview':
  return r.fulfill(json={'count':1,'price':100,'enabled':True,'top':{'name':'Supporter','message':'Great guide','amount':500}})
 return r.fulfill(json={'price':100,'enabled':True,'owner':False,'studio':False,'entries':[{'name':'Supporter','message':'Great guide','amount':500,'created':created,'ref':'fixture'}],'share':70})
def mock(v):return lambda r:r.fulfill(json=v)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 dialogs=[]
 def unexpected_dialog(d):
  dialogs.append(d.message);d.dismiss()
 page.on('dialog',unexpected_dialog)
 page.route('https://**/*',lambda r:r.abort())
 session={'user':{'id':'engagement-fixture'},'access_token':'mock-token','expires_at':int(time.time())+3600}
 page.add_init_script("try{if(location.hostname==='127.0.0.1'||location.hostname==='localhost')localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps(session))+")}catch{}")
 set_audience(page,BASE,'adult')
 for endpoint,value in {'age':{'status':'adult'},'videos':posts,'viewers':{},'subscriptions':{'studio':False,'channels':[]},'boosts':{'active':[],'enabled':False},'preferences':{'preferences':{'completed':True},'signals':{}},'notifications/api':{'unread':0}}.items():
  page.route(BASE+'/'+endpoint+'*',mock(value))
 page.route(BASE+'/timeline',timeline);page.route(BASE+'/comments',comment)
 def checkrow(row,watch=False):
  expect(row).to_be_visible()
  assert row.locator(':scope > button').evaluate_all("els=>els.map(e=>e.dataset.toggle||('repost'in e.dataset?'repost':'comment'))")==['comment','liked','repost','videos']
  assert row.locator(':scope > button').evaluate_all("els=>els.every((e,i)=>!i||e.getBoundingClientRect().x>els[i-1].getBoundingClientRect().x)")
  for button in row.locator(':scope > button').all():
   expect(button.locator('svg')).to_be_visible()
   assert button.evaluate('e=>e.getBoundingClientRect().height>=44')
 # Delay writes in the browser rather than blocking Playwright's route
 # handler, so we can inspect state while the server has not received them.
 page.add_init_script("""(()=>{const fetch0=window.fetch.bind(window);window.fetch=async(resource,options)=>{
 if(resource==='/timeline'&&options?.body&&JSON.parse(options.body).action!=='read'){
 const delay=window.fixtureReactionDelay||0;
 if(delay)await new Promise(r=>setTimeout(r,delay));
 if(window.fixtureReactionFailure){window.fixtureReactionFailure=false;return new Response(null,{status:503})}
 }
 return fetch0(resource,options)
 }})()""")
 page.goto(BASE+'/',wait_until='domcontentloaded')
 for post in posts:
  card=page.locator('.homeClip').filter(has=page.locator('.homePostTitle',has_text=post['title']))
  checkrow(card.locator('.postEngagementRow'))
  expect(card.locator('.postEngagementRow > .homeActionMenu')).to_be_visible()
  assert card.locator('.homeCreatorHeader').bounding_box()['y'] < card.locator('.media,.storyCard').bounding_box()['y'] < card.locator('.homePostTitle').bounding_box()['y']
  expect(card.locator('.homeCreatorHandle')).to_have_text('@test_creator')
  assert card.locator('.postEngagementRow > .homeActionMenu summary').bounding_box()['height']>=44
  assert card.locator('.postEngagementRow > .homeActionMenu').bounding_box()['x'] > card.locator('[data-toggle=videos]').bounding_box()['x']
  expect(card.locator('.postMoreMenu [data-toggle=liked],.postMoreMenu [data-repost],.postMoreMenu [data-toggle=videos]')).to_have_count(0)
 card=page.locator('.homeClip').filter(has=page.locator('.homePostTitle',has_text=v['title']))
 row=card.locator('.postEngagementRow')
 def icon_x():return row.locator(':scope > button > svg').evaluate_all('els=>els.map(e=>e.getBoundingClientRect().left)')
 def check_home_style():
  assert abs(icon_x()[0]-card.locator('.homePostTitle').bounding_box()['x'])<=1
  assert row.locator(':scope > button > svg').evaluate_all('els=>els.every(e=>Math.abs(e.getBoundingClientRect().width-18)<1)')
  assert row.bounding_box()['width']<=461
 check_home_style()
 expect(page.locator('.homeClip').filter(has_text='My post').locator('[data-repost]')).to_be_disabled()
 row.locator('.threadToggle').click()
 expect(card.locator('.threadBody')).to_contain_text('Great guide')
 for selector,action in (('[data-toggle=liked]','liked'),('[data-repost]','repost'),('[data-toggle=videos]','videos')):
  btn=row.locator(selector)
  before_x=icon_x()
  btn.click();expect(btn).to_have_attribute('aria-pressed','true')
  expect(card.locator('.threadBody')).to_be_visible()
  assert all(abs(a-b)<=1 for a,b in zip(before_x,icon_x())), 'Count must not shift adjacent icons'
  if action in ('liked','videos'):
   assert btn.locator('svg').evaluate('e=>getComputedStyle(e).fill')=='rgba(199, 237, 137, 0.14)'
  expect(btn).to_have_attribute('aria-busy','false')
  assert writes[-1]['action']==action and writes[-1]['id']==v['id']
  if action=='repost':assert writes[-1]['publishProfile'] is True
  btn.click();expect(btn).to_have_attribute('aria-pressed','false')
  expect(btn).to_have_attribute('aria-busy','false')
  assert writes[-1]['value'] is False
 # A slow or failing request must not delay feedback or lose a rapid undo.
 page.evaluate('window.fixtureReactionDelay=900')
 like=row.locator('[data-toggle=liked]')
 saved=row.locator('[data-toggle=videos]')
 repost=row.locator('[data-repost]')
 count_before=len(writes)
 for button in (like,repost,saved):
  immediate=button.evaluate("e=>{e.click();return [e.getAttribute('aria-pressed'),e.getAttribute('aria-busy'),e.querySelector('.actionCount')?.textContent]}")
  assert immediate==['true','true','1'],immediate
 assert len(writes)==count_before
 assert like.evaluate("e=>{e.click();return [e.getAttribute('aria-pressed'),!!e.querySelector('.actionCount')]}")==['false',False]
 for button in (like,repost,saved):expect(button).to_have_attribute('aria-busy','false',timeout=12000)
 expect(like).to_have_attribute('aria-pressed','false')
 assert totals[key(v)]['liked']==0 and totals[key(v)]['videos']==1 and shares
 # Inject a rejected save removal, check immediate rollback and no server write.
 count_before=len(writes)
 page.evaluate('window.fixtureReactionFailure=true')
 assert saved.evaluate("e=>{e.click();return [e.getAttribute('aria-pressed'),!!e.querySelector('.actionCount')]}")==['false',False]
 expect(saved).to_have_attribute('aria-busy','false')
 expect(saved).to_have_attribute('aria-pressed','true')
 expect(saved.locator('.actionCount')).to_have_text('1')
 expect(page.locator('#engagementNotice')).to_contain_text('Could not update')
 assert len(writes)==count_before
 page.evaluate('window.fixtureReactionDelay=0')
 for button in (repost,saved):
  button.click();expect(button).to_have_attribute('aria-busy','false');expect(button).to_have_attribute('aria-pressed','false')
 row.locator('.threadToggle').click()
 expect(card.locator('.threadBody')).to_have_count(0)
 expect(card.locator('.threadPreview')).to_contain_text('Great guide')
 card.locator('.homeActionMenu summary').click()
 report=card.locator('.postMore[open] .reportPostLink')
 expect(report).to_have_attribute('href','/report/'+v['id'])
 expect(report.locator('svg')).to_be_visible()
 card.locator('.homeActionMenu summary').click()
 for width in (320,390,768,1366):
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  checkrow(row);check_home_style()
 page.set_viewport_size({'width':390,'height':844})
 row.locator('[data-toggle=liked]').click();expect(row.locator('[data-toggle=liked]')).to_have_attribute('aria-pressed','true')
 row.locator('[data-repost]').click();expect(row.locator('[data-repost]')).to_have_attribute('aria-pressed','true')
 row.locator('[data-toggle=videos]').click();expect(row.locator('[data-toggle=videos]')).to_have_attribute('aria-pressed','true')
 for button in row.locator(':scope > button[aria-busy]').all():expect(button).to_have_attribute('aria-busy','false')
 card.scroll_into_view_if_needed();page.screenshot(path='/tmp/aempy-home-creator-first.png')
 page.goto(BASE+'/watch/'+v['id'],wait_until='domcontentloaded')
 checkrow(page.locator('.watchActionRow'),True)
 watch_repost=page.locator('.watchActionRow [data-repost]')
 expect(watch_repost).to_have_attribute('aria-pressed','true')
 watch_repost.click();expect(watch_repost).to_have_attribute('aria-pressed','false');expect(watch_repost).to_have_attribute('aria-busy','false')
 expect(watch_repost).to_have_attribute('aria-label','Repost publicly')
 watch_repost.click();expect(watch_repost).to_have_attribute('aria-pressed','true');expect(watch_repost).to_have_attribute('aria-busy','false')
 page.locator('.watchCommentAction').click();expect(page.locator('#postComments .threadBody')).to_contain_text('Great guide');expect(page.locator('.watchCommentAction')).to_have_attribute('aria-expanded','true')
 page.locator('.watchCommentAction').click();expect(page.locator('#postComments .threadBody')).to_have_count(0)
 page.locator('.watchActionRow .postMore summary').click();expect(page.locator('.postMore[open] .reportPostLink svg')).to_be_visible()
 page.goto(BASE+'/channel/@Test%20creator',wait_until='domcontentloaded')
 checkrow(page.locator('.channelClip .postEngagementRow').first)
 expect(page.locator('.channelClip .channelClipMeta .homeActionMenu').first).to_be_visible()
 page.goto(BASE+'/game/730',wait_until='domcontentloaded')
 checkrow(page.locator('.gameClip .postEngagementRow').first)
 assert not dialogs,dialogs
 assert not errors,errors
 b.close()
print('Post engagement passed: all four content formats, icon order and sizes, direct reactions, private saves, instant counts before response, rapid undo, simultaneous actions, rollback, one-tap repost, report menu, watch comment shortcut, mobile widths and game feed.')
