import { Button } from '../components/Button.tsx';
import type { IconName } from '../icons.ts';
import s from './ActionBar.module.css';

export interface Action {
  readonly id: string;
  readonly label: string;
  readonly icon: IconName;
  readonly danger?: boolean;
  readonly disabled?: boolean;
}

export interface ActionBarProps {
  readonly actions: readonly Action[];
  readonly onAction: (id: string) => void;
}

/** What the selected unit can do besides moving, as large buttons under the thumb. */
export function ActionBar({ actions, onAction }: ActionBarProps) {
  return (
    <div class={s.bar} id="unit-actions">
      {actions.map((a) => (
        <Button key={a.id} icon={a.icon} variant={a.danger ? 'danger' : 'ghost'} disabled={a.disabled ?? false} onClick={() => onAction(a.id)}>
          {a.label}
        </Button>
      ))}
    </div>
  );
}
