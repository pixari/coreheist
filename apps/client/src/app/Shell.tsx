import type { ReadonlySignal, Signal } from '@preact/signals';
import { MAP_POOL, RULES } from '@coreheist/rules';
import { Toast } from '../ui/index.ts';
import type { Choices } from '../match/choices.ts';
import { problem } from '../match/choices.ts';
import type { Outcome } from '../match/text.ts';
import { Home } from '../screens/home/Home.tsx';
import type { Mode } from '../screens/home/Home.tsx';
import { Loadout } from '../screens/loadout/Loadout.tsx';
import type { LoadoutTab } from '../screens/loadout/Loadout.tsx';
import { MatchSettings } from '../screens/setup/MatchSettings.tsx';
import { Rules } from '../screens/rules/Rules.tsx';
import { Lobby } from '../screens/lobby/Lobby.tsx';
import type { LobbyState } from '../screens/lobby/Lobby.tsx';
import { Result } from '../screens/result/Result.tsx';
import type { Duel } from '../screens/result/Result.tsx';
import type { MatchStats } from '../match/stats.ts';
import type { NoteDraft } from '../screens/note/NoteForm.tsx';
import type { MainTab } from '../screens/frame/Frame.tsx';
import { MatchScreen } from '../screens/match/MatchScreen.tsx';
import type { HudState, MatchActions, MatchClock } from '../screens/match/MatchScreen.tsx';
import { About } from '../screens/about/About.tsx';
import { FeedbackScreen } from '../screens/feedback/FeedbackScreen.tsx';
import type { FeedbackDraft } from '../match/notes.ts';
import { AccountScreen } from '../screens/account/AccountScreen.tsx';
import type { AccountActions } from '../screens/account/AccountScreen.tsx';
import { HistoryScreen } from '../screens/history/HistoryScreen.tsx';
import type { HistoryState } from '../screens/history/HistoryScreen.tsx';
import type { AccountModel } from './account.ts';
import type { Route, Router } from './router.ts';
import type { SoundSettings } from '../platform/audio.ts';

export interface Ending {
  readonly outcome: Outcome;
  readonly sentence: string;
  readonly turn: number;
  readonly online: boolean;
  readonly stats?: MatchStats;
}

/** What the screens show, as signals that `main.ts` (the match controller) writes. */
export interface ShellModel {
  readonly router: Router;
  readonly choices: Signal<Choices>;
  readonly mode: Signal<Mode>;
  /** The match id of an invite link, until the person joins or leaves it. */
  readonly invite: Signal<string | null>;
  /** The call sign of whoever sent the invite, when the link carries a valid one. */
  readonly inviter: Signal<string | null>;
  readonly lobby: Signal<LobbyState>;
  readonly ending: Signal<Ending | null>;
  readonly toast: Signal<string | null>;
  /** Where notes are kept, in words. */
  readonly where: Signal<string>;
  /** The feedback being written: it survives leaving the form. */
  readonly feedback: Signal<FeedbackDraft>;
  /** A match is running behind the screen. */
  readonly inMatch: Signal<boolean>;
  /** What the match screen shows, while a match runs. */
  readonly hud: Signal<HudState | null>;
  readonly clock: Signal<MatchClock>;
  /** Sound effects and soundtrack on or off, remembered on the device. */
  readonly sound: Signal<SoundSettings>;
  /** The call sign shown to online opponents: the account's, or the one remembered on the device. */
  readonly callsign: ReadonlySignal<string>;
  readonly account: AccountModel;
  /** The signed-in player's past matches, while their screen is open. */
  readonly history: ReadonlySignal<HistoryState>;
  /** This browser can use passkeys. */
  readonly passkeys: boolean;
  /** Online, after the end: the two players and who asked for a rematch. */
  readonly duel: Signal<Duel | null>;
}

/** What the screens ask the controller to do. */
export interface ShellActions {
  play(): void;
  randomize(tab: LoadoutTab): void;
  newMap(): void;
  cancelLobby(): void;
  /** Looks for an opponent, also again. */
  search(): void;
  /** Stops looking and plays the bot. */
  playBot(): void;
  copyLink(): void;
  readonly share: (() => void) | undefined;
  finish(again: boolean, note: NoteDraft): void;
  /** Online: ask for a rematch in the same room, after saving the note. */
  rematch(note: NoteDraft): void;
  /** Sends the feedback being written; false when it did not reach the server. */
  sendFeedback(): Promise<boolean>;
  /** Draws another call sign, for the account or the device. */
  newCallsign(): void;
  readonly account: AccountActions;
  /** The next page of past matches. */
  moreHistory(): void;
  readonly build: string;
  readonly match: MatchActions;
}

const TAB_ROUTES: Readonly<Record<MainTab, Route>> = {
  play: { name: 'home' },
  squad: { name: 'loadout', tab: 'squad' },
  rules: { name: 'rules' },
  account: { name: 'account' },
};

/** Draws the screen of the current route; during a match, the match screen over the board. */
export function Shell({ model, actions }: { readonly model: ShellModel; readonly actions: ShellActions }) {
  const { router, choices } = model;
  const route = router.route.value;
  const c = choices.value;
  const set = (next: Choices): void => { choices.value = next; };
  // From home a tab opens a screen on top (back returns home); between the others it swaps them.
  const tab = (t: MainTab): void => {
    const to = TAB_ROUTES[t];
    if (route.name === to.name) return;
    if (route.name === 'home') router.go(to);
    else router.replace(to);
  };
  const signedIn = !!model.account.current.value;
  const toast = model.toast.value;
  const hud = model.hud.value;
  return (
    <>
      {route.name === 'home' && (
        <Home
          choices={c}
          mode={model.mode.value}
          invited={model.invite.value !== null}
          inviter={model.inviter.value}
          problem={problem(c)}
          onMode={(m) => { model.mode.value = m; }}
          onEdit={(t) => router.go({ name: 'loadout', tab: t })}
          onSettings={() => router.go({ name: 'setup' })}
          onPlay={actions.play}
          onTab={tab}
          onAbout={() => router.go({ name: 'about' })}
          onFeedback={() => router.go({ name: 'feedback' })}
        />
      )}
      {route.name === 'match' && hud && <MatchScreen hud={hud} clock={model.clock.value} actions={actions.match} where={model.where.value} sound={model.sound.value} />}
      {route.name === 'loadout' && (
        <Loadout
          tab={route.tab}
          choices={c}
          onTab={(t) => router.replace({ name: 'loadout', tab: t })}
          onChange={set}
          onRandom={actions.randomize}
          onBack={() => router.back()}
          onMainTab={tab}
        />
      )}
      {route.name === 'setup' && (
        <MatchSettings
          choices={c}
          canGenerate={MAP_POOL.length > 0}
          onMap={(map) => set({ ...c, map })}
          onNewMap={actions.newMap}
          onNight={(night) => set({ ...c, night })}
          sound={model.sound.value}
          onSound={(v) => { model.sound.value = v; }}
          callsign={model.callsign.value}
          onNewCallsign={actions.newCallsign}
          onDone={() => router.back()}
        />
      )}
      {route.name === 'rules' && <Rules inMatch={model.inMatch.value} onBack={() => router.back()} onTab={tab} />}
      {route.name === 'lobby' && <Lobby state={model.lobby.value} onCancel={actions.cancelLobby} onCopy={actions.copyLink} onBot={actions.playBot} onSearch={actions.search} onShare={actions.share} />}
      {route.name === 'result' && model.ending.value && (
        <Result {...model.ending.value} limit={RULES.turnLimit} where={model.where.value} onDone={actions.finish} duel={model.duel.value ?? undefined} guest={model.account.current.value === null} onRematch={actions.rematch} />
      )}
      {route.name === 'about' && <About build={actions.build} onBack={() => router.back()} onFeedback={() => router.go({ name: 'feedback' })} />}
      {route.name === 'history' && signedIn && <HistoryScreen history={model.history.value} onMore={actions.moreHistory} onPlay={() => tab('play')} onBack={() => router.back()} />}
      {(route.name === 'account' || (route.name === 'history' && !signedIn)) && (
        <AccountScreen
          account={model.account.current.value}
          fresh={model.account.fresh.value}
          canPasskey={model.passkeys}
          callsign={model.callsign.value}
          actions={actions.account}
          onNewCallsign={actions.newCallsign}
          onHistory={() => router.go({ name: 'history' })}
          onBack={() => router.back()}
          onTab={tab}
        />
      )}
      {route.name === 'feedback' && (
        <FeedbackScreen
          value={model.feedback.value}
          onChange={(d) => { model.feedback.value = d; }}
          onSend={actions.sendFeedback}
          onBack={() => router.back()}
        />
      )}
      {toast && <Toast text={toast} />}
    </>
  );
}
