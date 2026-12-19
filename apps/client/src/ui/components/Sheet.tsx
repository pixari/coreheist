import type { ComponentChildren } from 'preact';
import { TONE_COLOUR } from './tone.ts';
import type { Tone } from './tone.ts';
import s from './Sheet.module.css';

export interface SheetProps {
  readonly title?: string;
  readonly tone?: Tone;
  /** Called on a tap outside the sheet. Without it, the outside stays usable (no scrim). */
  readonly onClose?: () => void;
  readonly children: ComponentChildren;
}

/** A panel that rises from the bottom, under the thumb. */
export function Sheet({ title, tone = 'neutral', onClose, children }: SheetProps) {
  return (
    <>
      {onClose && <div class={s.scrim} onClick={onClose} />}
      <section class={s.sheet} style={{ '--tone': TONE_COLOUR[tone] }} role="dialog" aria-label={title}>
        <div class={s.grab} />
        {title && <h2 class={s.title}>{title}</h2>}
        {children}
      </section>
    </>
  );
}
