import { Panel } from '../components/Panel.tsx';
import { Icon } from '../components/Icon.tsx';
import s from './IntelStrip.module.css';

export interface IntelStripProps {
  readonly title: string;
  readonly lines: readonly string[];
  /** Tapping the strip closes it. */
  readonly onClose?: () => void;
}

/** What the opponent did that the person saw: shown at the top, only when something happened. */
export function IntelStrip({ title, lines, onClose }: IntelStripProps) {
  return (
    <button type="button" id="summary" class={s.button} onClick={onClose} title="Tap to close">
      <Panel tone="enemy" fillClass={s.strip}>
        <Icon name="scan" size={18} class={s.icon} />
        <span class={s.who}>{title}</span>
        <ul class={s.lines}>
          {lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </Panel>
    </button>
  );
}
