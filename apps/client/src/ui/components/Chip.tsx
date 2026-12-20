import type { ComponentChildren } from 'preact';
import { Icon } from './Icon.tsx';
import type { IconName } from '../icons.ts';
import { TONE_COLOUR } from './tone.ts';
import type { Tone } from './tone.ts';
import s from './Chip.module.css';

export interface ChipProps {
  readonly icon?: IconName;
  readonly on?: boolean;
  readonly tone?: Tone;
  readonly disabled?: boolean;
  /** With a handler the chip is a button (a filter or a choice); without, a label. */
  readonly onClick?: () => void;
  readonly children: ComponentChildren;
}

export function Chip({ icon, on = false, tone = 'own', disabled = false, onClick, children }: ChipProps) {
  const content = (
    <>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </>
  );
  const cls = `${s.chip} ${on ? s.on : ''}`;
  const style = { '--tone': TONE_COLOUR[tone] };
  return onClick ? (
    <button type="button" class={cls} style={style} aria-pressed={on} disabled={disabled} onClick={onClick}>{content}</button>
  ) : (
    <span class={cls} style={style}>{content}</span>
  );
}
