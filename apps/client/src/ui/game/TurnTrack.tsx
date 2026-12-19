import { Panel } from '../components/Panel.tsx';
import s from './TurnTrack.module.css';

export interface TurnTrackProps {
  /** The current turn, from 1. */
  readonly turn: number;
  readonly limit: number;
  /** The turn from which the alarm reveals the carriers, if any. */
  readonly alarm?: number;
  readonly mine: boolean;
}

/** Where the match stands: one segment per turn, the current one raised, the alarm turn underlined. */
export function TurnTrack({ turn, limit, alarm, mine }: TurnTrackProps) {
  return (
    <Panel fillClass={`${s.track} ${mine ? '' : s.theirs}`}>
      <span class={s.number} aria-label={`${mine ? 'Your' : 'Their'} turn ${turn} of ${limit}`}>
        {turn}
        <small>/{limit}</small>
      </span>
      <span class={s.segs} aria-hidden="true">
        {Array.from({ length: limit }, (_, i) => {
          const n = i + 1;
          return <i key={n} class={`${s.seg} ${n < turn ? s.past : n === turn ? s.now : ''} ${n === alarm ? s.alarm : ''}`} />;
        })}
      </span>
    </Panel>
  );
}
