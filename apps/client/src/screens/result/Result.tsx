import { useState } from 'preact/hooks';
import { Button, Icon, Versus } from '../../ui/index.ts';
import type { Outcome } from '../../match/text.ts';
import type { MatchStats } from '../../match/stats.ts';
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
  /** The person's numbers for the match. */
  readonly stats?: MatchStats | undefined;
  /** Online: the two call signs, and who has asked to play again in the same room. */
  readonly duel?: Duel | undefined;
  /** Not signed in: a line says what an account would keep. */
  readonly guest?: boolean;
  /** Online: ask for a rematch (the note is saved first). */
  readonly onRematch?: ((note: NoteDraft) => void) | undefined;
}

export interface Duel {
  readonly you: string;
  readonly them: string;
  /** The opponent is still in the room: a rematch is possible. */
  readonly open: boolean;
  readonly yourRating?: string | undefined;
  readonly theirRating?: string | undefined;
  /** How the match moved this player's rating ("+18", "1064"); null when it was not rated. */
  readonly move?: { readonly change: string; readonly rating: string } | null | undefined;
  readonly asked: { readonly you: boolean; readonly them: boolean };
}

/** The main button online: rematch, wait for the other's yes, accept theirs, or a new link once they left. */
function rematchButton(duel: Duel | undefined, note: NoteDraft, onDone: ResultProps['onDone'], onRematch: ResultProps['onRematch']) {
  if (!duel || !duel.open || !onRematch) {
    return <Button id="again" variant="primary" icon="rematch" onClick={() => onDone(true, note)}>{duel ? 'New match' : 'Rematch'}</Button>;
  }
  if (duel.asked.you) return <Button id="again" variant="primary" icon="wait" disabled>Waiting…</Button>;
  return <Button id="again" variant="primary" icon="rematch" onClick={() => onRematch(note)}>{duel.asked.them ? 'Accept' : 'Rematch'}</Button>;
}

function plateNote(asked: boolean, open: boolean): string | undefined {
  if (!open) return 'Left the room';
  return asked ? 'Wants a rematch' : undefined;
}

const HEADLINE: Readonly<Record<Outcome, string>> = { win: 'Victory', loss: 'Defeat', draw: 'Draw' };

/** The end of a match: who won, and a quick note for the playtest. */
export function Result({ outcome, sentence, turn, limit, where, online, onDone, stats, duel, guest = false, onRematch }: ResultProps) {
  const [note, setNote] = useState<NoteDraft>(EMPTY_NOTE);
  return (
    <Frame
      id="result"
      over
      footer={
        <>
          <Button icon="menu" onClick={() => onDone(false, note)}>Menu</Button>
          {online ? rematchButton(duel, note, onDone, onRematch) : <Button id="again" variant="primary" icon="rematch" onClick={() => onDone(true, note)}>Rematch</Button>}
        </>
      }
    >
      <header class={s.head}>
        <span class={s.turn}>Turn {turn} of {limit}</span>
        <h1 class={`${s.headline} ${s[outcome]}`}>{HEADLINE[outcome]}</h1>
        <p class={s.sentence}>{sentence}</p>
        {duel?.move && <p class={s.move} id="rating-move"><Icon name="rank" size={18} /><b>{duel.move.change}</b> Your rating is now {duel.move.rating}</p>}
      </header>
      {stats && (
        <dl class={s.stats} aria-label="Your match in numbers">
          <Stat label="Damage dealt" value={stats.dealt} />
          <Stat label="Damage taken" value={stats.taken} />
          <Stat label="Enemies downed" value={stats.downs} />
          <Stat label="Units lost" value={stats.lost} />
          <Stat label="Cards played" value={stats.cards} />
          <Stat label="Tiles moved" value={stats.tiles} />
        </dl>
      )}
      {duel && (
        <div class={s.duel} aria-live="polite">
          <Versus
            you={{ name: duel.you, rating: duel.yourRating, note: plateNote(duel.asked.you, true) }}
            them={{ name: duel.them, rating: duel.theirRating, note: plateNote(duel.asked.them, duel.open), presence: duel.open ? 'here' : 'away' }}
          />
          {duel.open && duel.asked.them && !duel.asked.you && <p class={s.ask}>{duel.them} wants a rematch, sides swapped.</p>}
          {duel.open && duel.asked.you && !duel.asked.them && <p class={s.ask}>Asked. The match starts when {duel.them} says yes.</p>}
        </div>
      )}
      <NoteForm value={note} onChange={setNote} online={online} />
      <p class={s.where}>A note helps decide what to fix. It is saved {where}, with the match.</p>
      {guest && <p class={s.where} id="guest-hint">With an account, the matches you finish stay in your history.</p>}
    </Frame>
  );
}

function Stat({ label, value }: { readonly label: string; readonly value: number }) {
  return (
    <div class={s.stat}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
