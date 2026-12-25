import type { CardId, ClassId, GameEvent, MatchView, Result, SignalId } from '@coreheist/rules';
import { CLASS_NAMES } from './input.ts';

export const CARD_NAMES: Readonly<Record<CardId, string>> = {
  sprint: 'Sprint', throw: 'Throw', quickReturn: 'Quick return', scan: 'Scan', decoy: 'Decoy', silence: 'Silence',
  smoke: 'Smoke', barricade: 'Barricade', aim: 'Aim', assault: 'Assault', shield: 'Shield', medkit: 'Medkit',
  mine: 'Mine', hook: 'Hook', swap: 'Swap',
};

export const CARD_TEXT: Readonly<Record<CardId, string>> = {
  sprint: 'One unit moves 2 more this turn.',
  throw: 'The carrier throws the core to an ally in a straight line, up to 3 tiles.',
  quickReturn: 'A downed unit comes back now, at your base.',
  scan: 'See the 5 × 5 area around any tile, this turn.',
  decoy: 'A fake unit within 3 of yours. Vanishes when an enemy is adjacent, or after two turns.',
  silence: 'One unit is invisible, except to adjacent enemies, until your next turn.',
  smoke: 'A 3 × 3 cloud within 4 of a unit blocks sight until your next turn.',
  barricade: 'A free tile next to a unit becomes a wall until your next turn.',
  aim: 'The next attack of one unit deals +1.',
  assault: 'One unit may attack twice this turn.',
  shield: 'One unit ignores the first damage it takes until your next turn.',
  medkit: 'One unit regains 2 health.',
  mine: 'A hidden mine within 2 of a unit. The first enemy to step on it stops there and takes 1 damage. Lasts 3 turns.',
  hook: 'The selected unit pulls an enemy it sees, 2 or 3 tiles away in a straight line, next to itself. A carrier drops the core.',
  swap: 'The selected unit and another of yours, within 5 tiles, trade places. A carrier takes the core along, but not onto a base tile.',
};

/** Remembers names of entities from the views it is shown, so the log can say "enemy Scout". */
export class Names {
  readonly #names = new Map<string, string>();

  learn(v: MatchView): void {
    for (const u of v.units) this.#names.set(u.id, `your ${CLASS_NAMES[u.cls]}`);
    for (const e of v.enemies) if (!this.#names.has(e.id)) this.#names.set(e.id, `enemy ${CLASS_NAMES[e.cls]}`);
    for (const d of v.decoys) this.#names.set(d.id, 'your decoy');
  }

  of(id: string): string {
    return this.#names.get(id) ?? 'an unseen enemy';
  }
}

/** Who the other side is: the bot, or a person online. */
/** The quick signals' words. */
export const SIGNAL_TEXT: Readonly<Record<SignalId, string>> = {
  hello: 'Hi!',
  luck: 'Good luck',
  nice: 'Nice move',
  oops: 'Oops',
  think: 'Thinking…',
  gg: 'Well played',
};

/** Who the person plays against, as the log and the result name them: the bot, or a call sign online. */
export const opponent = { name: 'The bot', possessive: "Bot's", inLine: 'the bot' };
export function setOpponent(online: boolean, callsign: string | null = null): void {
  if (online && callsign) {
    opponent.name = callsign;
    opponent.possessive = `${callsign}'s`;
    opponent.inLine = callsign;
    return;
  }
  opponent.name = online ? 'Your opponent' : 'The bot';
  opponent.possessive = online ? "Opponent's" : "Bot's";
  opponent.inLine = online ? 'your opponent' : 'the bot';
}

const sideName = (v: MatchView, s: number): string => (s === v.side ? 'You' : opponent.name);

/** One line of the log, or null for events not worth a line. */
export function describe(v: MatchView, e: GameEvent, names: Names): string | null {
  switch (e.type) {
    case 'turnStarted':
      return `— ${e.side === v.side ? 'Your' : opponent.possessive} turn ${e.turn} —`;
    case 'drew':
      return e.card ? `You drew ${CARD_NAMES[e.card]}.` : null;
    case 'discarded':
      return `${sideName(v, e.side)} discarded ${CARD_NAMES[e.card]}.`;
    case 'moved':
      return null;
    case 'bumped':
      return `${cap(names.of(e.unit))} bumped into ${names.of(e.into)} and stopped.`;
    case 'attacked':
      return `${cap(names.of(e.unit))} hit ${names.of(e.target)} for ${e.damage}${e.surprise ? ' (surprise)' : ''}.`;
    case 'shoved':
      return `${cap(names.of(e.unit))} shoved ${names.of(e.target)} back.`;
    case 'marked':
      return `${cap(names.of(e.unit))} marked ${names.of(e.target)}: attacks on it are surprise attacks this turn.`;
    case 'downed':
      return `${cap(names.of(e.unit))} is down.`;
    case 'returned':
      return `${cap(names.of(e.unit))} is back at base.`;
    case 'coreTaken':
      return e.owner === v.side ? 'Alarm: your core was taken!' : 'You took the enemy core!';
    case 'coreDropped':
      return `${e.owner === v.side ? 'Your' : 'The enemy'} core was dropped.`;
    case 'coreRecovered':
      return `${e.owner === v.side ? 'Your' : 'The enemy'} core is back on its pedestal.`;
    case 'corePassed':
      return `The core passed from ${names.of(e.from)} to ${names.of(e.to)}.`;
    case 'cardPlayed':
      return `${sideName(v, e.side)} played ${CARD_NAMES[e.card]}${e.unit && e.side === v.side ? ` on ${names.of(e.unit)}` : ''}.`;
    case 'cardFizzled':
      return `${CARD_NAMES[e.card]} fizzled: something hidden was there.`;
    case 'decoyVanished':
      return 'A decoy vanished.';
    case 'mineTriggered':
      return `${cap(names.of(e.unit))} stepped on a mine${e.damage ? ` and took ${e.damage}` : ''}.`;
    case 'mineExpired':
      return 'One of your mines ran out.';
    case 'hooked':
      return `${cap(names.of(e.unit))} hooked ${names.of(e.target)} in.`;
    case 'swapped':
      return `${cap(names.of(e.unit))} and ${names.of(e.with)} swapped places.`;
    case 'turnEnded':
      return null;
    case 'matchEnded':
      return resultText(v, e.result);
  }
}

export function resultText(v: MatchView, r: Result): string {
  if (r.winner === null) return 'Draw: the turns ran out.';
  const who = r.winner === v.side ? 'You win' : `${opponent.name} wins`;
  if (r.reason === 'forfeit') return r.winner === v.side ? `You win: ${opponent.inLine} gave up the match.` : 'You lose: you gave up the match.';
  const how = r.reason === 'capture' ? 'by capture' : r.reason === 'elimination' ? 'by elimination' : `(${r.reason})`;
  return `${who} ${how}.`;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const coreOf = (v: MatchView, owner: number): string => (owner === v.side ? 'your core' : 'the enemy core');

/**
 * The lines for a run of events, in order. A dropped core is told together with what made it fall
 * (a shove, a hook, a carrier going down), so the person reads who lost it and how, in one line.
 */
export function describeEvents(v: MatchView, events: readonly GameEvent[], names: Names): string[] {
  const out: string[] = [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i] as GameEvent;
    const next = events[i + 1];
    if (e.type === 'coreDropped' && next && (next.type === 'shoved' || next.type === 'hooked')) {
      const how = next.type === 'shoved' ? 'shoved' : 'hooked';
      const where = next.type === 'shoved' ? 'back' : 'in';
      out.push(`${cap(names.of(next.unit))} ${how} ${names.of(next.target)} ${where}: it dropped ${coreOf(v, e.owner)}.`);
      i++;
      continue;
    }
    if (e.type === 'downed' && next?.type === 'coreDropped' && next.at.x === e.at.x && next.at.y === e.at.y) {
      out.push(`${cap(names.of(e.unit))} is down and dropped ${coreOf(v, next.owner)}.`);
      i++;
      continue;
    }
    const line = describe(v, e, names);
    if (line) out.push(line);
  }
  return out;
}

/**
 * A few lines on the opponent's last finished turn, as the person's side saw it: what hit them, what
 * changed with the cores, which cards were played, how many enemies were seen moving. Null before
 * the opponent has played a turn, and after a turn in which the person saw nothing.
 */
export function summarizeOpponentTurn(v: MatchView, names: Names): { title: string; lines: string[] } | null {
  const events = v.events;
  let end = -1;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e && e.type === 'turnEnded' && e.side !== v.side) { end = i; break; }
  }
  if (end < 0) return null;
  let start = end;
  while (start > 0) {
    const e = events[start - 1];
    if (e && e.type === 'turnStarted' && e.side !== v.side) break;
    start--;
  }
  const head = events[start - 1];
  const title = head && head.type === 'turnStarted' ? `${opponent.possessive} turn ${head.turn}` : `${opponent.possessive} turn`;
  const movers = new Set<string>();
  const told: GameEvent[] = [];
  for (const e of events.slice(start, end + 1)) {
    if (e.type === 'moved') { movers.add(e.unit); continue; }
    if (e.type === 'drew' || e.type === 'turnStarted' || e.type === 'turnEnded') continue;
    told.push(e);
  }
  const lines = describeEvents(v, told, names);
  const seen = [...movers].filter((id) => !v.units.some((u) => u.id === id)).length;
  // A quiet turn gets no summary: when the box shows up, it means something happened.
  if (lines.length === 0 && seen === 0) return null;
  if (seen > 0) lines.unshift(seen === 1 ? 'You saw 1 enemy unit move.' : `You saw ${seen} enemy units move.`);
  const mine = v.cores[v.side];
  if (mine.at !== 'pedestal') lines.push(mine.at === 'ground' ? 'Your core is on the ground: step on it to bring it back.' : 'Your core is being carried: stop the carrier.');
  const theirs = v.cores[v.side === 0 ? 1 : 0];
  if (theirs.at === 'ground') lines.push(ENEMY_CORE_DOWN);
  return { title, lines };
}

/** The enemy core lies where a carrier lost it. */
export const ENEMY_CORE_DOWN = 'The enemy core is on the ground where it fell: step on it to pick it up again.';

/** What each class does besides its numbers, in one line (squad screen). */
export const CLASS_ABILITY: Readonly<Record<ClassId, string>> = {
  runner: 'Slips past enemies it sees, for 1 extra step each, except while carrying. Moves at full speed with the core.',
  scout: 'Once a turn, for free, marks an enemy it sees: your attacks on it are surprise attacks.',
  guard: 'Can shove an adjacent enemy one tile back instead of attacking. A shoved carrier drops the core.',
};

/** The rules, one point per line (rules screen). */
export const RULES_TEXT: readonly { readonly title: string; readonly lines: readonly string[] }[] = [
  {
    title: 'Goal',
    lines: [
      'Win by carrying the enemy core (the orange gem) onto one of your base tiles (blue, on your side).',
      'After 16 turns each, the match is a draw.',
    ],
  },
  {
    title: 'Your turn',
    lines: [
      'Each unit may move and then attack or pass the core. Select another unit to finish the current one.',
      'On a phone the first tap on a tile or an enemy shows the path or the attack (damage and health left); tap again to do it.',
      'Red-tinted tiles are where the enemies you see can strike next turn.',
      'One card per turn. You draw one card each turn and may hold five.',
      'Attacks hit an adjacent enemy for 1, +1 if the enemy did not see your unit at the start of your turn (surprise).',
      'A downed unit skips one turn and comes back at base. From turn 10 on, downed units do not come back.',
    ],
  },
  {
    title: 'Sight',
    lines: [
      'You see only what your units see. Dark tiles are fog. Orange rings are where an enemy was last seen.',
      'From turn 9, each side sees the enemy carrier wherever it is.',
    ],
  },
  {
    title: 'The ground',
    lines: [
      'Low crates (sand-coloured, bright rim) can be climbed for two steps; the tall dark blocks are walls. From up there a unit sees 2 tiles farther and over walls, and enemies see it over walls too.',
      'Leap: a unit that starts on high ground can jump down up to 2 tiles instead of moving; its attack right after counts as a surprise.',
      'Terminals (glowing cyan tiles): each of your units standing on one at the end of your turn draws you a card.',
    ],
  },
  {
    title: 'Classes',
    lines: [
      `Runner: ${CLASS_ABILITY.runner}`,
      `Scout: ${CLASS_ABILITY.scout}`,
      `Guardian: ${CLASS_ABILITY.guard}`,
      'A carrier moves 1 less, except the Runner.',
    ],
  },
  {
    title: 'Night',
    lines: ['Every unit sees 1 tile less. A unit that attacks gives itself away: the enemy sees it, wherever it goes, until its next turn.'],
  },
  {
    title: 'Camera and keys',
    lines: [
      'Drag the board to turn it (one finger on a phone or a trackpad). Pinch or scroll to zoom. A two-finger sideways swipe on a trackpad also turns it.',
      '← → or Q W turn the board, ↑ ↓ tilt it, + − zoom, R goes back to the starting view.',
      '1 2 3 select a unit, E ends the turn, Esc cancels a choice.',
    ],
  },
];

export type Outcome = 'win' | 'loss' | 'draw';

/** How the match ended for the person. */
export function outcome(v: MatchView, r: Result): Outcome {
  return r.winner === null ? 'draw' : r.winner === v.side ? 'win' : 'loss';
}
