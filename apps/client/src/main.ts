import { CLASS_IDS, CLASSES } from '@coreheist/rules';
import type { ClassId, Intent, MatchView, Pos } from '@coreheist/rules';
import { Random } from '@coreheist/sim';
import { canAct, CLASS_NAMES, clickCard, clickSquad, clickTile, ERRORS, highlights, IDLE } from './input.ts';
import type { InputState, Outcome } from './input.ts';
import { BoardScene } from './render.ts';
import { Session } from './session.ts';
import { el, randomChoices, showSetup, toConfig } from './setup.ts';
import type { Choices } from './setup.ts';
import { CARD_NAMES, CARD_TEXT, describe, Names, resultText } from './text.ts';

const BOT_STEP_MS = 380;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('board');
const hud = $('hud');
const rng = new Random((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0);

const scene = new BoardScene(canvas);
let session: Session | null = null;
let input: InputState = IDLE;
let names = new Names();
let last: Choices = randomChoices(rng);
let botTimer: number | null = null;
let toastTimer: number | null = null;

function resize(): void {
  scene.resize(window.innerWidth, window.innerHeight);
}

function toast(text: string): void {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  if (toastTimer !== null) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 2600);
}

function hint(v: MatchView): string {
  if (v.result) return resultText(v, v.result);
  const own = v.turn.own;
  if (!own) return 'The bot is playing…';
  if (own.mustDiscard > 0) return `Too many cards: click ${own.mustDiscard} to discard.`;
  if (input.card) return `${CARD_NAMES[input.card]}: click a highlighted target, or the card again to cancel.`;
  if (input.passing) return 'Click an adjacent ally to hand over the core.';
  if (v.first === v.side && v.turn.number[v.side] === 1) return 'First turn: as the starting side you activate one unit only.';
  if (!input.selected) return 'Select a unit. Right-drag to rotate, wheel to zoom. E ends the turn.';
  return 'Green: move. Red: attack. Then pick another unit, or end the turn.';
}

function drawSquad(v: MatchView): void {
  const root = $('squad');
  root.replaceChildren(el('h3', {}, 'Your squad'));
  for (const u of v.units) {
    const k = CLASSES[u.cls];
    const status = !u.pos
      ? u.returnsAt === -1 ? 'out' : `down, back on turn ${u.returnsAt}`
      : [u.carrying && 'carries the core', u.shielded && 'shield', u.silent && 'silent'].filter(Boolean).join(', ');
    const done = v.turn.own ? !canAct(v, u) : false;
    const row = el(
      'div',
      { className: `unit${input.selected === u.id ? ' selected' : ''}${done ? ' done' : ''}`, onclick: () => handle(clickSquad(v, input, u.id)) },
      el('div', {}, el('div', {}, CLASS_NAMES[u.cls]), el('div', { className: 'tag' }, status || `move ${k.move} · sight ${k.sight}`)),
      el('div', { className: 'hp' }, '●'.repeat(Math.max(0, u.hp)) + '○'.repeat(Math.max(0, k.hp - u.hp))),
    );
    root.append(row);
    if (input.selected === u.id && u.carrying && v.turn.own && canAct(v, u)) {
      root.append(el('div', { className: 'unit-actions' }, el('button', { onclick: () => { input = { ...input, passing: true }; refresh(); } }, 'Pass the core')));
    }
  }
  root.append(el('p', { className: 'backend' }, `Renderer: ${scene.backend}`));
}

function drawHand(v: MatchView): void {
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
        onclick: () => handle(clickCard(v, input, card)),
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
      look.append(el('button', { className: `choice${input.decoyLook === cls ? ' on' : ''}`, onclick: () => { input = { ...input, decoyLook: cls }; refresh(); } }, CLASS_NAMES[cls]));
    }
  }
}

function drawLog(v: MatchView): void {
  names.learn(v);
  const list = $('log').querySelector('ol') as HTMLOListElement;
  const lines = v.events.map((e) => describe(v, e, names)).filter((x): x is string => x !== null).slice(-60);
  list.replaceChildren(...lines.map((l) => el('li', {}, l)));
  const box = $('log');
  box.scrollTop = box.scrollHeight;
}

function refresh(): void {
  if (!session) return;
  const v = session.view();
  names.learn(v);
  const own = v.turn.own;
  $('turn').replaceChildren(
    own ? el('span', { className: 'own' }, `Your turn ${v.turn.number[v.side]}`) : el('span', { className: 'enemy' }, 'Bot is playing'),
    ` · turn limit 16 · ${v.variant === 'B' ? 'alarm from turn 9' : 'no alarm'}`,
  );
  const coreText = (i: 0 | 1): string => {
    const c = v.cores[i];
    const whose = i === v.side ? 'Your core' : 'Enemy core';
    if (c.at === 'pedestal') return `${whose}: safe`;
    if (c.at === 'ground') return `${whose}: on the ground`;
    return `${whose}: carried`;
  };
  $('cores').textContent = `${coreText(v.side)} · ${coreText(v.side === 0 ? 1 : 0)} · cards in deck ${v.deckSize} · bot hand ${v.opponent.handSize}`;
  ($('end-turn') as HTMLButtonElement).disabled = !own || own.mustDiscard > 0;
  $('hint').textContent = hint(v);
  drawSquad(v);
  drawHand(v);
  drawLog(v);
  scene.update(v, highlights(v, input), input.selected);
  if (v.result) showResult(v);
}

function send(intent: Intent): void {
  if (!session) return;
  const r = session.submit(intent);
  if (!r.ok) toast(ERRORS[r.error] ?? r.error);
  if (intent.type === 'endTurn' && r.ok) input = IDLE;
  refresh();
  if (r.ok && !session.isHumanTurn()) runBot();
}

function handle(o: Outcome): void {
  input = o.state;
  if (o.hint) toast(o.hint);
  if (o.intent) send(o.intent);
  else refresh();
}

function runBot(): void {
  if (botTimer !== null || !session) return;
  const step = (): void => {
    botTimer = null;
    if (!session || session.result || session.isHumanTurn()) {
      refresh();
      return;
    }
    session.botStep();
    refresh();
    botTimer = window.setTimeout(step, scene.busy ? BOT_STEP_MS + 120 : BOT_STEP_MS);
  };
  botTimer = window.setTimeout(step, BOT_STEP_MS);
}

function showResult(v: MatchView): void {
  const r = v.result;
  if (!r) return;
  const root = $('result');
  if (!root.hidden) return;
  root.replaceChildren(
    el('h1', {}, resultText(v, r)),
    el('p', {}, `Ended on turn ${r.turn}.`),
    el('div', { className: 'actions' },
      el('button', { onclick: () => { root.hidden = true; hud.hidden = true; showSetup($('setup'), last, rng, start); } }, 'Change setup'),
      el('button', { className: 'primary', onclick: () => { root.hidden = true; start(last); } }, 'Play again'),
    ),
  );
  window.setTimeout(() => { root.hidden = false; }, 900);
}

function start(c: Choices): void {
  last = c;
  if (botTimer !== null) clearTimeout(botTimer);
  botTimer = null;
  session = new Session(toConfig(c, rng));
  input = IDLE;
  names = new Names();
  scene.setBoard(session.view());
  hud.hidden = false;
  $('result').hidden = true;
  refresh();
  if (!session.isHumanTurn()) runBot();
}

function rulesPanel(): void {
  const root = $('rules');
  root.replaceChildren(
    el('h1', {}, 'How to play'),
    el('ul', { className: 'rules-text' },
      ...[
        'Win by carrying the enemy core (the orange gem) onto one of your base tiles (blue, on the left).',
        'In your turn, each unit may move and then attack or pass the core. Select another unit to finish the current one.',
        'You see only what your units see. Dark tiles are fog. Orange rings are where an enemy was last seen.',
        'Attacks hit an adjacent enemy for 1, +1 if the enemy did not see your unit at the start of your turn (surprise).',
        'A downed unit skips one turn and comes back at base. From turn 10 on, downed units do not come back.',
        'From turn 9, each side sees the enemy carrier wherever it is. After 16 turns each, the match is a draw.',
        'One card per turn. You draw one card each turn and may hold five.',
      ].map((t) => el('li', {}, t)),
    ),
    el('div', { className: 'actions' }, el('span'), el('button', { className: 'primary', onclick: () => { root.hidden = true; } }, 'Close')),
  );
  root.hidden = false;
}

// ---------------------------------------------------------------- wiring

let down: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 0 || !down || !session) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  down = null;
  if (moved > 6) return;
  const p = scene.pick(e.clientX, e.clientY);
  if (p) clickAt(p);
});
canvas.addEventListener('pointermove', (e) => scene.setHover(session ? scene.pick(e.clientX, e.clientY) : null));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (!session) return;
  if (e.key === 'Escape') { input = { ...IDLE, decoyLook: input.decoyLook }; refresh(); }
  if ((e.key === 'e' || e.key === 'E') && session.isHumanTurn()) send({ type: 'endTurn' });
});
$('end-turn').addEventListener('click', () => send({ type: 'endTurn' }));
$('rules-btn').addEventListener('click', rulesPanel);
window.addEventListener('resize', resize);

function clickAt(p: Pos): void {
  if (!session) return;
  handle(clickTile(session.view(), input, p));
}

/**
 * A small hook for the browser smoke test and for debugging. It reaches only the person's view and
 * the same clicks a person can make.
 */
declare global {
  interface Window {
    coreheist?: {
      view: () => MatchView | null;
      click: (x: number, y: number) => void;
      endTurn: () => void;
      backend: () => string;
    };
  }
}
window.coreheist = {
  view: () => session?.view() ?? null,
  click: (x, y) => clickAt({ x, y }),
  endTurn: () => send({ type: 'endTurn' }),
  backend: () => scene.backend,
};

resize();
await scene.init();
showSetup($('setup'), last, rng, start);
