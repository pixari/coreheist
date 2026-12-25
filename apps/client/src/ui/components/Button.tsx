import type { ComponentChildren } from 'preact';
import { Icon } from './Icon.tsx';
import type { IconName } from '../icons.ts';
import s from './Button.module.css';

export interface ButtonProps {
  readonly variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  readonly size?: 'normal' | 'large';
  readonly icon?: IconName;
  /** A second, smaller line under the label. */
  readonly sub?: string;
  /** Fill the width of the parent. */
  readonly block?: boolean;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
  /** Submits the form with this id, which may be elsewhere on the screen (the footer is outside it). */
  readonly submits?: string;
  readonly id?: string;
  readonly class?: string | undefined;
  readonly children: ComponentChildren;
}

export function Button({ variant = 'ghost', size = 'normal', icon, sub, block = false, disabled = false, onClick, submits, id, class: cls = '', children }: ButtonProps) {
  const classes = [s.button, s[variant], size === 'large' ? s.large : '', block ? s.block : '', cls].filter(Boolean).join(' ');
  return (
    <button type={submits ? 'submit' : 'button'} form={submits} id={id} class={classes} disabled={disabled} onClick={onClick}>
      {icon && <Icon name={icon} size={size === 'large' ? 26 : 18} />}
      {sub ? (
        <span class={s.text}>
          {children}
          <span class={s.sub}>{sub}</span>
        </span>
      ) : (
        children
      )}
    </button>
  );
}
