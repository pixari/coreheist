import 'virtual:tokens.css';
import '../ui/fonts.ts';
import { h, render } from 'preact';
import type { Intent, MatchView, Pos } from '@coreheist/rules';
import { Random } from '@coreheist/sim';
import { canAct, clickCard, clickSquad, clickTile, ERRORS, highlights, IDLE } from '../match/input.ts';
import type { InputState, Outcome } from '../match/input.ts';
import { BoardScene } from '../board/scene.ts';
import { $, el, forTouch } from '../ui/dom.ts';
import { drawBanner, drawHand, drawHint, drawLog, drawSquad, drawTop, drawUnitActions } from '../screens/match/hud.ts';
import { noteFields } from '../screens/panels.ts';
import { Session } from '../match/session.ts';
import { OnlineSession } from '../match/online.ts';
import { effect, signal } from '@preact/signals';
import { randomDeck, randomSquad } from '@coreheist/sim';
import { mapName, newMap, parseChoices, randomChoices, sortDeck, toConfig } from '../match/choices.ts';
import type { Choices } from '../match/choices.ts';
import { Names, opponent, outcome, resultText, setOpponent, summarizeOpponentTurn } from '../match/text.ts';
import { BUILD } from '../platform/build.ts';
import { sendRecording } from '../match/recordings.ts';
import { localStore, pageStore, serverStore } from '../match/notes.ts';
import type { MatchRecord, Note, NoteStore } from '../match/notes.ts';
import { readJson, writeJson } from '../platform/storage.ts';
import type { Mode } from '../screens/home/Home.tsx';
import type { LobbyState } from '../screens/lobby/Lobby.tsx';
import type { NoteDraft } from '../screens/note/NoteForm.tsx';
import { App } from './App.tsx';
import { createRouter } from './router.ts';
import type { Route } from './router.ts';
import { Shell } from './Shell.tsx';
import type { Ending, ShellActions, ShellModel } from './Shell.tsx';

const BOT_STEP_MS = 380;
const CHOICES_KEY = 'coreheist.choices';

const canvas = $<HTMLCanvasElement>('board');
const hud = $('hud');
const rng = new Random((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0);

const scene = new BoardScene(canvas);
let session: Session | OnlineSession | null = null;
/** Whether the board was built for the current online match. */
let boardReady = false;
let input: InputState = IDLE;
let names = new Names();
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

// ---------------------------------------------------------------- screens

const joinParam = new URLSearchParams(location.search).get('match');
const model: ShellModel = {
  router: createRouter(window.history, window),
  choices: signal<Choices>(parseChoices(readJson(CHOICES_KEY)) ?? randomChoices(rng)),
  mode: signal<Mode>('bot'),
  invite: signal<string | null>(joinParam),
  lobby: signal<LobbyState>({ phase: 'connecting', joining: false }),
  ending: signal<Ending | null>(null),
  toast: signal<string | null>(null),
  where: signal(store.where),
  inMatch: signal(false),
};
const { router } = model;
effect(() => writeJson(CHOICES_KEY, model.choices.value));
/** A running match is not left by a swipe back: only by its menu, or when it has ended. */
router.guard = (from) => {
  if (from.name !== 'match' || !session || session.result) return true;
  toast('To leave the match, use the menu.');
  return false;
};
effect(() => {
  const name = router.route.value.name;
  // The HUD shows under the screens that sit on a running match (the rules, the result).
  hud.hidden = !model.inMatch.value || (name !== 'match' && name !== 'rules' && name !== 'result');
  scene.backdrop = name !== 'match';
  if (!hud.hidden) placePanels();
});

/** Opens the match screen: on top of the menu, or in place of a lobby, result or another match. */
function toMatch(): void {
  const to: Route = { name: 'match' };
  if (router.route.value.name === 'home') router.go(to);
  else router.replace(to);
}

/** Back to the menu after a match or a lobby: the match is left and the board cleared of it. */
function toHome(): void {
  archive();
  void leaveOnline();
  session = null;
  model.inMatch.value = false;
  model.ending.value = null;
  if (botTimer !== null) clearTimeout(botTimer);
  botTimer = null;
  if (router.route.value.name === 'home') return;
  router.back();
}

const actions: ShellActions = {
  play: () => {
    const c = model.choices.value;
    const invite = model.invite.value;
    if (invite) void startOnline(c, invite);
    else if (model.mode.value === 'friend') void startOnline(c);
    else start(c);
  },
  randomize: (tab) => {
    const c = model.choices.value;
    model.choices.value = tab === 'squad' ? { ...c, squad: randomSquad(rng) } : { ...c, deck: sortDeck(randomDeck(rng)) };
  },
  newMap: () => { model.choices.value = { ...model.choices.value, map: newMap(rng, model.choices.value.map) }; },
  cancelLobby: () => {
    model.invite.value = null;
    toHome();
  },
  copyLink: () => {
    const l = model.lobby.value;
    if (l.phase !== 'waiting') return;
    void navigator.clipboard?.writeText(l.link).then(() => toast('Link copied.'), () => toast('Copy did not work: select the link and copy it.'));
  },
  share: typeof navigator.share === 'function'
    ? () => {
      const l = model.lobby.value;
      if (l.phase === 'waiting') void navigator.share({ title: 'CoreHeist', text: 'Play a match of CoreHeist with me', url: l.link }).catch(() => undefined);
    }
    : undefined,
  finish: (again, note) => void finish(again, note),
};

render(h(App, null, h(Shell, { model, actions })), $('app'));

const runtime = (window as unknown as { claude?: { use(name: string): Promise<unknown> } }).claude;
const useStore = (s: NoteStore | null): void => {
  if (!s) return;
  store = s;
  model.where.value = s.where;
};
void serverStore(window.fetch.bind(window)).then(useStore).catch(() => undefined);
void pageStore(runtime).then(useStore).catch(() => undefined);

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

/**
 * Panels below the top bar start where it ends, and the board is framed between the top bar and the
 * dock (plus room for the hint line), so the bars never hide it.
 */
function placePanels(): void {
  const top = $('top').getBoundingClientRect().bottom;
  document.documentElement.style.setProperty('--top', `${top}px`);
  if (hud.hidden) return;
  const dock = $('dock').getBoundingClientRect().top;
  scene.setInsets(top, window.innerHeight - dock + 44);
}

function toast(text: string): void {
  if (toastTimer !== null) clearTimeout(toastTimer);
  if (router.route.value.name !== 'match') {
    model.toast.value = text;
    toastTimer = window.setTimeout(() => { model.toast.value = null; }, 2600);
    return;
  }
  const t = $('toast');
  t.textContent = forTouch(text);
  t.hidden = false;
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 2600);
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

function refresh(): void {
  if (!session) return;
  if (session instanceof OnlineSession && !session.started) return drawLobby(session);
  if (session instanceof OnlineSession && !boardReady) {
    boardReady = true;
    model.invite.value = null;
    scene.setBoard(session.view());
    model.inMatch.value = true;
    toMatch();
  }
  const v = session.view();
  names.learn(v);
  const own = v.turn.own;
  drawTop(v);
  const allDone = !!own && own.mustDiscard === 0 && !v.units.some((u) => canAct(v, u));
  const endTurn = $('end-turn') as HTMLButtonElement;
  endTurn.disabled = !own || own.mustDiscard > 0;
  endTurn.classList.toggle('ready', allDone && !v.result);
  drawHint(v, input);
  if (drawSummary(v)) $('banner').hidden = true;
  else drawBanner(v, input, allDone);
  document.body.classList.toggle('card-mode', input.card !== null);
  const set = (next: InputState): void => { input = next; refresh(); };
  drawSquad(v, input, (id) => handle(clickSquad(v, input, id)));
  drawUnitActions(v, input, set);
  drawHand(v, input, (card) => handle(clickCard(v, input, card)), set);
  drawLog(v, names);
  $('menu-info').textContent = `Renderer: ${scene.backend} · build ${BUILD}`;
  placePanels();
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

/** The match is over: the result screen comes up after a moment, so the last move can be seen. */
function showResult(v: MatchView): void {
  const r = v.result;
  if (!r || model.ending.value) return;
  archive();
  model.ending.value = { outcome: outcome(v, r), sentence: resultText(v, r), turn: r.turn, online: session instanceof OnlineSession };
  window.setTimeout(() => { if (model.ending.value && router.route.value.name === 'match') router.replace({ name: 'result' }); }, 900);
}

/** Leaves the result screen: saves the note if there is one, then a new match or the menu. */
async function finish(again: boolean, note: NoteDraft): Promise<void> {
  // Always saved: even an empty note records the match and whether the person played again.
  const text = note.text?.trim();
  await saveNote({ kind: 'match', again, ...(note.fun ? { fun: note.fun } : {}), tags: [...note.tags], ...(text ? { text } : {}) });
  const online = session instanceof OnlineSession;
  if (!again) return toHome();
  if (online) void startOnline(model.choices.value);
  else start(model.choices.value);
}

function start(c: Choices): void {
  archive();
  void leaveOnline();
  setOpponent(false);
  summarySeen = -1;
  summaryShown = -1;
  model.ending.value = null;
  if (botTimer !== null) clearTimeout(botTimer);
  botTimer = null;
  session = new Session(toConfig(c, rng));
  input = IDLE;
  names = new Names();
  scene.setBoard(session.view());
  model.inMatch.value = true;
  toMatch();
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
  model.ending.value = null;
  model.inMatch.value = false;
  input = IDLE;
  names = new Names();
  boardReady = false;
  model.lobby.value = { phase: 'connecting', joining: !!roomId };
  const to: Route = { name: 'lobby' };
  if (router.route.value.name === 'home') router.go(to);
  else router.replace(to);
  try {
    const loadout = { squad: c.squad, deck: c.deck };
    session = roomId ? await OnlineSession.join(roomId, loadout, onlineEvents) : await OnlineSession.create(c.map, c.night ? 'night' : 'none', loadout, onlineEvents);
    history.replaceState(null, '', `?match=${session.roomId}`);
    refresh();
  } catch {
    model.lobby.value = { phase: 'failed', joining: !!roomId };
  }
}

function drawLobby(s: OnlineSession): void {
  const link = `${location.origin}${location.pathname}?match=${s.roomId}`;
  model.lobby.value = { phase: 'waiting', link, seats: s.lobby.seats, map: s.map ? mapName(s.map) : null, night: s.modifier === 'night' };
  if (router.route.value.name !== 'lobby') router.go({ name: 'lobby' });
}

function clockText(): string {
  if (!(session instanceof OnlineSession) || !session.clock || session.result) return '';
  if (session.opponentAwayUntil !== null) {
    const s = Math.max(0, Math.ceil((session.opponentAwayUntil - Date.now()) / 1000));
    return `${opponent.name} away: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} to come back, or you win`;
  }
  if (session.clock.paused) return `${Math.ceil(session.clock.paused.ms / 1000)}s · paused`;
  const left = Math.max(0, Math.ceil((session.clock.endsAt - Date.now()) / 1000));
  return `${left}s`;
}

window.setInterval(() => {
  const c = document.getElementById('clock');
  if (!c || !(session instanceof OnlineSession)) return;
  c.textContent = clockText();
  c.hidden = c.textContent === '';
  const left = session.clock ? session.clock.endsAt - Date.now() : Infinity;
  c.classList.toggle('low', left < 10_000 && session.isHumanTurn());
}, 250);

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
/** Keyboard: the camera, the squad and the turn (also listed in the rules panel). */
const STEP = Math.PI / 16;
window.addEventListener('keydown', (e) => {
  if (!session || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  const camera: Record<string, () => void> = {
    arrowleft: () => scene.rotateBy(STEP), arrowright: () => scene.rotateBy(-STEP), q: () => scene.rotateBy(STEP), w: () => scene.rotateBy(-STEP),
    arrowup: () => scene.tiltBy(-STEP / 2), arrowdown: () => scene.tiltBy(STEP / 2),
    '+': () => scene.zoomBy(0.85), '=': () => scene.zoomBy(0.85), '-': () => scene.zoomBy(1 / 0.85), r: () => scene.resetView(),
  };
  const move = camera[key];
  if (move) { e.preventDefault(); move(); return; }
  if (key === 'escape') { input = { ...IDLE, decoyLook: input.decoyLook }; refresh(); }
  if (key === 'e' && session.isHumanTurn()) send({ type: 'endTurn' });
  if (key === '1' || key === '2' || key === '3') {
    const unit = session.view().units[Number(key) - 1];
    if (unit && session.isHumanTurn()) handle(clickSquad(session.view(), input, unit.id));
  }
});
$('end-turn').addEventListener('click', () => send({ type: 'endTurn' }));
$('banner').addEventListener('click', () => {
  if (session?.isHumanTurn() && $('banner').classList.contains('done')) send({ type: 'endTurn' });
});
const menu = (open: boolean): void => {
  $('menu').hidden = !open;
  $('menu-btn').setAttribute('aria-expanded', String(open));
};
$('menu-btn').addEventListener('click', () => menu($('menu').hidden !== false));
$('rules-btn').addEventListener('click', () => { menu(false); router.go({ name: 'rules' }); });
$('leave-btn').addEventListener('click', () => { menu(false); toHome(); });
$('note-btn').addEventListener('click', () => { menu(false); remarkPanel(); });
$('log-btn').addEventListener('click', () => { menu(false); $('log').classList.toggle('open'); });
$('log').addEventListener('click', () => $('log').classList.remove('open'));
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
/**
 * Outside a match the board shows the chosen map with your squad at its base, behind the screens,
 * so the menu is a look at the match to come.
 */
let previewKey = '';
effect(() => {
  if (model.inMatch.value) { previewKey = ''; return; }
  const c = model.choices.value;
  const key = `${c.map}|${c.night}|${c.squad.join()}`;
  if (key === previewKey) return;
  previewKey = key;
  const v = new Session(toConfig(c, new Random(1))).view();
  scene.setBoard(v);
  scene.update(v, highlights(v, IDLE), null, []);
});

const resumed = await OnlineSession.resume(onlineEvents).catch(() => null);
if (resumed) {
  setOpponent(true);
  session = resumed;
  refresh();
}
