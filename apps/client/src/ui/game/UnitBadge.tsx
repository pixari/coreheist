import type { ClassId } from '@coreheist/rules';
import { Icon } from '../components/Icon.tsx';
import { CLASS_LOOKS } from '../catalog/classes.ts';
import s from './UnitBadge.module.css';

export interface UnitBadgeProps {
  readonly cls: ClassId;
  readonly team?: 'own' | 'enemy';
  /** Diameter in px. */
  readonly size?: number;
  readonly carrying?: boolean;
  readonly label?: string;
}

/** A unit's class as a hologram disc. */
export function UnitBadge({ cls, team = 'own', size = 44, carrying = false, label }: UnitBadgeProps) {
  return (
    <span class={`${s.badge} ${team === 'enemy' ? s.enemy : ''} ${carrying ? s.carrying : ''}`} style={{ '--d': `${size}px` }}>
      <Icon name={CLASS_LOOKS[cls].icon} size={Math.round(size * 0.46)} {...(label ? { label } : {})} />
    </span>
  );
}
