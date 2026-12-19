import { apply, createMatch } from './engine.ts';
import type { Intent, MatchConfig, MatchState, Result, Side } from './types.ts';

/**
 * A recorded match: the setup and every accepted intent, in order. The engine is deterministic, so
 * this is enough to rebuild every state of the match (a replay) and costs a few kilobytes.
 * A recording replays with the rules it was played with: keep the build next to it.
 */
export interface Recording {
  readonly v: 1;
  readonly config: MatchConfig;
  /** Accepted intents, each with the side that sent it. */
  readonly moves: readonly (readonly [Side, Intent])[];
  /** Null for a match left unfinished. */
  readonly result: Result | null;
}

/** Keeps the accepted intents of one match. */
export class Recorder {
  readonly config: MatchConfig;
  readonly #moves: [Side, Intent][] = [];

  constructor(config: MatchConfig) {
    this.config = config;
  }

  /** Call only for an intent the engine accepted. */
  push(side: Side, intent: Intent): void {
    this.#moves.push([side, intent]);
  }

  get length(): number {
    return this.#moves.length;
  }

  recording(result: Result | null): Recording {
    return { v: 1, config: this.config, moves: [...this.#moves], result };
  }
}

/** Rebuilds the final state of a recording; throws if a move is refused or the result differs. */
export function replayRecording(r: Recording): MatchState {
  let state = createMatch(r.config);
  for (const [i, [side, intent]] of r.moves.entries()) {
    const out = apply(state, side, intent);
    if (!out.ok) throw new Error(`move ${i} refused: ${out.error}`);
    state = out.state;
  }
  if (JSON.stringify(state.result) !== JSON.stringify(r.result)) throw new Error('result differs from the recording');
  return state;
}
