import { ICONS } from '../icons.ts';
import type { IconName } from '../icons.ts';

export interface IconProps {
  readonly name: IconName;
  /** Size in px; defaults to 18. */
  readonly size?: number;
  /** A text alternative; without one the icon is decorative and hidden from screen readers. */
  readonly label?: string;
  readonly class?: string | undefined;
}

export function Icon({ name, size = 18, label, class: cls }: IconProps) {
  const Glyph = ICONS[name];
  return <Glyph size={size} strokeWidth={2} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} class={cls} />;
}
