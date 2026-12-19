/** The accent of a component: its edge and glow. */
export type Tone = 'neutral' | 'own' | 'enemy' | 'ok' | 'target' | 'danger' | 'warn';

/** The colour variable of a tone. */
export const TONE_COLOUR: Readonly<Record<Tone, string>> = {
  neutral: 'var(--colour-edge)',
  own: 'var(--colour-own)',
  enemy: 'var(--colour-enemy)',
  ok: 'var(--colour-ok)',
  target: 'var(--colour-target)',
  danger: 'var(--colour-danger)',
  warn: 'var(--colour-warn)',
};
