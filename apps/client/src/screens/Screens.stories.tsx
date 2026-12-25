import type { Meta, StoryObj } from '@storybook/preact-vite';
import { useState } from 'preact/hooks';
import type { Choices } from '../match/choices.ts';
import { problem } from '../match/choices.ts';
import { Home } from './home/Home.tsx';
import type { Mode } from './home/Home.tsx';
import { Loadout } from './loadout/Loadout.tsx';
import type { LoadoutTab } from './loadout/Loadout.tsx';
import { MatchSettings } from './setup/MatchSettings.tsx';
import { Rules } from './rules/Rules.tsx';
import { Lobby } from './lobby/Lobby.tsx';
import { Result } from './result/Result.tsx';
import { About } from './about/About.tsx';
import { FeedbackScreen } from './feedback/FeedbackScreen.tsx';
import type { SendState } from './feedback/FeedbackScreen.tsx';
import { AccountScreen } from './account/AccountScreen.tsx';
import { HistoryScreen } from './history/HistoryScreen.tsx';
import type { HistoryState } from './history/HistoryScreen.tsx';
import type { PastMatch } from '../match/history.ts';
import type { AccountActions, AccountScreenProps } from './account/AccountScreen.tsx';
import { EMPTY_FEEDBACK } from '../match/notes.ts';
import type { FeedbackDraft } from '../match/notes.ts';
import { createMatch, view } from '@coreheist/rules';
import type { MatchState, MatchView } from '@coreheist/rules';
import { canAct, IDLE, previewAt } from '../match/input.ts';
import type { InputState } from '../match/input.ts';
import { coach } from '../match/coach.ts';
import { MatchScreen } from './match/MatchScreen.tsx';
import type { HudState, MatchActions, MatchClock, MatchSheet } from './match/MatchScreen.tsx';

/** The screens outside the match, with fixed data. Each one fills the phone viewport. */
const meta: Meta = { title: 'Screens', parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj;

const CHOICES: Choices = {
  map: 'alpha',
  night: false,
  squad: ['runner', 'scout', 'guard'],
  deck: ['sprint', 'sprint', 'scan', 'smoke', 'aim', 'shield', 'hook', 'mine'],
};
const none = (): void => undefined;

function HomeDemo({ initial = CHOICES, invited = false, mode: startMode = 'bot' }: { readonly initial?: Choices; readonly invited?: boolean; readonly mode?: Mode }) {
  const [mode, setMode] = useState<Mode>(startMode);
  return <Home choices={initial} mode={mode} invited={invited} problem={problem(initial)} onMode={setMode} onEdit={none} onSettings={none} onPlay={none} onTab={none} onAbout={none} onFeedback={none} />;
}

export const HomeVsBot: Story = { render: () => <HomeDemo /> };
export const HomeVsFriendAtNight: Story = { render: () => <HomeDemo mode="friend" initial={{ ...CHOICES, map: 'bravo', night: true }} /> };
export const HomeInvited: Story = { render: () => <HomeDemo invited /> };
export const HomeUnfinishedDeck: Story = { render: () => <HomeDemo initial={{ ...CHOICES, deck: CHOICES.deck.slice(0, 5) }} /> };

function LoadoutDemo({ tab: startTab, initial = CHOICES }: { readonly tab: LoadoutTab; readonly initial?: Choices }) {
  const [tab, setTab] = useState(startTab);
  const [choices, setChoices] = useState(initial);
  return <Loadout tab={tab} choices={choices} onTab={setTab} onChange={setChoices} onRandom={none} onBack={none} onMainTab={none} />;
}

export const LoadoutSquad: Story = { render: () => <LoadoutDemo tab="squad" initial={{ ...CHOICES, squad: ['runner', 'runner', 'guard'] }} /> };
export const LoadoutDeck: Story = { render: () => <LoadoutDemo tab="deck" /> };
export const LoadoutDeckUnfinished: Story = { render: () => <LoadoutDemo tab="deck" initial={{ ...CHOICES, deck: ['sprint', 'aim', 'aim'] }} /> };

function SettingsDemo({ initial }: { readonly initial: Choices }) {
  const [c, set] = useState(initial);
  return <MatchSettings choices={c} canGenerate onMap={(map) => set({ ...c, map })} onNewMap={() => set({ ...c, map: 'gen-209' })} onNight={(night) => set({ ...c, night })} sound={{ effects: true, music: false }} onSound={none} callsign="Silent Fox 27" onNewCallsign={none} onDone={none} />;
}

export const MatchDay: Story = { render: () => <SettingsDemo initial={CHOICES} /> };
export const MatchGeneratedAtNight: Story = { render: () => <SettingsDemo initial={{ ...CHOICES, map: 'gen-209', night: true }} /> };

export const HowToPlay: Story = { render: () => <Rules onBack={none} onTab={none} /> };

export const AboutTheBeta: Story = { render: () => <About build="a1b2c3d 2026-12-24" onBack={none} onFeedback={none} /> };

function FeedbackDemo({ initial = EMPTY_FEEDBACK, state }: { readonly initial?: FeedbackDraft; readonly state?: SendState }) {
  const [draft, setDraft] = useState(initial);
  return <FeedbackScreen value={draft} onChange={setDraft} onSend={() => Promise.resolve(true)} onBack={none} {...(state ? { state } : {})} />;
}
const WRITTEN: FeedbackDraft = { mood: 4, about: 'idea', text: 'A replay of the last turn would be great.' };

export const FeedbackEmpty: Story = { render: () => <FeedbackDemo /> };
export const FeedbackWritten: Story = { render: () => <FeedbackDemo initial={WRITTEN} /> };
export const FeedbackNotSent: Story = { render: () => <FeedbackDemo initial={WRITTEN} state="failed" /> };
export const FeedbackThanks: Story = { render: () => <FeedbackDemo state="sent" /> };

const ok = (): Promise<null> => Promise.resolve(null);
const ACCOUNT_ACTIONS: AccountActions = { create: ok, signIn: ok, signOut: () => Promise.resolve(), changePassword: ok, remove: ok, passkeySignIn: ok, addPasskey: ok, removePasskey: () => Promise.resolve(), copyId: none, downloadId: none, saved: none };
const ACCOUNT = { id: '7K4M-Q2XP-9T3D', name: 'Silent Fox 27', createdAt: Date.UTC(2026, 11, 24), rating: { value: 1064, matches: 7 }, passkeys: [] };
const WITH_PASSKEY = { ...ACCOUNT, passkeys: [{ id: 'a', createdAt: Date.UTC(2026, 11, 24, 12) }] };
function AccountDemo(p: Partial<AccountScreenProps>) {
  return <AccountScreen account={null} fresh={null} canPasskey callsign="Silent Fox 27" actions={ACCOUNT_ACTIONS} onNewCallsign={none} onHistory={none} onBack={none} onTab={none} {...p} />;
}

export const AccountNew: Story = { render: () => <AccountDemo /> };
export const AccountWeakPassword: Story = { render: () => <AccountDemo failure={{ error: 'password_common' }} /> };
export const AccountSignIn: Story = { render: () => <AccountDemo signedOut="signIn" /> };
export const AccountTooManyTries: Story = { render: () => <AccountDemo signedOut="signIn" failure={{ error: 'too_many', retryAfter: 300 }} /> };
export const AccountSaveId: Story = { render: () => <AccountDemo fresh={{ id: ACCOUNT.id, password: 'a fox in the fog' }} /> };
export const AccountSignedIn: Story = { render: () => <AccountDemo account={ACCOUNT} /> };
export const AccountChangePassword: Story = { render: () => <AccountDemo account={ACCOUNT} signedIn="password" /> };
export const AccountPasskeys: Story = { render: () => <AccountDemo account={WITH_PASSKEY} signedIn="passkeys" /> };
export const AccountNoPasskeyYet: Story = { render: () => <AccountDemo account={ACCOUNT} signedIn="passkeys" failure={{ error: 'passkey_cancelled' }} /> };
export const AccountDelete: Story = { render: () => <AccountDemo account={ACCOUNT} signedIn="delete" /> };

const NOW = Date.UTC(2026, 11, 24, 18);
const PAST: readonly PastMatch[] = [
  { id: 'a', mode: 'online', endedAt: NOW - 5 * 60_000, map: 'gen-209', night: true, outcome: 'win', reason: 'capture', turn: 11, squad: ['runner', 'scout', 'guard'], rated: { change: 18, rating: 1064 }, opponent: { kind: 'player', name: 'Crimson Mantis 81' } },
  { id: 'b', mode: 'bot', endedAt: NOW - 3 * 3_600_000, map: 'alpha', night: false, outcome: 'loss', reason: 'elimination', turn: 9, squad: ['runner', 'runner', 'guard'], rated: null, opponent: { kind: 'bot', name: null } },
  { id: 'c', mode: 'online', endedAt: NOW - 5 * 86_400_000, map: 'bravo', night: false, outcome: 'draw', reason: 'draw', turn: 16, squad: ['scout', 'scout', 'guard'], rated: null, opponent: { kind: 'guest', name: null } },
  { id: 'd', mode: 'online', endedAt: NOW - 9 * 86_400_000, map: 'gen-17', night: false, outcome: 'win', reason: 'forfeit', turn: 4, squad: ['runner', 'scout', 'guard'], rated: { change: 7, rating: 1046 }, opponent: { kind: 'deleted', name: null } },
];
function HistoryDemo(p: Partial<HistoryState>) {
  return <HistoryScreen history={{ matches: PAST, more: false, status: 'ready', ...p }} now={NOW} onMore={none} onPlay={none} onBack={none} />;
}
export const History: Story = { render: () => <HistoryDemo more /> };
export const HistoryEmpty: Story = { render: () => <HistoryDemo matches={[]} /> };
export const HistoryFailed: Story = { render: () => <HistoryDemo status="failed" /> };

export const LobbyConnecting: Story = { render: () => <Lobby state={{ phase: 'connecting', joining: false }} onCancel={none} onBot={none} onSearch={none} onCopy={none} /> };
export const LobbyWaiting: Story = {
  render: () => <Lobby state={{ phase: 'waiting', link: 'https://coreheist.com/?match=Xq7rT2kP', seats: 1, map: 'Map #209', night: false, you: 'Silent Fox 27', opponent: null, ready: { you: true, them: false } }} onCancel={none} onBot={none} onSearch={none} onCopy={none} onShare={none} />,
};
export const LobbyBothHere: Story = {
  render: () => <Lobby state={{ phase: 'waiting', link: 'https://coreheist.com/?match=Xq7rT2kP', seats: 2, map: 'Map #209', night: true, you: 'Silent Fox 27', opponent: 'Crimson Mantis 81', yourRating: '1064?', theirRating: '1212', stake: 'Rated match', ready: { you: true, them: false } }} onCancel={none} onBot={none} onSearch={none} onCopy={none} onShare={none} />,
};
export const LobbySearchingAlone: Story = { render: () => <Lobby state={{ phase: 'searching', players: 1, seconds: 12 }} onCancel={none} onBot={none} onSearch={none} onCopy={none} /> };
export const LobbySearchLost: Story = { render: () => <Lobby state={{ phase: 'lost' }} onCancel={none} onBot={none} onSearch={none} onCopy={none} /> };
export const LobbyFound: Story = {
  render: () => <Lobby state={{ phase: 'waiting', link: null, seats: 2, map: 'Map #209', night: false, you: 'Silent Fox 27', opponent: 'Crimson Mantis 81', yourRating: '1064?', theirRating: '1212', stake: 'Rated match', ready: { you: true, them: false } }} onCancel={none} onBot={none} onSearch={none} onCopy={none} />,
};
export const LobbyFailed: Story = { render: () => <Lobby state={{ phase: 'failed', joining: true }} onCancel={none} onBot={none} onSearch={none} onCopy={none} /> };

const DUEL = { you: 'Silent Fox 27', them: 'Crimson Mantis 81', yourRating: '1046?', theirRating: '1212', move: { change: '−18', rating: '1046?' }, open: true, asked: { you: false, them: false } };
export const ResultOnlineTheyWantMore: Story = {
  render: () => <Result outcome="loss" sentence="Crimson Mantis 81 wins by capture." turn={12} limit={16} where="on the server" online stats={{ dealt: 3, taken: 6, downs: 0, lost: 2, cards: 4, tiles: 29 }} duel={{ ...DUEL, asked: { you: false, them: true } }} onRematch={none} onDone={none} />,
};
export const ResultOnlineWaiting: Story = {
  render: () => <Result outcome="win" sentence="You win by elimination." turn={9} limit={16} where="on the server" online duel={{ ...DUEL, yourRating: '1064?', move: { change: '+18', rating: '1064?' }, asked: { you: true, them: false } }} onRematch={none} onDone={none} />,
};
export const ResultOnlineTheyLeft: Story = {
  render: () => <Result outcome="win" sentence="You win: Crimson Mantis 81 left the match." turn={6} limit={16} where="on the server" online duel={{ ...DUEL, yourRating: '1064?', move: { change: '+18', rating: '1064?' }, open: false }} onRematch={none} onDone={none} />,
};
export const ResultVictory: Story = {
  render: () => <Result outcome="win" sentence="You win by capture." turn={11} limit={16} where="on the server" online={false} guest stats={{ dealt: 7, taken: 4, downs: 2, lost: 1, cards: 5, tiles: 38 }} onDone={none} />,
};
export const ResultDefeat: Story = {
  render: () => <Result outcome="loss" sentence="Your opponent wins by capture." turn={14} limit={16} where="on the server" online onDone={none} />,
};
export const ResultDraw: Story = {
  render: () => <Result outcome="draw" sentence="Draw: the turns ran out." turn={16} limit={16} where="on this device" online={false} onDone={none} />,
};

// ---------------------------------------------------------------- the match screen (over an empty board)

/** A small open map, the person's turn 3, a runner next to an enemy runner. */
function matchView(edit: (s: MatchState) => void = () => undefined): MatchView {
  const s = createMatch({
    seed: 1,
    map: [
      '.................', '.................', '.................', '.................',
      '.A.............B.', '.A....a...b....B.', '.A.............B.',
      '.................', '.................', '.................', '.................',
    ],
    squads: [['runner', 'scout', 'guard'], ['runner', 'scout', 'guard']],
    decks: [CHOICES.deck, CHOICES.deck],
  });
  s.first = 1;
  s.turnNumber = [3, 3];
  s.hands[0] = ['sprint', 'scan', 'decoy', 'aim', 'hook'];
  const [r, sc, g, er] = s.units;
  if (r && sc && g && er) {
    r.pos = { x: 4, y: 5 };
    sc.pos = { x: 3, y: 2 };
    g.pos = { x: 1, y: 5 };
    er.pos = { x: 5, y: 5 };
  }
  edit(s);
  return view(s, 0);
}

const ACTIONS: MatchActions = {
  unit: none, card: none, action: none, decoyLook: none, endTurn: none, closeSummary: none, rules: none, leave: none,
  saveNote: () => Promise.resolve(true), layout: none, sound: none, introDone: none, signal: none, muteSignals: none,
};
const NO_CLOCK: MatchClock = { seconds: null, note: null };

function MatchDemo({ v, input = IDLE, clock = NO_CLOCK, summary = null, sheet, touch = true, intro = false, signals = null }: {
  readonly v: MatchView; readonly input?: InputState; readonly clock?: MatchClock; readonly summary?: HudState['summary']; readonly sheet?: MatchSheet; readonly touch?: boolean; readonly intro?: boolean; readonly signals?: HudState['signals'];
}) {
  const allDone = !!v.turn.own && !v.units.some((u) => canAct(v, u));
  const hud: HudState = {
    view: v, input, coach: coach(v, input, touch, allDone), allDone, summary,
    log: ['Your Runner moved.', 'The bot\'s Guardian attacked your Scout: −1.', 'Your Scout marked the enemy Runner.'],
    info: 'Renderer: WebGPU · build story',
    players: { you: 'Silent Fox 27', them: 'Crimson Mantis 81', yourRating: '1064?', theirRating: '1212', stake: 'Rated match', where: 'Map #209 · Night' },
    intro,
    signals,
  };
  return <MatchScreen hud={hud} clock={clock} actions={ACTIONS} where="in this browser" sound={{ effects: true, music: true }} still {...(sheet ? { sheet } : {})} />;
}

const selected = (v: MatchView): InputState => ({ ...IDLE, selected: v.units[0]?.id ?? null });
const withPreview = (v: MatchView, at: { x: number; y: number }): InputState => {
  const s = selected(v);
  return { ...s, preview: previewAt(v, s, at) };
};

export const MatchFaceOff: Story = { render: () => <MatchDemo v={matchView()} intro /> };
export const MatchYourTurn: Story = { render: () => <MatchDemo v={matchView()} /> };
export const MatchUnitSelected: Story = { render: () => { const v = matchView(); return <MatchDemo v={v} input={selected(v)} />; } };
export const MatchMovePreview: Story = { render: () => { const v = matchView(); return <MatchDemo v={v} input={withPreview(v, { x: 4, y: 7 })} />; } };
export const MatchAttackPreview: Story = { render: () => { const v = matchView(); return <MatchDemo v={v} input={withPreview(v, { x: 5, y: 5 })} />; } };
/** A Guardian aims at the enemy next to it: Attack, or Shove it one tile back. */
export const MatchShoveChoice: Story = {
  render: () => {
    const v = matchView((s) => { const [r, , g] = s.units; if (r && g) { r.pos = { x: 4, y: 7 }; g.pos = { x: 5, y: 4 }; } });
    const s: InputState = { ...IDLE, selected: v.units[2]?.id ?? null };
    return <MatchDemo v={v} input={{ ...s, preview: previewAt(v, s, { x: 5, y: 5 }) }} />;
  },
};
export const MatchCardTarget: Story = { render: () => { const v = matchView(); return <MatchDemo v={v} input={{ ...IDLE, card: 'decoy', decoyLook: 'scout' }} />; } };
export const MatchCoreStolen: Story = {
  render: () => <MatchDemo v={matchView((s) => { const er = s.units[3]; if (er) { er.carrying = true; s.cores[0] = { at: 'unit', unit: er.id }; } })} />,
};
export const MatchTheirTurnOnline: Story = {
  render: () => <MatchDemo v={matchView((s) => { s.turn = { ...s.turn, side: 1 }; })} clock={{ seconds: null, note: 'Opponent: 21s' }} />,
};
export const MatchOpponentLostConnection: Story = {
  render: () => <MatchDemo v={matchView((s) => { s.turn = { ...s.turn, side: 1 }; })} clock={{ seconds: null, note: 'Crimson Mantis 81 lost connection · 1:42 to come back, or you win', alert: true }} />,
};
export const MatchLastSeconds: Story = { render: () => <MatchDemo v={matchView()} clock={{ seconds: 7, note: null }} /> };
export const MatchOpponentSummary: Story = {
  render: () => <MatchDemo v={matchView()} summary={{ title: "Bot's turn", lines: ['Its Guardian moved out of sight.', 'Its Runner attacked your Scout: −1.'] }} />,
};
export const MatchSignalReceived: Story = {
  render: () => <MatchDemo v={matchView()} signals={{ shown: { mine: false, from: 'Crimson Mantis 81:', text: 'Nice move', key: 1 }, muted: false }} />,
};
export const MatchSignals: Story = { render: () => <MatchDemo v={matchView()} sheet="signals" signals={{ shown: null, muted: false }} /> };
export const MatchMenu: Story = { render: () => <MatchDemo v={matchView()} sheet="menu" /> };
export const MatchNote: Story = { render: () => <MatchDemo v={matchView()} sheet="note" /> };
