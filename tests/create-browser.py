"""Dedicated Create page tested against mocked publishing; no real account or posts."""
import json,os,time
from age_browser_helper import set_audience
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
ID='Video000001'
REQUESTS=[]
SUGGESTIONS=[]
def publish(route):
 data=route.request.post_data_json
 REQUESTS.append(data)
 if data['game']=='Reject':
  return route.fulfill(status=400,json={'message':'Could not verify this video. Use a public YouTube video that allows embedding.'})
 if data['action']=='article':
  assert route.request.headers.get('authorization')=='Bearer mock-token'
  return route.fulfill(json=[{'id':'Article0001','article':True,'mine':True,'title':data['title'],'game':data['game']}])
 assert route.request.headers.get('authorization')=='Bearer mock-token'
 return route.fulfill(json=[{'id':data['id'],'mine':True,'title':'Example clip','short':data['short'],'channel':'Example creator'}])
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=browser.new_page(viewport={'width':1280,'height':900},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route(BASE+'/videos',publish)
 def suggestions(route):
  body=route.request.post_data_json;SUGGESTIONS.append(body)
  article=body['format']=='article'
  mode='basic' if body['action']=='preview' else 'ai'
  return route.fulfill(json={'mode':mode,'source':None if article else {'title':'Original gaming clip','channel':'Original creator'},'suggestions':{'title':'Elden Ring beginner guide' if article else 'Elden Ring highlights','description':'Learn the basics.' if article else 'An Elden Ring clip.','tags':['Elden Ring','Guide' if article else 'Highlights']}})
 page.route(BASE+'/create/suggestions',suggestions)
 page.route('https://i.ytimg.com/**',lambda route:route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#324c47"/></svg>',content_type='image/svg+xml'))
 page.goto(BASE+'/create',wait_until='domcontentloaded')
 assert page.locator('h1.createVisuallyHidden').inner_text()=='Post'
 expect(page.locator('.agentPostBanner')).to_be_visible()
 expect(page.locator('.agentPostBanner')).to_have_attribute('href','/agent-access')
 expect(page.locator('.agentPostBanner img')).to_be_visible()
 expect(page.locator('.createTypes button')).to_have_count(4)
 expect(page.locator('[data-create-topic-select]:visible')).to_have_count(0)
 expect(page.locator('[data-create-topic]')).to_have_count(0)
 expect(page.locator('#videoForm')).to_be_hidden()
 expect(page.locator('#aiGate')).to_be_visible()
 expect(page.locator('header .postCreate')).to_have_attribute('href','/create')
 assert page.locator('#createGames option').count()>=355
 page.screenshot(path='/tmp/aempy-create-desktop.png',full_page=True)
 page.get_by_role('button',name='Article',exact=True).click()
 expect(page.locator('#articleGate')).to_be_visible()
 expect(page.locator('#articleSignIn')).to_have_attribute('href','/account?returnTo=%2Fcreate%3Ftype%3Darticle')
 expect(page.locator('#articleForm')).not_to_be_visible()
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps({'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':time.time()+1000}))+")")
 page.route(BASE+'/age',lambda route:route.fulfill(json={'status':'adult'}))
 set_audience(page,BASE,'adult')
 page.goto(BASE+'/create?type=video',wait_until='domcontentloaded')
 expect(page.locator('#videoForm')).to_be_visible()
 expect(page.locator('#videoTopic')).to_have_value('gaming')
 page.locator('#videoTopic').select_option('entertainment')
 expect(page.locator('#videoMedia')).to_be_visible()
 expect(page.locator('#videoMediaRights')).to_be_visible()
 page.locator('#videoTopic').select_option('gaming')
 expect(page.locator('#videoGame')).to_be_visible()
 page.locator('#videoUrl').fill('https://example.com/'+ID)
 page.locator('#videoGame').fill('Elden Ring')
 page.get_by_role('button',name='Post video',exact=False).click()
 expect(page.locator('#videoStatus')).to_contain_text('Enter a valid')
 assert not REQUESTS
 page.locator('#videoUrl').fill('https://www.youtube.com/shorts/'+ID)
 expect(page.locator('[data-create-type=short]')).to_have_attribute('aria-pressed','true')
 expect(page.locator('#previewThumb')).to_be_visible()
 expect(page.locator('#videoGame')).to_have_value('Elden Ring')
 expect(page.locator('#previewTitle')).to_have_text('Original gaming clip')
 expect(page.locator('#videoBasic')).to_be_visible()
 assert all(r['action']=='preview' for r in SUGGESTIONS)
 page.locator('#videoGame').fill('Reject')
 page.get_by_role('button',name='Post Short',exact=False).click()
 expect(page.locator('#videoStatus')).to_contain_text('Could not verify')
 expect(page.locator('#videoUrl')).to_have_value('https://www.youtube.com/shorts/'+ID)
 page.locator('#videoGame').fill('Elden Ring')
 page.locator('#videoCategory').select_option('Highlights')
 page.locator('#videoSuggest').click()
 expect(page.locator('#videoSuggestions')).to_contain_text('Elden Ring highlights')
 expect(page.locator('#videoPostTitle')).to_have_value('')
 assert len(REQUESTS)==1
 page.locator('#videoSuggestions').get_by_role('button',name='Use suggestions').click()
 expect(page.locator('#videoPostTitle')).to_have_value('Elden Ring highlights')
 expect(page.locator('#videoDescription')).to_have_value('An Elden Ring clip.')
 expect(page.locator('#videoTags')).to_have_value('Elden Ring, Highlights')
 page.locator('#videoDescription').fill('An original gaming clip.')
 page.locator('#videoTags').fill('elden ring, gameplay')
 page.get_by_role('button',name='Post Short',exact=False).click()
 expect(page.locator('#successTitle')).to_have_text('Short published!')
 expect(page.locator('#successLink')).to_have_attribute('href','/watch/'+ID)
 assert REQUESTS[-1]=={'action':'post','id':ID,'short':True,'game':'Elden Ring','category':'Highlights','description':'An original gaming clip.','tags':'elden ring, gameplay','title':'Elden Ring highlights'}
 page.get_by_role('button',name='Post another').click()
 expect(page.locator('#videoUrl')).to_have_value('')
 expect(page.locator('#videoForm')).to_be_visible()
 page.goto(BASE+'/?share=video',wait_until='domcontentloaded')
 expect(page).to_have_url(BASE+'/create?type=video')
 page.goto(BASE+'/?write=article',wait_until='domcontentloaded')
 expect(page).to_have_url(BASE+'/create?type=article')
 page.add_init_script("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',"+json.dumps(json.dumps({'user':{'id':'mock-user'},'access_token':'mock-token','expires_at':time.time()+1000}))+")")
 page.goto(BASE+'/create?type=article&game=Elden%20Ring',wait_until='domcontentloaded')
 expect(page.locator('#articleForm')).to_be_visible()
 expect(page.locator('#articleGame')).to_have_value('Elden Ring')
 page.locator('#articleContent').fill('Useful advice for new players.')
 page.locator('#articleSuggest').click()
 expect(page.locator('#articleSuggestions')).to_contain_text('Elden Ring beginner guide')
 page.locator('#articleSuggestions').get_by_role('button',name='Use suggestions').click()
 expect(page.locator('#articleTitle')).to_have_value('Elden Ring beginner guide')
 expect(page.locator('#articleSummary')).to_have_value('Learn the basics.')
 expect(page.locator('#articleContent')).to_have_value('Useful advice for new players.')
 page.locator('#articleTitle').fill('My gaming guide')
 expect(page.locator('#previewTitle')).to_have_text('My gaming guide')
 expect(page.locator('#previewMeta')).to_have_text('Useful advice for new players.')
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-create-article-mobile.png',full_page=True)
 page.get_by_role('button',name='Post article',exact=False).click()
 expect(page.locator('#successTitle')).to_have_text('Article published!')
 expect(page.locator('#successLink')).to_have_attribute('href','/articles/Article0001')
 assert REQUESTS[-1]['action']=='article' and REQUESTS[-1]['summary']=='Learn the basics.' and REQUESTS[-1]['description']=='Useful advice for new players.'
 page.goto(BASE+'/create?game=World%20of%20Warcraft',wait_until='domcontentloaded')
 expect(page.locator('#videoGame')).to_have_value('World of Warcraft')
 expect(page.locator('.postBottomNav .postMobileCreate')).to_have_attribute('aria-current','page')
 expect(page.locator('.postBottomNav .postMobileCreate')).to_have_text('Post')
 for width in [320,390,768,1024,1440]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'Overflow at {width}'
 page.set_viewport_size({'width':390,'height':844})
 page.screenshot(path='/tmp/aempy-create-mobile.png',full_page=True)
 assert not errors,errors
 browser.close()
 print('Create browser tests passed: dedicated route, format selection, YouTube & Shorts validation, sign-in gate, mocked video/article publishing, errors, redirects, game prefill and responsiveness.')
