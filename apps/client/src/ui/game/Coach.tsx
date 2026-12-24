import type { ComponentChildren } from 'preact';
import { Icon } from '../components/Icon.tsx';
import type { IconName } from '../icons.ts';
import { TONE_COLOUR } from '../components/tone.ts';
import type { Tone } from '../components/tone.ts';
import s from './Coach.module.css';

export interface CoachProps {
  readonly icon?: IconName;
  /** The accent: ok for a move, danger for an attack, warn for an alarm. */
  readonly tone?: Tone;
  /** One short instruction: what to do now. Use <b> for the unit or card it is about. */
  readonly children: ComponentChildren;
}

/** The one line that tells the person what to do next, just above the thumb zone. */
export function Coach({ icon = 'tap', tone = 'ok', children }: CoachProps) {
  return (
    <p class={`${s.coach} ${tone === 'ok' || tone === 'neutral' ? '' : s.loud}`} id="hint" aria-live="polite" style={{ '--tone': TONE_COLOUR[tone === 'neutral' ? 'ok' : tone] }}>
      <Icon name={icon} size={14} class={s.icon} />
      <span>{children}</span>
    </p>
  );
}
