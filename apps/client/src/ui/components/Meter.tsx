import { TONE_COLOUR } from './tone.ts';
import type { Tone } from './tone.ts';
import s from './Meter.module.css';

export interface PipsProps {
  readonly value: number;
  readonly max: number;
  /** Pips about to be lost, shown blinking at the end of the filled ones (an attack preview). */
  readonly losing?: number;
  readonly tone?: Tone;
  readonly label: string;
  /** Pip size in px. */
  readonly width?: number;
  readonly height?: number;
}

/** A count as pips: health, steps left. */
export function Pips({ value, max, losing = 0, tone = 'ok', label, width = 12, height = 5 }: PipsProps) {
  const keep = Math.max(0, value - losing);
  return (
    <span class={s.pips} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} style={{ '--tone': TONE_COLOUR[tone], '--w': `${width}px`, '--h': `${height}px` }}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} class={`${s.pip} ${i >= value ? s.empty : i >= keep ? s.losing : ''}`} />
      ))}
    </span>
  );
}

export interface BarProps {
  readonly label: string;
  /** 0 to 1. */
  readonly value: number;
  readonly tone?: Tone;
}

/** A stat as a short bar with a label. */
export function Bar({ label, value, tone = 'own' }: BarProps) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <span class={s.bar} style={{ '--tone': TONE_COLOUR[tone] }}>
      {label}
      <span class={s.track} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span class={s.value} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}
