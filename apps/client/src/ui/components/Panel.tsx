import type { ComponentChildren, CSSProperties } from 'preact';
import { TONE_COLOUR } from './tone.ts';
import type { Tone } from './tone.ts';
import s from './Panel.module.css';

export interface PanelProps {
  readonly tone?: Tone;
  readonly cut?: 'small' | 'medium' | 'large';
  /** A soft glow in the tone's colour, for the thing that matters now. */
  readonly glow?: boolean;
  readonly class?: string | undefined;
  /** Classes for the inner fill, where padding and layout go. */
  readonly fillClass?: string | undefined;
  readonly style?: CSSProperties;
  readonly children?: ComponentChildren;
}

/** The base surface of the vault interface: a chamfered panel with a gradient edge. */
export function Panel({ tone = 'neutral', cut = 'medium', glow = false, class: cls = '', fillClass = '', style, children }: PanelProps) {
  const classes = [s.panel, tone === 'neutral' ? s.neutral : '', cut === 'medium' ? '' : s[cut], glow ? s.glow : '', cls].filter(Boolean).join(' ');
  return (
    <div class={classes} style={{ '--tone': TONE_COLOUR[tone], ...style }}>
      <div class={`${s.fill} ${fillClass}`}>{children}</div>
    </div>
  );
}
