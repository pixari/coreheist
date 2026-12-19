import type { ComponentChildren } from 'preact';
import { Icon } from '../components/Icon.tsx';
import type { IconName } from '../icons.ts';
import s from './Coach.module.css';

export interface CoachProps {
  readonly icon?: IconName;
  /** One short instruction: what to do now. Use <b> for the unit or card it is about. */
  readonly children: ComponentChildren;
}

/** The one line that tells the person what to do next, just above the thumb zone. */
export function Coach({ icon = 'tap', children }: CoachProps) {
  return (
    <p class={s.coach} id="hint" aria-live="polite">
      <Icon name={icon} size={14} class={s.icon} />
      <span>{children}</span>
    </p>
  );
}
