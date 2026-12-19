/**
 * The HUD around the board: hint, banner, squad panel, hand and log. Each part draws from the view
 * and the input state it is given, and reports clicks through callbacks: no state of its own.
 */
import { CLASS_IDS, CLASSES, RULES } from '@coreheist/rules';
import type { CardId, ClassId, MatchView } from '@coreheist/rules';
import { canAct, CLASS_NAMES, returnRule, specialTargets } from './input.ts';
import type { InputState } from './input.ts';
import { $, forTouch, TOUCH } from './dom.ts';
import { el } from './setup.ts';
import { CARD_NAMES, CARD_TEXT, describe, opponent, resultText } from './text.ts';
import type { Names } from './text.ts';

/** The line under the board: what to do next. */
export function hint(v: MatchView, input: InputState): string {
  if (v.result) return resultText(v, v.result);
  const own = v.turn.own;
  if (!own) return `${opponent.name} is playing…`;
  if (own.mustDiscard > 0) return `Too many cards: click ${own.mustDiscard} to discard.`;
  if (input.card) return `${CARD_NAMES[input.card]}: click a highlighted target, or the card again to cancel.`;
  if (input.passing) return 'Click an adjacent ally to hand over the core.';
  if (input.special === 'shove') return 'Shove: click a highlighted enemy next to your Guardian. It is pushed one tile back; a carrier drops the core.';
  if (input.special === 'mark') return 'Mark: click an enemy your Scout sees. Your attacks on it this turn are surprise attacks (+1).';
  if (v.first === v.side && v.turn.number[v.side] === 1) return `First turn: the starting side moves only ${RULES.firstTurnUnits} of its 3 units. The third waits for turn 2.`;
  if (!input.selected) return TOUCH ? 'Tap a unit. Drag to rotate, pinch to zoom, two fingers to pan.' : 'Select a unit. Right-drag to rotate, wheel to zoom. E ends the turn.';
  return 'Green: move. Red tile: attack now. Red frame: move next to it and attack. Attacks are never diagonal.';
}

/** The banner over the board, for what matters most right now; hidden when nothing does. */
export function drawBanner(v: MatchView, input: InputState, allDone: boolean): void {
  const b = $('banner');
  const show = (cls: string, text: string): void => {
    b.className = cls;
    b.textContent = forTouch(text);
    b.hidden = false;
  };
  b.hidden = true;
  if (v.result || !v.turn.own) return;
  if (input.card) return show('card-mode', `Playing ${CARD_NAMES[input.card]}: click a purple tile for the target. Esc or the card again cancels.`);
  if (v.units.some((u) => u.carrying && u.pos)) return show('carry', 'You have the enemy core! Run it home: step on a gold tile of your base to win.');
  const mine = v.cores[v.side];
  if (mine.at === 'unit' || mine.at === 'carried') return show('stolen', 'Your core was stolen! Find the carrier and take it down before it reaches its base.');
  if (mine.at === 'ground') return show('stolen', 'Your core is on the ground: step on it to bring it back.');
  if (allDone) return show('done', 'All your units have acted. Click here (or press E) to end the turn.');
}

/** What the squad panel can ask of the page. */
export interface SquadActions {
  /** A row of the panel was clicked. */
  pick(id: string): void;
  /** A button changed the input state (pass the core, a class move). */
  set(next: InputState): void;
  /** The small print at the bottom. */
  readonly footer: string;
}

/** The squad panel: each unit, its state, and the buttons of the selected one. */
export function drawSquad(v: MatchView, input: InputState, act: SquadActions): void {
  const root = $('squad');
  root.replaceChildren(el('h3', {}, 'Your squad'), el('p', { className: 'returns' }, returnRule(v)));
  for (const u of v.units) {
    const k = CLASSES[u.cls];
    const status = !u.pos
      ? u.returnsAt === -1 ? 'out for good' : `down, back on turn ${u.returnsAt}`
      : [u.carrying && 'carries the core', u.shielded && 'shield', u.silent && 'silent', u.exposed && 'seen by the enemy'].filter(Boolean).join(', ');
    const done = v.turn.own ? !canAct(v, u) : false;
    // On the starting side's first turn a unit that has not moved is not "done": it waits for turn 2.
    const waits = done && !!v.turn.own && !v.turn.own.activated.includes(u.id) && v.turn.own.active !== u.id;
    const state = !v.turn.own || !u.pos ? null
      : waits ? el('span', { className: 'state', title: `First turn: the starting side moves only ${RULES.firstTurnUnits} units.` }, 'next turn')
      : done ? el('span', { className: 'state' }, 'done') : el('span', { className: 'state ready' }, 'ready');
    const row = el(
      'div',
      { className: `unit${input.selected === u.id ? ' selected' : ''}${done ? ' done' : ''}`, onclick: () => act.pick(u.id) },
      el('div', {}, el('div', {}, CLASS_NAMES[u.cls], ' ', ...(u.carrying ? [el('span', { className: 'state carry' }, 'has the core')] : [])), el('div', { className: 'tag' }, status || `move ${k.move} · sight ${k.sight}`)),
      el('div', {}, el('div', { className: 'hp' }, '●'.repeat(Math.max(0, u.hp)) + '○'.repeat(Math.max(0, k.hp - u.hp))), ...(state ? [state] : [])),
    );
    root.append(row);
    if (input.selected === u.id && v.turn.own && canAct(v, u)) {
      const actions: HTMLElement[] = [];
      if (u.carrying) actions.push(el('button', { onclick: () => act.set({ ...input, passing: true }) }, 'Pass the core'));
      for (const move of ['shove', 'mark'] as const) {
        if (!specialTargets(v, u, move).length) continue;
        const label = move === 'shove' ? 'Shove an enemy' : 'Mark an enemy';
        actions.push(el('button', { className: input.special === move ? 'on' : '', onclick: () => act.set({ ...input, special: input.special === move ? null : move, passing: false }) }, label));
      }
      if (actions.length) root.append(el('div', { className: 'unit-actions' }, ...actions));
    }
  }
  root.append(el('p', { className: 'backend' }, act.footer));
}

/** The hand of cards, and the decoy's look while a decoy is being played. */
export function drawHand(v: MatchView, input: InputState, onCard: (card: CardId) => void, set: (next: InputState) => void): void {
  const hand = $('hand');
  hand.replaceChildren();
  const discarding = (v.turn.own?.mustDiscard ?? 0) > 0;
  v.hand.forEach((card) => {
    const b = el(
      'button',
      {
        className: `card${input.card === card ? ' pending' : ''}${discarding ? ' discard' : ''}`,
        disabled: !v.turn.own || (!discarding && v.turn.own.cardPlayed && input.card !== card),
        title: CARD_TEXT[card],
        onclick: () => onCard(card),
      },
      el('b', {}, CARD_NAMES[card]),
      el('span', {}, CARD_TEXT[card]),
    );
    hand.append(b);
  });
  const look = $('decoy-look');
  look.hidden = input.card !== 'decoy';
  if (input.card === 'decoy') {
    look.replaceChildren('Decoy looks like:');
    for (const cls of CLASS_IDS as readonly ClassId[]) {
      look.append(el('button', { className: `choice${input.decoyLook === cls ? ' on' : ''}`, onclick: () => set({ ...input, decoyLook: cls }) }, CLASS_NAMES[cls]));
    }
  }
}

/** The log of everything this side has seen happen. */
export function drawLog(v: MatchView, names: Names): void {
  names.learn(v);
  const list = $('log').querySelector('ol') as HTMLOListElement;
  const lines = v.events.map((e) => describe(v, e, names)).filter((x): x is string => x !== null).slice(-60);
  list.replaceChildren(...lines.map((l) => el('li', {}, l)));
  const box = $('log');
  box.scrollTop = box.scrollHeight;
}
