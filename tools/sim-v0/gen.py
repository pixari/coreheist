import random, collections, json, sys

def gen(W, H, seed, wall_frac=0.20, slow_frac=0.10):
    rnd = random.Random(seed)
    mid = H // 2
    g = [['.'] * W for _ in range(H)]
    def mirror(x, y): return W - 1 - x, H - 1 - y
    reserved = set()
    for side in (0, 1):
        for dy in (-1, 0, 1):
            for x in (0, 1, 2):
                p = (x, mid + dy)
                if side: p = mirror(*p)
                reserved.add(p)
    # left half cells (canonical): x < W//2, plus center column top half
    def canon(x, y):
        mx, my = mirror(x, y)
        return (x, y) <= (mx, my)
    cells = [(x, y) for y in range(H) for x in range(W) if canon(x, y) and (x, y) not in reserved]
    target_w = int(W * H * wall_frac / 2)
    target_s = int(W * H * slow_frac / 2)
    walls = set()
    tries = 0
    while len(walls) < target_w and tries < 5000:
        tries += 1
        x, y = rnd.choice(cells)
        L = rnd.choice([1, 2, 2, 3])
        dx, dy = rnd.choice([(1, 0), (0, 1)])
        seg = [(x + dx * i, y + dy * i) for i in range(L)]
        if all(0 <= a < W and 0 <= b < H and (a, b) not in reserved and canon(a, b) for a, b in seg):
            walls.update(seg)
    slows = set()
    while len(slows) < target_s:
        c = rnd.choice(cells)
        if c not in walls: slows.add(c)
    for (x, y) in walls:
        for a, b in ((x, y), mirror(x, y)): g[b][a] = '#'
    for (x, y) in slows:
        for a, b in ((x, y), mirror(x, y)): g[b][a] = '~'
    for (x, y) in reserved: g[y][x] = '.'
    for dy in (-1, 0, 1):
        g[mid + dy][1] = 'A'; g[H - 1 - mid - dy][W - 2] = 'B'
    g[mid][0] = 'a'; g[H - 1 - mid][W - 1] = 'b'
    return g

def nbrs(g, x, y):
    H, W = len(g), len(g[0])
    for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
        a, b = x + dx, y + dy
        if 0 <= a < W and 0 <= b < H and g[b][a] != '#': yield a, b

def cost(g, a, b): return 2 if g[b][a] == '~' else 1

def dist(g, s, t):
    import heapq
    d = {s: 0}; pq = [(0, s)]
    while pq:
        c, u = heapq.heappop(pq)
        if u == t: return c
        if c > d[u]: continue
        for v in nbrs(g, *u):
            nc = c + cost(g, *v)
            if nc < d.get(v, 1e9): d[v] = nc; heapq.heappush(pq, (nc, v))
    return None

def disjoint_paths(g, s, t):
    # vertex-disjoint paths via unit-capacity max flow on split graph
    H, W = len(g), len(g[0])
    cap = collections.defaultdict(int); adj = collections.defaultdict(set)
    def add(u, v):
        cap[(u, v)] += 1; adj[u].add(v); adj[v].add(u)
    for y in range(H):
        for x in range(W):
            if g[y][x] == '#': continue
            add(((x, y), 0), ((x, y), 1)) if (x, y) not in (s, t) else None
            if (x, y) in (s, t): cap[(((x, y), 0), ((x, y), 1))] = 99; adj[((x, y), 0)].add(((x, y), 1)); adj[((x, y), 1)].add(((x, y), 0))
            for v in nbrs(g, x, y): add(((x, y), 1), (v, 0))
    S, T = (s, 0), (t, 1); flow = 0
    while True:
        par = {S: None}; q = collections.deque([S])
        while q and T not in par:
            u = q.popleft()
            for v in adj[u]:
                if v not in par and cap[(u, v)] > 0: par[v] = u; q.append(v)
        if T not in par: return flow
        v = T
        while par[v] is not None:
            u = par[v]; cap[(u, v)] -= 1; cap[(v, u)] += 1; v = u
        flow += 1
        if flow >= 6: return flow

def vis_cells(g, x, y, r):
    H, W = len(g), len(g[0]); out = set()
    for b in range(H):
        for a in range(W):
            if abs(a - x) + abs(b - y) > r: continue
            # LOS: sample segment
            ok = True; n = 20
            for i in range(1, n):
                px = x + (a - x) * i / n; py = y + (b - y) * i / n
                cx, cy = round(px), round(py)
                if (cx, cy) not in ((x, y), (a, b)) and g[cy][cx] == '#': ok = False; break
            if ok: out.add((a, b))
    return out

def evaluate(g):
    H, W = len(g), len(g[0]); mid = H // 2
    sA = (1, mid); tB = (W - 1, H - 1 - mid)
    d = dist(g, sA, tB)
    if d is None: return None
    k = disjoint_paths(g, sA, tB)
    floor = [(x, y) for y in range(H) for x in range(W) if g[y][x] != '#']
    rnd = random.Random(1); cov = []
    for _ in range(40):
        pts = rnd.sample(floor, 3); seen = set()
        for i, (x, y) in enumerate(pts): seen |= vis_cells(g, x, y, 5 if i == 0 else 3)
        cov.append(len(seen) / len(floor))
    return dict(dist=d, paths=k, coverage=round(sum(cov) / len(cov), 2))

if __name__ == '__main__':
    W, H = int(sys.argv[1]), int(sys.argv[2])
    best = None
    for seed in range(400):
        g = gen(W, H, seed)
        e = evaluate(g)
        if not e or e['paths'] < 3: continue
        score = abs(e['dist'] - W) + 30 * max(0, e['coverage'] - 0.33)
        if best is None or score < best[0]: best = (score, seed, e, g)
    _, seed, e, g = best
    print(seed, e)
    print('\n'.join(''.join(r) for r in g))
    json.dump(dict(seed=seed, eval=e, grid=[''.join(r) for r in g]), open(f'map-{W}x{H}.json', 'w'))
