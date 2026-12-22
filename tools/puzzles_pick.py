# Filters the generated puzzles (no plain recaptures, not too many one-move grabs) into public/puzzles.json. Run from the repo root.
import json,glob,random
random.seed(4); seen=set(); L=[]
for f in glob.glob('/tmp/puzzles-out*.jsonl'):
    for l in open(f):
        try: p=json.loads(l)
        except: continue
        m=p['m'].split(' ')
        if m[1][2:4]==m[0][2:4]: continue          # just taking back
        k=p['f'].split(' ')[0]
        if k in seen: continue
        seen.add(k); L.append(p)
a=[p for p in L if p['n']>1 or p['t'].startswith('Mate') or p['t']=='Quiet move']; b=[p for p in L if p not in a]; random.shuffle(b); L=a+b[:len(a)//4]; L.sort(key=lambda p:p['r'])
json.dump([[p['f'],p['m'],p['r'],p['t']] for p in L],open('public/puzzles.json','w'),separators=(',',':'))
from collections import Counter; print(len(L),Counter(p['n'] for p in L),Counter(p['t'] for p in L), [L[int(len(L)*q)]['r'] for q in (0,.25,.5,.75,.99)])
