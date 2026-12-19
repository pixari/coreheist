import type { CardId } from '@coreheist/rules';
import { CardFace } from './CardFace.tsx';
import s from './HandRow.module.css';

export interface HandRowProps {
  readonly cards: readonly { readonly card: CardId; readonly name: string }[];
  readonly selected?: number | null;
  /** Cards left in the deck. */
  readonly deck: number;
  readonly disabled?: boolean;
  readonly onPick?: (index: number) => void;
}

/** The hand as a row of compact cards, with the deck count at the end. */
export function HandRow({ cards, selected = null, deck, disabled = false, onPick }: HandRowProps) {
  return (
    <div class={s.row} id="hand">
      {cards.map((c, i) => (
        <div class={s.card} key={`${c.card}-${i}`}>
          <CardFace card={c.card} name={c.name} variant="compact" selected={selected === i} disabled={disabled} {...(onPick ? { onClick: () => onPick(i) } : {})} />
        </div>
      ))}
      <div class={s.deck} aria-label={`${deck} cards left in the deck`}>{deck}</div>
    </div>
  );
}
