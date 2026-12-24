import { apply, createMatch, isCatalogMap, isGenerated, Recorder, RulesError, validateDeck, validateSquad, view } from '@coreheist/rules';
import type { CardId, ClassId, Intent, MatchState, Modifier, MatchView, Recording, Result, Side } from '@coreheist/rules';

export interface Loadout {
  readonly squad: readonly ClassId[];
  readonly deck: readonly CardId[];
}

export type HostResult = { readonly ok: true } | { readonly ok: false; readonly error: string };

/**
 * One match between two seats, with no transport: the server room wraps it. The match state never
 * leaves this class; a seat only ever gets `view(state, side)`.
 */
/** No real intent comes close to this many characters of JSON. */
const MAX_INTENT_CHARS = 400;

export class MatchHost {
  readonly map: string;
  readonly modifier: Modifier;
  readonly #seed: number;
  readonly #loadouts: [Loadout | null, Loadout | null] = [null, null];
  #state: MatchState | null = null;
  #recorder: Recorder | null = null;

  constructor(map: string, seed: number, modifier: Modifier = 'none') {
    if (!isCatalogMap(map) && !isGenerated(map)) throw new Error(`unknown map ${map}`);
    this.map = map;
    this.modifier = modifier;
    this.#seed = seed;
  }

  get started(): boolean {
    return this.#state !== null;
  }

  get result(): Result | null {
    return this.#state?.result ?? null;
  }

  /** Whose turn it is, or null before the start and after the end. */
  get turn(): Side | null {
    return this.#state && !this.#state.result ? this.#state.turn.side : null;
  }

  /** Changes whenever a new turn starts: `side:number`, or null when no turn is running. */
  get turnKey(): string | null {
    const st = this.#state;
    return st && !st.result ? `${st.turn.side}:${st.turnNumber[st.turn.side]}` : null;
  }

  /**
   * The turn timer ran out: the side's turn ends as it stands. Cards over the hand limit are
   * discarded from the end of the hand first.
   */
  timeOut(side: Side): void {
    for (let i = 0; i < 20 && this.turn === side; i++) {
      const v = this.view(side);
      const own = v?.turn.own;
      const card = own && own.mustDiscard > 0 ? v.hand[v.hand.length - 1] : undefined;
      this.submit(side, card ? { type: 'discard', card } : { type: 'endTurn' });
    }
  }

  ready(side: Side): boolean {
    return this.#loadouts[side] !== null;
  }

  /** The squad and deck a seat played with, for a rematch. */
  loadout(side: Side): Loadout | null {
    return this.#loadouts[side];
  }

  /** Before the start, a player who goes takes its squad and deck away: the seat is free again. */
  vacate(side: Side): void {
    if (!this.#state) this.#loadouts[side] = null;
  }

  /** A seat picks its squad and deck; the match starts when both have. */
  setup(side: Side, loadout: Loadout): HostResult {
    if (this.#state) return { ok: false, error: 'already_started' };
    if (!loadout || !Array.isArray(loadout.squad) || !Array.isArray(loadout.deck)) return { ok: false, error: 'invalid_setup' };
    try {
      validateSquad(loadout.squad);
      validateDeck(loadout.deck);
    } catch (e) {
      return { ok: false, error: e instanceof RulesError ? e.code : 'invalid_setup' };
    }
    this.#loadouts[side] = { squad: [...loadout.squad], deck: [...loadout.deck] };
    const [a, b] = this.#loadouts;
    if (a && b) {
      const config = { seed: this.#seed, map: this.map, modifier: this.modifier, squads: [a.squad, b.squad] as const, decks: [a.deck, b.deck] as const };
      this.#state = createMatch(config);
      this.#recorder = new Recorder(config);
    }
    return { ok: true };
  }

  submit(side: Side, intent: Intent): HostResult {
    if (!this.#state) return { ok: false, error: 'not_started' };
    if (this.#state.result) return { ok: false, error: 'match_over' };
    // Conceding is allowed at any moment; everything else only in the side's own turn.
    if (intent?.type !== 'concede' && this.#state.turn.side !== side) return { ok: false, error: 'not_your_turn' };
    // Every accepted intent is recorded: refuse oversized ones rather than store junk.
    if (JSON.stringify(intent ?? null).length > MAX_INTENT_CHARS) return { ok: false, error: 'bad_intent' };
    let r: ReturnType<typeof apply>;
    try {
      // Intents come from the network: a malformed one must not take the room down.
      r = apply(this.#state, side, intent);
    } catch {
      return { ok: false, error: 'bad_intent' };
    }
    if (!r.ok) return { ok: false, error: r.error };
    this.#state = r.state;
    this.#recorder?.push(side, intent);
    return { ok: true };
  }

  /** The match so far, enough to replay it; null before the start. */
  recording(): Recording | null {
    return this.#recorder ? this.#recorder.recording(this.result) : null;
  }

  /** What a seat may know, and nothing more. */
  view(side: Side): MatchView | null {
    return this.#state ? view(this.#state, side) : null;
  }
}
