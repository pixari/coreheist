import { Panel } from '../components/Panel.tsx';
import s from './CoreStatus.module.css';

export type CorePlace = 'pedestal' | 'ground' | 'carried';

export interface CoreStatusProps {
  readonly own: CorePlace;
  readonly enemy: CorePlace;
  /** Show the words next to the gems (wide screens). */
  readonly wide?: boolean;
}

const WORD: Readonly<Record<CorePlace, string>> = { pedestal: 'safe', ground: 'dropped', carried: 'taken' };

/** The two cores: a gem that pulses when a core is off its pedestal. */
export function CoreStatus({ own, enemy, wide = false }: CoreStatusProps) {
  return (
    <Panel fillClass={`${s.cores} ${wide ? s.wide : ''}`}>
      <span class={s.core}>
        <i class={`${s.gem} ${s.own} ${own === 'pedestal' ? '' : s.away}`} />
        <span class={s.text}>
          <span class={s.hidden}>Your core: </span>
          {WORD[own]}
        </span>
      </span>
      <span class={s.core}>
        <i class={`${s.gem} ${s.enemy} ${enemy === 'pedestal' ? '' : s.away}`} />
        <span class={s.text}>
          <span class={s.hidden}>Their core: </span>
          {WORD[enemy]}
        </span>
      </span>
    </Panel>
  );
}
