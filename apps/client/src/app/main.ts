import 'virtual:tokens.css';
import '../ui/fonts.ts';
import { h, render } from 'preact';
import { callsign, CALLSIGN_COUNT, isCallsign } from '@coreheist/rules';
import type { Intent, MatchView, Pos } from '@coreheist/rules';
import { Random } from '@coreheist/sim';
import { canAct, clickCard, clickSquad, clickTile, ERRORS, highlights, IDLE, previewAt } from '../match/input.ts';
import type { InputState, Outcome } from '../match/input.ts';
import { coach } from '../match/coach.ts';
import { cuesFor, intensityOf } from '../match/sounds.ts';
import { matchStats } from '../match/stats.ts';
import { IMPACT_MS, STEP_MS } from '../board/moments.ts';
import { Audio } from '../platform/audio.ts';
import { buzz } from '../platform/haptics.ts';
import type { SoundSettings } from '../platform/audio.ts';
import { TOKENS } from '../ui/index.ts';
import { BoardScene } from '../board/scene.ts';
import { Session } from '../match/session.ts';
import { OnlineSession } from '../match/online.ts';
import { computed, effect, signal, untracked } from '@preact/signals';
import { randomDeck, randomSquad } from '@coreheist/sim';
import { mapName, newMap, parseChoices, randomChoices, sortDeck, toConfig } from '../match/choices.ts';
import type { Choices } from '../match/choices.ts';
import { describeEvents, Names, opponent, outcome, resultText, setOpponent, SIGNAL_TEXT, summarizeOpponentTurn } from '../match/text.ts';
import { BUILD } from '../platform/build.ts';
import { Tally } from '../match/tally.ts';
import { track } from '../platform/analytics.ts';
import { sendRecording } from '../match/recordings.ts';
import { EMPTY_FEEDBACK, localStore, pageStore, serverStore, toFeedback } from '../match/notes.ts';
import type { FeedbackDraft, MatchRecord, Note, NoteStore } from '../match/notes.ts';
import { readJson, writeJson } from '../platform/storage.ts';
import { accountApi } from '../platform/account.ts';
import { passkeyDevice, passkeysSupported } from '../platform/passkeys.ts';
import { Search } from '../match/search.ts';
import { historyApi } from '../match/history.ts';
import { changeText, countsText, ratingText } from '../match/rating.ts';
import type { Mode } from '../screens/home/Home.tsx';
import type { LobbyState } from '../screens/lobby/Lobby.tsx';
import type { NoteDraft } from '../screens/note/NoteForm.tsx';
import { App } from './App.tsx';
import { createAccount } from './account.ts';
import { createHistory } from './history.ts';
import { createRouter } from './router.ts';
import type { Route } from './router.ts';
import { Shell } from './Shell.tsx';
import type { Ending, ShellActions, ShellModel } from './Shell.tsx';
import type { Duel } from '../screens/result/Result.tsx';
import type { HudState, MatchActions, MatchClock } from '../screens/match/MatchScreen.tsx';

const BOT_STEP_MS = 380;
const CHOICES_KEY = 'coreheist.choices';
const SOUND_KEY = 'coreheist.sound';
const CALLSIGN_KEY = 'coreheist.callsign';
const COUNTED_KEY = 'coreheist.counted';
const SIGNALS_MUTED_KEY = 'coreheist.signalsMuted';
/** How long a quick signal stays under the top bar, in ms. */
const SIGNAL_MS = 3500;

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const canvas = $('board') as HTMLCanvasElement;
const rng = new Random((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0);

const scene = new BoardScene(canvas);
let session: Session | OnlineSession | null = null;
const tally = new Tally(track, {
  get: () => readJson(COUNTED_KEY, tabStorage()) === true,
  set: (started) => writeJson(COUNTED_KEY, started, tabStorage()),
});
/** Whether the board was built for the current online match. */
let boardReady = false;
let input: InputState = IDLE;
let names = new Names();
let botTimer: number | null = null;
let toastTimer: number | null = null;
/** The board's last framing around the match screen's bars, so it is set only when it changes. */
let insets = '';
/** The last pointer was a finger (or a pen): a tap on the board previews, a second tap acts. */
let touch = window.matchMedia('(pointer: coarse)').matches;

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
/** Lasts as long as the tab: what must survive a reload and nothing more. */
function tabStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
let store: NoteStore = localStore(browserStorage());

// ---------------------------------------------------------------- screens

const joinParam = new URLSearchParams(location.search).get('match');
/** Who sent the invite: shown only if it is a call sign the shared list makes. */
const fromParam = new URLSearchParams(location.search).get('from');
/** The call sign of this device, for a guest. */
const deviceName = signal<string>(((v) => (isCallsign(v) ? v : newCallsign()))(readJson(CALLSIGN_KEY)));
const account = createAccount(accountApi(window.fetch.bind(window), passkeyDevice), () => deviceName.value, toast);
const matchHistory = createHistory(historyApi((url) => window.fetch(url)), account.signedOut);
const model: ShellModel = {
  router: createRouter(window.history, window),
  choices: signal<Choices>(parseChoices(readJson(CHOICES_KEY)) ?? randomChoices(rng)),
  mode: signal<Mode>('bot'),
  invite: signal<string | null>(joinParam),
  inviter: signal<string | null>(joinParam && isCallsign(fromParam) ? fromParam : null),
  lobby: signal<LobbyState>({ phase: 'connecting', joining: false }),
  ending: signal<Ending | null>(null),
  toast: signal<string | null>(null),
  where: signal(store.where),
  feedback: signal<FeedbackDraft>(EMPTY_FEEDBACK),
  inMatch: signal(false),
  hud: signal<HudState | null>(null),
  clock: signal<MatchClock>({ seconds: null, note: null }),
  sound: signal<SoundSettings>(parseSound(readJson(SOUND_KEY))),
  duel: signal<Duel | null>(null),
  callsign: computed(() => account.model.current.value?.name ?? deviceName.value),
  account: account.model,
  history: matchHistory.state,
  passkeys: passkeysSupported(),
};
const { router } = model;
// Read again at every visit, and when another account signs in.
effect(() => {
  if (router.route.value.name === 'history' && account.model.current.value) untracked(() => void matchHistory.open());
});
effect(() => writeJson(CHOICES_KEY, model.choices.value));
effect(() => writeJson(CALLSIGN_KEY, deviceName.value));

/** A fresh call sign, from the shared list. */
function newCallsign(): string {
  return callsign(Math.floor(Math.random() * CALLSIGN_COUNT));
}

// ---------------------------------------------------------------- sound

/** Effects and soundtrack, on unless the person turned them off on this device. */
function parseSound(raw: unknown): SoundSettings {
  const o = (raw ?? {}) as Partial<Record<keyof SoundSettings, unknown>>;
  return { effects: o.effects !== false, music: o.music !== false };
}
const audio = new Audio(model.sound.value);
effect(() => {
  const s = model.sound.value;
  writeJson(SOUND_KEY, s);
  audio.settings = s;
});
// A browser plays sound only after a gesture: the first tap or key unlocks it. Every button ticks.
for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => audio.unlock(), { capture: true });
document.addEventListener('click', (e) => {
  if (e.target instanceof Element && e.target.closest('#app button')) audio.play('tap');
}, { capture: true });
document.addEventListener('visibilitychange', () => audio.setHidden(document.hidden));
/** The opponent's quick signals are muted on this device. */
let signalsMuted = readJson(SIGNALS_MUTED_KEY) === true;
/** When the last quick signal that was heard came. */
let signalHeard = 0;
let signalTimer: number | null = null;

/** The quick signal to show now, if any; plays the opponent's once and redraws when it should go. */
function signals(): HudState['signals'] {
  if (!(session instanceof OnlineSession) || session.side === null) return null;
  const sig = session.signal;
  const mine = !!sig && sig.side === session.side;
  const live = !!sig && Date.now() - sig.at < SIGNAL_MS && (mine || !signalsMuted);
  if (sig && live && sig.at !== signalHeard) {
    signalHeard = sig.at;
    if (!mine) {
      audio.play('signal');
      buzz('signal', model.sound.value.effects);
    }
    if (signalTimer !== null) clearTimeout(signalTimer);
    signalTimer = window.setTimeout(() => { signalTimer = null; refresh(); }, SIGNAL_MS + 50);
  }
  return {
    shown: sig && live ? { mine, from: mine ? 'You:' : `${opponent.name}:`, text: SIGNAL_TEXT[sig.id], key: sig.at } : null,
    muted: signalsMuted,
  };
}

/** Whether this match's face-off has been shown; a match resumed after a reload skips it. */
let introSeen = false;
/** Where the current match is played, in words, for the face-off. */
let matchWhere = '';

/** Which moment buzzes when several happen at once: the first of these present. */
const BUZZ_ORDER = ['win', 'lose', 'alarm', 'mine', 'down', 'critical', 'pickup', 'turn'] as const;

/** The tab's own title; while the page is hidden it can call the person back ("Your turn"). */
const TITLE = document.title;
function callBack(what: string): void {
  document.title = `● ${what} · ${TITLE}`;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = TITLE; });

/** How many of the view's events have been heard. */
let heard = 0;

/** Plays what happened since the last look at the view, and sets the soundtrack's tension. */
function listen(v: MatchView): void {
  if (heard > v.events.length) heard = 0;
  const cues = cuesFor(v, v.events.slice(heard), { step: STEP_MS / 1000, impact: IMPACT_MS / 1000 });
  for (const c of cues) audio.play(c.sound, c.delay);
  // One buzz per batch, for its strongest moment, and only for what happened now (not a whole log on resume).
  const strongest = BUZZ_ORDER.find((s) => cues.some((c) => c.sound === s));
  if (strongest && heard > 0) buzz(strongest, model.sound.value.effects);
  if (cues.some((c) => c.sound === 'turn') && document.hidden) callBack('Your turn');
  heard = v.events.length;
  audio.intensity = intensityOf(v);
}
/** A running match is not left by a swipe back: only by its menu, or when it has ended. */
router.guard = (from) => {
  if (from.name !== 'match' || !session || session.result) return true;
  toast('To leave the match, use the menu.');
  return false;
};
effect(() => {
  scene.backdrop = router.route.value.name !== 'match';
  if (scene.backdrop) frameBehindScreen();
});

/** Behind a screen on a wide window the board is framed beside the screen's panel, not under it. */
function frameBehindScreen(): void {
  insets = '';
  const wide = window.innerWidth >= TOKENS.wide.from;
  scene.setInsets(0, 0, wide ? TOKENS.wide.panel + 2 * TOKENS.wide.edge : 0, 0);
}

/** Opens the match screen: on top of the menu, or in place of a lobby, result or another match. */
function toMatch(): void {
  const to: Route = { name: 'match' };
  if (router.route.value.name === 'home') router.go(to);
  else router.replace(to);
}

/** Back to the menu after a match or a lobby: the match is left and the board cleared of it. */
function toHome(): void {
  joining++;
  stopSearch();
  archive();
  void leaveOnline();
  session = null;
  model.inMatch.value = false;
  model.hud.value = null;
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
    else if (model.mode.value === 'find') search();
    else start(c);
  },
  randomize: (tab) => {
    const c = model.choices.value;
    model.choices.value = tab === 'squad' ? { ...c, squad: randomSquad(rng) } : { ...c, deck: sortDeck(randomDeck(rng)) };
  },
  newMap: () => { model.choices.value = { ...model.choices.value, map: newMap(rng, model.choices.value.map) }; },
  search: () => search(),
  playBot: () => start(model.choices.value),
  cancelLobby: () => {
    model.invite.value = null;
    toHome();
  },
  copyLink: () => {
    const l = model.lobby.value;
    if (l.phase !== 'waiting' || l.link === null) return;
    void navigator.clipboard?.writeText(l.link).then(() => toast('Link copied.'), () => toast('Copy did not work: select the link and copy it.'));
  },
  share: typeof navigator.share === 'function'
    ? () => {
      const l = model.lobby.value;
      if (l.phase === 'waiting' && l.link !== null) void navigator.share({ title: 'CoreHeist', text: `${l.you} challenges you to CoreHeist: steal their core, bring it home.`, url: l.link }).catch(() => undefined);
    }
    : undefined,
  finish: (again, note) => void finish(again, note),
  rematch: (note) => void rematch(note),
  sendFeedback,
  newCallsign: () => {
    if (account.model.current.value) void account.rename();
    else deviceName.value = newCallsign();
  },
  account: account.actions,
  moreHistory: () => void matchHistory.more(),
  build: BUILD,
  match: matchActions(),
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

/** Feedback counts as sent only when it left this device; a server missed at start-up is tried again. */
async function sendFeedback(): Promise<boolean> {
  const draft = model.feedback.value;
  if (!store.delivers) useStore(await serverStore(window.fetch.bind(window)));
  if (!store.delivers) return false;
  const device = { width: window.innerWidth, height: window.innerHeight, touch: window.matchMedia('(pointer: coarse)').matches, browser: navigator.userAgent };
  try {
    await store.save(toFeedback(draft, new Date().toISOString(), BUILD, device));
  } catch {
    return false;
  }
  model.feedback.value = EMPTY_FEEDBACK;
  return true;
}

function resize(): void {
  scene.resize(window.innerWidth, window.innerHeight);
  if (scene.backdrop) frameBehindScreen();
  refresh();
}

/** The board is framed between the top bar and the dock (plus room for the coach line), so the bars never hide it. */
function layout(top: number, dock: number): void {
  const key = `${Math.round(top)}|${Math.round(dock)}|${window.innerHeight}`;
  if (key === insets) return;
  insets = key;
  scene.setInsets(top, window.innerHeight - dock + 44);
}

function toast(text: string): void {
  if (toastTimer !== null) clearTimeout(toastTimer);
  model.toast.value = touch ? text.replace(/\bClick/g, 'Tap').replace(/\bclick/g, 'tap') : text;
  toastTimer = window.setTimeout(() => { model.toast.value = null; }, 2600);
}

/** The opponent turn the person has already closed the summary of. */
let summarySeen = -1;
let summaryShown = -1;
let summaryTimer: number | null = null;

/** What the opponent did; it goes away by itself after a few seconds, on a tap, or on the first action. */
function summary(v: MatchView): HudState['summary'] {
  const s = v.turn.own && !v.result ? summarizeOpponentTurn(v, names) : null;
  const key = v.events.length > 0 ? v.turn.number[v.side] : -1;
  if (!s || summarySeen === key) return null;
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
      if (summaryShown === key) summaryTimer = window.setTimeout(() => { summaryTimer = null; if (summaryShown === key) closeSummary(); }, ms);
    };
    arm();
  }
  return s;
}

function closeSummary(): void {
  const v = session?.view();
  if (v) summarySeen = v.events.length > 0 ? v.turn.number[v.side] : -1;
  refresh();
}

function refresh(): void {
  if (!session) return;
  if (session instanceof OnlineSession) {
    setOpponent(true, session.opponentName);
    model.duel.value = session.result && session.side !== null
      ? {
          you: model.callsign.value,
          them: session.opponentName ?? 'Opponent',
          ...ratings(session),
          move: move(session),
          open: session.opponentConnected,
          asked: { you: session.rematch[session.side], them: session.rematch[1 - session.side] === true },
        }
      : null;
  }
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
  const allDone = !!own && own.mustDiscard === 0 && !v.units.some((u) => canAct(v, u));
  model.hud.value = {
    view: v,
    input,
    coach: coach(v, input, touch, allDone),
    allDone,
    summary: summary(v),
    log: describeEvents(v, v.events, names).slice(-60),
    info: `Renderer: ${scene.backend} · build ${BUILD}`,
    players: {
      you: model.callsign.value,
      them: session instanceof OnlineSession ? (session.opponentName ?? 'Opponent') : 'Bot',
      ...(session instanceof OnlineSession ? { ...ratings(session), stake: countsText(session.counts) } : {}),
      where: session instanceof OnlineSession && session.map ? `${mapName(session.map)} · ${session.modifier === 'night' ? 'Night' : 'Day'}` : matchWhere,
    },
    intro: !introSeen && !v.result && Math.max(...v.turn.number) <= 1,
    signals: signals(),
  };
  const carrying = v.units.some((u) => u.carrying && u.pos);
  scene.update(v, highlights(v, input), input.selected, carrying && !v.result ? v.board.bases[v.side] : []);
  listen(v);
  if (v.result) showResult(v);
}

/** What the match screen asks for. */
function matchActions(): MatchActions {
  const toggle = (move: 'shove' | 'mark' | 'pass'): void => {
    if (move === 'pass') set({ ...input, passing: !input.passing, special: null, preview: null });
    else set({ ...input, special: input.special === move ? null : move, passing: false, preview: null });
  };
  return {
    unit: (id) => { if (session) handle(clickSquad(session.view(), input, id)); },
    card: (i) => {
      const v = session?.view();
      const card = v?.hand[i];
      if (v && card) handle(clickCard(v, input, card));
    },
    action: (id) => {
      if (id === 'confirm' && input.preview && session) return handle(clickTile(session.view(), input, input.preview.at));
      if (id === 'shove-now' && input.preview?.kind === 'attack' && session) {
        return handle(clickTile(session.view(), { ...input, special: 'shove', preview: null }, input.preview.at));
      }
      if (id === 'cancel') return set({ ...input, card: null, special: null, passing: false, preview: null });
      if (id === 'pass' || id === 'shove' || id === 'mark') toggle(id);
    },
    decoyLook: (cls) => set({ ...input, decoyLook: cls }),
    endTurn: () => send({ type: 'endTurn' }),
    closeSummary,
    rules: () => router.go({ name: 'rules' }),
    leave: () => toHome(),
    saveNote: (note) => {
      const text = note.text?.trim();
      return saveNote({ kind: 'remark', ...(note.fun ? { fun: note.fun } : {}), tags: [...note.tags], ...(text ? { text } : {}) });
    },
    layout,
    sound: (next) => { model.sound.value = next; },
    signal: (id) => { if (session instanceof OnlineSession) session.sendSignal(id); },
    muteSignals: (muted) => {
      signalsMuted = muted;
      writeJson(SIGNALS_MUTED_KEY, muted);
      refresh();
    },
    introDone: () => {
      if (introSeen) return;
      introSeen = true;
      refresh();
    },
  };
}

function send(intent: Intent, then?: Intent): void {
  if (session?.isHumanTurn()) summarySeen = session.view().turn.number[session.view().side];
  if (!session) return;
  let r: { ok: true } | { ok: false; error: string } = session.submit(intent);
  if (r.ok) tally.moved(session instanceof OnlineSession ? 'online' : 'bot');
  if (r.ok && then && !session.result) r = session.submit(then);
  if (!r.ok) {
    audio.play('error');
    toast(ERRORS[r.error] ?? r.error);
  }
  if (intent.type === 'endTurn' && r.ok) input = { ...IDLE, decoyLook: input.decoyLook };
  // A unit with nothing left to do is no longer selected.
  const v = session.view();
  const sel = v.units.find((u) => u.id === input.selected);
  if (sel && !canAct(v, sel)) input = { ...input, selected: null, passing: false };
  refresh();
  if (r.ok && session instanceof Session && !session.isHumanTurn()) runBot();
}

function handle(o: Outcome): void {
  const was = input;
  input = o.state;
  if (o.state.preview && o.state.preview !== was.preview) audio.play('preview');
  else if (o.state.selected && o.state.selected !== was.selected) audio.play('select');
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
  tally.ended(session instanceof OnlineSession ? 'online' : 'bot');
  model.ending.value = { outcome: outcome(v, r), sentence: resultText(v, r), turn: r.turn, online: session instanceof OnlineSession, stats: matchStats(v) };
  window.setTimeout(() => { if (model.ending.value && router.route.value.name === 'match') router.replace({ name: 'result' }); }, 900);
}

/** Leaves the result screen: saves the note if there is one, then a new match or the menu. */
/** Online: saves the note, then asks the opponent for a rematch in the same room. */
async function rematch(note: NoteDraft): Promise<void> {
  if (!(session instanceof OnlineSession)) return;
  const s = session;
  const text = note.text?.trim();
  await saveNote({ kind: 'match', again: true, ...(note.fun ? { fun: note.fun } : {}), tags: [...note.tags], ...(text ? { text } : {}) });
  if (session === s) s.askRematch();
}

async function finish(again: boolean, note: NoteDraft): Promise<void> {
  // Always saved: even an empty note records the match and whether the person played again.
  const text = note.text?.trim();
  await saveNote({ kind: 'match', again, ...(note.fun ? { fun: note.fun } : {}), tags: [...note.tags], ...(text ? { text } : {}) });
  const online = session instanceof OnlineSession;
  if (!again) return toHome();
  if (session instanceof OnlineSession && session.found) search();
  else if (online) void startOnline(model.choices.value);
  else start(model.choices.value);
}

function start(c: Choices): void {
  joining++;
  stopSearch();
  archive();
  void leaveOnline();
  setOpponent(false);
  summarySeen = -1;
  summaryShown = -1;
  model.ending.value = null;
  model.hud.value = null;
  if (botTimer !== null) clearTimeout(botTimer);
  botTimer = null;
  session = new Session(toConfig(c, rng));
  tally.next();
  matchWhere = `${mapName(c.map)} · ${c.night ? 'Night' : 'Day'}`;
  introSeen = false;
  input = IDLE;
  names = new Names();
  heard = 0;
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
  noShow: () => {
    if (!(session instanceof OnlineSession) || session.started) return;
    toast('Your opponent did not come. Searching again.');
    search();
  },
  rated: () => void account.refresh(),
  restarted: () => {
    tally.next();
    // Same room, same opponent: everything that belonged to the last match starts over.
    summarySeen = -1;
    summaryShown = -1;
    model.ending.value = null;
    model.duel.value = null;
    model.hud.value = null;
    input = IDLE;
    names = new Names();
    heard = 0;
    introSeen = false;
    boardReady = false;
  },
};

/** Both ratings in words, for the lobby, the face-off and the result. */
function ratings(s: OnlineSession): { yourRating: string | undefined; theirRating: string | undefined } {
  const [you, them] = [s.rating('you'), s.rating('them')];
  return { yourRating: you ? ratingText(you) : undefined, theirRating: them ? ratingText(them) : undefined };
}

function move(s: OnlineSession): Duel['move'] {
  const m = s.side === null ? null : s.moves?.[s.side];
  return m ? { change: changeText(m.change), rating: ratingText(m.rating) } : null;
}

async function leaveOnline(): Promise<void> {
  if (!(session instanceof OnlineSession)) return;
  const s = session;
  session = null;
  boardReady = false;
  history.replaceState(null, '', location.pathname);
  await s.leave().catch(() => undefined);
}

/** Forgets the last match, before another one online. */
function clearLast(): void {
  joining++;
  archive();
  tally.next();
  if (botTimer !== null) clearTimeout(botTimer);
  botTimer = null;
  setOpponent(true);
  summarySeen = -1;
  summaryShown = -1;
  model.ending.value = null;
  model.inMatch.value = false;
  model.hud.value = null;
  input = IDLE;
  names = new Names();
  heard = 0;
  boardReady = false;
  introSeen = false;
}

/** Counts up whenever the person goes elsewhere: a match that answers after that is left at once. */
let joining = 0;

/** The search under way, if any, and when it began. */
let searching: { readonly search: Search; readonly since: number } | null = null;

function stopSearch(): void {
  searching?.search.stop();
  searching = null;
}
// Going back from the waiting screen stops the search.
effect(() => {
  if (router.route.value.name !== 'lobby') untracked(stopSearch);
});

// Back home after a match that began with a link: the address stops inviting to it.
effect(() => {
  if (router.route.value.name === 'home' && model.invite.value === null && new URLSearchParams(location.search).has('match')) history.replaceState(history.state, '', location.pathname);
});

/** Looks for an opponent; when one is found, joins the match like any other. */
function search(): void {
  stopSearch();
  clearLast();
  void leaveOnline();
  toLobby({ phase: 'searching', players: null, seconds: 0 });
  searching = {
    since: Date.now(),
    search: new Search({
      players: (players) => { if (model.lobby.value.phase === 'searching') model.lobby.value = { ...model.lobby.value, players }; },
      found: (id) => {
        searching = null;
        if (document.hidden) callBack('Opponent found');
        void startOnline(model.choices.value, id, true);
      },
      lost: () => {
        searching = null;
        model.lobby.value = { phase: 'lost' };
      },
    }),
  };
}

function toLobby(state: LobbyState): void {
  model.lobby.value = state;
  const to: Route = { name: 'lobby' };
  if (router.route.value.name === 'home') router.go(to);
  else router.replace(to);
}

/** Creates a match against a person (no id) or joins one by its link, or found by the game (id). */
async function startOnline(c: Choices, roomId?: string, found = false): Promise<void> {
  clearLast();
  await leaveOnline();
  toLobby({ phase: 'connecting', joining: !!roomId });
  const mine = joining;
  try {
    const loadout = { squad: c.squad, deck: c.deck, name: model.callsign.value };
    const next = roomId ? await OnlineSession.join(roomId, loadout, onlineEvents) : await OnlineSession.create(c.map, c.night ? 'night' : 'none', loadout, onlineEvents);
    if (mine !== joining) return void next.leave().catch(() => undefined);
    session = next;
    // A found match has no link: nobody else is invited.
    history.replaceState(null, '', found ? location.pathname : `?match=${session.roomId}`);
    refresh();
  } catch {
    if (mine !== joining) return;
    model.lobby.value = found ? { phase: 'lost' } : { phase: 'failed', joining: !!roomId };
  }
}

function drawLobby(s: OnlineSession): void {
  const was = model.lobby.value;
  if (was.phase === 'waiting' && was.seats < 2 && s.lobby.seats >= 2 && document.hidden) callBack('Opponent joined');
  const link = s.found ? null : `${location.origin}${location.pathname}?match=${s.roomId}&from=${encodeURIComponent(model.callsign.value)}`;
  model.lobby.value = {
    phase: 'waiting',
    link,
    seats: s.lobby.seats,
    map: s.map ? mapName(s.map) : null,
    night: s.modifier === 'night',
    you: model.callsign.value,
    opponent: s.opponentName,
    ...ratings(s),
    stake: countsText(s.counts),
    ready: { you: s.side !== null && s.lobby.ready[s.side], them: s.side !== null && s.lobby.ready[1 - s.side] === true },
  };
  if (router.route.value.name !== 'lobby') router.go({ name: 'lobby' });
}

/** The turn clock, online: the seconds go on the End turn button; anything else is a line under the top bar. */
function clock(): MatchClock {
  if (!(session instanceof OnlineSession) || session.result) return { seconds: null, note: null };
  if (!session.connected) return { seconds: null, note: 'Connection lost · reconnecting… your clock is paused', alert: true };
  if (!session.clock) return { seconds: null, note: null };
  if (session.opponentAwayUntil !== null) {
    const s = Math.max(0, Math.ceil((session.opponentAwayUntil - Date.now()) / 1000));
    return { seconds: null, note: `${opponent.name} lost connection · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} to come back, or you win`, alert: true };
  }
  if (session.clock.paused) return { seconds: null, note: `Paused · ${Math.ceil(session.clock.paused.ms / 1000)}s left` };
  const left = Math.max(0, Math.ceil((session.clock.endsAt - Date.now()) / 1000));
  return session.isHumanTurn() ? { seconds: left, note: null } : { seconds: null, note: `${opponent.name}: ${left}s` };
}

window.setInterval(() => {
  const l = model.lobby.value;
  if (searching && l.phase === 'searching') {
    const seconds = Math.floor((Date.now() - searching.since) / 1000);
    if (seconds !== l.seconds) model.lobby.value = { ...l, seconds };
  }
  const next = clock();
  const was = model.clock.value;
  if (next.seconds !== was.seconds || next.note !== was.note || next.alert !== was.alert) model.clock.value = next;
  // The last seconds of the person's own turn tick.
  if (next.seconds !== null && next.seconds !== was.seconds && next.seconds <= 5 && next.seconds > 0) audio.play('tick');
}, 250);

// ---------------------------------------------------------------- wiring

// A tap or a left click picks a tile; a drag or a second finger moves the camera instead.
const pointers = new Set<number>();
let down: { x: number; y: number; id: number } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  touch = e.pointerType !== 'mouse';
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
/** With a mouse, the tile under it shows what a click would do: the path, or the attack and its damage. */
let hovered = '';
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  touch = false;
  const p = session ? scene.pick(e.clientX, e.clientY) : null;
  scene.setHover(p);
  const key = p ? `${p.x},${p.y}` : '';
  if (key === hovered || !session || pointers.size > 0) return;
  hovered = key;
  const preview = p ? previewAt(session.view(), input, p) : null;
  if (preview || input.preview) set({ ...input, preview });
});
canvas.addEventListener('pointerleave', () => {
  hovered = '';
  if (input.preview && !touch) set({ ...input, preview: null });
});
function set(next: InputState): void {
  input = next;
  refresh();
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// iPhone Safari zooms the whole page on a pinch over a button or panel (it ignores the viewport's
// zoom limits): the board has its own zoom, so the page never does.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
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
window.addEventListener('resize', resize);

function clickAt(p: Pos): void {
  if (!session) return;
  handle(clickTile(session.view(), input, p, { confirm: touch }));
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
      /** Gives the match up without leaving the room (tests: the result and the rematch). */
      concede: () => void;
      backend: () => string;
      /** The camera's distance from the board (smaller: zoomed in). */
      distance: () => number;
      screenOf: (x: number, y: number) => { x: number; y: number };
    };
  }
}
window.coreheist = {
  view: () => (!session || (session instanceof OnlineSession && !session.started) ? null : session.view()),
  click: (x, y) => { if (session) handle(clickTile(session.view(), input, { x, y })); },
  endTurn: () => send({ type: 'endTurn' }),
  concede: () => send({ type: 'concede' }),
  backend: () => scene.backend,
  distance: () => scene.distance,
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
  introSeen = true;
  session = resumed;
  tally.resume();
  refresh();
}
