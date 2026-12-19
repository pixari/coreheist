import { CLASS_IDS, CLASSES, RULES } from '@coreheist/rules';
import type { ClassId, Intent, MatchView, Pos } from '@coreheist/rules';
import { Random } from '@coreheist/sim';
import { canAct, CLASS_NAMES, clickCard, clickSquad, clickTile, ERRORS, highlights, IDLE, returnRule, specialTargets } from './input.ts';
import type { InputState, Outcome } from './input.ts';
import { BoardScene } from './render.ts';
import { Session } from './session.ts';
import { OnlineSession } from './online.ts';
import { el, mapName, randomChoices, showSetup, toConfig } from './setup.ts';
import type { Choices } from './setup.ts';
import { CARD_NAMES, CARD_TEXT, describe, Names, opponent, resultText, setOpponent, summarizeOpponentTurn } from './text.ts';
import { BUILD } from './build.ts';
import { sendRecording } from './recordings.ts';
import { localStore, pageStore, serverStore, TAGS } from './notes.ts';
import type { MatchRecord, Note, NoteStore, Tag } from './notes.ts';

const BOT_STEP_MS = 380;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('board');
const hud = $('hud');
const rng = new Random((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0);

const scene = new BoardScene(canvas);
let session: Session | OnlineSession | null = null;
/** Whether the board was built for the current online match. */
let boardReady = false;
let input: InputState = IDLE;
let names = new Names();
let last: Choices = randomChoices(rng);
let botTimer: number | null = null;
let toastTimer: number | null = null;

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
let store: NoteStore = localStore(browserStorage());
const runtime = (window as unknown as { claude?: { use(name: string): Promise<unknown> } }).claude;
void serverStore(window.fetch.bind(window)).then((s) => { if (s) store = s; }).catch(() => undefined);
void pageStore(runtime).then((s) => { if (s) store = s; }).catch(() => undefined);

function record(): MatchRecord | null {
  if (!session) return null;
  if (session instanceof OnlineSession) {
    return { build: BUILD, config: null, online: { roomId: session.roomId, side: session.side ?? -1 }, result: session.result, turns: session.turns(), intents: [] };
  }
  return { build: BUILD, config: session.config, result: session.result, turns: session.turns(), intents: session.intents() };
}

async function saveNote(note: Omit<Note, 'record' | 'at'>): Promise<boolean> {
  const r = record();
  if (!r) return false;
  try {
    await store.save({ ...note, at: new Date().toISOString(), record: r });
    toast(`Note saved ${store.where}.`);
    return true;
  } catch {
    toast('Could not save the note.');
    return false;
  }
}

/** Fun 1–5, tags and a sentence: the parts shared by the end-of-match note and a remark. */
function noteFields(): { node: HTMLElement; read: () => { fun?: number; tags: Tag[]; text?: string } } {
  let fun: number | undefined;
  const tags = new Set<Tag>();
  const funRow = el('div', { className: 'row' }, 'Fun:');
  const funButtons = [1, 2, 3, 4, 5].map((n) => {
    const b = el('button', { className: 'choice', onclick: () => { fun = n; funButtons.forEach((x, i) => x.classList.toggle('on', i + 1 === n)); } }, String(n));
    return b;
  });
  funRow.append(...funButtons);
  const tagRow = el('div', { className: 'row' });
  for (const t of TAGS) {
    const b = el('button', { className: 'choice', onclick: () => { if (tags.has(t)) tags.delete(t); else tags.add(t); b.classList.toggle('on', tags.has(t)); } }, t);
    tagRow.append(b);
  }
  const text = el('textarea', { rows: 2, placeholder: 'Anything else? (optional)', className: 'note-text' });
  text.id = 'note-text';
  return {
    node: el('div', { className: 'note' }, funRow, tagRow, text),
    read: () => ({ ...(fun ? { fun } : {}), tags: [...tags], ...(text.value.trim() ? { text: text.value.trim() } : {}) }),
  };
}

function remarkPanel(): void {
  if (!session) return;
  const root = $('remark');
  const fields = noteFields();
  root.replaceChildren(
    el('h1', {}, 'A note about this moment'),
    el('p', {}, `Saved with the match so far, ${store.where}.`),
    fields.node,
    el('div', { className: 'actions' },
      el('button', { onclick: () => { root.hidden = true; } }, 'Cancel'),
      el('button', { className: 'primary', onclick: () => { void saveNote({ kind: 'remark', ...fields.read() }); root.hidden = true; } }, 'Save note'),
    ),
  );
  root.hidden = false;
}

function resize(): void {
  scene.resize(window.innerWidth, window.innerHeight);
  placePanels();
}

/** Panels below the top bar start where it ends: on a narrow screen the bar wraps to more lines. */
function placePanels(): void {
  document.documentElement.style.setProperty('--top', `${$('top').offsetHeight}px`);
}

/** On a touch screen the texts say "tap" and drop keyboard shortcuts. */
const TOUCH = window.matchMedia('(pointer: coarse)').matches;
function forTouch(text: string): string {
  if (!TOUCH) return text;
  return text
    .replace(/ \((?:or )?press E\)/g, '')
    .replace(/,? ?Esc or the card again cancels\./, '. Tap the card again to cancel.')
    .replace(/\bClick/g, 'Tap')
    .replace(/\bclick/g, 'tap');
}

function toast(text: string): void {
  const t = $('toast');
  t.textContent = forTouch(text);
  t.hidden = false;
  if (toastTimer !== null) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 2600);
}

function hint(v: MatchView): string {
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

/** The opponent turn the person has already closed the summary of. */
let summarySeen = -1;
let summaryShown = -1;
let summaryTimer: number | null = null;

/** Shows what the opponent did; it goes away by itself after a few seconds, on a tap, or on the first action. */
function drawSummary(v: MatchView): boolean {
  const box = $('summary');
  const s = v.turn.own && !v.result ? summarizeOpponentTurn(v, names) : null;
  const key = v.events.length > 0 ? v.turn.number[v.side] : -1;
  if (!s || summarySeen === key) { box.hidden = true; return false; }
  const close = (): void => { summarySeen = key; refresh(); };
  if (summaryShown !== key) {
    summaryShown = key;
    if (summaryTimer !== null) clearTimeout(summaryTimer);
    summaryTimer = null;
    const ms = Math.min(6000, 2500 + 900 * s.lines.length);
    // The countdown starts only while the page is in front of the person: in a background tab the
    // summary waits for them.
    const arm = (): void => {
      if (document.hidden) {
        document.addEventListener('visibilitychange', arm, { once: true });
        return;
      }
      if (summaryShown === key) summaryTimer = window.setTimeout(() => { summaryTimer = null; if (summaryShown === key) close(); }, ms);
    };
    arm();
  }
  box.onclick = close;
  box.replaceChildren(el('h3', {}, s.title), el('ul', {}, ...s.lines.map((t) => el('li', {}, t))));
  box.hidden = false;
  return true;
}

function drawBanner(v: MatchView, allDone: boolean): void {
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

function drawSquad(v: MatchView): void {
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
      { className: `unit${input.selected === u.id ? ' selected' : ''}${done ? ' done' : ''}`, onclick: () => handle(clickSquad(v, input, u.id)) },
      el('div', {}, el('div', {}, CLASS_NAMES[u.cls], ' ', ...(u.carrying ? [el('span', { className: 'state carry' }, 'has the core')] : [])), el('div', { className: 'tag' }, status || `move ${k.move} · sight ${k.sight}`)),
      el('div', {}, el('div', { className: 'hp' }, '●'.repeat(Math.max(0, u.hp)) + '○'.repeat(Math.max(0, k.hp - u.hp))), ...(state ? [state] : [])),
    );
    root.append(row);
    if (input.selected === u.id && v.turn.own && canAct(v, u)) {
      const actions: HTMLElement[] = [];
      if (u.carrying) actions.push(el('button', { onclick: () => { input = { ...input, passing: true }; refresh(); } }, 'Pass the core'));
      for (const move of ['shove', 'mark'] as const) {
        if (!specialTargets(v, u, move).length) continue;
        const label = move === 'shove' ? 'Shove an enemy' : 'Mark an enemy';
        actions.push(el('button', { className: input.special === move ? 'on' : '', onclick: () => { input = { ...input, special: input.special === move ? null : move, passing: false }; refresh(); } }, label));
      }
      if (actions.length) root.append(el('div', { className: 'unit-actions' }, ...actions));
    }
  }
  root.append(el('p', { className: 'backend' }, `Renderer: ${scene.backend} · build ${BUILD}`));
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
  if (session instanceof OnlineSession && !session.started) return drawLobby(session);
  if (session instanceof OnlineSession && !boardReady) {
    boardReady = true;
    $('lobby').hidden = true;
    scene.setBoard(session.view());
    hud.hidden = false;
  }
  const v = session.view();
  names.learn(v);
  const own = v.turn.own;
  $('turn').replaceChildren(
    own ? el('span', { className: 'own' }, `Your turn ${v.turn.number[v.side]}`) : el('span', { className: 'enemy' }, `${opponent.name} is playing`),
    el('span', { id: 'clock' }, clockText()),
    ` · turn limit 16 · ${v.variant === 'B' ? 'alarm from turn 9' : 'no alarm'}${v.modifier === 'night' ? ' · night' : ''}`,
  );
  const coreText = (i: 0 | 1): string => {
    const c = v.cores[i];
    const whose = i === v.side ? 'Your core' : 'Enemy core';
    if (c.at === 'pedestal') return `${whose}: safe`;
    if (c.at === 'ground') return `${whose}: on the ground`;
    return `${whose}: carried`;
  };
  $('cores').textContent = `${coreText(v.side)} · ${coreText(v.side === 0 ? 1 : 0)} · cards in deck ${v.deckSize} · ${opponent.name.toLowerCase()}'s hand ${v.opponent.handSize}`;
  const allDone = !!own && own.mustDiscard === 0 && !v.units.some((u) => canAct(v, u));
  const endTurn = $('end-turn') as HTMLButtonElement;
  endTurn.disabled = !own || own.mustDiscard > 0;
  endTurn.classList.toggle('ready', allDone && !v.result);
  $('hint').textContent = forTouch(hint(v));
  placePanels();
  if (drawSummary(v)) $('banner').hidden = true;
  else drawBanner(v, allDone);
  document.body.classList.toggle('card-mode', input.card !== null);
  drawSquad(v);
  drawHand(v);
  drawLog(v);
  const carrying = v.units.some((u) => u.carrying && u.pos);
  scene.update(v, highlights(v, input), input.selected, carrying && !v.result ? v.board.bases[v.side] : []);
  if (v.result) showResult(v);
}

function send(intent: Intent, then?: Intent): void {
  if (session?.isHumanTurn()) summarySeen = session.view().turn.number[session.view().side];
  if (!session) return;
  let r: { ok: true } | { ok: false; error: string } = session.submit(intent);
  if (r.ok && then && !session.result) r = session.submit(then);
  if (!r.ok) toast(ERRORS[r.error] ?? r.error);
  if (intent.type === 'endTurn' && r.ok) input = { ...IDLE, decoyLook: input.decoyLook };
  // A unit with nothing left to do is no longer selected.
  const v = session.view();
  const sel = v.units.find((u) => u.id === input.selected);
  if (sel && !canAct(v, sel)) input = { ...input, selected: null, passing: false };
  refresh();
  if (r.ok && session instanceof Session && !session.isHumanTurn()) runBot();
}

function handle(o: Outcome): void {
  input = o.state;
  if (o.hint) toast(o.hint);
  if (o.intent) send(o.intent, o.then);
  else refresh();
}

function runBot(): void {
  if (botTimer !== null || !(session instanceof Session)) return;
  const step = (): void => {
    botTimer = null;
    if (!(session instanceof Session) || session.result || session.isHumanTurn()) {
      refresh();
      return;
    }
    session.botStep();
    refresh();
    botTimer = window.setTimeout(step, scene.busy ? BOT_STEP_MS + 120 : BOT_STEP_MS);
  };
  botTimer = window.setTimeout(step, BOT_STEP_MS);
}

/** Archives the current match against the bot (once): at its end, or when it is left unfinished. */
function archive(): void {
  if (session instanceof Session) sendRecording(window.fetch.bind(window), session);
}
window.addEventListener('pagehide', archive);

function showResult(v: MatchView): void {
  const r = v.result;
  if (!r) return;
  archive();
  const root = $('result');
  if (!root.hidden) return;
  let again: boolean | undefined;
  const againRow = el('div', { className: 'row' }, 'Play again?');
  const againButtons = [true, false].map((yes) =>
    el('button', { className: 'choice', onclick: () => { again = yes; againButtons.forEach((b, i) => b.classList.toggle('on', i === (yes ? 0 : 1))); } }, yes ? 'Yes, another one' : 'Not now'),
  );
  againRow.append(...againButtons);
  const fields = noteFields();
  const finish = async (next: () => void, save: boolean): Promise<void> => {
    if (save) await saveNote({ kind: 'match', ...(again === undefined ? {} : { again }), ...fields.read() });
    root.hidden = true;
    next();
  };
  const online = session instanceof OnlineSession;
  const toSetup = (): void => { archive(); hud.hidden = true; void leaveOnline(); showSetup($('setup'), last, rng, start, startOnline); };
  root.replaceChildren(
    el('h1', {}, resultText(v, r)),
    el('p', {}, `Ended on turn ${r.turn}. A quick note helps decide what to fix (saved ${store.where}).`),
    againRow,
    fields.node,
    el('div', { className: 'actions' },
      el('button', { onclick: () => void finish(toSetup, false) }, 'Skip note'),
      el('span', { className: 'row' },
        el('button', { onclick: () => void finish(toSetup, true) }, 'Save, change setup'),
        el('button', { className: 'primary', onclick: () => void finish(online ? toSetup : () => start(last), true) }, online ? 'Save, new match' : 'Save, play again'),
      ),
    ),
  );
  window.setTimeout(() => { root.hidden = false; }, 900);
}

function start(c: Choices): void {
  archive();
  void leaveOnline();
  setOpponent(false);
  summarySeen = -1;
  summaryShown = -1;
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

// ---------------------------------------------------------------- online

const onlineEvents = {
  change: () => refresh(),
  refused: (error: string) => { toast(ERRORS[error] ?? error); refresh(); },
  closed: () => {
    if (session instanceof OnlineSession && !session.result) toast('The connection to the match was lost.');
  },
};

async function leaveOnline(): Promise<void> {
  if (!(session instanceof OnlineSession)) return;
  const s = session;
  session = null;
  boardReady = false;
  history.replaceState(null, '', location.pathname);
  await s.leave().catch(() => undefined);
}

/** Creates a match against a person (no id) or joins one by its link (id). */
async function startOnline(c: Choices, roomId?: string): Promise<void> {
  archive();
  await leaveOnline();
  if (botTimer !== null) clearTimeout(botTimer);
  botTimer = null;
  setOpponent(true);
  summarySeen = -1;
  summaryShown = -1;
  last = c;
  input = IDLE;
  names = new Names();
  boardReady = false;
  $('lobby').hidden = false;
  $('lobby').replaceChildren(el('p', {}, 'Connecting…'));
  try {
    const loadout = { squad: c.squad, deck: c.deck };
    session = roomId ? await OnlineSession.join(roomId, loadout, onlineEvents) : await OnlineSession.create(c.map, c.night ? 'night' : 'none', loadout, onlineEvents);
    history.replaceState(null, '', `?match=${session.roomId}`);
    refresh();
  } catch {
    $('lobby').replaceChildren(
      el('h1', {}, 'Could not reach the match'),
      el('p', {}, roomId ? 'The link may be old, or the match is full.' : 'The match server did not answer.'),
      el('div', { className: 'actions' }, el('span'), el('button', { className: 'primary', onclick: () => { $('lobby').hidden = true; history.replaceState(null, '', location.pathname); showSetup($('setup'), last, rng, start, startOnline); } }, 'Back')),
    );
  }
}

function drawLobby(s: OnlineSession): void {
  const root = $('lobby');
  root.hidden = false;
  const link = `${location.origin}${location.pathname}?match=${s.roomId}`;
  const copy = el('button', { className: 'primary', onclick: () => { void navigator.clipboard?.writeText(link).then(() => toast('Link copied.')); } }, 'Copy link');
  const share = typeof navigator.share === 'function'
    ? [el('button', { onclick: () => { void navigator.share({ title: 'CoreHeist', text: 'Play a match of CoreHeist with me', url: link }).catch(() => undefined); } }, 'Share')]
    : [];
  root.replaceChildren(
    el('h1', {}, s.lobby.seats < 2 ? 'Waiting for your opponent' : 'Waiting for the setups'),
    el('p', {}, s.lobby.seats < 2 ? 'Send this link to the person you want to play against. The match starts when they open it and pick their squad.' : 'Both players are here. The match starts when both squads are ready.'),
    el('input', { className: 'link', readOnly: true, value: link, onclick: (e: Event) => (e.target as HTMLInputElement).select() }),
    el('p', {}, `Map: ${s.map ? mapName(s.map) : '…'}${s.modifier === 'night' ? ', at night' : ''} · each turn lasts 30 seconds. If you lose the connection, you have 2 minutes in all to come back.`),
    el('div', { className: 'actions' }, el('button', { onclick: () => { void leaveOnline(); root.hidden = true; showSetup($('setup'), last, rng, start, startOnline); } }, 'Cancel'), el('span', { className: 'row' }, ...share, copy)),
  );
}

function clockText(): string {
  if (!(session instanceof OnlineSession) || !session.clock || session.result) return '';
  if (session.opponentAwayUntil !== null) {
    const s = Math.max(0, Math.ceil((session.opponentAwayUntil - Date.now()) / 1000));
    return ` · ${opponent.name.toLowerCase()} is disconnected: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} to come back, or you win`;
  }
  if (session.clock.paused) return ` · ${Math.ceil(session.clock.paused.ms / 1000)}s, paused`;
  const left = Math.max(0, Math.ceil((session.clock.endsAt - Date.now()) / 1000));
  return ` · ${left}s`;
}

window.setInterval(() => {
  const c = document.getElementById('clock');
  if (!c || !(session instanceof OnlineSession)) return;
  c.textContent = clockText();
  const left = session.clock ? session.clock.endsAt - Date.now() : Infinity;
  c.classList.toggle('low', left < 10_000 && session.isHumanTurn());
}, 250);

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
        'Low obstacles (sand-coloured crates with a bright rim) can be climbed; the tall dark blocks are walls. Climbing costs two steps. From up there a unit sees 2 tiles farther and over walls, and enemies see it over walls too.',
        'Leap: a unit that starts on high ground can jump down up to 2 tiles (orange) instead of moving; its attack right after counts as a surprise. Click an enemy in reach to leap and strike.',
        'Terminals (glowing cyan tiles): each of your units standing on one at the end of your turn draws you a card.',
        'Runner: slips through enemies (it costs one extra step each, and not while carrying the core).',
        'Guardian: instead of attacking, shoves an adjacent enemy one tile back. A shoved carrier drops the core.',
        'Scout: once per turn, for free, marks an enemy it sees. Your attacks on that enemy this turn are surprise attacks (+1).',
      ].map((t) => el('li', {}, t)),
    ),
    el('div', { className: 'actions' }, el('span'), el('button', { className: 'primary', onclick: () => { root.hidden = true; } }, 'Close')),
  );
  root.hidden = false;
}

// ---------------------------------------------------------------- wiring

// A tap or a left click picks a tile; a drag or a second finger moves the camera instead.
const pointers = new Set<number>();
let down: { x: number; y: number; id: number } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  pointers.add(e.pointerId);
  down = e.button === 0 && pointers.size === 1 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
});
const lift = (e: PointerEvent): void => { pointers.delete(e.pointerId); };
canvas.addEventListener('pointercancel', (e) => { lift(e); down = null; });
canvas.addEventListener('pointerup', (e) => {
  lift(e);
  const start = down;
  down = null;
  if (e.button !== 0 || !start || start.id !== e.pointerId || !session) return;
  if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > (e.pointerType === 'touch' ? 12 : 6)) return;
  const p = scene.pick(e.clientX, e.clientY);
  if (p) clickAt(p);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') scene.setHover(session ? scene.pick(e.clientX, e.clientY) : null);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (!session || e.target instanceof HTMLTextAreaElement) return;
  if (e.key === 'Escape') { input = { ...IDLE, decoyLook: input.decoyLook }; refresh(); }
  if ((e.key === 'e' || e.key === 'E') && session.isHumanTurn()) send({ type: 'endTurn' });
});
$('end-turn').addEventListener('click', () => send({ type: 'endTurn' }));
$('banner').addEventListener('click', () => {
  if (session?.isHumanTurn() && $('banner').classList.contains('done')) send({ type: 'endTurn' });
});
$('rules-btn').addEventListener('click', rulesPanel);
document.querySelector('#log h3')?.addEventListener('click', () => $('log').classList.toggle('open'));
$('note-btn').addEventListener('click', remarkPanel);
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
      screenOf: (x: number, y: number) => { x: number; y: number };
    };
  }
}
window.coreheist = {
  view: () => (!session || (session instanceof OnlineSession && !session.started) ? null : session.view()),
  click: (x, y) => clickAt({ x, y }),
  endTurn: () => send({ type: 'endTurn' }),
  backend: () => scene.backend,
  screenOf: (x, y) => scene.screenOf({ x, y }),
};

resize();
await scene.init();
const joinId = new URLSearchParams(location.search).get('match');
const resumed = await OnlineSession.resume(onlineEvents).catch(() => null);
if (resumed) {
  setOpponent(true);
  session = resumed;
  refresh();
} else {
  showSetup($('setup'), last, rng, start, startOnline, joinId ?? undefined);
}
