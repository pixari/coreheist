/**
 * Turns the new events of a view into a timed list of things to show. Pure: the scene plays it. An
 * action waits for the walk before it; nothing here delays the game, only the picture.
 */
import type { CardId, GameEvent, Pos, Side } from '@coreheist/rules';
import { ACTION_MS, IMPACT } from './poses.ts';

/** How long a unit takes for one tile, in ms (sound cues are timed to it), and the shortest walk. */
export const STEP_MS = 132;
export const WALK_MIN_MS = 220;
export const walkMs = (steps: number): number => Math.max(WALK_MIN_MS, steps * STEP_MS);

export type Moment =
  | { readonly at: number; readonly do: 'walk'; readonly unit: string; readonly path: readonly Pos[]; readonly ms: number }
  /** The blow, and what it does when it lands. */
  | { readonly at: number; readonly do: 'strike' | 'shove'; readonly unit: string; readonly target: string }
  | { readonly at: number; readonly do: 'hurt'; readonly unit: string; readonly by: string; readonly damage: number; readonly surprise: boolean }
  | { readonly at: number; readonly do: 'down' | 'return'; readonly unit: string; readonly tile: Pos }
  | { readonly at: number; readonly do: 'drag'; readonly unit: string; readonly to: Pos; readonly by: string; readonly rope: boolean }
  | { readonly at: number; readonly do: 'swap'; readonly unit: string; readonly with: string }
  | { readonly at: number; readonly do: 'mark'; readonly unit: string; readonly target: string }
  | { readonly at: number; readonly do: 'bump'; readonly unit: string; readonly tile: Pos }
  | { readonly at: number; readonly do: 'blast'; readonly unit: string; readonly tile: Pos; readonly damage: number }
  | { readonly at: number; readonly do: 'puff'; readonly tile: Pos }
  | { readonly at: number; readonly do: 'card'; readonly side: Side; readonly card: CardId; readonly tile: Pos | null; readonly unit: string | null }
  | { readonly at: number; readonly do: 'core'; readonly owner: Side; readonly what: 'taken' | 'dropped' | 'home' | 'passed' }
  | { readonly at: number; readonly do: 'end'; readonly winner: Side | null };

export const IMPACT_MS = Math.round(ACTION_MS.strike * IMPACT);

/** The moments of `events`, and how long until the next batch may start. */
export function timeline(events: readonly GameEvent[]): { readonly moments: readonly Moment[]; readonly ms: number } {
  const out: Moment[] = [];
  let t = 0;
  /** When the last blow landed: a takedown or a dropped core shows there, not after the swing. */
  let landed = 0;
  for (const e of events) {
    switch (e.type) {
      case 'moved': {
        if (e.path.length === 0) break;
        const ms = walkMs(e.path.length);
        out.push({ at: t, do: 'walk', unit: e.unit, path: e.path, ms });
        t += ms;
        landed = t;
        break;
      }
      case 'attacked':
        out.push({ at: t, do: 'strike', unit: e.unit, target: e.target });
        landed = t + IMPACT_MS;
        out.push({ at: landed, do: 'hurt', unit: e.target, by: e.unit, damage: e.damage, surprise: e.surprise });
        t += ACTION_MS.strike;
        break;
      case 'shoved':
        out.push({ at: t, do: 'shove', unit: e.unit, target: e.target });
        landed = t + IMPACT_MS;
        out.push({ at: landed, do: 'drag', unit: e.target, to: e.to, by: e.unit, rope: false });
        t += ACTION_MS.shove;
        break;
      case 'hooked':
        out.push({ at: t, do: 'drag', unit: e.target, to: e.to, by: e.unit, rope: true });
        t += ACTION_MS.dragged;
        landed = t;
        break;
      case 'swapped':
        out.push({ at: t, do: 'swap', unit: e.unit, with: e.with });
        t += ACTION_MS.dragged;
        landed = t;
        break;
      case 'marked':
        out.push({ at: t, do: 'mark', unit: e.unit, target: e.target });
        break;
      case 'bumped':
        out.push({ at: t, do: 'bump', unit: e.unit, tile: e.at });
        break;
      case 'mineTriggered':
        out.push({ at: t, do: 'blast', unit: e.unit, tile: e.at, damage: e.damage });
        landed = t;
        break;
      case 'downed':
        out.push({ at: landed, do: 'down', unit: e.unit, tile: e.at });
        t = Math.max(t, landed + 200);
        break;
      case 'returned':
        out.push({ at: t, do: 'return', unit: e.unit, tile: e.at });
        break;
      case 'coreTaken':
        out.push({ at: t, do: 'core', owner: e.owner, what: 'taken' });
        break;
      case 'coreDropped':
        out.push({ at: landed, do: 'core', owner: e.owner, what: 'dropped' });
        break;
      case 'coreRecovered':
        out.push({ at: t, do: 'core', owner: e.owner, what: 'home' });
        break;
      case 'corePassed':
        out.push({ at: t, do: 'core', owner: e.owner, what: 'passed' });
        break;
      case 'cardPlayed':
        out.push({ at: t, do: 'card', side: e.side, card: e.card, tile: e.target ?? null, unit: e.unit ?? null });
        break;
      case 'decoyVanished':
        out.push({ at: t, do: 'puff', tile: e.at });
        break;
      case 'matchEnded':
        out.push({ at: t, do: 'end', winner: e.result.winner });
        break;
      default:
        break;
    }
  }
  return { moments: out, ms: t };
}
