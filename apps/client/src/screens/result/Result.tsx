import { useState } from 'preact/hooks';
import { Button } from '../../ui/index.ts';
import type { Outcome } from '../../match/text.ts';
import { Frame } from '../frame/Frame.tsx';
import { EMPTY_NOTE, NoteForm } from '../note/NoteForm.tsx';
import type { NoteDraft } from '../note/NoteForm.tsx';
import s from './Result.module.css';

export interface ResultProps {
  readonly outcome: Outcome;
  /** One sentence on how it ended ("You win by capture."). */
  readonly sentence: string;
  readonly turn: number;
  readonly limit: number;
  /** Where a note is kept, in words ("on this device"). */
  readonly where: string;
  readonly online: boolean;
  /**
   * The person leaves the screen: `again` starts another match (a rematch against the bot, or a new
   * link online), otherwise back to the menu. The note is passed even when empty: it is saved with
   * the match either way.
   */
  readonly onDone: (again: boolean, note: NoteDraft) => void;
}

const HEADLINE: Readonly<Record<Outcome, string>> = { win: 'Victory', loss: 'Defeat', draw: 'Draw' };

/** The end of a match: who won, and a quick note for the playtest. */
export function Result({ outcome, sentence, turn, limit, where, online, onDone }: ResultProps) {
  const [note, setNote] = useState<NoteDraft>(EMPTY_NOTE);
  return (
    <Frame
      id="result"
      over
      footer={
        <>
          <Button icon="menu" onClick={() => onDone(false, note)}>Menu</Button>
          <Button variant="primary" icon="rematch" onClick={() => onDone(true, note)}>{online ? 'New match' : 'Rematch'}</Button>
        </>
      }
    >
      <header class={s.head}>
        <span class={s.turn}>Turn {turn} of {limit}</span>
        <h1 class={`${s.headline} ${s[outcome]}`}>{HEADLINE[outcome]}</h1>
        <p class={s.sentence}>{sentence}</p>
      </header>
      <NoteForm value={note} onChange={setNote} />
      <p class={s.where}>A note helps decide what to fix. It is saved {where}, with the match.</p>
    </Frame>
  );
}
