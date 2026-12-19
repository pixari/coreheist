import { CLASSES, crosses, key, leapOptions, moveOptions, RULES, same, steps, tileAt } from '@coreheist/rules';
import type { CardId, EnemyView, Intent, MatchView, OwnUnitView, Pos, Side } from '@coreheist/rules';
import { Distances, distanceTo, FAR } from './distance.ts';
import { Random } from './random.ts';

/**
 * A player that is not a person. It sees only its side's view and answers with one intent at a time.
 * The same interface will seat a bot in the client.
 */
export interface Bot {
  readonly name: string;
  next(view: MatchView): Intent;
  /** The engine refused the last intent. */
  rejected(error: string, intent: Intent): void;
}

export interface BotOptions {
  /** Play cards (Phase 0 heuristics). */
  readonly cards?: boolean;
  /** Attackers pick the enemy that the most allies can reach. */
  readonly focus?: boolean;
  /** Units that do not carry go for the known enemy closest to their carrier, or walk ahead of it. */
  readonly escort?: boolean;
  /** The defender waits next to the own pedestal instead of at the base. */
  readonly guardPedestal?: boolean;
  /** The carrier's path avoids tiles next to known enemies. */
  readonly caution?: boolean;
  /** Leaps from high ground when it pays, and sends a lookout to high ground on the way. */
  readonly heights?: boolean;
  /** Guardians shove carriers and raiders, Scouts mark the focus target. */
  readonly classMoves?: boolean;
  /** Attackers take a short detour over a terminal to draw a card. */
  readonly terminals?: boolean;
  /** Cards this bot never plays (to measure what a card is worth). */
  readonly unused?: readonly CardId[];
}

type Role = 'attack' | 'defend' | 'lookout';

interface Stand {
  readonly to: Pos;
  readonly cost: number;
  /** Reached by a leap from high ground. */
  readonly leap?: boolean;
}

interface AttackPlan {
  readonly value: number;
  readonly stand: Stand;
  readonly target: EnemyView;
}

const DIRS: readonly Pos[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const add = (p: Pos, d: Pos): Pos => ({ x: p.x + d.x, y: p.y + d.y });
const middle = (tiles: readonly Pos[]): Pos => tiles[Math.floor(tiles.length / 2)] as Pos;

/** The Phase 0 role bot: one defender, the others attack; everyone hunts a carrier of the own core. */
export function roleBot(seed: number, options: BotOptions = {}): Bot {
  return new RoleBot(seed, { cards: true, ...options }, 'role');
}

/** The role bot with focus fire, an escort for the carrier, and a careful carrier. */
export function strongBot(seed: number, options: BotOptions = {}): Bot {
  return new RoleBot(seed, { cards: true, focus: true, escort: true, caution: true, guardPedestal: true, heights: true, terminals: true, classMoves: true, ...options }, 'strong');
}

class RoleBot implements Bot {
  private readonly rng: Random;
  private readonly roles = new Map<string, Role>();
  private distances: Distances | null = null;
  /** The enemy that took the own core, once seen with it. */
  private coreThief: string | null = null;
  private turnKey = '';
  private done = new Set<string>();
  /** Rest of the current unit's plan. A unit id stands for "choose a card after the move", with the view of then. */
  private queue: (Intent | { readonly afterMove: string })[] = [];
  private openingDone = false;
  private sprinted = new Set<string>();
  /** Own units that no known enemy could see at the start of the turn: their attacks likely surprise. */
  private unseen = new Set<string>();
  /** Terminals each unit has already used. */
  private usedTerminals = new Map<string, Set<number>>();
  /** Scouts that have marked this turn. */
  private markedBy = new Set<string>();

  private readonly opts: BotOptions;
  readonly name: string;

  constructor(seed: number, opts: BotOptions, name: string) {
    this.rng = new Random(seed);
    this.opts = opts;
    this.name = name;
  }

  rejected(): void {
    this.queue = [];
  }

  next(v: MatchView): Intent {
    const own = v.turn.own;
    if (!own) return { type: 'endTurn' };
    if (own.mustDiscard > 0) return { type: 'discard', card: this.rng.pick(v.hand) };
    if (this.opts.unused?.length) v = { ...v, hand: v.hand.filter((c) => !this.opts.unused?.includes(c)) };
    this.distances ??= new Distances(v.board);
    const tk = `${v.side}:${v.turn.number[v.side]}`;
    if (tk !== this.turnKey) {
      this.turnKey = tk;
      this.done = new Set();
      this.queue = [];
      this.openingDone = false;
      this.sprinted = new Set();
      this.markedBy = new Set();
      this.unseen = new Set(
        v.units.filter((u) => u.pos && !v.enemies.some((e) => steps(e.pos, u.pos as Pos) <= CLASSES[e.cls].sight)).map((u) => u.id),
      );
      this.assignRoles(v);
    }
    this.remember(v);
    for (let queued = this.queue.shift(); queued; queued = this.queue.shift()) {
      if (!('afterMove' in queued)) return queued;
      const u = v.units.find((x) => x.id === queued.afterMove);
      const card = u?.pos && this.opts.cards && !own.cardPlayed ? this.afterMoveCard(v, u, u.pos) : null;
      if (card) return card;
    }
    if (!this.openingDone) {
      this.openingDone = true;
      const card = this.openingCard(v);
      if (card) return card;
    }
    const firstTurnLimit = v.first === v.side && v.turn.number[v.side] === 1;
    for (const u of this.order(v)) {
      if (this.done.has(u.id) || !u.pos) continue;
      if (own.activated.includes(u.id) && own.active !== u.id) continue;
      if (firstTurnLimit && own.activated.length >= RULES.firstTurnUnits && own.active !== u.id) continue;
      const plan = this.planUnit(v, u);
      const head = plan[0];
      if (head && 'type' in head && head.type === 'playCard' && head.card === 'sprint') {
        // Re-plan this unit once the longer move is known.
        this.sprinted.add(u.id);
        return head;
      }
      this.done.add(u.id);
      this.queue = plan;
      return this.next(v);
    }
    return { type: 'endTurn' };
  }

  // ------------------------------------------------------------ memory

  private assignRoles(v: MatchView): void {
    const mine = v.units;
    if ([...this.roles.values()].includes('defend')) return;
    const guard = mine.find((u) => u.cls === 'guard');
    const slowest = [...mine].sort((a, b) => CLASSES[a.cls].move - CLASSES[b.cls].move || CLASSES[b.cls].sight - CLASSES[a.cls].sight)[0];
    const d = guard ?? slowest;
    for (const u of mine) this.roles.set(u.id, u === d ? 'defend' : 'attack');
    if (this.opts.heights && v.board.tiles.includes('high')) {
      const lookout = mine.find((u) => u !== d && u.cls === 'scout') ?? mine.find((u) => u !== d && u.cls !== 'runner');
      if (lookout) this.roles.set(lookout.id, 'lookout');
    }
  }

  private remember(v: MatchView): void {
    const core = v.cores[v.side];
    if (core.at === 'unit') this.coreThief = core.unit;
    if (core.at === 'pedestal' || core.at === 'ground') this.coreThief = null;
  }

  private role(u: OwnUnitView): Role {
    return this.roles.get(u.id) ?? 'attack';
  }

  private order(v: MatchView): OwnUnitView[] {
    // With class moves, a Scout acts early so that its mark helps the others.
    const rank = (u: OwnUnitView): number =>
      u.carrying ? 0 : this.role(u) === 'defend' ? 2 : this.opts.classMoves && u.cls === 'scout' ? 0.5 : 1;
    return [...v.units].sort((a, b) => rank(a) - rank(b));
  }

  // ------------------------------------------------------------ goals

  private dist(from: Pos, to: Pos): number {
    return (this.distances as Distances).between(from, to);
  }

  private home(v: MatchView, from: Pos): Pos {
    const bases = v.board.bases[v.side];
    return [...bases].sort((a, b) => this.dist(from, a) - this.dist(from, b))[0] as Pos;
  }

  private goal(v: MatchView, u: OwnUnitView): Pos | null {
    const pos = u.pos as Pos;
    const enemy: Side = v.side === 0 ? 1 : 0;
    if (u.carrying) return this.home(v, pos);
    const mine = v.cores[v.side];
    if (mine.at === 'ground') return mine.pos;
    if (mine.at === 'unit' || mine.at === 'carried') {
      const thief = this.coreThief;
      const seen = thief ? v.enemies.find((e) => e.id === thief) : v.enemies.find((e) => e.carrying);
      if (seen) return seen.pos;
      const last = thief ? v.lastKnown[thief] : undefined;
      if (last) return last;
      return middle(v.board.bases[enemy]);
    }
    if (this.role(u) === 'defend') {
      const ped = v.board.pedestals[v.side];
      const near = [...v.enemies].sort((a, b) => this.dist(a.pos, ped) - this.dist(b.pos, ped))[0];
      if (near && this.dist(near.pos, ped) <= 16) return near.pos;
      if (this.opts.guardPedestal) return this.guardSpot(v);
      return middle(v.board.bases[v.side]);
    }
    const theirs = v.cores[enemy];
    if (theirs.at === 'pedestal' && this.role(u) === 'lookout') {
      const spot = this.highSpot(v, u);
      if (spot) return spot;
    }
    if (theirs.at === 'pedestal' && this.opts.terminals && !u.carrying) {
      const t = this.terminalDetour(v, u, theirs.pos);
      if (t) return t;
    }
    if (theirs.at === 'pedestal' || theirs.at === 'ground') return theirs.pos;
    if (theirs.at === 'unit') {
      const carrier = v.units.find((a) => a.id === theirs.unit);
      if (carrier?.pos && this.opts.escort) {
        const threat = [...v.enemies].sort((a, b) => steps(a.pos, carrier.pos as Pos) - steps(b.pos, carrier.pos as Pos))[0];
        if (threat && steps(threat.pos, carrier.pos) <= 6) return threat.pos;
        return this.escortSpot(v, carrier.pos);
      }
      if (carrier?.pos) return carrier.pos;
    }
    return v.board.pedestals[enemy];
  }

  /** High ground with the best view of the enemy pedestal that the unit can reach soon, if any. */
  private highSpot(v: MatchView, u: OwnUnitView): Pos | null {
    const pos = u.pos as Pos;
    if (tileAt(v.board, pos) === 'high') return pos;
    const ped = v.board.pedestals[v.side === 0 ? 1 : 0];
    let best: Pos | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < v.board.tiles.length; i++) {
      if (v.board.tiles[i] !== 'high') continue;
      const p = { x: i % v.board.width, y: Math.floor(i / v.board.width) };
      if (v.units.some((a) => a.id !== u.id && a.pos && same(a.pos, p))) continue;
      const score = this.dist(pos, p) + this.dist(p, ped);
      if (score < bestScore) { bestScore = score; best = p; }
    }
    return best && bestScore <= this.dist(pos, ped) + 16 ? best : null;
  }

  /** A terminal worth a short detour on the way to `goal`, not yet used by this unit. */
  private terminalDetour(v: MatchView, u: OwnUnitView, goal: Pos): Pos | null {
    const pos = u.pos as Pos;
    const used = this.usedTerminals.get(u.id) ?? new Set<number>();
    if (tileAt(v.board, pos) === 'terminal') {
      used.add(key(pos));
      this.usedTerminals.set(u.id, used);
    }
    if (v.hand.length >= 5) return null;
    const direct = this.dist(pos, goal);
    for (let i = 0; i < v.board.tiles.length; i++) {
      if (v.board.tiles[i] !== 'terminal') continue;
      const p = { x: i % v.board.width, y: Math.floor(i / v.board.width) };
      if (used.has(key(p)) || v.units.some((a) => a.id !== u.id && a.pos && same(a.pos, p))) continue;
      if (this.dist(pos, p) + this.dist(p, goal) <= direct + 8) return p;
    }
    return null;
  }

  /** The free tile next to the own pedestal that is closest to the own base. */
  private guardSpot(v: MatchView): Pos {
    const ped = v.board.pedestals[v.side];
    const home = middle(v.board.bases[v.side]);
    const spots = DIRS.map((d) => add(ped, d)).filter((p) => p.x >= 0 && p.y >= 0 && p.x < v.board.width && p.y < v.board.height && tileAt(v.board, p) !== 'wall');
    return spots.sort((a, b) => this.dist(a, home) - this.dist(b, home))[0] ?? ped;
  }

  /** A tile two steps ahead of the carrier on its way home. */
  private escortSpot(v: MatchView, carrier: Pos): Pos {
    const toHome = (this.distances as Distances).to(this.home(v, carrier));
    let p = carrier;
    for (let i = 0; i < 2; i++) {
      const nextStep = DIRS.map((d) => add(p, d))
        .filter((q) => toHome.has(key(q)))
        .sort((a, b) => (toHome.get(key(a)) ?? FAR) - (toHome.get(key(b)) ?? FAR))[0];
      if (!nextStep || (toHome.get(key(nextStep)) ?? FAR) >= (toHome.get(key(p)) ?? FAR)) break;
      p = nextStep;
    }
    return p;
  }

  // ------------------------------------------------------------ a unit's activation

  private planUnit(v: MatchView, u: OwnUnitView): (Intent | { readonly afterMove: string })[] {
    const pos = u.pos as Pos;
    const useCards = this.opts.cards && !v.turn.own?.cardPlayed;
    const goal = this.goal(v, u);
    const enemies = v.enemies;

    if (useCards && v.hand.includes('sprint') && !this.sprinted.has(u.id) && goal && (u.carrying || this.role(u) === 'attack')) {
      const d = this.dist(pos, goal);
      if (u.moveLeft < d && d <= u.moveLeft + 4) return [{ type: 'playCard', card: 'sprint', unit: u.id }];
    }

    const leaps: Stand[] = this.opts.heights ? leapOptions(v, u.id).map((to) => ({ to, cost: 0, leap: true })) : [];
    const stands: Stand[] = [{ to: pos, cost: 0 }, ...moveOptions(v, u.id)];
    const leapAt = new Map(leaps.map((s) => [key(s.to), s]));
    const standAt = new Map(stands.map((s) => [key(s.to), s]));
    const damage = CLASSES[u.cls].damage + (this.unseen.has(u.id) ? 1 : 0);

    // 1) attack opportunities
    let best: AttackPlan | null = null;
    for (const e of enemies) {
      const helpers = this.opts.focus ? this.alliesInReach(v, u, e) : 0;
      for (const d of DIRS) {
        for (const s of [standAt.get(key(add(e.pos, d))), leapAt.get(key(add(e.pos, d)))]) {
        if (!s) continue;
        const hit = s.leap ? CLASSES[u.cls].damage + 1 : damage;
        const kill = e.hp <= hit;
        let value = (e.carrying ? 3 : 0) + (kill ? 2 : 0) + (this.role(u) === 'defend' ? 1 : 0) - (s.cost / 2) * 0.05;
        if (this.opts.focus) value += 0.75 * helpers + (e.hp <= 2 * damage ? 0.5 : 0);
        if (u.carrying) value -= 5;
        if (s.leap) value += 0.5;
        if (!best || value > best.value) best = { value, stand: s, target: e };
        }
      }
    }
    const avoid = new Set(enemies.map((e) => key(e.pos)));
    for (const b of v.barricades) avoid.add(key(b));
    if (u.carrying && this.opts.caution) {
      for (const e of enemies) for (const d of DIRS) avoid.add(key(add(e.pos, d)));
    }
    let dm = goal ? distanceTo(v.board, goal, avoid) : new Map<number, number>();
    const bestMove = Math.min(...stands.map((s) => dm.get(key(s.to)) ?? FAR));
    if (best && !u.carrying && (dm.get(key(best.stand.to)) ?? FAR) <= bestMove + 4) best = { ...best, value: best.value + 2 };
    if (this.opts.classMoves && u.cls === 'scout' && !this.markedBy.has(u.id)) {
      this.markedBy.add(u.id);
      const target = this.markTarget(v, u);
      if (target) return [{ type: 'mark', unit: u.id, target: target.id }, ...this.planUnit(v, u)];
    }
    if (this.opts.classMoves && !u.carrying) {
      const special = this.classMove(v, u, stands, damage);
      if (special && (!best || !(best.target.hp <= damage) || special.urgent)) return special.plan;
    }
    if (best && (best.value >= 1.5 || this.role(u) === 'defend' || best.target.carrying)) return this.attackPlan(v, u, best, useCards);

    // 2) move towards the goal
    if (!goal) return [];
    if (bestMove >= FAR) dm = goal ? distanceTo(v.board, goal) : dm;
    const target = [...stands].sort((a, b) => (dm.get(key(a.to)) ?? FAR) - (dm.get(key(b.to)) ?? FAR) || a.cost - b.cost)[0] as Stand;
    if (same(target.to, pos)) {
      const card = useCards ? this.afterMoveCard(v, u, pos) : null;
      return card ? [card] : [];
    }
    return [{ type: 'move', unit: u.id, to: target.to }, { afterMove: u.id }];
  }

  /** A shove (Guardian) or a mark (Scout) worth more than a plain attack, if any. */
  private classMove(v: MatchView, u: OwnUnitView, stands: readonly Stand[], damage: number): { plan: Intent[]; urgent: boolean } | null {
    const pos = u.pos as Pos;
    if (u.cls === 'guard') {
      const ped = v.board.pedestals[v.side];
      for (const e of v.enemies) {
        const raider = steps(e.pos, ped) <= 1;
        if (!e.carrying && !raider) continue;
        if (e.hp <= damage) continue; // a hit downs it and drops the core anyway
        for (const s of stands) {
          if (s.leap || steps(s.to, e.pos) !== 1) continue;
          const to = { x: 2 * e.pos.x - s.to.x, y: 2 * e.pos.y - s.to.y };
          if (!this.free(v, to) || tileAt(v.board, to) === 'high') continue;
          if (raider && !e.carrying && steps(to, ped) <= steps(e.pos, ped)) continue;
          const plan: Intent[] = [];
          if (!same(s.to, pos)) plan.push({ type: 'move', unit: u.id, to: s.to });
          plan.push({ type: 'shove', unit: u.id, target: e.id });
          return { plan, urgent: e.carrying };
        }
      }
    }
    return null;
  }

  /** The enemy a Scout should mark: one it sees that someone can reach, carriers first. */
  private markTarget(v: MatchView, u: OwnUnitView): EnemyView | undefined {
    const pos = u.pos as Pos;
    const base = CLASSES.scout.sight + (tileAt(v.board, pos) === 'high' ? RULES.highSightBonus : 0);
    const sight = Math.max(1, v.modifier === 'thickFog' || v.modifier === 'night' ? base - 1 : base);
    const reach = (e: EnemyView): number => this.alliesInReach(v, u, e) + (steps(e.pos, pos) <= Math.floor(u.moveLeft / 2) + 1 ? 1 : 0);
    return v.enemies
      .filter((e) => steps(e.pos, pos) <= sight && this.sees(v, pos, e.pos) && reach(e) >= 1)
      .sort((a, b) => Number(b.carrying) - Number(a.carrying) || a.hp - b.hp)[0];
  }

  /** Line of sight as far as the view tells: walls (unless high ground is involved), smoke, barricades. */
  private sees(v: MatchView, from: Pos, to: Pos): boolean {
    const overWalls = tileAt(v.board, from) === 'high' || tileAt(v.board, to) === 'high';
    const blocks = (c: Pos): boolean =>
      (!overWalls && tileAt(v.board, c) === 'wall') || v.smoke.some((p) => same(p, c)) || v.barricades.some((p) => same(p, c));
    for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y++) {
      for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x++) {
        const c = { x, y };
        if (same(c, from) || same(c, to)) continue;
        if (blocks(c) && crosses(from, to, c)) return false;
      }
    }
    return true;
  }

  private alliesInReach(v: MatchView, u: OwnUnitView, e: EnemyView): number {
    let n = 0;
    for (const a of v.units) {
      if (a.id === u.id || !a.pos || this.done.has(a.id) || a.moveLeft <= 0) continue;
      if (steps(a.pos, e.pos) <= Math.floor(a.moveLeft / 2) + 1) n++;
    }
    return n;
  }

  private attackPlan(v: MatchView, u: OwnUnitView, best: AttackPlan, useCards: boolean | undefined): Intent[] {
    const plan: Intent[] = [];
    const e = best.target;
    const damage = CLASSES[u.cls].damage + (this.unseen.has(u.id) || best.stand.leap ? 1 : 0);
    if (best.stand.leap) plan.push({ type: 'leap', unit: u.id, to: best.stand.to });
    else if (!same(best.stand.to, u.pos as Pos)) plan.push({ type: 'move', unit: u.id, to: best.stand.to });
    if (useCards && v.hand.includes('aim') && e.hp === damage + 1) {
      plan.push({ type: 'playCard', card: 'aim', unit: u.id });
    } else if (useCards && v.hand.includes('assault') && e.hp > damage && e.hp <= 2 * damage) {
      plan.push({ type: 'playCard', card: 'assault', unit: u.id });
      plan.push({ type: 'attack', unit: u.id, target: e.id });
    }
    plan.push({ type: 'attack', unit: u.id, target: e.id });
    return plan;
  }

  // ------------------------------------------------------------ cards

  private openingCard(v: MatchView): Intent | null {
    if (!this.opts.cards || !v.hand.length) return null;
    const enemy: Side = v.side === 0 ? 1 : 0;
    const downed = v.units.find((u) => !u.pos && u.returnsAt !== -1);
    if (v.hand.includes('quickReturn') && downed) return { type: 'playCard', card: 'quickReturn', unit: downed.id };
    const hurt = v.units.find((u) => u.pos && u.hp <= CLASSES[u.cls].hp - 2);
    if (v.hand.includes('medkit') && hurt) return { type: 'playCard', card: 'medkit', unit: hurt.id };
    // Hook: pull an enemy carrier back from 2 or 3 tiles away; it drops the core.
    if (v.hand.includes('hook')) {
      for (const e of v.enemies.filter((x) => x.carrying)) {
        for (const a of v.units) {
          if (!a.pos) continue;
          const d = steps(a.pos, e.pos);
          if ((a.pos.x === e.pos.x || a.pos.y === e.pos.y) && d >= 2 && d <= RULES.hookRange && this.clearLine(v, a.pos, e.pos)) {
            return { type: 'playCard', card: 'hook', unit: a.id, target: e.id };
          }
        }
      }
    }
    // Swap: a unit about to fall trades places with a healthy one nearby.
    if (v.hand.includes('swap')) {
      for (const a of v.units) {
        if (!a.pos || a.carrying || a.hp > 1 || !v.enemies.some((e) => steps(e.pos, a.pos as Pos) === 1)) continue;
        const b = v.units.find((x) => x.pos && x.id !== a.id && !x.carrying && x.hp >= 3 && steps(x.pos, a.pos as Pos) <= RULES.swapRange);
        if (b) return { type: 'playCard', card: 'swap', unit: a.id, with: b.id };
      }
    }
    // Mine: the defender lays one on the way to its own pedestal.
    if (v.hand.includes('mine') && !v.mines.length && v.turn.number[v.side] >= 2) {
      const ped = v.board.pedestals[v.side];
      const guard = v.units.find((a) => a.pos && this.role(a) === 'defend' && steps(a.pos, ped) <= 3);
      if (guard?.pos) {
        const spots = DIRS.map((d) => add(ped, d)).filter((p) => this.free(v, p) && !this.isBase(v, p) && steps(p, guard.pos as Pos) <= RULES.mineRange);
        // Prefer the tile facing the enemy's side of the board.
        const towardEnemy = (p: Pos): number => (v.side === 0 ? p.x : -p.x);
        spots.sort((a, b) => towardEnemy(b) - towardEnemy(a));
        const p = spots[0];
        if (p) return { type: 'playCard', card: 'mine', at: p };
      }
    }
    const mine = v.cores[v.side];
    if (v.hand.includes('scan') && (mine.at === 'unit' || mine.at === 'carried') && !v.enemies.some((e) => e.carrying)) {
      const at = (this.coreThief && v.lastKnown[this.coreThief]) || middle(v.board.bases[enemy]);
      return { type: 'playCard', card: 'scan', at };
    }
    return null;
  }

  private afterMoveCard(v: MatchView, u: OwnUnitView, at: Pos): Intent | null {
    const hand = v.hand;
    const has = (c: CardId): boolean => hand.includes(c);
    const near = v.enemies.filter((e) => steps(e.pos, at) <= 3);
    if (u.carrying && has('throw')) {
      const toHome = (this.distances as Distances).to(this.home(v, at));
      for (const a of v.units) {
        if (a.id === u.id || !a.pos) continue;
        const d = steps(a.pos, at);
        if ((a.pos.x !== at.x && a.pos.y !== at.y) || d > 3) continue;
        if ((toHome.get(key(a.pos)) ?? FAR) < (toHome.get(key(at)) ?? FAR) - 4 && this.clearLine(v, at, a.pos)) {
          return { type: 'playCard', card: 'throw', unit: u.id, to: a.id };
        }
      }
    }
    // Swap: the carrier trades places with an ally well ahead on the way home.
    if (u.carrying && has('swap')) {
      const toHome = (this.distances as Distances).to(this.home(v, at));
      const here = toHome.get(key(at)) ?? FAR;
      const ally = v.units
        .filter((a) => a.id !== u.id && a.pos && steps(a.pos, at) <= RULES.swapRange && !this.isBase(v, a.pos))
        .sort((a, b) => (toHome.get(key(a.pos as Pos)) ?? FAR) - (toHome.get(key(b.pos as Pos)) ?? FAR))[0];
      if (ally?.pos && (toHome.get(key(ally.pos)) ?? FAR) <= here - 3) return { type: 'playCard', card: 'swap', unit: u.id, with: ally.id };
    }
    if (u.carrying && near.length && has('shield')) return { type: 'playCard', card: 'shield', unit: u.id };
    if (u.carrying && has('silence')) return { type: 'playCard', card: 'silence', unit: u.id };
    if (u.carrying && near.length && has('barricade')) {
      const e = [...near].sort((a, b) => steps(a.pos, at) - steps(b.pos, at))[0] as EnemyView;
      for (const d of DIRS) {
        const p = add(at, d);
        if (this.free(v, p) && steps(p, e.pos) < steps(at, e.pos) && !this.isBase(v, p)) return { type: 'playCard', card: 'barricade', at: p };
      }
    }
    if (u.carrying && near.length && has('smoke')) return { type: 'playCard', card: 'smoke', at };
    if (this.role(u) === 'attack' && has('decoy') && v.turn.number[v.side] >= 2) {
      const p = { x: at.x + this.rng.pick([-2, 2]), y: at.y + this.rng.pick([-1, 1]) };
      if (this.free(v, p) && !v.enemies.some((e) => steps(e.pos, p) <= 1)) return { type: 'playCard', card: 'decoy', at: p, looksLike: this.rng.pick(['runner', 'scout', 'guard'] as const) };
    }
    return null;
  }

  private isBase(v: MatchView, p: Pos): boolean {
    return v.board.bases.some((b) => b.some((x) => same(x, p)));
  }

  /** Inside, not a wall, and nothing known on it. */
  private free(v: MatchView, p: Pos): boolean {
    if (p.x < 0 || p.y < 0 || p.x >= v.board.width || p.y >= v.board.height) return false;
    if (tileAt(v.board, p) === 'wall') return false;
    const taken = [
      ...v.units.flatMap((a) => (a.pos ? [a.pos] : [])),
      ...v.enemies.map((e) => e.pos),
      ...v.barricades,
      ...v.decoys.map((d) => d.pos),
      ...v.board.pedestals,
    ];
    for (const c of v.cores) if (c.at === 'ground') taken.push(c.pos);
    return !taken.some((t) => same(t, p));
  }

  private clearLine(v: MatchView, from: Pos, to: Pos): boolean {
    const d = steps(from, to);
    for (let i = 1; i < d; i++) {
      const p = { x: from.x + Math.sign(to.x - from.x) * i, y: from.y + Math.sign(to.y - from.y) * i };
      if (!this.free(v, p)) return false;
    }
    return true;
  }
}
