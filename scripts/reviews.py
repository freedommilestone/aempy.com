"""Extract recurring subjects in contrasting Steam Community review samples. No review text is published."""
import re,json,subprocess,html,math
from pathlib import Path
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
topics={
'controls':'control controls camera mouse controller keyboard input keybinds',
'combat':'combat fight fighting weapon weapons guns attack damage shooting',
'level design':'level levels map maps areas exploration explore design',
'story and characters':'story writing characters plot narrative dialogue endings ending',
'visuals':'graphics artwork art aesthetic animations visuals animation beautiful',
'sound and music':'music soundtrack sound songs audio ost',
'challenge':'difficulty challenging bosses boss difficult frustrating frustratingly',
'progression':'progression progress grind grinding grindy unlock leveling',
'replay value':'replay replayability replayable runs builds replaying hours',
'co-op':'friends friend cooperative coop multiplayer together',
'matchmaking':'ranked matchmaking matches teammates queue match',
'community behavior':'toxic toxicity community behavior harassment',
'cheating':'cheating cheats hackers cheaters anticheat hacker bots',
'technical stability':'crash crashes bugs bug buggy crashing glitches broken',
'performance':'performance optimization fps stutters lag stuttering optimized',
'servers':'servers connection disconnect ping server online',
'updates':'updates update patch developers devs patches',
'pricing':'price sale dlc money cost expensive worth microtransactions',
'pace':'relaxing cozy chill calming peaceful slow pacing',
'variety':'repetitive variety content repeat repetitive loop',
'mod support':'mods mod modding workshop modded',
'building':'building crafting build construction automation factory',
'game balance':'balance nerf nerfed unbalanced balancing'
}
p=Path('app/games/catalog.json')
catalog=json.loads(p.read_text())
def sample(id,kind):
 f=Path('/tmp/'+kind+str(id))
 if f.exists():return json.loads(f.read_text())
 url=f'https://steamcommunity.com/app/{id}/{kind}/?browsefilter=toprated&filterLanguage=english'
 try:
  s=subprocess.check_output(['curl','-fsSL','--max-time','10',url]).decode()
  return [html.unescape(re.sub('<[^>]*>',' ',x)).strip()[:2000] for x in re.findall(r'class="apphub_CardTextContent">.*?date_posted.*?</div>(.*?)</div>',s,re.S)]
 except:return []
def samples(g):
 for k in ['positivereviews','negativereviews']:
  if g.get('positive'): corpus[g['id'],k]=[set(re.findall('[a-z]+',r.lower())) for r in set(sample(g['id'],k)) if len(r)>35]
corpus={}
with ThreadPoolExecutor(4) as pool:list(pool.map(samples,catalog['games']))
df=Counter(w for docs in corpus.values() for doc in docs for w in doc)
size=sum(map(len,corpus.values()))
def themes(docs):
 weights={}
 for name,terms in topics.items():
  matches=[d.intersection(terms.split()) for d in docs]
  if sum(bool(m) for m in matches)>=2:
   weights[name]=sum(max((math.log((size+1)/(df[w]+1)) for w in m),default=0) for m in matches)
 return sorted(weights,key=weights.get,reverse=True)[:3]
for g in catalog['games']:
 for k in ['positivereviews','negativereviews']:
  docs=corpus.get((g['id'],k),[])
  if docs:g[k+'Themes']=themes(docs)
p.write_text(json.dumps(catalog,separators=(',',':')))
