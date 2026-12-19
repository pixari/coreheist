import { Icon } from './Icon.tsx';
import type { IconName } from '../icons.ts';
import s from './TabBar.module.css';

export interface Tab<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon: IconName;
}

export interface TabBarProps<T extends string> {
  readonly tabs: readonly Tab<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/** The phone's main navigation, at the bottom of the screen. */
export function TabBar<T extends string>({ tabs, value, onChange }: TabBarProps<T>) {
  return (
    <nav class={s.bar}>
      {tabs.map((t) => (
        <button type="button" key={t.value} class={s.tab} aria-current={t.value === value ? 'page' : undefined} onClick={() => onChange(t.value)}>
          <Icon name={t.icon} size={22} />
          {t.label}
        </button>
      ))}
    </nav>
  );
}
