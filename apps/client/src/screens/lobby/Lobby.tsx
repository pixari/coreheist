import { Button, Chip, Icon, IconButton, Versus } from '../../ui/index.ts';
import { Frame } from '../frame/Frame.tsx';
import s from './Lobby.module.css';

export type LobbyState =
  | { readonly phase: 'connecting'; readonly joining: boolean }
  | { readonly phase: 'failed'; readonly joining: boolean }
  | {
      readonly phase: 'waiting';
      readonly link: string;
      /** Players in the room, 1 or 2. */
      readonly seats: number;
      /** The map's name on screen, or null until the server says. */
      readonly map: string | null;
      readonly night: boolean;
      /** Call signs: this player's, and the opponent's once it has joined. */
      readonly you: string;
      readonly opponent: string | null;
      /** Their ratings, when they have an account. */
      readonly yourRating?: string | undefined;
      readonly theirRating?: string | undefined;
      /** "Rated match", or why it is not. */
      readonly stake?: string | null;
      /** Whose squad the server has: the match starts when both are in. */
      readonly ready: { readonly you: boolean; readonly them: boolean };
    };

export interface LobbyProps {
  readonly state: LobbyState;
  readonly onCancel: () => void;
  readonly onCopy: () => void;
  /** Only where the browser can share (phones). */
  readonly onShare?: (() => void) | undefined;
}

/** Waiting for the other player: the link to send, then the wait for both squads. */
export function Lobby({ state, onCancel, onCopy, onShare }: LobbyProps) {
  if (state.phase !== 'waiting') {
    const failed = state.phase === 'failed';
    return (
      <Frame id="lobby" title={state.joining ? 'Join a match' : 'Play a friend'} onBack={onCancel} footer={failed && <Button variant="secondary" icon="back" onClick={onCancel}>Back</Button>}>
        <div class={s.centre}>
          <span class={`${s.radar} ${failed ? s.off : ''}`} aria-hidden="true"><Icon name="waiting" size={40} /></span>
          <h2 class={s.heading}>{failed ? 'Could not reach the match' : 'Connecting…'}</h2>
          {failed && <p class={s.text}>{state.joining ? 'The link may be old, or the match is full.' : 'The match server did not answer. Try again in a moment.'}</p>}
        </div>
      </Frame>
    );
  }
  const alone = state.seats < 2;
  return (
    <Frame
      id="lobby"
      title="Play a friend"
      onBack={onCancel}
      footer={
        <>
          <Button variant={onShare ? 'ghost' : 'secondary'} icon="copy" onClick={onCopy}>Copy link</Button>
          {onShare && <Button variant="secondary" icon="share" onClick={onShare}>Share</Button>}
        </>
      }
    >
      <div class={s.centre}>
        <span class={`${s.radar} ${s.scan}`} aria-hidden="true"><Icon name="waiting" size={40} /></span>
        <h2 class={s.heading}>{alone ? 'Waiting for your opponent' : 'Waiting for the squads'}</h2>
        <Versus
          you={{ name: state.you, rating: state.yourRating, note: state.ready.you ? 'Squad ready' : 'Sending squad…' }}
          them={alone
            ? { name: null, presence: 'waiting', note: 'Link not opened yet' }
            : { name: state.opponent, rating: state.theirRating, note: state.ready.them ? 'Squad ready' : 'Choosing a squad' }}
        />
        <p class={s.text}>
          {alone
            ? 'Send this link to the person you want to play. The match starts when they open it and pick their squad.'
            : 'Both players are here. The match starts when both squads are ready.'}
        </p>
        {!alone && state.stake && <p class={s.stake} id="stake"><Icon name="rank" size={16} />{state.stake}</p>}
        <div class={s.linkRow}>
          <input class={`link ${s.link}`} readOnly value={state.link} aria-label="Match link" onClick={(e) => (e.currentTarget as HTMLInputElement).select()} />
          <IconButton icon="copy" label="Copy the link" onClick={onCopy} />
        </div>
        <div class={s.chips}>
          <Chip icon="map">{state.map ?? '…'}</Chip>
          <Chip icon={state.night ? 'night' : 'day'}>{state.night ? 'Night' : 'Day'}</Chip>
          <Chip icon="wait">30 s per turn</Chip>
          <Chip icon="friend">2 min to reconnect</Chip>
        </div>
      </div>
    </Frame>
  );
}
