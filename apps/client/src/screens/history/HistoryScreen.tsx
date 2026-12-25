import { mapName } from '../../match/choices.ts';
import type { PastMatch } from '../../match/history.ts';
import { CLASS_NAMES } from '../../match/input.ts';
import { Button, CLASS_LOOKS, Icon, Panel } from '../../ui/index.ts';
import type { Tone } from '../../ui/index.ts';
import { Frame } from '../frame/Frame.tsx';
import { changeText } from '../../match/rating.ts';
import { howItEnded, opponentName, when } from './words.ts';
import s from './HistoryScreen.module.css';

export interface HistoryState {
  readonly matches: readonly PastMatch[];
  /** There are older matches to ask for. */
  readonly more: boolean;
  readonly status: 'loading' | 'ready' | 'failed';
}

export interface HistoryScreenProps {
  readonly history: HistoryState;
  /** Asks for the next page, or again after a failure. */
  readonly onMore: () => void;
  readonly onPlay: () => void;
  readonly onBack: () => void;
  /** The time now, fixed in the gallery. */
  readonly now?: number;
}

const HEADLINE: Readonly<Record<PastMatch['outcome'], string>> = { win: 'Victory', loss: 'Defeat', draw: 'Draw' };
const TONES: Readonly<Record<PastMatch['outcome'], Tone>> = { win: 'ok', loss: 'danger', draw: 'warn' };

/** The player's finished matches, newest first. Only what they knew at the end: never the other squad. */
export function HistoryScreen({ history, onMore, onPlay, onBack, now = Date.now() }: HistoryScreenProps) {
  const { matches, more, status } = history;
  return (
    <Frame id="history" title="Match history" onBack={onBack}>
      {status === 'ready' && matches.length === 0 && (
        <div class={s.empty}>
          <Icon name="fight" size={36} />
          <p class={s.text}>No matches yet. The ones you finish while signed in, against people or the bot, show up here.</p>
          <Button id="history-play" variant="primary" icon="play" onClick={onPlay}>Play</Button>
        </div>
      )}
      {matches.length > 0 && (
        <ol class={s.list} aria-label="Finished matches, newest first">
          {matches.map((m) => <Row key={m.id} match={m} now={now} />)}
        </ol>
      )}
      {status === 'failed' && <p class={s.failed} role="alert">Your matches did not load. Check the connection and try again.</p>}
      {status === 'loading' && <p class={s.text} role="status">Loading…</p>}
      {(status === 'failed' || (status === 'ready' && more)) && (
        <Button id="history-more" block onClick={onMore}>{status === 'failed' ? 'Try again' : 'Older matches'}</Button>
      )}
    </Frame>
  );
}

function Row({ match: m, now }: { readonly match: PastMatch; readonly now: number }) {
  return (
    <li>
      <Panel tone={TONES[m.outcome]} fillClass={s.row}>
        <div class={s.line}>
          <b class={`${s.outcome} ${s[m.outcome]}`}>{HEADLINE[m.outcome]}{m.rated && <span class={s.change} aria-label={`Rating ${changeText(m.rated.change)}, then ${m.rated.rating}`}>{changeText(m.rated.change)}</span>}</b>
          <time class={s.small} dateTime={new Date(m.endedAt).toISOString()}>{when(m.endedAt, now)}</time>
        </div>
        <div class={s.line}>
          <span class={s.against}><Icon name={m.opponent.kind === 'bot' ? 'bot' : 'profile'} size={16} />{opponentName(m.opponent)}</span>
          <span class={s.squad} role="img" aria-label={`Your squad: ${m.squad.map((c) => CLASS_NAMES[c]).join(', ')}`}>
            {m.squad.map((c, i) => <Icon key={i} name={CLASS_LOOKS[c].icon} size={16} />)}
          </span>
        </div>
        <span class={s.small}>{howItEnded(m)} · {mapName(m.map)}, {m.night ? 'night' : 'day'} · turn {m.turn}{m.mode === 'online' && !m.rated && ' · not rated'}</span>
      </Panel>
    </li>
  );
}
