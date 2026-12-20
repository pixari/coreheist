import { RULES_TEXT } from '../../match/text.ts';
import { Frame } from '../frame/Frame.tsx';
import type { MainTab } from '../frame/Frame.tsx';
import s from './Rules.module.css';

export interface RulesProps {
  readonly onBack: () => void;
  /** Opened from a running match: no main tabs, the board stays in view behind. */
  readonly inMatch?: boolean;
  readonly onTab?: (tab: MainTab) => void;
}

/** How to play, in short sections. */
export function Rules({ onBack, inMatch = false, onTab }: RulesProps) {
  return (
    <Frame id="rules" title="How to play" onBack={onBack} over={inMatch} {...(!inMatch && onTab ? { tab: 'rules' as const, onTab } : {})}>
      {RULES_TEXT.map((section) => (
        <section key={section.title} class={s.section}>
          <h2 class={s.heading}>{section.title}</h2>
          <ul class={s.list}>
            {section.lines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
      ))}
    </Frame>
  );
}
