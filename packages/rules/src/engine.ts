import { GENERATED_PREFIX, generateMap, isGenerated } from './mapgen.ts';
import { inside, key, parseBoard, same, steps, tileAt } from './board.ts';
import { pathTo, searchPaths, stepCost as boardStepCost } from './movement.ts';
import { id as newId, int, seedRng, shuffle } from './rng.ts';
import { CARD_IDS, CLASSES, CLASS_IDS, RULES } from './ruleset.ts';
import { isBarricade, seenTiles, seesUnit, tilesSeenBy, visibleDecoys, visibleEnemies } from './sight.ts';
import type {
  AddressedEvent,
  ApplyResult,
  Audience,
  CardPlay,
  GameEvent,
  Mine,
  Intent,
  MatchConfig,
  MatchState,
  Pos,
  Side,
  TurnState,
  Unit,
} from './types.ts';
import { other } from './types.ts';

/** A rule was broken. `code` is stable and meant for programs; the message is for people. */
export class RulesError extends Error {
  readonly code: string;

  constructor(code: string, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}

/** Deep copy of plain JSON data. */
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

const fail = (code: string, message?: string): never => {
  throw new RulesError(code, message);
};

function emit(state: MatchState, to: Audience, event: GameEvent): void {
  state.events.push({ to, event });
}

function freshTurn(side: Side): TurnState {
  return {
    side, activated: [], active: null, spent: 0, acted: false, attacksLeft: 0, cardPlayed: false,
    mustDiscard: 0, seenAtStart: [], sprint: [], aim: [], assault: [], scan: [], leapt: [], marked: [], markers: [],
  };
}

// ---------------------------------------------------------------- setup

export function validateSquad(squad: readonly string[]): void {
  if (squad.length !== RULES.squadSize) fail('invalid_squad', `a squad has ${RULES.squadSize} units`);
  for (const c of squad) if (!(CLASS_IDS as readonly string[]).includes(c)) fail('invalid_squad', `unknown class ${c}`);
  for (const c of CLASS_IDS) {
    if (squad.filter((x) => x === c).length > RULES.maxSameClass) fail('invalid_squad', `at most ${RULES.maxSameClass} of a class`);
  }
}

export function validateDeck(deck: readonly string[]): void {
  if (deck.length !== RULES.deckSize) fail('invalid_deck', `a deck has ${RULES.deckSize} cards`);
  for (const c of deck) if (!(CARD_IDS as readonly string[]).includes(c)) fail('invalid_deck', `unknown card ${c}`);
  for (const c of CARD_IDS) {
    if (deck.filter((x) => x === c).length > RULES.maxCopies) fail('invalid_deck', `at most ${RULES.maxCopies} copies`);
  }
}

export function createMatch(config: MatchConfig): MatchState {
  config.squads.forEach(validateSquad);
  config.decks.forEach(validateDeck);
  const modifier = config.modifier ?? 'none';
  const board = parseBoard(typeof config.map === 'string' && isGenerated(config.map) ? generateMap(Number(config.map.slice(GENERATED_PREFIX.length))) : config.map, modifier);
  const rng = seedRng(config.seed);
  const first: Side = int(rng, 2) === 0 ? 0 : 1;
  const units: Unit[] = [];
  for (const side of [0, 1] as const) {
    config.squads[side].forEach((cls, i) => {
      units.push({
        id: newId(rng), side, cls, hp: CLASSES[cls].hp, pos: board.bases[side][i] ?? null,
        returnsAt: null, carrying: false, shieldUntil: null, silentUntil: null, exposedUntil: null,
      });
    });
  }
  const decks: [MatchState['decks'][0], MatchState['decks'][1]] = [shuffle(rng, config.decks[0]), shuffle(rng, config.decks[1])];
  const hands: MatchState['hands'] = [decks[0].splice(0, RULES.startHand), decks[1].splice(0, RULES.startHand)];
  const second = other(first);
  const extra = decks[second].shift();
  if (extra) hands[second].push(extra);
  const state: MatchState = {
    version: 1, config: clone(config), board, variant: config.variant ?? 'B', modifier, rng, first,
    units, cores: [{ at: 'pedestal' }, { at: 'pedestal' }], decks, hands, turnNumber: [0, 0],
    turn: freshTurn(first), decoys: [], mines: [], smoke: [], barricades: [], lastKnown: [{}, {}], events: [], result: null,
  };
  startTurn(state, first);
  updateLastKnown(state);
  return state;
}

// ---------------------------------------------------------------- lookups

function ownUnit(state: MatchState, side: Side, unitId: string): Unit {
  const u = state.units.find((x) => x.id === unitId && x.side === side);
  return u ?? fail('invalid_unit');
}

function onBoard(u: Unit): Pos {
  return u.pos ?? fail('unit_down');
}

function unitAt(state: MatchState, p: Pos): Unit | undefined {
  return state.units.find((u) => u.pos !== null && same(u.pos, p));
}

function passable(state: MatchState, p: Pos): boolean {
  return inside(state.board, p) && tileAt(state.board, p) !== 'wall' && !isBarricade(state, p);
}

function stepCost(state: MatchState, p: Pos): number {
  return boardStepCost(state.board, p);
}

/** Move budget of a unit this turn, in half-steps. */
export function moveBudget(state: MatchState, u: Unit): number {
  let m = CLASSES[u.cls].move;
  if (u.carrying && u.cls !== 'runner') m = Math.max(1, m - RULES.carrierSlowdown);
  if (state.turn.sprint.includes(u.id)) m += RULES.sprintBonus;
  return 2 * m;
}

/** Half-steps each own unit may still move this turn (0 for units that cannot move). */
export function moveLeft(state: MatchState, u: Unit): number {
  const t = state.turn;
  if (u.side !== t.side || !u.pos || state.result) return 0;
  if (t.active === u.id) return t.acted ? 0 : Math.max(0, moveBudget(state, u) - t.spent);
  if (t.activated.includes(u.id)) return 0;
  if (state.first === t.side && state.turnNumber[t.side] === 1 && t.activated.length >= RULES.firstTurnUnits) return 0;
  return moveBudget(state, u);
}

// ---------------------------------------------------------------- turns

function startTurn(state: MatchState, side: Side): void {
  state.turn = freshTurn(side);
  const n = ++state.turnNumber[side];
  // Effects owned by this side that last "until your next turn" end now.
  state.smoke = state.smoke.filter((e) => e.side !== side || e.until > n);
  state.barricades = state.barricades.filter((e) => e.side !== side || e.until > n);
  for (const d of state.decoys.filter((x) => x.side === side && x.until <= n)) emit(state, 'both', { type: 'decoyVanished', id: d.id, at: d.pos });
  state.decoys = state.decoys.filter((d) => d.side !== side || d.until > n);
  for (const m of state.mines.filter((x) => x.side === side && x.until <= n)) emit(state, side, { type: 'mineExpired', at: m.pos });
  state.mines = state.mines.filter((m) => m.side !== side || m.until > n);
  for (const u of state.units) {
    if (u.side !== side) continue;
    if (u.shieldUntil !== null && u.shieldUntil <= n) u.shieldUntil = null;
    if (u.silentUntil !== null && u.silentUntil <= n) u.silentUntil = null;
    if (u.exposedUntil !== null && u.exposedUntil <= n) u.exposedUntil = null;
  }
  emit(state, 'both', { type: 'turnStarted', side, turn: n });
  for (const u of state.units) {
    if (u.side === side && u.pos === null && u.returnsAt !== null && u.returnsAt !== -1 && u.returnsAt <= n) returnUnit(state, u);
  }
  const card = state.decks[side].shift();
  if (card) {
    state.hands[side].push(card);
    emit(state, side, { type: 'drew', side, card });
    emit(state, other(side), { type: 'drew', side });
  }
  state.turn.mustDiscard = Math.max(0, state.hands[side].length - RULES.handLimit);
  state.turn.seenAtStart = visibleEnemies(state, other(side)).map((u) => u.id);
}

function returnUnit(state: MatchState, u: Unit): boolean {
  const spot = state.board.bases[u.side].find((p) => !unitAt(state, p));
  if (!spot) return false;
  u.pos = spot;
  u.hp = CLASSES[u.cls].hp;
  u.returnsAt = null;
  emit(state, u.side, { type: 'returned', unit: u.id, at: spot });
  touch(state, u);
  return true;
}

function endTurn(state: MatchState): void {
  const side = state.turn.side;
  for (const u of state.units) {
    if (u.side !== side || !u.pos || tileAt(state.board, u.pos) !== 'terminal') continue;
    const card = state.decks[side].shift();
    if (!card) break;
    state.hands[side].push(card);
    emit(state, side, { type: 'drew', side, card });
    emit(state, other(side), { type: 'drew', side });
  }
  emit(state, 'both', { type: 'turnEnded', side });
  if (state.turnNumber[0] >= RULES.turnLimit && state.turnNumber[1] >= RULES.turnLimit) {
    finish(state, null, 'draw');
    return;
  }
  startTurn(state, other(side));
}

function finish(state: MatchState, winner: Side | null, reason: 'capture' | 'elimination' | 'draw' | 'forfeit'): void {
  if (state.result) return;
  state.result = { winner, reason, turn: state.turnNumber[state.turn.side] };
  emit(state, 'both', { type: 'matchEnded', result: state.result });
}

function activate(state: MatchState, u: Unit): void {
  const t = state.turn;
  if (t.active === u.id) return;
  if (t.activated.includes(u.id)) fail('already_activated');
  if (state.first === t.side && state.turnNumber[t.side] === 1 && t.activated.length >= RULES.firstTurnUnits) fail('first_turn_limit');
  t.active = u.id;
  t.activated.push(u.id);
  t.spent = 0;
  t.acted = false;
  t.attacksLeft = t.assault.includes(u.id) ? 2 : 1;
}

// ---------------------------------------------------------------- the core

function touch(state: MatchState, u: Unit): void {
  if (!u.pos) return;
  const enemy = other(u.side);
  const theirs = state.cores[enemy];
  const onTheirs =
    (theirs.at === 'pedestal' && same(u.pos, state.board.pedestals[enemy])) || (theirs.at === 'ground' && same(u.pos, theirs.pos));
  if (onTheirs) {
    state.cores[enemy] = { at: 'unit', unit: u.id };
    u.carrying = true;
    emit(state, 'both', { type: 'coreTaken', owner: enemy });
  }
  const mine = state.cores[u.side];
  if (mine.at === 'ground' && same(u.pos, mine.pos)) {
    state.cores[u.side] = { at: 'pedestal' };
    emit(state, 'both', { type: 'coreRecovered', owner: u.side });
  }
  if (u.carrying && state.board.bases[u.side].some((b) => u.pos !== null && same(b, u.pos))) finish(state, u.side, 'capture');
}

function down(state: MatchState, u: Unit): void {
  const at = onBoard(u);
  emit(state, 'both', { type: 'downed', unit: u.id, at });
  if (u.carrying) {
    const owner = other(u.side);
    state.cores[owner] = { at: 'ground', pos: at };
    emit(state, 'both', { type: 'coreDropped', owner, at });
  }
  u.pos = null;
  u.carrying = false;
  u.shieldUntil = null;
  u.silentUntil = null;
  const n = state.turnNumber[u.side];
  u.returnsAt = state.variant === 'B' && n >= RULES.alarmNoReturnTurn ? -1 : n + 1 + RULES.downTurns;
  const left = state.units.filter((x) => x.side === u.side);
  if (left.every((x) => x.pos === null && x.returnsAt === -1)) finish(state, other(u.side), 'elimination');
}

function vanishDecoysNear(state: MatchState): void {
  const gone = state.decoys.filter((d) => state.units.some((u) => u.side !== d.side && u.pos !== null && steps(u.pos, d.pos) <= 1));
  for (const d of gone) emit(state, 'both', { type: 'decoyVanished', id: d.id, at: d.pos });
  state.decoys = state.decoys.filter((d) => !gone.includes(d));
}

// ---------------------------------------------------------------- movement

/** Whether an own unit may leap from high ground now: it starts (or has not yet moved in) its activation there. */
export function canLeap(state: MatchState, u: Unit): boolean {
  const t = state.turn;
  if (state.result || u.side !== t.side || !u.pos || tileAt(state.board, u.pos) !== 'high') return false;
  if (t.active === u.id) return t.spent === 0 && !t.acted;
  if (t.activated.includes(u.id)) return false;
  return !(state.first === t.side && state.turnNumber[t.side] === 1 && t.activated.length >= RULES.firstTurnUnits);
}

function leap(state: MatchState, side: Side, unitId: string, to: Pos): void {
  const u = ownUnit(state, side, unitId);
  const from = onBoard(u);
  if (!canLeap(state, u)) fail('cannot_leap');
  if (!passable(state, to) || tileAt(state.board, to) === 'high') fail('blocked');
  const d = steps(from, to);
  if (d < 1 || d > RULES.leapRange) fail('out_of_range');
  if (unitAt(state, to) || state.decoys.some((x) => same(x.pos, to))) fail('occupied');
  activate(state, u);
  u.pos = to;
  state.turn.spent = moveBudget(state, u);
  state.turn.leapt.push(u.id);
  emit(state, side, { type: 'moved', unit: u.id, path: [to] });
  if (seenTiles(state, other(side)).has(key(to)) && u.silentUntil === null) emit(state, other(side), { type: 'moved', unit: u.id, path: [to] });
  touch(state, u);
  vanishDecoysNear(state);
  const trap = state.result ? undefined : mineAt(state, other(side), to);
  if (trap) springMine(state, u, trap);
}

function move(state: MatchState, side: Side, unitId: string, to: Pos): void {
  const u = ownUnit(state, side, unitId);
  const from = onBoard(u);
  activate(state, u);
  if (state.turn.acted) fail('already_acted');
  if (!passable(state, to)) fail('blocked');
  if (same(from, to)) fail('no_move');
  const seen = seenTiles(state, side);
  const visible = new Set(visibleEnemies(state, side, seen).map((e) => key(e.pos as Pos)));
  const occupant = unitAt(state, to);
  if (occupant && (occupant.side === side || visible.has(key(to)))) fail('occupied');
  const remaining = moveBudget(state, u) - state.turn.spent;
  const slips = u.cls === 'runner' && !u.carrying;
  const slipCost = (p: Pos): number => (slips && visible.has(key(p)) ? RULES.slipCost : 0);
  const tree = searchPaths(state.board, from, remaining, (p) => isBarricade(state, p) || (!slips && visible.has(key(p))), slipCost);
  const path = pathTo(tree, to) ?? fail('out_of_range');
  const walked: Pos[] = [];
  let trap: Mine | undefined;
  for (const [i, p] of path.entries()) {
    const there = unitAt(state, p);
    // A Runner slips past enemies; it only stops if one stands where it wanted to end.
    if (there && there.side !== side && (!slips || i === path.length - 1)) {
      emit(state, 'both', { type: 'bumped', unit: u.id, into: there.id, at: p });
      // Step back off any ally the unit was passing through.
      while (walked.length && state.units.some((a) => a !== u && a.pos !== null && same(a.pos, u.pos as Pos))) {
        walked.pop();
        u.pos = walked.at(-1) ?? from;
      }
      break;
    }
    u.pos = p;
    walked.push(p);
    touch(state, u);
    vanishDecoysNear(state);
    if (state.result) break;
    trap = mineAt(state, other(side), p);
    if (trap) break;
  }
  state.turn.spent += walked.reduce((c, p) => c + stepCost(state, p) + slipCost(p), 0);
  if (walked.length) {
    emit(state, side, { type: 'moved', unit: u.id, path: walked });
    const enemySeen = seenTiles(state, other(side));
    const shown = walked.filter((p) => enemySeen.has(key(p)));
    if (shown.length && u.silentUntil === null) emit(state, other(side), { type: 'moved', unit: u.id, path: shown });
  }
  if (trap) springMine(state, u, trap);
}

/** An enemy mine on `p`, owned by `owner`. */
function mineAt(state: MatchState, owner: Side, p: Pos): Mine | undefined {
  return state.mines.find((m) => m.side === owner && same(m.pos, p));
}

/** The unit stepped on a mine: it stops for this turn and takes damage; both sides see it. */
function springMine(state: MatchState, u: Unit, m: Mine): void {
  state.mines = state.mines.filter((x) => x !== m);
  state.turn.spent = moveBudget(state, u);
  let damage: number = RULES.mineDamage;
  if (u.shieldUntil !== null) {
    u.shieldUntil = null;
    damage = 0;
  }
  u.hp -= damage;
  emit(state, 'both', { type: 'mineTriggered', unit: u.id, at: m.pos, damage });
  if (u.hp <= 0) down(state, u);
}

// ---------------------------------------------------------------- actions

function attack(state: MatchState, side: Side, unitId: string, targetId: string): void {
  const u = ownUnit(state, side, unitId);
  const at = onBoard(u);
  activate(state, u);
  if (state.turn.attacksLeft <= 0) fail('already_acted');
  const seen = seenTiles(state, side);
  const decoy = visibleDecoys(state, side, seen).find((d) => d.id === targetId && steps(d.pos, at) === 1);
  const target = visibleEnemies(state, side, seen).find((e) => e.id === targetId && steps(e.pos as Pos, at) === 1);
  if (!decoy && !target) fail('invalid_target');
  state.turn.acted = true;
  state.turn.attacksLeft--;
  // Night: the muzzle flash shows the attacker to the enemy through the enemy's next turn.
  if (state.modifier === 'night') u.exposedUntil = state.turnNumber[side] + 1;
  const surprise = !state.turn.seenAtStart.includes(u.id) || state.turn.leapt.includes(u.id) || state.turn.marked.includes(targetId);
  let damage = CLASSES[u.cls].damage + (surprise ? RULES.surpriseBonus : 0);
  if (state.turn.aim.includes(u.id)) {
    damage += RULES.aimBonus;
    state.turn.aim = state.turn.aim.filter((x) => x !== u.id);
  }
  if (decoy) {
    emit(state, 'both', { type: 'attacked', unit: u.id, target: decoy.id, damage, surprise });
    emit(state, 'both', { type: 'decoyVanished', id: decoy.id, at: decoy.pos });
    state.decoys = state.decoys.filter((d) => d !== decoy);
    return;
  }
  const t = target as Unit;
  if (t.shieldUntil !== null) {
    t.shieldUntil = null;
    damage = 0;
  }
  t.hp -= damage;
  emit(state, 'both', { type: 'attacked', unit: u.id, target: t.id, damage, surprise });
  if (t.hp <= 0) down(state, t);
}

/** Guardian: pushes an adjacent enemy one tile straight away. A pushed carrier drops the core where it stood. */
function shove(state: MatchState, side: Side, unitId: string, targetId: string): void {
  const u = ownUnit(state, side, unitId);
  const at = onBoard(u);
  if (u.cls !== 'guard') fail('wrong_class');
  activate(state, u);
  if (state.turn.acted || state.turn.attacksLeft <= 0) fail('already_acted');
  const t = visibleEnemies(state, side).find((e) => e.id === targetId && steps(e.pos as Pos, at) === 1) ?? fail('invalid_target');
  const from = t.pos as Pos;
  const to = { x: 2 * from.x - at.x, y: 2 * from.y - at.y };
  if (!passable(state, to) || tileAt(state.board, to) === 'high') fail('blocked');
  if (unitAt(state, to) || state.decoys.some((d) => same(d.pos, to))) fail('occupied');
  state.turn.acted = true;
  state.turn.attacksLeft = 0;
  if (t.carrying) {
    t.carrying = false;
    const owner = other(t.side);
    state.cores[owner] = { at: 'ground', pos: from };
    emit(state, 'both', { type: 'coreDropped', owner, at: from });
  }
  t.pos = to;
  emit(state, 'both', { type: 'shoved', unit: u.id, target: t.id, to });
  touch(state, t);
}

/** Scout: marks an enemy it sees; the side's attacks on it this turn are surprise attacks. */
function mark(state: MatchState, side: Side, unitId: string, targetId: string): void {
  const u = ownUnit(state, side, unitId);
  onBoard(u);
  if (u.cls !== 'scout') fail('wrong_class');
  activate(state, u);
  if (state.turn.markers.includes(u.id)) fail('already_marked');
  const seen = new Set(tilesSeenBy(state, u).map(key));
  const t = visibleEnemies(state, side).find((e) => e.id === targetId && seen.has(key(e.pos as Pos))) ?? fail('invalid_target');
  state.turn.markers.push(u.id);
  state.turn.marked.push(t.id);
  emit(state, 'both', { type: 'marked', unit: u.id, target: t.id });
}

function passCore(state: MatchState, side: Side, unitId: string, toId: string): void {
  const u = ownUnit(state, side, unitId);
  const at = onBoard(u);
  activate(state, u);
  if (state.turn.acted) fail('already_acted');
  if (!u.carrying) fail('not_carrying');
  const ally = ownUnit(state, side, toId);
  if (!ally.pos || steps(ally.pos, at) !== 1) fail('invalid_target');
  handOver(state, u, ally);
  state.turn.acted = true;
  state.turn.attacksLeft = 0;
}

function handOver(state: MatchState, from: Unit, to: Unit): void {
  from.carrying = false;
  to.carrying = true;
  const owner = other(from.side);
  state.cores[owner] = { at: 'unit', unit: to.id };
  emit(state, from.side, { type: 'corePassed', owner, from: from.id, to: to.id });
  touch(state, to);
}

// ---------------------------------------------------------------- cards

function nearOwnUnit(state: MatchState, side: Side, p: Pos, range: number): boolean {
  return state.units.some((u) => u.side === side && u.pos !== null && steps(u.pos, p) <= range);
}

function area(state: MatchState, centre: Pos, radius: number): Pos[] {
  const out: Pos[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const p = { x: centre.x + dx, y: centre.y + dy };
      if (inside(state.board, p)) out.push(p);
    }
  }
  return out;
}

function isCoreTile(state: MatchState, p: Pos): boolean {
  return [0, 1].some((s) => {
    const c = state.cores[s as Side];
    return same(state.board.pedestals[s as Side], p) || (c.at === 'ground' && same(c.pos, p));
  });
}

function playCard(state: MatchState, side: Side, play: CardPlay): void {
  const t = state.turn;
  if (t.cardPlayed) fail('card_already_played');
  const idx = state.hands[side].indexOf(play.card);
  if (idx < 0) fail('card_not_in_hand');
  const n = state.turnNumber[side];
  const seen = seenTiles(state, side);
  let shownTarget: Pos | undefined;
  let fizzledAt: Pos | undefined;
  let hidden = false;
  switch (play.card) {
    case 'sprint':
    case 'silence':
    case 'aim':
    case 'assault':
    case 'shield':
    case 'medkit': {
      const u = ownUnit(state, side, play.unit);
      shownTarget = onBoard(u);
      if (play.card === 'sprint') t.sprint.push(u.id);
      if (play.card === 'aim') t.aim.push(u.id);
      if (play.card === 'assault') {
        t.assault.push(u.id);
        if (t.active === u.id) t.attacksLeft++;
      }
      if (play.card === 'shield') u.shieldUntil = n + 1;
      if (play.card === 'silence') u.silentUntil = n + 1;
      if (play.card === 'medkit') u.hp = Math.min(CLASSES[u.cls].hp, u.hp + RULES.medkitHeal);
      break;
    }
    case 'quickReturn': {
      const u = ownUnit(state, side, play.unit);
      if (u.pos !== null || u.returnsAt === -1) fail('invalid_target');
      if (!returnUnit(state, u)) fail('no_free_base');
      shownTarget = u.pos ?? undefined;
      break;
    }
    case 'throw': {
      const u = ownUnit(state, side, play.unit);
      const from = onBoard(u);
      if (!u.carrying) fail('not_carrying');
      const ally = ownUnit(state, side, play.to);
      const to = onBoard(ally);
      const d = steps(from, to);
      if ((from.x !== to.x && from.y !== to.y) || d < 1 || d > RULES.throwRange) fail('invalid_target');
      const visible = new Set(visibleEnemies(state, side, seen).map((e) => key(e.pos as Pos)));
      for (let i = 1; i < d; i++) {
        const p = { x: from.x + Math.sign(to.x - from.x) * i, y: from.y + Math.sign(to.y - from.y) * i };
        const there = unitAt(state, p);
        if (!passable(state, p) || (there && (there.side === side || visible.has(key(p))))) fail('blocked');
      }
      handOver(state, u, ally);
      shownTarget = to;
      break;
    }
    case 'scan': {
      if (!inside(state.board, play.at)) fail('invalid_target');
      t.scan.push(...area(state, play.at, RULES.scanRadius));
      break;
    }
    case 'smoke': {
      if (!inside(state.board, play.at) || !nearOwnUnit(state, side, play.at, RULES.smokeRange)) fail('invalid_target');
      state.smoke.push({ side, tiles: area(state, play.at, 1), until: n + 1 });
      shownTarget = play.at;
      break;
    }
    case 'mine': {
      const p = play.at;
      if (!passable(state, p) || !nearOwnUnit(state, side, p, RULES.mineRange) || isCoreTile(state, p)) fail('invalid_target');
      if (state.board.bases.some((b) => b.some((x) => same(x, p)))) fail('invalid_target');
      if (state.mines.some((m) => same(m.pos, p)) || state.decoys.some((d) => same(d.pos, p))) fail('occupied');
      const there = unitAt(state, p);
      if (there && (there.side === side || seesUnit(state, side, there, seen))) fail('occupied');
      if (there) {
        fizzledAt = p;
        break;
      }
      state.mines.push({ id: newId(state.rng), side, pos: p, until: n + RULES.mineTurns });
      // The enemy learns a mine was laid, never where.
      hidden = true;
      shownTarget = p;
      break;
    }
    case 'hook': {
      const u = ownUnit(state, side, play.unit);
      const at = onBoard(u);
      const t = visibleEnemies(state, side, seen).find((e) => e.id === play.target) ?? fail('invalid_target');
      const from = t.pos as Pos;
      const d = steps(at, from);
      if ((at.x !== from.x && at.y !== from.y) || d < 2 || d > RULES.hookRange) fail('invalid_target');
      const dir = { x: Math.sign(from.x - at.x), y: Math.sign(from.y - at.y) };
      const to = { x: at.x + dir.x, y: at.y + dir.y };
      for (let i = 1; i < d; i++) {
        const p = { x: at.x + dir.x * i, y: at.y + dir.y * i };
        if (!passable(state, p) || unitAt(state, p) || state.decoys.some((x) => same(x.pos, p))) fail('blocked');
      }
      if (tileAt(state.board, to) === 'high' && tileAt(state.board, from) !== 'high') fail('blocked');
      if (t.carrying) {
        t.carrying = false;
        const owner = other(t.side);
        state.cores[owner] = { at: 'ground', pos: from };
        emit(state, 'both', { type: 'coreDropped', owner, at: from });
      }
      t.pos = to;
      emit(state, 'both', { type: 'hooked', unit: u.id, target: t.id, to });
      touch(state, t);
      vanishDecoysNear(state);
      shownTarget = to;
      break;
    }
    case 'swap': {
      const a = ownUnit(state, side, play.unit);
      const b = ownUnit(state, side, play.with);
      const pa = onBoard(a);
      const pb = onBoard(b);
      if (a === b || steps(pa, pb) > RULES.swapRange) fail('invalid_target');
      // The core travels with its carrier, but never straight onto a base tile.
      const onBase = (p: Pos): boolean => state.board.bases.some((x) => x.some((q) => same(q, p)));
      if ((a.carrying && onBase(pb)) || (b.carrying && onBase(pa))) fail('invalid_target');
      a.pos = pb;
      b.pos = pa;
      emit(state, side, { type: 'swapped', unit: a.id, with: b.id });
      const enemySeen = seenTiles(state, other(side));
      for (const [x, p] of [[a, pb], [b, pa]] as const) {
        if (enemySeen.has(key(p)) && x.silentUntil === null) emit(state, other(side), { type: 'moved', unit: x.id, path: [p] });
      }
      touch(state, a);
      touch(state, b);
      vanishDecoysNear(state);
      shownTarget = pb;
      break;
    }
    case 'barricade':
    case 'decoy': {
      const p = play.at;
      const range = play.card === 'barricade' ? 1 : RULES.decoyRange;
      if (!passable(state, p) || !nearOwnUnit(state, side, p, range) || isCoreTile(state, p)) fail('invalid_target');
      if (play.card === 'barricade' && state.board.bases.some((b) => b.some((x) => same(x, p)))) fail('invalid_target');
      if (state.decoys.some((d) => same(d.pos, p))) fail('occupied');
      const there = unitAt(state, p);
      if (there && (there.side === side || (seen.has(key(p)) && seesUnit(state, side, there, seen)))) fail('occupied');
      if (there) {
        fizzledAt = p;
        break;
      }
      if (play.card === 'decoy') {
        if (!(CLASS_IDS as readonly string[]).includes(play.looksLike)) fail('invalid_target');
        // Next to an enemy it would vanish at once: refused, but only for enemies the side sees, so a
        // refusal never reveals a hidden one. A hidden neighbour makes it vanish when that enemy moves.
        if (visibleEnemies(state, side, seen).some((e) => steps(e.pos as Pos, p) <= 1)) fail('enemy_adjacent');
        state.decoys.push({ id: newId(state.rng), side, cls: play.looksLike, pos: p, until: n + RULES.decoyTurns });
      } else state.barricades.push({ side, tiles: [p], until: n + 1 });
      shownTarget = p;
      break;
    }
  }
  state.hands[side].splice(idx, 1);
  t.cardPlayed = true;
  if (fizzledAt) {
    emit(state, side, { type: 'cardFizzled', side, card: play.card, at: fizzledAt });
    emit(state, other(side), { type: 'cardPlayed', side, card: play.card });
    return;
  }
  const own: GameEvent = { type: 'cardPlayed', side, card: play.card };
  if (shownTarget) own.target = shownTarget;
  if ('unit' in play) own.unit = play.unit;
  emit(state, side, own);
  // The opponent learns the card, and the target only where it sees it.
  const enemySeen = seenTiles(state, other(side));
  const theirs: GameEvent = { type: 'cardPlayed', side, card: play.card };
  const hiddenDecoy = play.card === 'decoy' || play.card === 'silence';
  if (shownTarget && enemySeen.has(key(shownTarget)) && !hiddenDecoy && !hidden) theirs.target = shownTarget;
  emit(state, other(side), theirs);
}

// ---------------------------------------------------------------- knowledge

function updateLastKnown(state: MatchState): void {
  for (const side of [0, 1] as const) {
    const seen = seenTiles(state, side);
    const lk: Record<string, Pos> = { ...state.lastKnown[side] };
    const visible = [
      ...visibleEnemies(state, side, seen).map((u) => ({ id: u.id, pos: u.pos as Pos })),
      ...visibleDecoys(state, side, seen).map((d) => ({ id: d.id, pos: d.pos })),
    ];
    for (const v of visible) lk[v.id] = v.pos;
    const visibleIds = new Set(visible.map((v) => v.id));
    state.lastKnown[side] = Object.fromEntries(
      Object.entries(lk).filter(([eid, p]) => {
        const gone = !state.units.some((u) => u.id === eid && u.pos !== null) && !state.decoys.some((d) => d.id === eid);
        return !gone && (visibleIds.has(eid) || !seen.has(key(p)));
      }),
    );
  }
}

// ---------------------------------------------------------------- apply

export function apply(state: MatchState, side: Side, intent: Intent): ApplyResult {
  if (state.result) return { ok: false, error: 'match_over' };
  if (intent.type === 'concede') {
    const s = clone(state);
    const start = s.events.length;
    finish(s, other(side), 'forfeit');
    return { ok: true, state: s, events: s.events.slice(start) as AddressedEvent[] };
  }
  if (side !== state.turn.side) return { ok: false, error: 'not_your_turn' };
  if (state.turn.mustDiscard > 0 && intent.type !== 'discard') return { ok: false, error: 'must_discard' };
  const s = clone(state);
  const start = s.events.length;
  try {
    switch (intent.type) {
      case 'move':
        move(s, side, intent.unit, intent.to);
        break;
      case 'attack':
        attack(s, side, intent.unit, intent.target);
        break;
      case 'leap':
        leap(s, side, intent.unit, intent.to);
        break;
      case 'shove':
        shove(s, side, intent.unit, intent.target);
        break;
      case 'mark':
        mark(s, side, intent.unit, intent.target);
        break;
      case 'passCore':
        passCore(s, side, intent.unit, intent.to);
        break;
      case 'playCard': {
        const { type: _type, ...play } = intent;
        playCard(s, side, play as CardPlay);
        break;
      }
      case 'discard': {
        if (s.turn.mustDiscard <= 0) fail('nothing_to_discard');
        const i = s.hands[side].indexOf(intent.card);
        if (i < 0) fail('card_not_in_hand');
        s.hands[side].splice(i, 1);
        s.turn.mustDiscard--;
        emit(s, 'both', { type: 'discarded', side, card: intent.card });
        break;
      }
      case 'endTurn':
        endTurn(s);
        break;
      default:
        fail('unknown_intent');
    }
  } catch (e) {
    if (e instanceof RulesError) return { ok: false, error: e.code };
    throw e;
  }
  updateLastKnown(s);
  return { ok: true, state: s, events: s.events.slice(start) as AddressedEvent[] };
}
