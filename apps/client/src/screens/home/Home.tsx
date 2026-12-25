import { CLASSES, RULES } from '@coreheist/rules';
import { Button, CardFace, EmptySlot, Icon, Panel, UnitProfile } from '../../ui/index.ts';
import type { Choices } from '../../match/choices.ts';
import { mapName } from '../../match/choices.ts';
import { CLASS_NAMES } from '../../match/input.ts';
import { CARD_NAMES } from '../../match/text.ts';
import { Frame, Label, LinkButton } from '../frame/Frame.tsx';
import type { MainTab } from '../frame/Frame.tsx';
import type { LoadoutTab } from '../loadout/Loadout.tsx';
import { BetaBadge, FeedbackButton } from './Beta.tsx';
import beta from './Beta.module.css';
import s from './Home.module.css';

export type Mode = 'bot' | 'friend' | 'find';

/** The longest bar of each stat, so the three classes compare at a glance. */
export const STAT_SCALE = {
  hp: Math.max(...Object.values(CLASSES).map((c) => c.hp)),
  move: Math.max(...Object.values(CLASSES).map((c) => c.move)),
  sight: Math.max(...Object.values(CLASSES).map((c) => c.sight)),
};

export interface HomeProps {
  readonly choices: Choices;
  readonly mode: Mode;
  /** Opened from an invite link: the map comes from the host and the only way is to join. */
  readonly invited?: boolean;
  /** Who invited the person, by call sign, when the link says. */
  readonly inviter?: string | null;
  /** Why the match cannot start yet (an unfinished deck), or null. */
  readonly problem: string | null;
  readonly onMode: (mode: Mode) => void;
  readonly onEdit: (tab: LoadoutTab) => void;
  readonly onSettings: () => void;
  readonly onPlay: () => void;
  readonly onTab: (tab: MainTab) => void;
  readonly onAbout: () => void;
  readonly onFeedback: () => void;
}

/** The first screen: your squad and deck at a glance, how to play, and one big button. */
export function Home({ choices, mode, invited = false, inviter = null, problem, onMode, onEdit, onSettings, onPlay, onTab, onAbout, onFeedback }: HomeProps) {
  const slots = Array.from({ length: RULES.deckSize }, (_, i) => choices.deck[i]);
  const where = `${mapName(choices.map)} · ${choices.night ? 'night' : 'day'}`;
  const sub = problem ?? (invited ? 'Pick your squad, then join · 30 s turns' : mode === 'find' ? 'The game picks the map · 30 s turns' : mode === 'bot' ? `${where} · no clock` : `${where} · 30 s turns`);
  return (
    <Frame
      id="home"
      tab="play"
      onTab={onTab}
      {...(invited || mode === 'find' ? {} : {
        stage: (
          <div class={s.stage}>
            <span class={s.stageLabel}>{choices.night ? 'Night match on' : 'Match on'}</span>
            <span class={s.stageMap}>{mapName(choices.map)}</span>
            <span class={s.stageHint}><i class={s.ownDot} />Your squad starts at the blue base</span>
          </div>
        ),
      })}
      footer={
        <Button id="start" variant="primary" size="large" icon="play" sub={sub} block disabled={problem !== null} onClick={onPlay}>
          {invited ? 'Join' : 'Play'}
        </Button>
      }
    >
      <header class={s.brand}>
        <span class={s.logo} aria-hidden="true"><Icon name="core" size={22} /></span>
        <h1 class={s.word}>Core<span>Heist</span></h1>
        <BetaBadge onClick={onAbout} />
      </header>
      <div class={beta.under}>
        <p class={s.tagline}>Steal their core. Bring it home.</p>
        {!invited && <FeedbackButton onClick={onFeedback} />}
      </div>

      {invited && (
        <Panel tone="target" glow>
          <p class={s.invite}>
            <Icon name="friend" size={18} />
            {inviter ? <span><b>{inviter}</b> challenges you to a match.</span> : 'You were invited to a match.'} Check your squad and deck, then join. Each turn lasts 30 seconds.
          </p>
        </Panel>
      )}

      <section class={s.section}>
        <Label aside={<LinkButton onClick={() => onEdit('squad')} label="Edit squad">Edit</LinkButton>}>Your squad</Label>
        <div class={s.squad}>
          {choices.squad.map((cls, i) => (
            <UnitProfile key={i} cls={cls} name={CLASS_NAMES[cls]} stats={CLASSES[cls]} scale={STAT_SCALE} onClick={() => onEdit('squad')} />
          ))}
        </div>
      </section>

      <section class={s.section}>
        <Label aside={<LinkButton onClick={() => onEdit('deck')} label="Edit deck">Edit</LinkButton>}>
          Deck {choices.deck.length}/{RULES.deckSize}
        </Label>
        <button type="button" class={s.strip} onClick={() => onEdit('deck')} aria-label={`Deck: ${choices.deck.map((c) => CARD_NAMES[c]).join(', ') || 'empty'}`}>
          {slots.map((c, i) => (c ? <CardFace key={i} card={c} name={CARD_NAMES[c]} variant="slot" /> : <EmptySlot key={i} />))}
        </button>
      </section>

      {!invited && (
        <section class={s.section}>
          <Label
            aside={mode !== 'find' && (
              <button type="button" id="settings" class={s.settings} onClick={onSettings} aria-label={`Map and light: ${where}. Change`}>
                <Icon name="map" size={14} />
                {mapName(choices.map)}
                <Icon name={choices.night ? 'night' : 'day'} size={14} />
                <Icon name="next" size={14} />
              </button>
            )}
          >
            Match
          </Label>
          <div class={s.modes} role="radiogroup" aria-label="Opponent">
            <ModeOption id="mode-find" icon="waiting" title="Find opponent" text="Someone near your rating · 30 s" on={mode === 'find'} onPick={() => onMode('find')} />
            <ModeOption id="mode-bot" icon="bot" title="Vs bot" text="Practice, no clock" on={mode === 'bot'} onPick={() => onMode('bot')} />
            <ModeOption id="mode-friend" icon="friend" title="Vs friend" text="Send a link · 30 s" on={mode === 'friend'} onPick={() => onMode('friend')} />
          </div>
        </section>
      )}
    </Frame>
  );
}

interface ModeOptionProps {
  readonly id: string;
  readonly icon: 'bot' | 'friend' | 'waiting';
  readonly title: string;
  readonly text: string;
  readonly on: boolean;
  readonly onPick: () => void;
}

function ModeOption({ id, icon, title, text, on, onPick }: ModeOptionProps) {
  return (
    <button type="button" id={id} role="radio" aria-checked={on} class={s.modeButton} onClick={onPick}>
      <Panel tone={on ? 'own' : 'neutral'} glow={on} fillClass={s.mode}>
        <Icon name={icon} size={20} />
        <span class={s.modeText}>
          <span class={s.modeTitle}>{title}</span>
          <span class={s.modeSub}>{text}</span>
        </span>
        <span class={`${s.radio} ${on ? s.radioOn : ''}`} />
      </Panel>
    </button>
  );
}
