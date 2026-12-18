"""CoreHeist rules v0 simulator (throwaway, Fase 0).

Implements the v0 rulebook and a role bot that plays from its own fogged view.
"""
import heapq, json, random, collections

CLASSES = {
    'runner': dict(hp=3, mov=4, vis=3, dmg=1),
    'scout':  dict(hp=3, mov=3, vis=5, dmg=1),
    'guard':  dict(hp=5, mov=2, vis=3, dmg=2),
}
CARDS = ['scatto', 'lancio', 'rientro', 'scansione', 'esca', 'silenzio',
         'fumogeno', 'barricata', 'mira', 'assalto', 'scudo', 'medikit']
DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))


class Unit:
    def __init__(self, uid, side, cls, table=None):
        self.uid, self.side, self.cls = uid, side, cls
        s = (table or CLASSES)[cls]
        self.maxhp, self.mov, self.vis, self.dmg = s['hp'], s['mov'], s['vis'], s['dmg']
        self.hp = self.maxhp
        self.pos = None
        self.down_until = None   # own-turn index at which it returns
        self.carry = False
        self.shield = False
        self.silent = False
        self.role = 'attack'


class Game:
    def __init__(self, grid, squads, decks, rnd, variant='A', modifier=None, max_turns=12, params=None):
        self.p = dict(surprise=1, carrier_pen=1, down_skip=1, hand_max=5, start_hand=3, draw=1)
        if params: self.p.update(params)
        self.rnd = rnd
        self.H, self.W = len(grid), len(grid[0])
        self.walls, self.slow, self.lane = set(), set(), set()
        self.base = {0: [], 1: []}
        self.ped = {}
        for y, row in enumerate(grid):
            for x, c in enumerate(row):
                if c == '#': self.walls.add((x, y))
                elif c == '~': self.slow.add((x, y))
                elif c == 'A': self.base[0].append((x, y))
                elif c == 'B': self.base[1].append((x, y))
                elif c == 'a': self.ped[0] = (x, y)
                elif c == 'b': self.ped[1] = (x, y)
        k = self.p.get('ped_offset', 0)
        if k:
            for side, sx in ((0, 1), (1, -1)):
                x, y = self.ped[side]
                np_ = (x + sx * k, y)
                self.walls.discard(np_); self.slow.discard(np_)
                self.ped[side] = np_
        self.modifier = modifier
        if modifier == 'corsia':
            my = self.H // 2
            self.lane = {(x, my) for x in range(self.W) if (x, my) not in self.walls}
        self.visbonus = -1 if modifier == 'nebbia' else 0
        self.variant = variant
        self.max_turns = max_turns
        # core state per owner: ('ped',) | ('ground', pos) | ('unit', uid)
        self.core = {0: ('ped',), 1: ('ped',)}
        self.units = []
        for side in (0, 1):
            for i, cls in enumerate(squads[side]):
                u = Unit(len(self.units), side, cls, self.p.get('classes'))
                u.pos = self.base[side][i]
                self.units.append(u)
        self.deck, self.hand = {}, {}
        for side in (0, 1):
            d = list(decks[side]); rnd.shuffle(d)
            self.deck[side] = d
            self.hand[side] = [d.pop() for _ in range(min(self.p['start_hand'], len(d)))]
        self.first = rnd.randint(0, 1)
        if self.deck[1 - self.first]:
            self.hand[1 - self.first].append(self.deck[1 - self.first].pop())
        self.turn_no = {0: 0, 1: 0}
        self.barricades = {}   # pos -> expires at global step
        self.smoke = {}        # pos -> expires
        self.decoys = {}       # side-owner -> list of [pos, expires]
        self.scan = {0: set(), 1: set()}
        self.step = 0
        self.winner = None
        self.how = None
        self.log = collections.Counter()
        self.played = {0: collections.Counter(), 1: collections.Counter()}
        self.behind = {0: False, 1: False}
        self.last_seen = {0: {}, 1: {}}   # side -> enemy uid -> pos

    # ---------- geometry ----------
    def blocked_sight(self, p):
        return p in self.walls or p in self.barricades or p in self.smoke

    def passable(self, p):
        x, y = p
        return 0 <= x < self.W and 0 <= y < self.H and p not in self.walls and p not in self.barricades

    def cost(self, p):
        if p in self.lane: return 0.5
        return 2 if p in self.slow else 1

    def los(self, a, b):
        (x0, y0), (x1, y1) = a, b
        n = 2 * max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(1, n):
            px = x0 + (x1 - x0) * i / n; py = y0 + (y1 - y0) * i / n
            c = (int(px + 0.5), int(py + 0.5))
            if c != a and c != b and self.blocked_sight(c):
                return False
        return True

    def sees_cells(self, u):
        r = max(1, u.vis + self.visbonus)
        out = set()
        x, y = u.pos
        for dy in range(-r, r + 1):
            for dx in range(-(r - abs(dy)), r - abs(dy) + 1):
                c = (x + dx, y + dy)
                if 0 <= c[0] < self.W and 0 <= c[1] < self.H and self.los(u.pos, c):
                    out.add(c)
        return out

    def alive(self, side=None):
        return [u for u in self.units if u.pos is not None and (side is None or u.side == side)]

    def vision(self, side):
        cells = set(self.scan[side])
        for u in self.alive(side):
            cells |= self.sees_cells(u)
        return cells

    def visible_enemies(self, side, cells=None):
        if cells is None: cells = self.vision(side)
        out = []
        for e in self.alive(1 - side):
            adj = any(abs(e.pos[0] - u.pos[0]) + abs(e.pos[1] - u.pos[1]) == 1 for u in self.alive(side))
            if e.silent and not adj: continue
            alarm = self.variant == 'B' and e.carry and self.turn_no[side] >= 9
            if e.pos in cells or alarm:
                out.append(e)
        return out

    def occupied(self, p):
        for u in self.units:
            if u.pos == p: return u
        return None

    def reach(self, u, budget):
        """Dijkstra from u.pos; cannot pass enemies; may pass allies; returns dist, prev."""
        dist = {u.pos: 0}; prev = {}
        pq = [(0, u.pos)]
        while pq:
            d, p = heapq.heappop(pq)
            if d > dist[p]: continue
            for dx, dy in DIRS:
                q = (p[0] + dx, p[1] + dy)
                if not self.passable(q): continue
                o = self.occupied(q)
                if o is not None and o.side != u.side: continue
                nd = d + self.cost(q)
                if nd <= budget and nd < dist.get(q, 1e9):
                    dist[q] = nd; prev[q] = p; heapq.heappush(pq, (nd, q))
        return dist, prev

    def path_dist(self, a, b, side=None):
        """Static shortest distance ignoring units (cost-aware)."""
        dist = {a: 0}; pq = [(0, a)]
        while pq:
            d, p = heapq.heappop(pq)
            if p == b: return d
            if d > dist[p]: continue
            for dx, dy in DIRS:
                q = (p[0] + dx, p[1] + dy)
                if not self.passable(q): continue
                nd = d + self.cost(q)
                if nd < dist.get(q, 1e9):
                    dist[q] = nd; heapq.heappush(pq, (nd, q))
        return 1e6

    def dist_map(self, target, avoid=()):
        dist = {target: 0}; pq = [(0, target)]
        while pq:
            d, p = heapq.heappop(pq)
            if d > dist[p]: continue
            for dx, dy in DIRS:
                q = (p[0] + dx, p[1] + dy)
                if not self.passable(q) or q in avoid: continue
                nd = d + self.cost(p)
                if nd < dist.get(q, 1e9):
                    dist[q] = nd; heapq.heappush(pq, (nd, q))
        return dist

    # ---------- core handling ----------
    def walk(self, u, path):
        for p in path:
            u.pos = p
            self.touch(u)
            if self.winner is not None: return

    def touch(self, u):
        enemy = 1 - u.side
        st = self.core[enemy]
        if st == ('ped',) and u.pos == self.ped[enemy]:
            self.core[enemy] = ('unit', u.uid); u.carry = True; self.log['pickup'] += 1
        elif st[0] == 'ground' and st[1] == u.pos:
            self.core[enemy] = ('unit', u.uid); u.carry = True; self.log['pickup'] += 1
        own = self.core[u.side]
        if own[0] == 'ground' and own[1] == u.pos:
            self.core[u.side] = ('ped',); self.log['recover'] += 1
        if u.carry and u.pos in self.base[u.side]:
            self.winner, self.how = u.side, 'capture'

    def effective_mov(self, u):
        m = u.mov
        if u.carry and u.cls != 'runner': m -= self.p['carrier_pen']
        return max(1, m)

    def down(self, u):
        self.log['downs'] += 1
        if u.carry:
            u.carry = False
            self.core[1 - u.side] = ('ground', u.pos)
        u.pos = None
        if self.variant == 'B' and self.turn_no[u.side] >= 10:
            u.down_until = 10 ** 9
        else:
            u.down_until = self.turn_no[u.side] + 1 + self.p['down_skip']
        u.shield = False; u.silent = False

    def respawn(self, u):
        for b in self.base[u.side]:
            if not self.occupied(b):
                u.pos = b; u.hp = u.maxhp; u.down_until = None
                self.touch(u)
                return True
        return False

    def attack(self, a, t, bonus):
        dmg = a.dmg + bonus
        if t.shield:
            t.shield = False; dmg = 0
        t.hp -= dmg
        self.log['attacks'] += 1
        if t.hp <= 0: self.down(t)

    # ---------- turn ----------
    def play(self, bots):
        side = self.first
        while self.winner is None:
            if self.turn_no[side] >= self.max_turns:
                if self.turn_no[1 - side] >= self.max_turns:
                    self.how = 'draw'; break
            self.turn_no[side] += 1
            self.take_turn(side, bots[side])
            if self.winner is None and not self.alive(1 - side) and all(
                    u.down_until and u.down_until > 10 ** 8 for u in self.units if u.side == 1 - side):
                self.winner, self.how = side, 'elimination'
            side = 1 - side
            self.step += 1
            for d in (self.barricades, self.smoke):
                for k in [k for k, v in d.items() if v <= self.step]: del d[k]
            for s in (0, 1):
                self.decoys[s] = [dc for dc in self.decoys.get(s, []) if dc[1] > self.step]
            if self.turn_no[0] > self.max_turns + 2: break
        return self.winner, self.how

    def take_turn(self, side, bot):
        self.scan[side] = set()
        for u in self.units:
            if u.side == side:
                u.silent = False
                if u.pos is None and u.down_until is not None and self.turn_no[side] >= u.down_until:
                    self.respawn(u)
        for _ in range(self.p['draw']):
            if self.deck[side]: self.hand[side].append(self.deck[side].pop())
        while len(self.hand[side]) > self.p['hand_max']:
            self.hand[side].remove(bot.discard(self, side))
        seen_by_enemy = {e.uid for e in self.visible_enemies(1 - side)}
        if self.core[1 - side][0] == 'unit' or self.core[side][0] == 'unit':
            pass
        bot.turn(self, side, seen_by_enemy)


class RoleBot:
    """Plays from its fogged view; roles: attack, defend; hunts the carrier."""
    def __init__(self, rnd, card_policy=True):
        self.rnd = rnd
        self.card_policy = card_policy

    def discard(self, g, side):
        return self.rnd.choice(g.hand[side])

    def knowledge(self, g, side):
        vis = g.vision(side)
        seen = g.visible_enemies(side, vis)
        ls = g.last_seen[side]
        for e in seen: ls[e.uid] = e.pos
        for uid in list(ls):
            if g.units[uid].pos is None or (ls[uid] in vis and uid not in {e.uid for e in seen}):
                del ls[uid]
        fakes = [dc[0] for dc in g.decoys.get(1 - side, [])]
        return vis, seen, fakes

    def assign_roles(self, g, side):
        mine = [u for u in g.units if u.side == side]
        if not any(u.role == 'defend' for u in mine):
            guards = [u for u in mine if u.cls == 'guard']
            d = guards[0] if guards else min(mine, key=lambda u: (u.mov, -u.vis))
            d.role = 'defend'

    def use_card(self, g, side, name, **kw):
        g.hand[side].remove(name); g.played[side][name] += 1; g.log['card_' + name] += 1
        self.card_used = True

    def turn(self, g, side, seen_by_enemy):
        self.assign_roles(g, side)
        self.card_used = False
        vis, seen, fakes = self.knowledge(g, side)
        hand = g.hand[side]
        mine = g.alive(side)
        enemy = 1 - side
        # pre-turn cards
        if self.card_policy and hand:
            down = [u for u in g.units if u.side == side and u.pos is None and u.down_until and u.down_until < 10 ** 8]
            hurt = [u for u in mine if u.hp <= u.maxhp - 2]
            if 'rientro' in hand and down:
                if g.respawn(down[0]): self.use_card(g, side, 'rientro')
            elif 'medikit' in hand and hurt:
                hurt[0].hp = min(hurt[0].maxhp, hurt[0].hp + 2); self.use_card(g, side, 'medikit')
            elif 'scansione' in hand and g.core[side][0] == 'unit' and not any(e.carry for e in seen):
                c = g.ped[enemy]
                # scan near enemy base where the carrier is heading
                target = g.base[enemy][1]
                mid = ((c[0] + target[0]) // 2, (c[1] + target[1]) // 2)
                best = max(g.last_seen[side].values(), key=lambda p: 0, default=None) or target
                cx, cy = best
                g.scan[side] = {(cx + dx, cy + dy) for dx in range(-2, 3) for dy in range(-2, 3)}
                self.use_card(g, side, 'scansione')
                vis, seen, fakes = self.knowledge(g, side)
        carrier = next((u for u in mine if u.carry), None)
        order = sorted(mine, key=lambda u: (not u.carry, u.role == 'defend'))
        lim = g.p.get('first_turn_units')
        if lim is not None and side == g.first and g.turn_no[side] == 1:
            order = order[:lim]
        for u in order:
            if g.winner is not None: return
            if u.pos is None: continue
            self.act(g, side, u, seen_by_enemy)
            vis, seen, fakes = self.knowledge(g, side)

    def targets(self, g, side):
        return [e for e in g.visible_enemies(side)]

    def act(self, g, side, u, seen_by_enemy):
        enemy = 1 - side
        hand = g.hand[side]
        mov = g.effective_mov(u)
        if self.card_policy and not self.card_used and 'scatto' in hand and (u.carry or u.role == 'attack'):
            dist_goal = self.goal_dist(g, side, u)
            if dist_goal is not None and mov < dist_goal <= mov + 2:
                mov += 2; self.use_card(g, side, 'scatto')
        dist, prev = g.reach(u, mov)
        stands = [p for p in dist if g.occupied(p) in (None, u)]
        enemies = self.targets(g, side)
        fakes = [dc[0] for dc in g.decoys.get(enemy, [])]

        # 1) attack opportunities
        best = None
        for e in enemies:
            for dx, dy in DIRS:
                sp = (e.pos[0] + dx, e.pos[1] + dy)
                if sp in stands:
                    bonus = g.p['surprise'] if u.uid not in seen_by_enemy else 0
                    kill = e.hp <= u.dmg + bonus and not e.shield
                    val = (3 if e.carry else 0) + (2 if kill else 0) + (1 if u.role == 'defend' else 0)
                    val -= dist[sp] * 0.05
                    if u.carry: val -= 5
                    if best is None or val > best[0]:
                        best = (val, sp, e, bonus)
        goal = self.goal(g, side, u, enemies)
        dm = g.dist_map(goal, avoid={e.pos for e in enemies}) if goal is not None else {}
        move_best = min((dm.get(p, 1e6) for p in stands), default=1e6)
        if best and not u.carry and dm.get(best[1], 1e6) <= move_best + 2:
            best = (best[0] + 2,) + best[1:]
        if best and (best[0] >= 1.5 or u.role == 'defend' or best[2].carry):
            _, sp, e, bonus = best
            self.move_to(g, u, sp, prev)
            if g.winner is not None: return
            if self.card_policy and not self.card_used:
                if 'mira' in hand and e.hp == u.dmg + bonus + 1:
                    bonus += 1; self.use_card(g, side, 'mira')
                elif 'assalto' in hand and e.hp > u.dmg + bonus and e.hp <= 2 * (u.dmg + bonus):
                    self.use_card(g, side, 'assalto')
                    g.attack(u, e, bonus)
                    if e.pos is None: return
            g.attack(u, e, bonus)
            return
        # 2) movement goals
        if goal is None: return
        if move_best >= 1e6:
            dm = g.dist_map(goal)
        tgt = min(stands, key=lambda p: (dm.get(p, 1e6), dist[p]))
        # avoid ending adjacent to a visible enemy guard when not attacking (light caution)
        self.move_to(g, u, tgt, prev)
        if g.winner is not None: return
        # post-move actions: pass core towards home, throw, shield, silence, decoy, barricade
        if self.card_policy and not self.card_used:
            self.post_cards(g, side, u, enemies)

    def post_cards(self, g, side, u, enemies):
        hand = g.hand[side]; enemy = 1 - side
        near = [e for e in enemies if abs(e.pos[0] - u.pos[0]) + abs(e.pos[1] - u.pos[1]) <= 3]
        if u.carry and 'lancio' in hand:
            home = g.dist_map(g.base[side][1])
            for a in g.alive(side):
                if a is u: continue
                if (a.pos[0] == u.pos[0] or a.pos[1] == u.pos[1]) and abs(a.pos[0] - u.pos[0]) + abs(a.pos[1] - u.pos[1]) <= 3:
                    if home.get(a.pos, 1e6) < home.get(u.pos, 1e6) - 2:
                        u.carry = False; a.carry = True; g.core[enemy] = ('unit', a.uid)
                        self.use_card(g, side, 'lancio'); g.touch(a); return
        if u.carry and near and 'scudo' in hand:
            u.shield = True; self.use_card(g, side, 'scudo'); return
        if u.carry and 'silenzio' in hand:
            u.silent = True; self.use_card(g, side, 'silenzio'); return
        if u.carry and near and 'barricata' in hand:
            e = min(near, key=lambda e: abs(e.pos[0] - u.pos[0]) + abs(e.pos[1] - u.pos[1]))
            for dx, dy in DIRS:
                p = (u.pos[0] + dx, u.pos[1] + dy)
                if g.passable(p) and not g.occupied(p) and abs(p[0] - e.pos[0]) + abs(p[1] - e.pos[1]) < abs(u.pos[0] - e.pos[0]) + abs(u.pos[1] - e.pos[1]):
                    g.barricades[p] = g.step + 2; self.use_card(g, side, 'barricata'); return
        if u.carry and near and 'fumogeno' in hand:
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    p = (u.pos[0] + dx, u.pos[1] + dy)
                    if (dx or dy): g.smoke[p] = g.step + 2
            self.use_card(g, side, 'fumogeno'); return
        if u.role == 'attack' and 'esca' in hand and g.turn_no[side] >= 2:
            p = (u.pos[0] + self.rnd.choice((-2, 2)), u.pos[1] + self.rnd.choice((-1, 1)))
            if g.passable(p):
                g.decoys.setdefault(side, []).append([p, g.step + 4]); self.use_card(g, side, 'esca'); return

    def move_to(self, g, u, tgt, prev):
        path = []
        p = tgt
        while p != u.pos:
            path.append(p); p = prev[p]
        path.reverse()
        g.walk(u, path)

    def goal_dist(self, g, side, u):
        goal = self.goal(g, side, u, [])
        if goal is None: return None
        return g.path_dist(u.pos, goal)

    def goal(self, g, side, u, enemies):
        enemy = 1 - side
        if u.carry:
            return min(g.base[side], key=lambda b: g.path_dist(u.pos, b))
        own = g.core[side]
        # own core on the ground: recover it
        if own[0] == 'ground':
            return own[1]
        # own core carried: hunt the carrier
        if own[0] == 'unit':
            c = g.units[own[1]]
            known = next((e for e in enemies if e.uid == c.uid), None)
            if known: return known.pos
            ls = g.last_seen[side].get(c.uid)
            if ls: return ls
            # intercept: go to the enemy base
            return g.base[enemy][1]
        st = g.core[enemy]
        if u.role == 'defend':
            if enemies:
                near = min(enemies, key=lambda e: g.path_dist(e.pos, g.ped[side]))
                if g.path_dist(near.pos, g.ped[side]) <= 8: return near.pos
            # guard spot: in front of own pedestal
            return g.base[side][1]
        if st == ('ped',):
            return g.ped[enemy]
        if st[0] == 'ground':
            return st[1]
        # ally carries: escort toward home base along carrier
        c = g.units[st[1]]
        return c.pos


def load(name):
    return json.load(open(name))['grid']


def random_squad(rnd):
    while True:
        s = [rnd.choice(list(CLASSES)) for _ in range(3)]
        if max(s.count(c) for c in CLASSES) <= 2: return s


def random_deck(rnd):
    pool = CARDS * 2
    return rnd.sample(pool, 8)


def run(grid, n, seed=0, variant='A', modifier=None, params=None, squads=None, cards=True, max_turns=12):
    rnd = random.Random(seed)
    res = []
    for i in range(n):
        sq = squads or (random_squad(rnd), random_squad(rnd))
        dk = (random_deck(rnd), random_deck(rnd))
        g = Game(grid, sq, dk, random.Random(rnd.random()), variant, modifier, max_turns=max_turns, params=params)
        bots = (RoleBot(random.Random(rnd.random()), cards), RoleBot(random.Random(rnd.random()), cards))
        w, how = g.play(bots)
        res.append(dict(winner=w, how=how, first=g.first, turns=max(g.turn_no.values()),
                        squads=sq, decks=dk, log=dict(g.log), played=[dict(g.played[0]), dict(g.played[1])]))
    return res
