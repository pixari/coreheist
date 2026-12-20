import { useState } from 'preact/hooks';
import { CARD_IDS, CLASS_IDS, CLASSES, RULES } from '@coreheist/rules';
import type { CardId } from '@coreheist/rules';
import { CardFace, CARDS, Chip, CLASS_LOOKS, EmptySlot, IconButton, Panel, Segmented, UnitBadge } from '../../ui/index.ts';
import type { CardKind } from '../../ui/index.ts';
import type { Choices } from '../../match/choices.ts';
import { addCard, canAdd, canPlace, copies, placeClass, removeAt } from '../../match/choices.ts';
import { CLASS_NAMES } from '../../match/input.ts';
import { CARD_NAMES, CARD_TEXT, CLASS_ABILITY } from '../../match/text.ts';
import { Frame, Label } from '../frame/Frame.tsx';
import type { MainTab } from '../frame/Frame.tsx';
import s from './Loadout.module.css';

export type LoadoutTab = 'squad' | 'deck';

export interface LoadoutProps {
  readonly tab: LoadoutTab;
  readonly choices: Choices;
  readonly onTab: (tab: LoadoutTab) => void;
  readonly onChange: (choices: Choices) => void;
  /** A random squad or deck, for the open tab. */
  readonly onRandom: (tab: LoadoutTab) => void;
  readonly onBack: () => void;
  readonly onMainTab: (tab: MainTab) => void;
}

/** Squad and deck: what you bring to a match. Changes are kept as they are made. */
export function Loadout({ tab, choices, onTab, onChange, onRandom, onBack, onMainTab }: LoadoutProps) {
  const count = choices.deck.length;
  return (
    <Frame
      id="loadout"
      title={tab === 'squad' ? 'Squad' : 'Deck'}
      onBack={onBack}
      tab="squad"
      onTab={onMainTab}
      aside={
        <>
          {tab === 'deck' && <span class={`${s.count} ${count === RULES.deckSize ? s.full : ''}`}>{count}/{RULES.deckSize}</span>}
          <IconButton icon="random" label={tab === 'squad' ? 'Random squad' : 'Random deck'} onClick={() => onRandom(tab)} />
        </>
      }
      top={
        <Segmented
          label="Squad or deck"
          value={tab}
          onChange={onTab}
          options={[
            { value: 'squad', label: `Squad ${choices.squad.length}/${RULES.squadSize}` },
            { value: 'deck', label: `Deck ${count}/${RULES.deckSize}` },
          ]}
        />
      }
    >
      {tab === 'squad' ? <SquadEditor choices={choices} onChange={onChange} /> : <DeckEditor choices={choices} onChange={onChange} />}
    </Frame>
  );
}

function SquadEditor({ choices, onChange }: { readonly choices: Choices; readonly onChange: (c: Choices) => void }) {
  return (
    <>
      <Label>
        {RULES.squadSize} units · at most {RULES.maxSameClass} alike
      </Label>
      {choices.squad.map((cls, slot) => {
        const k = CLASSES[cls];
        return (
          <Panel key={slot} fillClass={s.slot}>
            <div class={s.unit}>
              <UnitBadge cls={cls} size={48} />
              <div class={s.unitText}>
                <span class={s.unitName}>{CLASS_NAMES[cls]}</span>
                <span class={s.stats}>
                  HP {k.hp} · Move {k.move} · Sight {k.sight}
                </span>
                <span class={s.ability}>{CLASS_ABILITY[cls]}</span>
              </div>
            </div>
            <div class={s.classes} role="group" aria-label={`Unit ${slot + 1}`}>
              {CLASS_IDS.map((c) => (
                <Chip key={c} icon={CLASS_LOOKS[c].icon} on={c === cls} disabled={!canPlace(choices.squad, slot, c)} onClick={() => onChange({ ...choices, squad: placeClass(choices.squad, slot, c) })}>
                  {CLASS_NAMES[c]}
                </Chip>
              ))}
            </div>
          </Panel>
        );
      })}
    </>
  );
}

function DeckEditor({ choices, onChange }: { readonly choices: Choices; readonly onChange: (c: Choices) => void }) {
  const [kind, setKind] = useState<CardKind | 'all'>('all');
  const kinds = [...new Set(CARD_IDS.map((c) => CARDS[c].kind))];
  const shown = CARD_IDS.filter((c) => kind === 'all' || CARDS[c].kind === kind);
  const slots = Array.from({ length: RULES.deckSize }, (_, i) => choices.deck[i]);
  const add = (card: CardId): void => onChange({ ...choices, deck: addCard(choices.deck, card) });
  const full = choices.deck.length >= RULES.deckSize;
  return (
    <>
      <div class={s.strip}>
        {slots.map((c, i) =>
          c ? (
            <button key={i} type="button" class={s.stripCard} aria-label={`Take ${CARD_NAMES[c]} out`} onClick={() => onChange({ ...choices, deck: removeAt(choices.deck, i) })}>
              <CardFace card={c} name={CARD_NAMES[c]} variant="slot" />
            </button>
          ) : (
            <EmptySlot key={i} />
          ),
        )}
      </div>
      <p class={s.hint}>
        {full
          ? 'The deck is full. Tap a card in the strip to take it out.'
          : `Tap a card to add it (at most ${RULES.maxCopies} of each). Tap it in the strip to take it out.`}
      </p>
      <div class={s.filters} role="group" aria-label="Show">
        <Chip on={kind === 'all'} onClick={() => setKind('all')}>All</Chip>
        {kinds.map((k) => (
          <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
            {k.charAt(0).toUpperCase() + k.slice(1)}
          </Chip>
        ))}
      </div>
      <div class={s.cards}>
        {shown.map((c) => (
          <CardFace
            key={c}
            card={c}
            name={CARD_NAMES[c]}
            text={CARD_TEXT[c]}
            copies={copies(choices.deck, c)}
            maxCopies={RULES.maxCopies}
            disabled={!canAdd(choices.deck, c)}
            onClick={() => add(c)}
          />
        ))}
      </div>
    </>
  );
}
