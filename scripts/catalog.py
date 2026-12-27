"""Generate a dated discovery snapshot from public store and chart metadata."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
import subprocess,json,html,re,time,os
root=Path('app/games')
cache=Path(os.environ.get('CATALOG_CACHE','/tmp/meta'))
cache.mkdir(exist_ok=True)
def fetch(url):
 return subprocess.check_output(['curl','-fsSL','--max-time','14',url])
def read(url):
 try:return json.loads(fetch(url))
 except:return {}
def plain(s):return ' '.join(html.unescape(re.sub('<[^>]+>',' ',s)).split())
base={g['id']:g for g in json.load(open(root/'data.json'))}
wish=list(dict.fromkeys(map(int,re.findall('data-ds-appid="(\\d+)"',fetch('https://store.steampowered.com/search/?filter=popularwishlist&ignore_preferences=1').decode()))))[:20]
new=[a['id'] for a in read('https://store.steampowered.com/api/featuredcategories')['new_releases']['items']]
ids=list(dict.fromkeys([*base,*wish,*[i for i in new if i not in (4914290,4924050,3791760,5770260)],1966900,219150,250760,331470,1422450,240720,361420,204360,391540,323850,312520,1102130,1277930,1942280,2231450,1229490,42700,1291340,2218750,250260,1055540,2207490,1289310,264200,1426210,1795570,291550,1536610,442070,2420510,2198150,1046930,1444480,990080,1174180]))
def get(i):
 p=cache/str(i)
 if p.exists():return json.load(open(p))
 d=read(f'https://store.steampowered.com/api/appdetails?appids={i}&cc=us&l=en').get(str(i),{}).get('data',{})
 if d.get('type')!='game':return
 price=d.get('price_overview',{})
 date=d['release_date']
 categories=[c['description'] for c in d.get('categories',[])]
 movies=d.get('movies',[])
 req=d.get('pc_requirements') or {}
 g=dict(id=i,name=d['name'],dev=', '.join(d.get('developers',[])) or 'Unknown',genres=[a['description'] for a in d.get('genres',[])],free=d['is_free'],desc=plain(d['short_description']),year=date['date'][-4:],release=date['date'],upcoming=date['coming_soon'],wish=wish.index(i)+1 if i in wish else None,os=[k for k,v in d['platforms'].items() if v],modes=[x for x in categories if 'player' in x.lower() or 'co-op' in x.lower() or 'pvp' in x.lower()],requirements=plain(req.get('minimum',''))[:950],demo=next((x['appid'] for x in d.get('demos',[])),None),shots=[x['path_full'] for x in d.get('screenshots',[])[:5]],trailer=movies[0].get('hls_h264') if movies else None,price=0 if d['is_free'] else price.get('final') if price.get('currency')=='USD' else None,discount=price.get('discount_percent',0),history=[])
 if i not in base:
  try:
   img=fetch(d['header_image'])
   if img[:2]!=b'\xff\xd8':return
   Path(f'public/gallery/games/{i}.jpg').write_bytes(img)
  except:return
 if not g['upcoming']:
  if i not in base:
   h=read(f'https://steamcharts.com/app/{i}/chart-data.json')
   if h and isinstance(h,list):g['history']=[x for x in h if h[-1][0]-x[0]<8*86400000]
  spy=read(f'https://steamspy.com/api.php?request=appdetails&appid={i}')
  if spy.get('appid')==i:
   g.update(positive=spy.get('positive'),negative=spy.get('negative'),minutes=spy.get('median_forever'),tags=list((spy.get('tags') or {}))[:6])
  try:
   page=fetch(f'https://store.steampowered.com/app/{i}/?l=english').decode()
   m=re.search(r'(\d+)% of the ([\d,]+) user reviews in the last 30 days',page)
   if m:g.update(recent=int(m[2].replace(',','')),recentRating=int(m[1]))
  except:pass
  news=read(f'https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid={i}&count=40&maxlength=100&feeds=steam_community_announcements')
  for n in news.get('appnews',{}).get('newsitems',[]):
   if re.search(r'patch|hotfix|update|changelog|release notes',n['title'],re.I):
    g['update']=[n['title'],n['date']];break
 json.dump(g,open(p,'w'))
 return g
with ThreadPoolExecutor(5) as pool:
 games=list(filter(bool,pool.map(get,ids)))
json.dump(dict(asOf=datetime.now(timezone.utc).isoformat(),games=games),open(root/'catalog.json','w'),separators=(',',':'))
print(len(games))
