import { TONE_COLOUR } from './tone.ts';
import type { Tone } from './tone.ts';
import s from './Toast.module.css';

export interface ToastProps {
  readonly text: string;
  readonly tone?: Tone;
}

/** A short message that the screen removes after a moment. */
export function Toast({ text, tone = 'neutral' }: ToastProps) {
  return <div class={s.toast} role="status" style={{ '--tone': TONE_COLOUR[tone] }}>{text}</div>;
}
