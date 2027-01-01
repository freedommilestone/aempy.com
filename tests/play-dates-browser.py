"""Exercise member-only party dates, scheduling, RSVP, calendar and cancellation."""
import os,json,time
from pathlib import Path
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3105')
slug='indie-devs'
owner={'id':'a'*64,'name':'Indie Creator','username':'indie_creator'}
state={'slug':slug,'name':'Indie Devs','description':'A real group for developers to discuss original games.','rules':'Be kind and respect intellectual property.','category':'Gaming','mode':'free','priceCents':0,'owner':owner,'memberCount':2,'review':'approved','archived':False,'checkoutAvailable':False,'role':'owner','banned':False,'posts':[],'members':[dict(owner,role='owner')],'reports':[],'playDates':[]}
actions=[]
def mock(route):
    x=route.request.post_data_json
    a=x['action'];actions.append(x)
    if a=='mine':
        row={**state,'nextPlayDate':next(({'name':d['name'],'start':d['start']} for d in state['playDates'] if not d['cancelled']),None)}
        return route.fulfill(json={'communities':[row],'titleCommunities':[],'invitations':[]})
    if a=='schedulePlayDate':
        assert x['name']=='Friday game night' and x['duration']==90 and x['format']=='in-person'
        assert isinstance(x['start'],int) and x['start']>time.time()*1000
        state['playDates']=[{'id':'fixture-date','name':x['name'],'start':x['start'],'duration':x['duration'],'format':x['format'],'updated':1,'cancelled':False,'organizer':owner['name'],'response':'going','going':1,'maybe':0,'attendees':[owner],'canManage':True,'canRespond':True}]
    elif a=='respondPlayDate':
        d=state['playDates'][0];assert x['updated']==d['updated']
        d.update(response=x['choice'],going=int(x['choice']=='going'),maybe=int(x['choice']=='maybe'),attendees=[owner] if x['choice']=='going' else [])
    elif a=='editPlayDate':
        d=state['playDates'][0];assert x['updated']==1
        d.update(name=x['name'],start=x['start'],duration=x['duration'],format=x['format'],updated=2,response=None,going=0,maybe=0,attendees=[])
    elif a=='cancelPlayDate':
        d=state['playDates'][0];assert x['updated']==2 and x['confirm'] is True
        d.update(cancelled=True,canRespond=False,canManage=False)
    elif a=='report':
        assert x['playDateId']=='fixture-date' and x['reason']=='Other policy concern'
        return route.fulfill(json={'reported':True})
    elif a!='read':raise AssertionError(a)
    return route.fulfill(json={'community':state})
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
    page=b.new_page(viewport={'width':390,'height':844},timezone_id='America/Chicago',accept_downloads=True,reduced_motion='reduce')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://**/*',lambda r:r.abort())
    page.route(BASE+'/age',lambda r:r.fulfill(json={'status':'adult'}))
    page.route(BASE+'/communities',lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-directory.html').read_text()))
    page.route(BASE+'/communities/'+slug,lambda r:r.fulfill(content_type='text/html',body=Path('/tmp/aempy-community-detail.html').read_text()))
    page.route(BASE+'/communities/api',mock)
    url=BASE+'/communities/'+slug
    page.goto(url,wait_until='domcontentloaded')
    expect(page.locator('#partyPlayDates')).to_be_hidden()
    assert not actions
    page.evaluate("localStorage.setItem('sb-fyiygeejsylbthfcddgi-auth-token',JSON.stringify({access_token:'mock-token'}))")
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#partyPlayDates')).to_be_visible()
    expect(page.locator('#playDateForm')).to_be_hidden()
    page.get_by_role('button',name='＋ Schedule').click()
    expect(page.locator('#playDateZone')).to_contain_text('America/Chicago')
    page.locator('#playDateForm input[name=name]').fill('Friday game night')
    start=page.evaluate("()=>{const d=new Date(Date.now()+86400000);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}")
    expected=page.evaluate('v=>new Date(v).getTime()',start)
    page.locator('#playDateForm input[name=start]').fill(start)
    page.locator('#playDateForm select[name=duration]').select_option('90')
    page.locator('#playDateForm select[name=format]').select_option('in-person')
    page.get_by_role('button',name='Schedule play date',exact=True).click()
    row=page.locator('[data-play-date]')
    expect(row).to_contain_text('Friday game night')
    expect(row).to_contain_text('In person')
    assert state['playDates'][0]['start']==expected
    expect(page.locator('#playDateForm')).to_be_hidden()
    assert row.locator('.partyRsvp').first.bounding_box()['y']==row.locator('.partyRsvp').nth(1).bounding_box()['y']
    expect(row.get_by_role('button',name='Going · 1')).to_have_attribute('aria-pressed','true')
    row.get_by_role('button',name='Maybe',exact=True).click()
    expect(row.get_by_role('button',name='Maybe · 1')).to_have_attribute('aria-pressed','true')
    row.get_by_role('button',name='Maybe · 1').click()
    expect(row.get_by_role('button',name='Maybe',exact=True)).to_have_attribute('aria-pressed','false')
    row.get_by_text('Options').click()
    with page.expect_download() as download:
        row.get_by_role('button',name='Add to calendar').click()
    path=Path(download.value.path());ics=path.read_text()
    assert 'DTSTART:'+datetime.fromtimestamp(expected/1000,timezone.utc).strftime('%Y%m%dT%H%M%SZ') in ics
    assert 'URL' not in ics and owner['id'] not in ics
    row.get_by_role('button',name='Edit',exact=True).click()
    expect(page.locator('#playDateEditNote')).to_be_visible()
    page.locator('#playDateForm select[name=duration]').select_option('120')
    page.get_by_role('button',name='Save changes').click()
    expect(row).to_contain_text('2 hr')
    page.goto(BASE+'/communities',wait_until='domcontentloaded')
    page.get_by_role('button',name='My groups').click()
    expect(page.locator('.partyDateNext')).to_contain_text('Next:')
    page.locator('#partyMineCards').get_by_text('Indie Devs').click()
    expect(row).to_contain_text('Friday game night')
    for w in (320,390,1024):
        page.set_viewport_size({'width':w,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
    page.set_viewport_size({'width':390,'height':844})
    row.scroll_into_view_if_needed();page.screenshot(path='/tmp/aempy-play-dates-mobile.png')
    row.get_by_text('Options').click()
    row.get_by_role('button',name='Report',exact=True).click()
    row.locator('.partyDateReport select').select_option('Other policy concern')
    row.get_by_role('button',name='Send report').click()
    expect(page.locator('#communityStatus')).to_contain_text('Report sent')
    page.on('dialog',lambda d:d.accept())
    row.get_by_role('button',name='Cancel play date').click()
    expect(row).to_contain_text('Cancelled')
    expect(row.locator('.partyRsvpRow')).to_have_count(0)
    assert not errors,errors
    b.close()
print('Play dates browser passed: member-only scheduling, local timezone, RSVP toggle, calendar file, reschedule, My groups, report, cancellation, responsive layout.')
