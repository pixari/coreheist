/**
 * The one line that tells the person what to do now, from the view and the input state only. The
 * match screen draws it; the wording lives here so it is tested without a DOM.
 */
import { RULES, same } from '@coreheist/rules';
import type { MatchView } from '@coreheist/rules';
import { CLASS_NAMES, specialTargets } from './input.ts';
import type { InputState } from './input.ts';
import { CARD_NAMES, CARD_TEXT, ENEMY_CORE_DOWN, opponent, resultText } from './text.ts';

export type CoachTone = 'neutral' | 'ok' | 'danger' | 'warn' | 'target';

export interface CoachLine {
  readonly tone: CoachTone;
  /** What it is about (a unit, a card), shown in bold before the text. */
  readonly lead?: string;
  readonly text: string;
}

/** `touch`: the person taps (a second tap confirms); otherwise a mouse clicks (and hovers). */
export function coach(v: MatchView, input: InputState, touch: boolean, allDone: boolean): CoachLine {
  if (v.result) return { tone: 'neutral', text: resultText(v, v.result) };
  const own = v.turn.own;
  if (!own) return { tone: 'neutral', text: `${opponent.name} is playing…` };
  const tap = touch ? 'Tap' : 'Click';
  if (own.mustDiscard > 0) return { tone: 'warn', text: `Too many cards: ${tap.toLowerCase()} ${own.mustDiscard} to discard.` };
  if (input.card) return { tone: 'target', lead: CARD_NAMES[input.card], text: `${CARD_TEXT[input.card]} ${tap} a glowing target.` };
  const u = v.units.find((x) => x.id === input.selected);
  const name = u ? CLASS_NAMES[u.cls] : '';
  if (input.passing) return { tone: 'target', lead: name, text: `${tap} an ally next to it to hand over the core.` };
  if (input.special === 'shove') return { tone: 'target', lead: name, text: `${tap} a glowing enemy next to it: it is pushed one tile back; a carrier drops the core.` };
  if (input.special === 'mark') return { tone: 'target', lead: name, text: `${tap} an enemy it sees: your attacks on it this turn are surprise attacks (+1).` };
  const p = input.preview;
  if (p && u) {
    const again = touch ? 'Tap again' : 'Click';
    if (p.kind === 'move') {
      const n = Math.ceil(p.cost / 2);
      return { tone: 'ok', lead: name, text: `${again} to move here (${n} step${n === 1 ? '' : 's'}).` };
    }
    if (p.kind === 'leap') return { tone: 'ok', lead: name, text: `${again} to leap down here: its next attack is a surprise.` };
    const target = v.enemies.find((e) => e.id === p.target);
    const who = target ? `the enemy ${CLASS_NAMES[target.cls]}` : 'the enemy';
    const f = p.forecast;
    const bonus = [f.surprise && 'surprise', f.aimed && 'Aim'].filter(Boolean).join(', ');
    const effect = f.hpLeft === 0 ? 'it goes down' : `${f.hpLeft} health left`;
    const first = p.via ? (p.via.kind === 'leap' ? 'leap and ' : 'move and ') : '';
    const shove = !p.via && specialTargets(v, u, 'shove').some((t) => same(t, p.at)) ? ' Or Shove it one tile back.' : '';
    return { tone: 'danger', lead: name, text: `${again} to ${first}attack ${who}: −${f.damage}${bonus ? ` (${bonus})` : ''}, ${effect}.${shove}` };
  }
  // What matters most right now.
  if (v.units.some((x) => x.carrying && x.pos)) return { tone: 'warn', text: 'You have the enemy core! Run it home: step on a gold tile of your base to win.' };
  const mine = v.cores[v.side];
  if (mine.at === 'unit' || mine.at === 'carried') return { tone: 'danger', text: 'Your core was stolen! Take the carrier down before it reaches its base.' };
  if (mine.at === 'ground') return { tone: 'warn', text: 'Your core is on the ground: step on it to bring it back.' };
  if (!u && v.cores[v.side === 0 ? 1 : 0].at === 'ground') return { tone: 'warn', text: ENEMY_CORE_DOWN };
  if (allDone) return { tone: 'ok', text: touch ? 'Every unit has acted. Tap End turn.' : 'Every unit has acted. End the turn (E).' };
  if (v.first === v.side && v.turn.number[v.side] === 1) {
    return { tone: 'neutral', text: `First turn: the starting side moves only ${RULES.firstTurnUnits} of its 3 units.` };
  }
  if (!u) return { tone: 'neutral', text: touch ? 'Tap a unit to choose its move.' : 'Select a unit (1 2 3). Drag to turn the board.' };
  return {
    tone: 'neutral',
    lead: name,
    text: touch ? 'Tap a green tile to see the path, or a red enemy to see the attack.' : 'Click a green tile to move, or a red enemy to attack. Red tint: where enemies can strike.',
  };
}
