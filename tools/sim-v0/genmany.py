import json
from gen import gen, evaluate
W,H=17,11
cands=[]
for seed in range(400, 1400):
    g=gen(W,H,seed)
    # pedestal offset 6 must be reachable: column 6/10 at mid row are cleared by sim anyway
    e=evaluate(g)
    if not e or e['paths']<3: continue
    if not (15<=e['dist']<=21) or e['coverage']>0.40: continue
    cands.append((seed,e,g))
    if len(cands)>=40: break
# pick 4 diverse by wall layout difference
picked=[]
for c in cands:
    if all(sum(a!=b for r1,r2 in zip(c[2],p[2]) for a,b in zip(r1,r2))>60 for p in picked):
        picked.append(c)
    if len(picked)==4: break
for i,(s,e,g) in enumerate(picked):
    print(i,s,e); print('\n'.join(''.join(r) for r in g))
    json.dump(dict(seed=s,eval=e,grid=[''.join(r) for r in g]),open(f'map-m{i+1}.json','w'))
