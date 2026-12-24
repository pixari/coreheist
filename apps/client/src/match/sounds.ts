/**
 * Which sounds a stretch of the match makes, from the side's view only: the events it has not heard
 * yet, in order, with small delays so a move's steps follow the piece across the board.
 */
import type { GameEvent, MatchView } from '@coreheist/rules';
import type { Intensity, Sound } from '../platform/audio.ts';

export interface Cue {
  readonly sound: Sound;
  /** Seconds after the first cue of the batch. */
  readonly delay: number;
}

/** When the board's animations land, in seconds; `app` passes the board's own numbers (`board/moments.ts`). */
export interface Timing {
  /** One tile of a walk. */
  readonly step: number;
  /** From the start of a strike to the blow. */
  readonly impact: number;
}
const DEFAULT_TIMING: Timing = { step: 0.132, impact: 0.176 };
/** Steps heard at most per move, so a long run does not rattle. */
const MAX_STEPS = 6;

/** The sounds of `events`, the events the person has not heard yet. */
export function cuesFor(v: MatchView, events: readonly GameEvent[], timing: Timing = DEFAULT_TIMING): Cue[] {
  const cues: Cue[] = [];
  let at = 0;
  const own = new Set(v.units.map((u) => u.id));
  for (const e of events) {
    const add = (sound: Sound, after = 0): void => { cues.push({ sound, delay: at + after }); };
    switch (e.type) {
      case 'moved': {
        const n = Math.min(MAX_STEPS, Math.max(1, e.path.length));
        for (let i = 0; i < n; i++) add('step', i * timing.step);
        at += n * timing.step;
        break;
      }
      case 'attacked':
        // On the blow, not the wind-up.
        add(e.surprise || e.damage > 1 ? 'critical' : 'hit', timing.impact);
        at += timing.impact + 0.12;
        break;
      case 'downed':
        add('down', 0.1);
        at += 0.3;
        break;
      case 'shoved':
      case 'hooked':
      case 'swapped':
      case 'bumped':
        add('whoosh');
        break;
      case 'cardPlayed':
        add(e.card === 'scan' ? 'scan' : 'card');
        break;
      case 'mineTriggered':
        add('mine');
        break;
      case 'coreTaken':
        // The enemy core in our hands, or ours in theirs.
        add(e.owner === v.side ? 'alarm' : 'pickup');
        break;
      case 'coreRecovered':
      case 'returned':
        add('select');
        break;
      case 'turnStarted':
        add(e.side === v.side ? 'turn' : 'enemyTurn');
        break;
      case 'matchEnded': {
        const r = e.result;
        add(r.winner === null ? 'draw' : r.winner === v.side ? 'win' : 'lose', 0.2);
        break;
      }
      case 'marked':
        if (own.has(e.unit)) add('preview');
        break;
      default:
        break;
    }
  }
  return cues;
}

/** How tense the soundtrack is: a core off its pedestal, or the alarm turns, raise it. */
export function intensityOf(v: MatchView): Intensity {
  if (v.result) return 0;
  if (v.cores.some((c) => c.at !== 'pedestal')) return 2;
  const turn = Math.max(...v.turn.number);
  return turn >= 4 || v.enemies.length > 0 ? 1 : 0;
}
