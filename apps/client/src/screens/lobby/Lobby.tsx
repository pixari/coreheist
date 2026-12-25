import { Button, Chip, Icon, IconButton, Versus } from '../../ui/index.ts';
import { Frame } from '../frame/Frame.tsx';
import s from './Lobby.module.css';

export type LobbyState =
  /** Looking for an opponent: how many people are, this one included (null until known), and for how long. */
  | { readonly phase: 'searching'; readonly players: number | null; readonly seconds: number }
  | { readonly phase: 'lost' }
  | { readonly phase: 'connecting'; readonly joining: boolean }
  | { readonly phase: 'failed'; readonly joining: boolean }
  | {
      readonly phase: 'waiting';
      /** Null when the game found the opponent: there is nobody to invite. */
      readonly link: string | null;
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
  /** Stop searching and play the bot. */
  readonly onBot: () => void;
  /** Search again after the connection was lost. */
  readonly onSearch: () => void;
  /** Only where the browser can share (phones). */
  readonly onShare?: (() => void) | undefined;
}

type Waiting = Extract<LobbyState, { phase: 'waiting' }>;

function searchText(players: number | null): string {
  if (players === null) return 'Connecting…';
  if (players <= 1) return 'You are the only one searching right now. The match starts as soon as someone comes.';
  return `${players} people are searching. Close ratings first, then anyone.`;
}

/** Looking for an opponent. The bot is always one tap away: with few players, nobody should wait for nothing. */
function Searching({ state, onCancel, onBot, onSearch }: Pick<LobbyProps, 'onCancel' | 'onBot' | 'onSearch'> & { readonly state: Extract<LobbyState, { phase: 'searching' | 'lost' }> }) {
  const lost = state.phase === 'lost';
  return (
    <Frame
      id="lobby"
      title="Find opponent"
      onBack={onCancel}
      footer={
        <>
          <Button id="search-bot" icon="bot" onClick={onBot}>Play the bot</Button>
          {lost
            ? <Button id="search-again" variant="primary" icon="rematch" onClick={onSearch}>Try again</Button>
            : <Button id="search-stop" icon="close" onClick={onCancel}>Stop</Button>}
        </>
      }
    >
      <div class={s.centre}>
        <span class={`${s.radar} ${lost ? s.off : s.scan}`} aria-hidden="true"><Icon name="waiting" size={40} /></span>
        <h2 class={s.heading}>{lost ? 'The search was interrupted' : 'Looking for an opponent'}</h2>
        {state.phase === 'searching' && <span class={s.elapsed} role="timer" aria-label="Time searching">{Math.floor(state.seconds / 60)}:{String(state.seconds % 60).padStart(2, '0')}</span>}
        <p class={s.text} role="status">{state.phase === 'lost' ? 'The match server did not answer. Try again in a moment.' : searchText(state.players)}</p>
      </div>
    </Frame>
  );
}

/** The game found an opponent: a moment before the match starts. */
function Found({ state, onCancel }: { readonly state: Waiting; readonly onCancel: () => void }) {
  return (
    <Frame id="lobby" title="Opponent found" onBack={onCancel}>
      <div class={s.centre}>
        <Versus
          you={{ name: state.you, rating: state.yourRating }}
          them={state.seats < 2 ? { name: null, presence: 'waiting' } : { name: state.opponent ?? 'Guest', rating: state.theirRating }}
        />
        {state.stake && <p class={s.stake} id="stake"><Icon name="rank" size={16} />{state.stake}</p>}
        <p class={s.text}>The match is about to start.</p>
      </div>
    </Frame>
  );
}

/** Waiting for the other player: the link to send, then the wait for both squads. */
export function Lobby({ state, onCancel, onCopy, onBot, onSearch, onShare }: LobbyProps) {
  if (state.phase === 'searching' || state.phase === 'lost') return <Searching state={state} onCancel={onCancel} onBot={onBot} onSearch={onSearch} />;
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
  if (state.link === null) return <Found state={state} onCancel={onCancel} />;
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
