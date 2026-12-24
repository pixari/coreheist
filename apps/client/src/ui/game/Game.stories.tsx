import type { Meta, StoryObj } from '@storybook/preact-vite';
import type { CardId } from '@coreheist/rules';
import { CardFace, EmptySlot } from './CardFace.tsx';
import { UnitBadge } from './UnitBadge.tsx';
import { UnitDock, UnitProfile } from './UnitCard.tsx';
import { TurnTrack } from './TurnTrack.tsx';
import { CoreStatus } from './CoreStatus.tsx';
import { EndTurnButton } from './EndTurnButton.tsx';
import { Coach } from './Coach.tsx';
import { IntelStrip } from './IntelStrip.tsx';
import { HandRow } from './HandRow.tsx';
import { ActionBar } from './ActionBar.tsx';
import { Versus } from './Versus.tsx';
import { CARDS } from '../catalog/cards.ts';

const meta: Meta = { title: 'Design system/Game' };
export default meta;
type Story = StoryObj;

const col = { display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '358px' } as const;
// Stories show placeholder names; the real wording comes from match/text.ts.
const title = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase();
const ALL = Object.keys(CARDS) as CardId[];

export const AllCards: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', maxWidth: '358px' }}>
      {ALL.map((c, i) => <CardFace key={c} card={c} name={title(c)} text={`What ${title(c)} does, in one short line.`} copies={i % 3} onClick={() => undefined} />)}
    </div>
  ),
};

export const CardVariants: Story = {
  render: () => (
    <div style={col}>
      <div style={{ width: '116px' }}><CardFace card="hook" name="Hook" text="Pull a seen enemy 2–3 tiles next to you." selected /></div>
      <CardFace card="hook" name="Hook" variant="compact" onClick={() => undefined} />
      <CardFace card="aim" name="Aim" variant="compact" selected onClick={() => undefined} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '4px' }}>
        {(['sprint', 'sprint', 'hook', 'smoke', 'smoke', 'shield'] as const).map((c, i) => <CardFace key={i} card={c} name={title(c)} variant="slot" />)}
        <EmptySlot />
        <EmptySlot />
      </div>
    </div>
  ),
};

const SCALE = { hp: 5, move: 4, sight: 5 };
export const Units: Story = {
  render: () => (
    <div style={col}>
      <div style={{ display: 'flex', gap: '8px' }}>
        <UnitBadge cls="runner" />
        <UnitBadge cls="scout" />
        <UnitBadge cls="guard" />
        <UnitBadge cls="runner" team="enemy" />
        <UnitBadge cls="runner" carrying />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
        <UnitProfile cls="runner" name="Runner" stats={{ hp: 3, move: 4, sight: 3 }} scale={SCALE} />
        <UnitProfile cls="scout" name="Scout" stats={{ hp: 3, move: 3, sight: 5 }} scale={SCALE} selected onClick={() => undefined} />
        <UnitProfile cls="guard" name="Guardian" stats={{ hp: 5, move: 3, sight: 3 }} scale={SCALE} />
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <UnitDock cls="runner" name="Runner" hp={3} maxHp={3} steps={4} maxSteps={4} selected />
        <UnitDock cls="scout" name="Scout" hp={2} maxHp={3} steps={1} maxSteps={3} />
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <UnitDock cls="guard" name="Guardian" hp={5} maxHp={5} steps={0} maxSteps={3} done />
        <UnitDock cls="runner" name="Runner" hp={0} maxHp={3} steps={0} maxSteps={4} state="Down · 1 turn" done />
      </div>
    </div>
  ),
};

export const MatchStatus: Story = {
  render: () => (
    <div style={col}>
      <TurnTrack turn={7} limit={16} alarm={9} mine />
      <TurnTrack turn={12} limit={16} alarm={9} mine={false} />
      <div style={{ display: 'flex', gap: '8px' }}>
        <CoreStatus own="pedestal" enemy="pedestal" />
        <CoreStatus own="carried" enemy="ground" wide />
      </div>
      <IntelStrip title="Bot · turn 6" lines={['Their Guardian hit your Scout.', 'You saw 2 enemy units move.']} />
    </div>
  ),
};

export const ThumbZone: Story = {
  render: () => (
    <div style={col}>
      <div style={{ alignSelf: 'center' }}><Coach><b>Runner</b> · tap a green tile · 4 steps</Coach></div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
        <UnitDock cls="runner" name="Runner" hp={3} maxHp={3} steps={4} maxSteps={4} selected />
        <UnitDock cls="scout" name="Scout" hp={2} maxHp={3} steps={3} maxSteps={3} />
        <EndTurnButton ready={false} seconds={19} />
      </div>
      <ActionBar onAction={() => undefined} actions={[{ id: 'attack', label: 'Attack', icon: 'fight', danger: true }, { id: 'wait', label: 'Wait', icon: 'wait' }, { id: 'cancel', label: 'Cancel', icon: 'close' }]} />
      <HandRow deck={5} selected={0} onPick={() => undefined} cards={[{ card: 'hook', name: 'Hook' }, { card: 'sprint', name: 'Sprint' }, { card: 'smoke', name: 'Smoke' }]} />
    </div>
  ),
};

export const EndTurn: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: '16px' }}>
      <EndTurnButton ready={false} />
      <EndTurnButton ready />
      <EndTurnButton ready={false} seconds={24} />
      <EndTurnButton ready seconds={7} />
    </div>
  ),
};

export const VersusPlates: Story = {
  render: () => (
    <div style={col}>
      <Versus you={{ name: 'Silent Fox 27', note: 'Ready' }} them={{ name: null, presence: 'waiting', note: 'Link not opened yet' }} />
      <Versus you={{ name: 'Silent Fox 27', note: 'Ready' }} them={{ name: 'Crimson Mantis 81', note: 'Choosing a squad' }} />
      <Versus you={{ name: 'Midnight Cobra 44' }} them={{ name: 'Velvet Heron 10', presence: 'away', note: 'Away · 1:42 to come back' }} />
      <Versus size="hero" you={{ name: 'Silent Fox 27', note: 'Moves first' }} them={{ name: 'Crimson Mantis 81' }} />
    </div>
  ),
};
