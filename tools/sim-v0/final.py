import json, copy
from multiprocessing import Pool
from sim import run, load, CLASSES
from report import summarize, class_stats, card_stats
grid = load('map-17x11.json')
def job(cfg):
    label, mt, var, mod, p = cfg
    cl = copy.deepcopy(CLASSES); cl['guard']['dmg'] = 1
    pp = {'classes': cl, **p}
    res = []
    for seed in range(4):
        res += run(grid, 250, seed=100+seed, variant=var, modifier=mod, max_turns=mt, params=pp)
    return label, summarize(res, label), class_stats(res), card_stats(res)
base = {'carrier_pen': 1, 'ped_offset': 6, 'first_turn_units': 1}
cfgs = [('v0 originale', 12, 'A', None, {}),
        ('v0.1', 16, 'A', None, base),
        ('v0.1 variante B', 16, 'B', None, base),
        ('v0.1 nebbia fitta', 16, 'A', 'nebbia', base),
        ('v0.1 corsia', 16, 'A', 'corsia', base),
        ('v0.1 nucleo a 5', 16, 'A', None, {**base, 'ped_offset': 5, 'first_turn_units': 2})]
cfgs[0] = ('v0 originale', 12, 'A', None, {'classes': copy.deepcopy(CLASSES)})
with Pool(4) as p:
    out = p.map(job, cfgs)
json.dump(out, open('final.json','w'), indent=1)
for label, s, c, k in out:
    print(label, {x: s[x] for x in ('capture','draw','first_win','med_turns','downs')})
    print('  classi', c)
print('carte v0.1', json.dumps(out[1][3]))
