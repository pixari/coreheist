import sys, collections, statistics, json
from sim import run, load, CLASSES, CARDS

def summarize(res, label):
    n = len(res)
    how = collections.Counter(r['how'] for r in res)
    dec = [r for r in res if r['winner'] is not None]
    first = sum(1 for r in dec if r['winner'] == r['first']) / max(1, len(dec))
    turns = [r['turns'] for r in res if r['how'] == 'capture']
    downs = statistics.mean(r['log'].get('downs', 0) for r in res)
    picks = statistics.mean(r['log'].get('pickup', 0) for r in res)
    rec = statistics.mean(r['log'].get('recover', 0) for r in res)
    out = dict(label=label, n=n, capture=how['capture']/n, draw=how['draw']/n, elim=how['elimination']/n,
               first_win=round(first, 3), med_turns=statistics.median(turns) if turns else None,
               downs=round(downs, 1), pickups=round(picks, 2), recovers=round(rec, 2))
    return out

def class_stats(res):
    win = collections.Counter(); cnt = collections.Counter()
    for r in res:
        if r['winner'] is None: continue
        for s in (0, 1):
            for c in set(r['squads'][s]):
                cnt[c] += 1; win[c] += (r['winner'] == s)
    return {c: round(win[c]/cnt[c], 3) for c in cnt}

def card_stats(res):
    win = collections.Counter(); cnt = collections.Counter(); used = collections.Counter()
    for r in res:
        for s in (0, 1):
            for c, k in r['played'][s].items(): used[c] += k
            if r['winner'] is None: continue
            for c in set(r['decks'][s]):
                cnt[c] += 1; win[c] += (r['winner'] == s)
    n = len(res)
    return {c: dict(win=round(win[c]/cnt[c], 3) if cnt[c] else None, used_per_game=round(used[c]/n, 2)) for c in CARDS}
