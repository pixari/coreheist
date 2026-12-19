import type { Meta, StoryObj } from '@storybook/preact-vite';
import { useState } from 'preact/hooks';
import { Panel } from './Panel.tsx';
import { Button } from './Button.tsx';
import { IconButton } from './IconButton.tsx';
import { Chip } from './Chip.tsx';
import { Segmented } from './Segmented.tsx';
import { Sheet } from './Sheet.tsx';
import { TabBar } from './TabBar.tsx';
import { Bar, Pips } from './Meter.tsx';
import { Toast } from './Toast.tsx';

const meta: Meta = { title: 'Design system/Primitives' };
export default meta;
type Story = StoryObj;

const col = { display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '358px' } as const;

export const Panels: Story = {
  render: () => (
    <div style={col}>
      {(['neutral', 'own', 'enemy', 'ok', 'target', 'danger'] as const).map((tone) => (
        <Panel key={tone} tone={tone} glow={tone === 'own'} fillClass="pad">
          <div style={{ padding: '12px' }}>{tone}</div>
        </Panel>
      ))}
    </div>
  ),
};

export const Buttons: Story = {
  render: () => (
    <div style={col}>
      <Button variant="primary" size="large" icon="play" sub="Random map · day" block>Play</Button>
      <Button variant="secondary" icon="friend" block>Play a friend</Button>
      <div style={{ display: 'flex', gap: '8px' }}>
        <Button icon="random">Random</Button>
        <Button variant="danger" icon="fight">Attack</Button>
        <Button disabled>Disabled</Button>
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <IconButton icon="menu" label="Menu" />
        <IconButton icon="sight" label="Show what the enemy sees" on />
        <IconButton icon="settings" label="Settings" disabled />
      </div>
    </div>
  ),
};

export const Chips: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', maxWidth: '358px' }}>
      <Chip onClick={() => undefined} on>All</Chip>
      <Chip onClick={() => undefined}>Attack</Chip>
      <Chip onClick={() => undefined}>Move</Chip>
      <Chip icon="night">Night</Chip>
      <Chip>30 s per turn</Chip>
    </div>
  ),
};

function SegmentedDemo() {
  const [v, setV] = useState<'squad' | 'deck'>('squad');
  return <Segmented label="Loadout" value={v} onChange={setV} options={[{ value: 'squad', label: 'Squad' }, { value: 'deck', label: 'Deck 8/8' }]} />;
}
export const SegmentedControl: Story = { render: () => <div style={col}><SegmentedDemo /></div> };

export const Meters: Story = {
  render: () => (
    <div style={col}>
      <Pips label="Health" value={3} max={5} />
      <Pips label="Health after the attack" value={3} max={5} losing={1} />
      <Pips label="Steps left" value={2} max={4} width={5} />
      <Bar label="HP" value={0.6} />
      <Bar label="MV" value={1} />
    </div>
  ),
};

function TabDemo() {
  const [v, setV] = useState('play');
  return (
    <TabBar value={v} onChange={setV} tabs={[{ value: 'play', label: 'Play', icon: 'play' }, { value: 'squad', label: 'Squad', icon: 'loadout' }, { value: 'rules', label: 'Rules', icon: 'rules' }, { value: 'profile', label: 'Profile', icon: 'profile' }]} />
  );
}
export const Tabs: Story = { parameters: { layout: 'fullscreen' }, render: () => <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}><TabDemo /></div> };

export const BottomSheet: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <Sheet title="Your hand · 3 cards" tone="target" onClose={() => undefined}>
      <p style={{ margin: 0 }}>A sheet rises from the bottom, under the thumb.</p>
    </Sheet>
  ),
};

export const ToastMessage: Story = { parameters: { layout: 'fullscreen' }, render: () => <Toast text="Link copied." tone="ok" /> };
