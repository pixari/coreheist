import { useEffect, useRef, useState } from 'preact/hooks';
import { Versus } from '../../ui/index.ts';
import s from './Overture.module.css';

export interface Players {
  /** Call signs, or "You" and "Bot" against the bot. */
  readonly you: string;
  readonly them: string;
  /** Ratings, online between accounts. */
  readonly yourRating?: string | undefined;
  readonly theirRating?: string | undefined;
  /** "Rated match", or why it is not. */
  readonly stake?: string | null;
  /** Where the match is played, in words: "Map #209 · night". */
  readonly where: string;
}

/** How long the face-off stays before the board is free, in ms. */
export const INTRO_MS = 2600;
/** How long "Your turn" stays, in ms. */
export const BANNER_MS = 1300;

/**
 * The face-off at the start of a match: both names, the map, who moves first. It goes by itself, or on
 * a tap; it does not come back on a reload past the first turn.
 */
export function MatchIntro({ players, youFirst, onDone, still = false }: {
  readonly players: Players; readonly youFirst: boolean; readonly onDone: () => void;
  /** For stories and snapshots: no motion, and it stays. */
  readonly still?: boolean;
}) {
  useEffect(() => {
    if (still) return;
    const t = window.setTimeout(onDone, INTRO_MS);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div class={`${s.intro} ${still ? s.still : ''}`} id="intro" role="dialog" aria-label="Match starting" onClick={onDone}>
      <div class={s.introBody}>
        <span class={s.kicker}>{players.where}</span>
        <Versus size="hero" you={{ name: players.you, rating: players.yourRating, note: youFirst ? 'Moves first' : undefined }} them={{ name: players.them, rating: players.theirRating, note: youFirst ? undefined : 'Moves first' }} />
        {players.stake && <span class={s.kicker}>{players.stake}</span>}
        <span class={s.goal}>Steal their core. Bring it home.</span>
      </div>
    </div>
  );
}

/** A sweep across the screen when the person's turn starts. It never blocks a tap. */
export function TurnBanner({ turnKey, text }: { readonly turnKey: string | null; readonly text: string }) {
  const [shown, setShown] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    // Not on the first render: a reload in the middle of a turn does not announce it again.
    if (first.current) { first.current = false; return; }
    if (turnKey === null) return;
    setShown(turnKey);
    const t = window.setTimeout(() => setShown(null), BANNER_MS);
    return () => window.clearTimeout(t);
  }, [turnKey]);
  if (shown === null) return null;
  return (
    <div class={s.banner} id="turn-banner" key={shown} aria-hidden="true">
      <span class={s.bannerText}>{text}</span>
    </div>
  );
}
