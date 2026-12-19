import { apply, createMatch, Recorder, view } from '@coreheist/rules';
import type { CardId, ClassId, Intent, MatchConfig, Modifier, MatchState, MatchView, Recording, Result, Side } from '@coreheist/rules';
import { strongBot } from '@coreheist/sim';
import type { Bot } from '@coreheist/sim';

export interface SessionConfig {
  readonly seed: number;
  readonly map: string;
  /** Absent in records saved before modifiers. */
  readonly modifier?: Modifier;
  readonly human: { readonly squad: readonly ClassId[]; readonly deck: readonly CardId[] };
  readonly bot: { readonly squad: readonly ClassId[]; readonly deck: readonly CardId[] };
}

export type Submitted = { readonly ok: true } | { readonly ok: false; readonly error: string };

/** After this many rejected bot intents in one turn, the session ends the bot's turn for it. */
const BOT_REJECTIONS_PER_TURN = 20;

/**
 * One local match: the person plays side 0, the bot side 1. The match state stays in here; the
 * screen only ever gets the person's view.
 */
export class Session {
  readonly human: Side = 0;
  readonly config: SessionConfig;
  #state: MatchState;
  readonly #bot: Bot;
  #botRejections = 0;
  readonly #intents: Intent[] = [];
  /** Both sides' accepted intents: the recording replays without the bot. */
  readonly #recorder: Recorder;
  /** When the match began, for the recording. */
  readonly startedAt = new Date().toISOString();

  constructor(config: SessionConfig) {
    this.config = config;
    const match: MatchConfig = {
      seed: config.seed,
      map: config.map,
      modifier: config.modifier ?? 'none',
      squads: [config.human.squad, config.bot.squad],
      decks: [config.human.deck, config.bot.deck],
    };
    this.#state = createMatch(match);
    this.#recorder = new Recorder(match);
    this.#bot = strongBot(config.seed ^ 0x5bd1e995);
  }

  /** What the person may know, and nothing more. */
  view(): MatchView {
    return view(this.#state, this.human);
  }

  get result(): Result | null {
    return this.#state.result;
  }

  isHumanTurn(): boolean {
    return !this.#state.result && this.#state.turn.side === this.human;
  }

  submit(intent: Intent): Submitted {
    if (!this.isHumanTurn()) return { ok: false, error: 'not_your_turn' };
    const r = apply(this.#state, this.human, intent);
    if (!r.ok) return { ok: false, error: r.error };
    this.#state = r.state;
    this.#intents.push(intent);
    this.#recorder.push(this.human, intent);
    return { ok: true };
  }

  /** The match so far, both sides, enough to replay it. */
  recording(): Recording {
    return this.#recorder.recording(this.#state.result);
  }

  /** Accepted intents so far, both sides. */
  get moves(): number {
    return this.#recorder.length;
  }

  /** The person's accepted intents so far, in order: with the config, they replay the match. */
  intents(): readonly Intent[] {
    return [...this.#intents];
  }

  /** Highest turn number reached by either side. */
  turns(): number {
    return Math.max(...this.#state.turnNumber);
  }

  /** Plays a recorded match again: the bot answers exactly as it did. */
  static replay(config: SessionConfig, intents: readonly Intent[]): Session {
    const s = new Session(config);
    let i = 0;
    for (let guard = 0; guard < 100_000 && !s.result; guard++) {
      if (s.isHumanTurn()) {
        const next = intents[i++];
        if (!next) break;
        const r = s.submit(next);
        if (!r.ok) throw new Error(`replay diverged at intent ${i - 1}: ${r.error}`);
      } else s.botStep();
    }
    return s;
  }

  /** Plays one intent of the bot's turn. Returns false when it is not the bot's turn. */
  botStep(): boolean {
    const s = this.#state;
    if (s.result || s.turn.side === this.human) return false;
    const side = s.turn.side;
    const forced = this.#botRejections >= BOT_REJECTIONS_PER_TURN;
    const intent: Intent = forced
      ? s.turn.mustDiscard > 0
        ? { type: 'discard', card: s.hands[side][0] as CardId }
        : { type: 'endTurn' }
      : this.#bot.next(view(s, side));
    const r = apply(s, side, intent);
    if (!r.ok) {
      this.#botRejections++;
      this.#bot.rejected(r.error, intent);
      return true;
    }
    this.#state = r.state;
    this.#recorder.push(side, intent);
    if (intent.type === 'endTurn') this.#botRejections = 0;
    return true;
  }
}
