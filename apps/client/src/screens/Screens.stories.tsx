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
  return <Home choices={initial} mode={mode} invited={invited} problem={problem(initial)} onMode={setMode} onEdit={none} onSettings={none} onPlay={none} onTab={none} />;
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
  return <MatchSettings choices={c} canGenerate onMap={(map) => set({ ...c, map })} onNewMap={() => set({ ...c, map: 'gen-209' })} onNight={(night) => set({ ...c, night })} onDone={none} />;
}

export const MatchDay: Story = { render: () => <SettingsDemo initial={CHOICES} /> };
export const MatchGeneratedAtNight: Story = { render: () => <SettingsDemo initial={{ ...CHOICES, map: 'gen-209', night: true }} /> };

export const HowToPlay: Story = { render: () => <Rules onBack={none} onTab={none} /> };

export const LobbyConnecting: Story = { render: () => <Lobby state={{ phase: 'connecting', joining: false }} onCancel={none} onCopy={none} /> };
export const LobbyWaiting: Story = {
  render: () => <Lobby state={{ phase: 'waiting', link: 'https://coreheist.com/?match=Xq7rT2kP', seats: 1, map: 'Map #209', night: false }} onCancel={none} onCopy={none} onShare={none} />,
};
export const LobbyFailed: Story = { render: () => <Lobby state={{ phase: 'failed', joining: true }} onCancel={none} onCopy={none} /> };

export const ResultVictory: Story = {
  render: () => <Result outcome="win" sentence="You win by capture." turn={11} limit={16} where="on the server" online={false} onDone={none} />,
};
export const ResultDefeat: Story = {
  render: () => <Result outcome="loss" sentence="Your opponent wins by capture." turn={14} limit={16} where="on the server" online onDone={none} />,
};
export const ResultDraw: Story = {
  render: () => <Result outcome="draw" sentence="Draw: the turns ran out." turn={16} limit={16} where="on this device" online={false} onDone={none} />,
};
