import { apply, CARD_IDS, CLASS_IDS, createMatch, RULES, steps, tileAt, view } from '@coreheist/rules';
import type { CardId, ClassId, EndReason, MatchConfig, MatchState, Modifier, Side, Variant } from '@coreheist/rules';
import type { Bot } from './bot.ts';
import { Random } from './random.ts';

/** Rejections in one turn after which the runner ends the turn for the bot. */
export const MAX_REJECTIONS_PER_TURN = 20;
const MAX_INTENTS = 20_000;

export interface MatchRecord {
  readonly winner: Side | null;
  readonly reason: EndReason;
  readonly first: Side;
  /** Highest turn number reached by either side. */
  readonly turns: number;
  readonly squads: readonly [readonly ClassId[], readonly ClassId[]];
  readonly decks: readonly [readonly CardId[], readonly CardId[]];
  /** Names of the bots, by side. */
  readonly bots: readonly [string, string];
  readonly intents: number;
  readonly rejections: number;
  readonly forcedEnds: number;
  readonly ms: number;
  /** Turn ends, and those where the side had a unit at least 5 steps from its nearest ally. */
  readonly turnEnds: number;
  readonly spreadTurnEnds: number;
  readonly leaps: number;
  /** Units that ended a turn on a terminal. */
  readonly terminalEnds: number;
}

/** Whether the side has, among two or more units on the board, one at least 5 steps from every ally. */
export function spread(state: MatchState, side: Side): boolean {
  const on = state.units.filter((u) => u.side === side && u.pos);
  if (on.length < 2) return false;
  return on.some((u) => Math.min(...on.filter((a) => a !== u).map((a) => steps(a.pos as { x: number; y: number }, u.pos as { x: number; y: number }))) >= 5);
}

export type BotFactory = (seed: number) => Bot;

/** Plays one match to the end. Each bot is given only its own side's view. */
export function playMatch(config: MatchConfig, bots: readonly [Bot, Bot]): { record: MatchRecord; state: MatchState } {
  const start = performance.now();
  let state = createMatch(config);
  let intents = 0;
  let rejections = 0;
  let forcedEnds = 0;
  let rejectedThisTurn = 0;
  let turnEnds = 0;
  let spreadTurnEnds = 0;
  let leaps = 0;
  let terminalEnds = 0;
  while (!state.result) {
    if (++intents > MAX_INTENTS) throw new Error(`match did not end after ${MAX_INTENTS} intents`);
    const side = state.turn.side;
    const bot = bots[side];
    const intent = rejectedThisTurn >= MAX_REJECTIONS_PER_TURN
      ? state.turn.mustDiscard > 0
        ? { type: 'discard' as const, card: state.hands[side][0] as CardId }
        : { type: 'endTurn' as const }
      : bot.next(view(state, side));
    if (rejectedThisTurn >= MAX_REJECTIONS_PER_TURN && intent.type === 'endTurn') forcedEnds++;
    const r = apply(state, side, intent);
    if (!r.ok) {
      rejections++;
      rejectedThisTurn++;
      bot.rejected(r.error, intent);
      continue;
    }
    if (intent.type === 'leap') leaps++;
    if (intent.type === 'endTurn') {
      turnEnds++;
      if (spread(state, side)) spreadTurnEnds++;
      terminalEnds += state.units.filter((u) => u.side === side && u.pos && tileAt(state.board, u.pos) === 'terminal').length;
    }
    if (r.state.turn.side !== side || r.state.result) rejectedThisTurn = 0;
    state = r.state;
  }
  const result = state.result;
  return {
    state,
    record: {
      winner: result.winner,
      reason: result.reason,
      first: state.first,
      turns: Math.max(...state.turnNumber),
      squads: config.squads,
      decks: config.decks,
      bots: [bots[0].name, bots[1].name],
      intents,
      rejections,
      forcedEnds,
      ms: performance.now() - start,
      turnEnds,
      spreadTurnEnds,
      leaps,
      terminalEnds,
    },
  };
}

export interface RunOptions {
  readonly map: string;
  readonly matches: number;
  readonly seed: number;
  readonly bots: readonly [BotFactory, BotFactory];
  readonly variant?: Variant;
  readonly modifier?: Modifier;
  /** Swap the bots' seats every other match, so that each bot starts as often on each side. */
  readonly swapSeats?: boolean;
}

export function randomSquad(rng: Random): ClassId[] {
  for (;;) {
    const s = [0, 1, 2].map(() => rng.pick(CLASS_IDS));
    if (CLASS_IDS.every((c) => s.filter((x) => x === c).length <= RULES.maxSameClass)) return s;
  }
}

export function randomDeck(rng: Random): CardId[] {
  return rng.sample([...CARD_IDS, ...CARD_IDS], RULES.deckSize);
}

/** A reproducible series of matches with random squads and decks. */
export function run(opts: RunOptions): MatchRecord[] {
  const rng = new Random(opts.seed);
  const out: MatchRecord[] = [];
  for (let i = 0; i < opts.matches; i++) {
    const squads: [ClassId[], ClassId[]] = [randomSquad(rng), randomSquad(rng)];
    const decks: [CardId[], CardId[]] = [randomDeck(rng), randomDeck(rng)];
    const config: MatchConfig = {
      seed: rng.int(2 ** 31), map: opts.map, squads, decks,
      variant: opts.variant ?? 'B', modifier: opts.modifier ?? 'none',
    };
    const swap = opts.swapSeats === true && i % 2 === 1;
    const [a, b] = swap ? [opts.bots[1], opts.bots[0]] : opts.bots;
    out.push(playMatch(config, [a(rng.int(2 ** 31)), b(rng.int(2 ** 31))]).record);
  }
  return out;
}
