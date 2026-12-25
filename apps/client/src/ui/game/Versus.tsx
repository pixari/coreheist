import s from './Versus.module.css';

export type Presence = 'here' | 'away' | 'waiting';

export interface PlayerPlate {
  readonly name: string | null;
  /** "1064", next to the name; nothing for a guest or the bot. */
  readonly rating?: string | undefined;
  /** A short line under the name: "Ready", "Choosing a squad", "Moves first". */
  readonly note?: string | undefined;
  readonly presence?: Presence;
}

export interface VersusProps {
  readonly you: PlayerPlate;
  readonly them: PlayerPlate;
  /** `hero` for the start of a match, `compact` in the lobby and on the result. */
  readonly size?: 'compact' | 'hero';
}

const DOT: Readonly<Record<Presence, string>> = { here: 'connected', away: 'disconnected', waiting: 'not here yet' };

/** The two players face to face: your call sign in blue on the left, theirs in orange on the right. */
export function Versus({ you, them, size = 'compact' }: VersusProps) {
  return (
    <div class={`${s.versus} ${s[size]}`} role="group" aria-label={`${you.name ?? 'You'} versus ${them.name ?? 'an opponent not here yet'}`}>
      <Plate side="own" plate={you} label="You" />
      <span class={s.vs} aria-hidden="true"><span>VS</span></span>
      <Plate side="enemy" plate={them} label="Opponent" />
    </div>
  );
}

function Plate({ side, plate, label }: { readonly side: 'own' | 'enemy'; readonly plate: PlayerPlate; readonly label: string }) {
  const presence = plate.presence ?? 'here';
  return (
    <div class={`${s.plate} ${s[side]}`}>
      <span class={s.label}>
        <i class={`${s.dot} ${s[presence]}`} role="img" aria-label={DOT[presence]} />
        {label}
      </span>
      <span class={`${s.name} ${plate.name ? '' : s.unknown}`}>{plate.name ?? 'Waiting…'}</span>
      {plate.rating && <span class={s.rating}><span class={s.unseen}>rated </span>{plate.rating}</span>}
      {plate.note && <span class={s.note}>{plate.note}</span>}
    </div>
  );
}
