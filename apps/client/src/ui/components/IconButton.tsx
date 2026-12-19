import { Icon } from './Icon.tsx';
import type { IconName } from '../icons.ts';
import s from './IconButton.module.css';

export interface IconButtonProps {
  readonly icon: IconName;
  /** Read by screen readers and shown as a tooltip; an icon alone says nothing to them. */
  readonly label: string;
  readonly on?: boolean;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
  readonly id?: string;
}

export function IconButton({ icon, label, on = false, disabled = false, onClick, id }: IconButtonProps) {
  return (
    <button type="button" id={id} class={`${s.button} ${on ? s.on : ''}`} aria-label={label} title={label} aria-pressed={on} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={18} />
    </button>
  );
}
