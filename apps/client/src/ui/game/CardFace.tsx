import type { CardId } from '@coreheist/rules';
import { Panel } from '../components/Panel.tsx';
import { Icon } from '../components/Icon.tsx';
import { CARDS } from '../catalog/cards.ts';
import { cssColour, KINDS } from '../catalog/kinds.ts';
import s from './CardFace.module.css';

export interface CardFaceProps {
  readonly card: CardId;
  /** The card's name and rules text come from the screen (the wording lives in match/text.ts). */
  readonly name: string;
  readonly text?: string;
  /** full: the deck screen; compact: the hand; slot: one place in the deck strip. */
  readonly variant?: 'full' | 'compact' | 'slot';
  readonly selected?: boolean;
  readonly disabled?: boolean;
  /** Copies in the deck, for the full face: filled diamonds out of `maxCopies`. */
  readonly copies?: number;
  readonly maxCopies?: number;
  readonly onClick?: () => void;
}

/** A card's face, built from the catalog: kind colour, kind label and picture. */
export function CardFace({ card, name, text, variant = 'full', selected = false, disabled = false, copies, maxCopies = 2, onClick }: CardFaceProps) {
  const look = CARDS[card];
  const style = { '--k': cssColour(KINDS[look.kind].colour) };
  const inner =
    variant === 'slot' ? (
      <Panel cut="small" fillClass={s.slot}>
        <Icon name={look.icon} size={16} class={s.glyph} label={name} />
      </Panel>
    ) : variant === 'compact' ? (
      <Panel cut="small" tone={selected ? 'target' : 'neutral'} glow={selected} fillClass={s.compact}>
        <Icon name={look.icon} size={20} class={s.glyph} />
        <span class={s.hidden}>{look.kind}: </span>
        <span class={s.name}>{breakable(name)}</span>
      </Panel>
    ) : (
      <Panel cut="small" tone={selected ? 'target' : 'neutral'} glow={selected} fillClass={s.full}>
        <div class={s.art}>
          <Icon name={look.icon} size={30} class={s.glyph} />
        </div>
        {copies !== undefined && (
          <span class={s.copies} aria-label={`${copies} of ${maxCopies} in the deck`}>
            {Array.from({ length: maxCopies }, (_, i) => <i key={i} class={`${s.copy} ${i < copies ? s.copyOn : ''}`} />)}
          </span>
        )}
        <div class={s.body}>
          <span class={s.kind}>{look.kind}</span>
          <span class={s.name}>{name}</span>
          {text && <p class={s.text}>{text}</p>}
        </div>
      </Panel>
    );
  const cls = [s.card, selected ? s.selected : '', copies === 0 ? s.zero : ''].filter(Boolean).join(' ');
  if (!onClick) return <div class={cls} style={style} data-card={card}>{inner}</div>;
  return (
    <button type="button" class={`${cls} ${s.button}`} style={style} data-card={card} aria-pressed={selected} disabled={disabled} onClick={onClick}>
      {inner}
    </button>
  );
}

/** An empty place in the deck strip. */
export function EmptySlot() {
  return <div class={s.emptySlot} role="img" aria-label="Empty slot" />;
}

/**
 * Soft hyphens between the syllables of long words, so a narrow card breaks "Barri-cade" and never
 * "Barric-ade" or mid-letter; browsers without a hyphenation dictionary use them too.
 */
export function breakable(name: string): string {
  return name.replace(/[A-Za-z]{7,}/g, (w) => w.replace(/([aeiouy][^aeiouy\s])(?=[^aeiouy][aeiouy][a-z]{2,})/gi, '$1\u00AD'));
}
