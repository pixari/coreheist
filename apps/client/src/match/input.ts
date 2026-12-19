import { CLASSES, leapOptions, moveOptions, RULES, same, steps, tileAt } from '@coreheist/rules';
import type { CardId, ClassId, EnemyView, Intent, MatchView, MoveOption, OwnUnitView, Pos } from '@coreheist/rules';

/** What the person has picked so far. Never holds anything the view does not. */
export interface InputState {
  readonly selected: string | null;
  /** A card waiting for its target. */
  readonly card: CardId | null;
  /** The selected carrier is about to pass the core: the next ally clicked receives it. */
  readonly passing: boolean;
  /** What a Decoy will look like. */
  readonly decoyLook: ClassId;
  /** A class move waiting for its enemy: the next enemy clicked is shoved or marked. */
  readonly special?: 'shove' | 'mark' | null;
}

export const IDLE: InputState = { selected: null, card: null, passing: false, decoyLook: 'runner' };

export interface Outcome {
  readonly state: InputState;
  readonly intent?: Intent;
  /** Sent after `intent`, if `intent` was accepted (move then attack). */
  readonly then?: Intent;
  /** A hint for the person, when nothing was sent. */
  readonly hint?: string;
}

const AIM_WASTED = 'Aim adds +1 to the next attack this turn, and this unit cannot attack again this turn. Play it before attacking.';

/** Cards played on one of the side's units on the board. */
const UNIT_CARDS: readonly CardId[] = ['sprint', 'silence', 'aim', 'assault', 'shield', 'medkit'];

export function ownAt(v: MatchView, p: Pos): OwnUnitView | undefined {
  return v.units.find((u) => u.pos !== null && same(u.pos, p));
}

export function enemyAt(v: MatchView, p: Pos): EnemyView | undefined {
  return v.enemies.find((e) => same(e.pos, p));
}

function selectedUnit(v: MatchView, s: InputState): OwnUnitView | undefined {
  return s.selected ? v.units.find((u) => u.id === s.selected) : undefined;
}

/** Whether an own unit can still do something this turn. */
export function canAct(v: MatchView, u: OwnUnitView): boolean {
  const own = v.turn.own;
  if (!own || !u.pos) return false;
  if (own.active === u.id) {
    if (u.moveLeft > 0) return true;
    if (own.attacksLeft <= 0) return false;
    // Out of moves: it can still act only on what stands right next to it.
    const pos = u.pos;
    const next = (p: Pos): boolean => steps(p, pos) === 1;
    return v.enemies.some((e) => next(e.pos)) || (u.carrying && v.units.some((a) => a.id !== u.id && a.pos !== null && next(a.pos)));
  }
  if (own.activated.includes(u.id)) return false;
  const firstTurn = v.first === v.side && v.turn.number[v.side] === 1;
  return !(firstTurn && own.activated.length >= RULES.firstTurnUnits);
}

export interface Highlights {
  readonly moves: readonly MoveOption[];
  readonly attacks: readonly Pos[];
  /** Enemies the selected unit can attack after a move: clicking one moves next to it and attacks. */
  readonly reach: readonly Pos[];
  /** Where the selected unit can leap down from high ground. */
  readonly leaps: readonly Pos[];
  readonly passes: readonly Pos[];
  /** Tiles a pending card may target. */
  readonly targets: readonly Pos[];
}

const NONE: Highlights = { moves: [], attacks: [], reach: [], leaps: [], passes: [], targets: [] };

function attacksLeftFor(v: MatchView, u: OwnUnitView): number {
  const own = v.turn.own;
  if (!own) return 0;
  if (own.active === u.id) return own.attacksLeft;
  return canAct(v, u) ? 1 : 0;
}

function inside(v: MatchView, p: Pos): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < v.board.width && p.y < v.board.height;
}

function allTiles(v: MatchView): Pos[] {
  const out: Pos[] = [];
  for (let y = 0; y < v.board.height; y++) for (let x = 0; x < v.board.width; x++) out.push({ x, y });
  return out;
}

function nearOwn(v: MatchView, p: Pos, range: number): boolean {
  return v.units.some((u) => u.pos && steps(u.pos, p) <= range);
}

function knownFree(v: MatchView, p: Pos): boolean {
  if (tileAt(v.board, p) === 'wall') return false;
  if (v.units.some((u) => u.pos && same(u.pos, p))) return false;
  if (v.enemies.some((e) => same(e.pos, p))) return false;
  if (v.barricades.some((b) => same(b, p)) || v.decoys.some((d) => same(d.pos, p))) return false;
  if (v.board.pedestals.some((q) => same(q, p))) return false;
  return !v.cores.some((c) => c.at === 'ground' && same(c.pos, p));
}

/** Tiles where a card could go, as far as the side knows. The engine has the last word. */
export function cardTargets(v: MatchView, card: CardId, selected?: string | null): Pos[] {
  const onBoard = v.units.flatMap((u) => (u.pos ? [u.pos] : []));
  switch (card) {
    case 'sprint':
    case 'silence':
    case 'aim':
    case 'assault':
    case 'shield':
    case 'medkit':
      return onBoard;
    case 'quickReturn':
      return [];
    case 'throw': {
      const carrier = v.units.find((u) => u.carrying && u.pos);
      if (!carrier?.pos) return [];
      const from = carrier.pos;
      return v.units.flatMap((a) => {
        if (!a.pos || a.id === carrier.id) return [];
        const d = steps(a.pos, from);
        return (a.pos.x === from.x || a.pos.y === from.y) && d >= 1 && d <= RULES.throwRange ? [a.pos] : [];
      });
    }
    case 'scan':
      return allTiles(v);
    case 'smoke':
      return allTiles(v).filter((p) => nearOwn(v, p, RULES.smokeRange));
    case 'barricade':
      return allTiles(v).filter(
        (p) => nearOwn(v, p, 1) && knownFree(v, p) && !v.board.bases.some((b) => b.some((q) => same(q, p))),
      );
    case 'decoy':
      // Never next to an enemy you see: the decoy would vanish at once, so the rules refuse it.
      return allTiles(v).filter((p) => nearOwn(v, p, RULES.decoyRange) && knownFree(v, p) && !v.enemies.some((e) => steps(e.pos, p) <= 1));
    case 'mine':
      return allTiles(v).filter(
        (p) => nearOwn(v, p, RULES.mineRange) && knownFree(v, p) && !v.mines.some((m) => same(m, p)) && !v.board.bases.some((b) => b.some((q) => same(q, p))),
      );
    case 'hook': {
      const from = v.units.find((u) => u.id === selected)?.pos;
      if (!from) return [];
      return v.enemies.filter((e) => {
        const d = steps(e.pos, from);
        if ((e.pos.x !== from.x && e.pos.y !== from.y) || d < 2 || d > RULES.hookRange) return false;
        const dir = { x: Math.sign(e.pos.x - from.x), y: Math.sign(e.pos.y - from.y) };
        for (let i = 1; i < d; i++) if (!knownFree(v, { x: from.x + dir.x * i, y: from.y + dir.y * i })) return false;
        return true;
      }).map((e) => e.pos);
    }
    case 'swap': {
      const a = v.units.find((u) => u.id === selected);
      if (!a?.pos) return [];
      const from = a.pos;
      const onBase = (p: Pos): boolean => v.board.bases.some((x) => x.some((q) => same(q, p)));
      return v.units.flatMap((b) => {
        if (!b.pos || b.id === a.id || steps(b.pos, from) > RULES.swapRange) return [];
        // The core travels with its carrier, but never straight onto a base tile.
        if ((a.carrying && onBase(b.pos)) || (b.carrying && onBase(from))) return [];
        return [b.pos];
      });
    }
  }
}

/**
 * Enemies a class move could hit now, as far as the side knows: for a shove, adjacent enemies with a
 * free tile behind them; for a mark, enemies within the Scout's sight. The engine has the last word.
 */
export function specialTargets(v: MatchView, u: OwnUnitView, move: 'shove' | 'mark'): Pos[] {
  const pos = u.pos;
  if (!pos || !v.turn.own) return [];
  if (move === 'shove') {
    if (u.cls !== 'guard' || attacksLeftFor(v, u) <= 0) return [];
    return v.enemies.filter((e) => {
      if (steps(e.pos, pos) !== 1) return false;
      const to = { x: 2 * e.pos.x - pos.x, y: 2 * e.pos.y - pos.y };
      return inside(v, to) && tileAt(v.board, to) !== 'wall' && tileAt(v.board, to) !== 'high' && knownFree(v, to) && !ownAt(v, to) && !enemyAt(v, to);
    }).map((e) => e.pos);
  }
  if (u.cls !== 'scout') return [];
  const sight = CLASSES.scout.sight + (tileAt(v.board, pos) === 'high' ? RULES.highSightBonus : 0);
  return v.enemies.filter((e) => steps(e.pos, pos) <= sight).map((e) => e.pos);
}

export function highlights(v: MatchView, s: InputState): Highlights {
  if (!v.turn.own || v.result) return NONE;
  if (s.card) return { ...NONE, targets: cardTargets(v, s.card, s.selected) };
  const sel = selectedUnit(v, s);
  if (s.special && sel) return { ...NONE, targets: specialTargets(v, sel, s.special) };
  const u = sel;
  if (!u?.pos || !canAct(v, u)) return NONE;
  const pos = u.pos;
  const adjacent = (p: Pos): boolean => steps(p, pos) === 1;
  if (s.passing) return { ...NONE, passes: v.units.flatMap((a) => (a.pos && adjacent(a.pos) ? [a.pos] : [])) };
  const moves = moveOptions(v, u.id);
  const leaps = leapOptions(v, u.id);
  const canAttack = attacksLeftFor(v, u) > 0;
  const byLeap = (e: Pos): boolean => leaps.some((l) => steps(l, e) === 1);
  return {
    moves,
    leaps,
    attacks: canAttack ? v.enemies.filter((e) => adjacent(e.pos)).map((e) => e.pos) : [],
    reach: canAttack ? v.enemies.filter((e) => !adjacent(e.pos) && (attackSpot(moves, e.pos) || byLeap(e.pos))).map((e) => e.pos) : [],
    passes: [],
    targets: [],
  };
}

/** The cheapest reachable tile orthogonally next to `target`: attacks are never diagonal. */
export function attackSpot(moves: readonly MoveOption[], target: Pos): MoveOption | undefined {
  return [...moves].filter((m) => steps(m.to, target) === 1).sort((a, b) => a.cost - b.cost)[0];
}

/** The person clicked a tile of the board. */
export function clickTile(v: MatchView, s: InputState, p: Pos): Outcome {
  if (!inside(v, p)) return { state: s };
  if (!v.turn.own) return { state: s, hint: 'Wait for your turn.' };
  if (v.turn.own.mustDiscard > 0) return { state: s, hint: 'Discard a card first.' };
  if (s.card) return targetCard(v, s, p);
  const mine = ownAt(v, p);
  const u = selectedUnit(v, s);
  if (s.special && u) {
    const done = { ...s, special: null };
    const enemy = enemyAt(v, p);
    if (enemy && specialTargets(v, u, s.special).some((t) => same(t, p))) {
      return { state: done, intent: { type: s.special, unit: u.id, target: enemy.id } };
    }
    return { state: done, hint: s.special === 'shove' ? 'Shove cancelled.' : 'Mark cancelled.' };
  }
  if (s.passing && u) {
    if (mine && mine.id !== u.id && u.pos && mine.pos && steps(mine.pos, u.pos) === 1) {
      return { state: { ...s, passing: false }, intent: { type: 'passCore', unit: u.id, to: mine.id } };
    }
    return { state: { ...s, passing: false }, hint: 'Pass cancelled.' };
  }
  if (mine) return { state: { ...s, selected: mine.id, passing: false } };
  if (!u) return { state: s };
  const h = highlights(v, s);
  const enemy = enemyAt(v, p);
  if (enemy && h.attacks.some((a) => same(a, p))) return { state: s, intent: { type: 'attack', unit: u.id, target: enemy.id } };
  if (enemy && h.reach.some((a) => same(a, p))) {
    // From high ground a leap lands the blow with surprise: prefer it to walking.
    const landing = h.leaps.find((l) => steps(l, p) === 1);
    if (landing) return { state: s, intent: { type: 'leap', unit: u.id, to: landing }, then: { type: 'attack', unit: u.id, target: enemy.id } };
    const spot = attackSpot(h.moves, p) as MoveOption;
    return { state: s, intent: { type: 'move', unit: u.id, to: spot.to }, then: { type: 'attack', unit: u.id, target: enemy.id } };
  }
  if (enemy && attacksLeftFor(v, u) <= 0) return { state: s, hint: 'This unit has already attacked this turn.' };
  if (enemy) return { state: s, hint: 'Out of reach: attacks hit only an enemy right next to the unit, not diagonally.' };
  if (h.moves.some((m) => same(m.to, p))) return { state: s, intent: { type: 'move', unit: u.id, to: p } };
  if (h.leaps.some((l) => same(l, p))) return { state: s, intent: { type: 'leap', unit: u.id, to: p } };
  return { state: { ...s, selected: null } };
}

function targetCard(v: MatchView, s: InputState, p: Pos): Outcome {
  const card = s.card as CardId;
  const done = { ...s, card: null };
  if (!cardTargets(v, card, s.selected).some((t) => same(t, p))) return { state: done, hint: 'Card cancelled.' };
  if (UNIT_CARDS.includes(card)) {
    const u = ownAt(v, p);
    if (u && card === 'aim' && attacksLeftFor(v, u) <= 0) return { state: done, hint: AIM_WASTED };
    return u ? { state: done, intent: { type: 'playCard', card, unit: u.id } as Intent } : { state: done };
  }
  if (card === 'throw') {
    const carrier = v.units.find((u) => u.carrying);
    const to = ownAt(v, p);
    return carrier && to ? { state: done, intent: { type: 'playCard', card: 'throw', unit: carrier.id, to: to.id } } : { state: done };
  }
  if (card === 'decoy') return { state: done, intent: { type: 'playCard', card: 'decoy', at: p, looksLike: s.decoyLook } };
  if (card === 'scan' || card === 'smoke' || card === 'barricade' || card === 'mine') return { state: done, intent: { type: 'playCard', card, at: p } };
  const sel = s.selected;
  const enemy = enemyAt(v, p);
  if (card === 'hook' && sel && enemy) return { state: done, intent: { type: 'playCard', card: 'hook', unit: sel, target: enemy.id } };
  const ally = ownAt(v, p);
  if (card === 'swap' && sel && ally) return { state: done, intent: { type: 'playCard', card: 'swap', unit: sel, with: ally.id } };
  return { state: done };
}

/** The person clicked a card in the hand. */
export function clickCard(v: MatchView, s: InputState, card: CardId): Outcome {
  if (!v.turn.own) return { state: s, hint: 'Wait for your turn.' };
  if (v.turn.own.mustDiscard > 0) return { state: s, intent: { type: 'discard', card } };
  if (s.card === card) return { state: { ...s, card: null } };
  if (v.turn.own.cardPlayed) return { state: s, hint: 'One card per turn.' };
  if (card === 'quickReturn') {
    const down = v.units.filter((u) => !u.pos && u.returnsAt !== -1);
    if (down.length === 1) return { state: s, intent: { type: 'playCard', card, unit: (down[0] as OwnUnitView).id } };
    if (!down.length) return { state: s, hint: 'No unit can come back.' };
    return { state: { ...s, card }, hint: 'Pick the unit to bring back in the squad panel.' };
  }
  const sel = v.units.find((u) => u.id === s.selected && u.pos);
  if (UNIT_CARDS.includes(card) && sel) {
    if (card === 'aim' && attacksLeftFor(v, sel) <= 0) return { state: s, hint: AIM_WASTED };
    return { state: s, intent: { type: 'playCard', card, unit: sel.id } as Intent };
  }
  if (card === 'throw' && !v.units.some((u) => u.carrying)) return { state: s, hint: 'Nobody carries the core.' };
  if ((card === 'hook' || card === 'swap') && !sel) return { state: s, hint: `Select the unit that ${card === 'hook' ? 'throws the hook' : 'swaps'} first, then play ${card === 'hook' ? 'Hook' : 'Swap'}.` };
  if (!cardTargets(v, card, s.selected).length && (card === 'hook' || card === 'swap')) return { state: s, hint: card === 'hook' ? 'No enemy in a straight line 2 or 3 tiles away, with nothing in between.' : 'No other unit of yours within 5 tiles.' };
  return { state: { ...s, card, passing: false } };
}

/** The person clicked a unit in the squad panel (also reaches downed units). */
export function clickSquad(v: MatchView, s: InputState, id: string): Outcome {
  const u = v.units.find((x) => x.id === id);
  if (!u) return { state: s };
  if (s.card === 'quickReturn') return { state: { ...s, card: null }, intent: { type: 'playCard', card: 'quickReturn', unit: id } };
  if (u.pos) return clickTile(v, s, u.pos);
  return { state: s };
}

/** Readable names for the engine's error codes. */
export const ERRORS: Readonly<Record<string, string>> = {
  not_your_turn: 'It is not your turn.',
  enemy_adjacent: 'A decoy cannot go next to an enemy you see: it would vanish at once.',
  must_discard: 'Discard down to five cards first.',
  already_activated: 'That unit has already acted this turn.',
  already_acted: 'That unit has already used its action.',
  cannot_leap: 'Only a unit that starts its activation on high ground, and has not moved, can leap.',
  first_turn_limit: `On the very first turn the starting side activates ${RULES.firstTurnUnits} units only.`,
  wrong_class: 'Only a Guardian shoves and only a Scout marks.',
  already_marked: 'This Scout has already marked an enemy this turn.',
  blocked: 'Something is in the way.',
  occupied: 'That tile is taken.',
  out_of_range: 'Too far for this move.',
  no_move: 'Already there.',
  invalid_target: 'Not a valid target.',
  card_already_played: 'One card per turn.',
  card_not_in_hand: 'That card is not in your hand.',
  not_carrying: 'That unit does not carry the core.',
  no_free_base: 'No free base tile to come back to.',
  unit_down: 'That unit is down.',
  match_over: 'The match is over.',
};

/** What happens to a unit downed now: it comes back, or it is out for the rest of the match. */
export function returnRule(v: MatchView): string {
  if (v.variant !== 'B') return `returns: a downed unit skips ${RULES.downTurns} turn, then comes back`;
  const n = v.turn.number[v.side];
  if (n >= RULES.alarmNoReturnTurn) return 'returns: none left, a downed unit is out for good';
  return `returns: unlimited until turn ${RULES.alarmNoReturnTurn}, then a downed unit is out for good`;
}

export const CLASS_NAMES: Readonly<Record<ClassId, string>> = { runner: 'Runner', scout: 'Scout', guard: 'Guardian' };

export function describeClass(c: ClassId): string {
  const k = CLASSES[c];
  return `${CLASS_NAMES[c]}: health ${k.hp}, move ${k.move}, sight ${k.sight}`;
}
