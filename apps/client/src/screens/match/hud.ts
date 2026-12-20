/**
 * The HUD around the board (phone first): the top bar, the hint line, the banner, the squad tokens
 * and their moves, the hand, and the log. Each part draws from the view and the input state it is
 * given, and reports clicks through callbacks: no state of its own.
 */
import { CLASS_IDS, CLASSES, RULES } from '@coreheist/rules';
import type { CardId, ClassId, MatchView } from '@coreheist/rules';
import { canAct, CLASS_NAMES, returnRule, specialTargets } from '../../match/input.ts';
import type { InputState } from '../../match/input.ts';
import { $, el, forTouch, TOUCH } from '../../ui/dom.ts';
import { CARDS } from '../../ui/catalog/cards.ts';
import { CARD_NAMES, CARD_TEXT, describe, opponent, resultText } from '../../match/text.ts';
import type { Names } from '../../match/text.ts';

/** What to do next, in one line; with a card chosen, the card's full text. */
export function hint(v: MatchView, input: InputState): string {
  if (v.result) return resultText(v, v.result);
  const own = v.turn.own;
  if (!own) return `${opponent.name} is playing…`;
  if (own.mustDiscard > 0) return `Too many cards: click ${own.mustDiscard} to discard.`;
  if (input.card) return `${CARD_NAMES[input.card]} · ${CARD_TEXT[input.card]} Click a highlighted target, or the card again to cancel.`;
  if (input.passing) return 'Click an adjacent ally to hand over the core.';
  if (input.special === 'shove') return 'Shove: click a highlighted enemy next to your Guardian. It is pushed one tile back; a carrier drops the core.';
  if (input.special === 'mark') return 'Mark: click an enemy your Scout sees. Your attacks on it this turn are surprise attacks (+1).';
  if (v.first === v.side && v.turn.number[v.side] === 1) return `First turn: the starting side moves only ${RULES.firstTurnUnits} of its 3 units. The third waits for turn 2.`;
  if (!input.selected) return TOUCH ? 'Tap a unit. Drag to rotate, pinch to zoom, two fingers to pan.' : 'Select a unit. Drag to turn the board, scroll to zoom. E ends the turn.';
  return 'Green: move. Red tile: attack now. Red frame: move next to it and attack. Attacks are never diagonal.';
}

/** The hint line; while a card is chosen it becomes the card's sheet. */
export function drawHint(v: MatchView, input: InputState): void {
  const box = $('hint');
  const text = forTouch(hint(v, input));
  box.classList.toggle('sheet', input.card !== null && !v.result);
  if (input.card && !v.result) {
    const [name, ...rest] = text.split(' · ');
    box.replaceChildren(el('b', {}, name ?? ''), ` · ${rest.join(' · ')}`);
  } else box.textContent = text;
}

/** The top bar: whose turn and which, the match's conditions, and the two cores. */
export function drawTop(v: MatchView): void {
  const own = !!v.turn.own;
  const conditions = [v.variant === 'B' ? 'alarm from turn 9' : '', v.modifier === 'night' ? 'night' : ''].filter(Boolean).join(' · ');
  $('turn').replaceChildren(
    el('span', { className: 'label' }, v.result ? 'Match over' : own ? 'Your turn' : `${opponent.name}'s turn`),
    el('b', { className: own ? 'own' : 'enemy' }, String(v.turn.number[own ? v.side : v.side === 0 ? 1 : 0]), el('small', {}, `/${RULES.turnLimit}`)),
    ...(conditions ? [el('span', { className: 'label conditions' }, conditions)] : []),
  );
  const core = (i: 0 | 1): HTMLElement => {
    const c = v.cores[i];
    const mine = i === v.side;
    const state = c.at === 'pedestal' ? 'safe' : c.at === 'ground' ? 'on the ground' : mine ? 'stolen' : 'carried';
    return el('div', { className: `core ${mine ? 'own' : 'enemy'}${c.at === 'pedestal' ? '' : ' alert'}` },
      el('span', { className: 'gem' }),
      el('span', {}, el('span', { className: 'label' }, mine ? 'Yours' : 'Theirs'), el('b', {}, state)),
    );
  };
  $('cores').replaceChildren(core(v.side), core(v.side === 0 ? 1 : 0));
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
  // With a card chosen, the hint line is the card's sheet: no banner on top of it.
  if (v.result || !v.turn.own || input.card) return;
  if (v.units.some((u) => u.carrying && u.pos)) return show('carry', 'You have the enemy core! Run it home: step on a gold tile of your base to win.');
  const mine = v.cores[v.side];
  if (mine.at === 'unit' || mine.at === 'carried') return show('stolen', 'Your core was stolen! Find the carrier and take it down before it reaches its base.');
  if (mine.at === 'ground') return show('stolen', 'Your core is on the ground: step on it to bring it back.');
  if (allDone) return show('done', 'All your units have acted. Click here (or press E) to end the turn.');
}

/** One letter per class, on its token. */
const GLYPH: Readonly<Record<ClassId, string>> = { runner: 'R', scout: 'S', guard: 'G' };

/** The squad: one token per unit with its health and state; a tap selects it. */
export function drawSquad(v: MatchView, input: InputState, pick: (id: string) => void): void {
  const root = $('squad');
  root.title = returnRule(v);
  root.replaceChildren();
  for (const u of v.units) {
    const k = CLASSES[u.cls];
    const done = v.turn.own ? !canAct(v, u) : false;
    // On the starting side's first turn a unit that has not moved is not "done": it waits for turn 2.
    const waits = done && !!v.turn.own && !v.turn.own.activated.includes(u.id) && v.turn.own.active !== u.id;
    const status = !u.pos
      ? u.returnsAt === -1 ? 'out' : `back T${u.returnsAt}`
      : u.carrying ? 'has core' : u.shielded ? 'shield' : u.silent ? 'silent' : u.exposed ? 'seen' : !v.turn.own ? '' : waits ? 'next turn' : done ? 'done' : 'ready';
    const details = [
      `${CLASS_NAMES[u.cls]}: move ${k.move}, sight ${k.sight}, health ${u.hp}/${k.hp}`,
      u.carrying && 'carries the core', u.shielded && 'shield', u.silent && 'silent', u.exposed && 'seen by the enemy',
      !u.pos && (u.returnsAt === -1 ? 'out for good' : `down, back on turn ${u.returnsAt}`),
    ].filter(Boolean).join(' · ');
    const pips = Array.from({ length: k.hp }, (_, i) => el('i', { className: i < u.hp ? '' : 'off' }));
    root.append(el(
      'button',
      {
        className: `unit${input.selected === u.id ? ' selected' : ''}${done || !u.pos ? ' done' : ''}${u.carrying ? ' carry' : ''}`,
        title: details,
        onclick: () => pick(u.id),
      },
      el('span', { className: 'glyph' }, GLYPH[u.cls]),
      el('span', { className: 'name' }, CLASS_NAMES[u.cls]),
      el('span', { className: 'pips' }, ...pips),
      el('span', { className: `state${status === 'ready' ? ' ready' : ''}` }, status),
    ));
  }
}

/** The selected unit's own moves (pass the core, shove, mark), as pills above the squad. */
export function drawUnitActions(v: MatchView, input: InputState, set: (next: InputState) => void): void {
  const root = $('unit-actions');
  root.replaceChildren();
  const u = v.units.find((x) => x.id === input.selected);
  if (!u || !v.turn.own || !canAct(v, u)) return;
  if (u.carrying) root.append(el('button', { className: `pill${input.passing ? ' on' : ''}`, onclick: () => set({ ...input, passing: !input.passing, special: null }) }, 'Pass the core'));
  for (const move of ['shove', 'mark'] as const) {
    if (!specialTargets(v, u, move).length) continue;
    const label = move === 'shove' ? 'Shove' : 'Mark';
    root.append(el('button', { className: `pill${input.special === move ? ' on' : ''}`, onclick: () => set({ ...input, special: input.special === move ? null : move, passing: false }) }, label));
  }
}

/** The hand as compact cards (kind and name; the full text shows while a card is chosen), and the decoy's look. */
export function drawHand(v: MatchView, input: InputState, onCard: (card: CardId) => void, set: (next: InputState) => void): void {
  const hand = $('hand');
  hand.replaceChildren();
  const discarding = (v.turn.own?.mustDiscard ?? 0) > 0;
  v.hand.forEach((card) => {
    hand.append(el(
      'button',
      {
        className: `card${input.card === card ? ' pending' : ''}${discarding ? ' discard' : ''}`,
        disabled: !v.turn.own || (!discarding && v.turn.own.cardPlayed && input.card !== card),
        title: CARD_TEXT[card],
        onclick: () => onCard(card),
      },
      el('span', { className: 'kind' }, CARDS[card].kind),
      el('b', {}, CARD_NAMES[card]),
    ));
  });
  hand.append(el('span', { className: 'deck', title: `${opponent.name}'s hand: ${v.opponent.handSize}` }, el('span', { className: 'label' }, 'Deck'), el('b', {}, String(v.deckSize))));
  const look = $('decoy-look');
  look.hidden = input.card !== 'decoy';
  if (input.card === 'decoy') {
    look.replaceChildren(el('span', { className: 'label' }, 'Decoy looks like'));
    for (const cls of CLASS_IDS as readonly ClassId[]) {
      look.append(el('button', { className: `pill${input.decoyLook === cls ? ' on' : ''}`, onclick: () => set({ ...input, decoyLook: cls }) }, CLASS_NAMES[cls]));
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
