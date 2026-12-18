import json, copy, itertools
from multiprocessing import Pool
from sim import run, load, CLASSES
from report import summarize, class_stats
maps = {f'm{i}': load(f'map-m{i}.json') for i in range(1,5)}
maps['m0'] = load('map-17x11.json')
G = {'attuale (5 PV, 1 danno, mov 2)': dict(hp=5,mov=2,vis=3,dmg=1),
     '6 PV': dict(hp=6,mov=2,vis=3,dmg=1),
     'movimento 3': dict(hp=5,mov=3,vis=3,dmg=1),
     '2 danni': dict(hp=5,mov=2,vis=3,dmg=2)}
def job(cfg):
    m, gk = cfg
    cl = copy.deepcopy(CLASSES); cl['guard'] = G[gk]
    p = {'classes': cl, 'carrier_pen': 1, 'ped_offset': 6, 'first_turn_units': 1}
    r = run(maps[m], 400, seed=21, variant='B', max_turns=16, params=p)
    return m, gk, summarize(r, ''), class_stats(r)
with Pool(4) as p:
    out = p.map(job, list(itertools.product(sorted(maps), G)))
json.dump(out, open('guard.json','w'), indent=1)
for m,gk,s,c in out:
    print(m, gk, round(s['capture'],2), round(s['draw'],2), round(s['elim'],2), s['first_win'], s['med_turns'], c)
