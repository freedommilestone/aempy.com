"""Actual Watch directory portrait layout, verified source references and image fallback."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('AEMPY_TEST_URL','http://127.0.0.1:3010')
data=json.loads(Path('app/entertainment/cover-art.json').read_text())['covers']
catalog={t['id']:t for t in json.loads(Path('app/entertainment/title-directory.json').read_text())['titles']}
assert set(data)<=set(catalog) and len(data)>=50
assert len({r['url'] for r in data.values()})==len(data)
assert all(r['url'].startswith('https://') and r['sourceUrl'].startswith('https://') and min(r['width'],r['height'])>=100 for r in data.values())
def image_fixture(file):
 return lambda route:route.fulfill(path=str(file),content_type='image/jpeg')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
 page=b.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://**/*',lambda r:r.abort())
 page.route(BASE+'/entertainment/ratings*',lambda r:r.fulfill(json={'ratings':{}}))
 for id in ('one-piece','toy-story','spirited-away'):
  cover=Path('/tmp/aempy-title-cover-'+id+'.jpg')
  if id!='spirited-away':
   if cover.exists():page.route(data[id]['url'],image_fixture(cover))
   else:page.route(data[id]['url'],lambda r:r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"><rect width="300" height="450" fill="#365267"/></svg>',content_type='image/svg+xml'))
 page.goto(BASE+'/discover/watch',wait_until='domcontentloaded')
 expect(page.locator('#mediaCount')).to_have_text('87 titles')
 for id,meta in [('one-piece','Toei Animation · Anime series · Adventure'),('toy-story','Pixar · Movie · Animation')]:
  row=page.locator('[data-media-card][data-id="'+id+'"]')
  expect(row.locator('.mediaTitleInfo strong')).to_have_text(catalog[id]['name'])
  expect(row.locator('.mediaTitleInfo small')).to_have_text(meta)
  expect(row.locator('.mediaCoverImage')).to_have_attribute('src',data[id]['url'])
  row.scroll_into_view_if_needed();row.locator('.mediaCoverImage').evaluate('img=>img.decode()')
  for width in (320,390,768,1366):
   page.set_viewport_size({'width':width,'height':844})
   assert row.evaluate("""el=>{const a=el.querySelector('.mediaBrowseCover').getBoundingClientRect(),d=el.querySelector('.mediaBrowseDetails').getBoundingClientRect(),t=el.querySelector('.mediaTitleInfo strong');return Math.abs(a.width/a.height-.75)<.035&&a.right<d.left&&Math.abs(parseFloat(getComputedStyle(t).fontSize)-(innerWidth<=760?Math.min(20,Math.max(18,innerWidth*.05)):22))<.15&&a.width<el.getBoundingClientRect().width*.28}"""),width
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  page.set_viewport_size({'width':390,'height':844});row.screenshot(path='/tmp/aempy-watch-portrait-'+id+'.png')
 row=page.locator('[data-media-card][data-id="spirited-away"]')
 row.scroll_into_view_if_needed()
 expect(row.locator('.mediaCoverImage')).to_be_hidden()
 expect(row.locator('.mediaBrowseArt strong')).to_be_visible()
 expect(row.locator('.mediaTitleInfo small')).to_have_text('Studio Ghibli · Anime film · Fantasy')
 page.goto(BASE+'/entertainment/title/toy-story',wait_until='domcontentloaded')
 expect(page.locator('.mediaHero .mediaCoverImage')).to_have_attribute('src',data['toy-story']['url'])
 page.locator('.mediaAbout .gameSources summary').click()
 expect(page.locator('.mediaAbout')).to_contain_text('Cover artwork: Pixar')
 expect(page.locator('main a[href^="https://"]')).to_have_count(0)
 assert not errors,errors
 b.close()
print('Watch portrait cards passed: verified artwork references, source metadata, fallback, title detail and responsive layout.')
