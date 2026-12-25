import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import type { Counts, Rating, RatingMove } from './rating.ts';
import type { CardId, ClassId, Intent, MatchView, Modifier, Result, Side, SignalId } from '@coreheist/rules';

export interface Loadout {
  readonly squad: readonly ClassId[];
  readonly deck: readonly CardId[];
  /** The player's call sign; the server ignores anything not made by `callsign()`. */
  readonly name?: string;
}

export interface OnlineEvents {
  /** The view or the lobby changed: redraw. */
  change(): void;
  /** The server refused what this player sent. */
  refused(error: string): void;
  /** The connection is gone for good. */
  closed(): void;
  /** The ratings moved after a match. */
  rated(): void;
  /** The opponent the queue found never came, or left before the start. */
  noShow(): void;
  /** Both players asked for a rematch and its first view has arrived: a new match, same room. */
  restarted(): void;
}

/** Where the match server is: the same host as the page, unless the build says otherwise. */
export function matchEndpoint(): string {
  const configured = import.meta.env['VITE_MATCH_SERVER'] as string | undefined;
  if (configured) return configured;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
}

/**
 * A match against a person, through the match server. The server decides everything; this only
 * keeps the last view it sent for this seat.
 */
export class OnlineSession {
  readonly online = true;
  side: Side | null = null;
  map: string | null = null;
  modifier: Modifier = 'none';
  #view: MatchView | null = null;
  #room: Room;
  #events: OnlineEvents;
  lobby: { seats: number; ready: [boolean, boolean] } = { seats: 1, ready: [false, false] };
  opponentConnected = true;
  /** This player's own link to the server: false while the SDK is reconnecting after a drop. */
  connected = true;
  /** Call signs by side, as the server has them. */
  names: [string | null, string | null] = [null, null];
  /** Ratings by side; null for a guest. */
  ratings: readonly [Rating | null, Rating | null] = [null, null];
  /** The queue made this match, not a link. */
  found = false;
  /** Whether this match is rated. */
  counts: Counts = 'no';
  /** After a rated match: how each side's rating moved. */
  moves: readonly [RatingMove, RatingMove] | null = null;
  /** After the end: which sides have asked to play again. */
  rematch: [boolean, boolean] = [false, false];
  /** The latest quick signal, from either side, and when it came (local time). */
  signal: { side: Side; id: SignalId; at: number } | null = null;
  /** A rematch began: the next view is the new match's first. */
  #restarting = false;
  /** While the opponent is disconnected: when (local time) it loses if it has not come back. */
  opponentAwayUntil: number | null = null;
  /** Whose turn the clock counts, and when (local time) it runs out; `paused` while its player is away. */
  clock: { side: Side; endsAt: number; paused?: { ms: number } } | null = null;

  private constructor(room: Room, events: OnlineEvents) {
    this.#room = room;
    this.#events = events;
    this.#listen(room);
  }

  static async create(map: string, modifier: Modifier, loadout: Loadout, events: OnlineEvents, endpoint = matchEndpoint()): Promise<OnlineSession> {
    const room = await new Client(endpoint).create('match', { map, modifier });
    const s = new OnlineSession(room, events);
    room.send('setup', loadout);
    s.#remember();
    return s;
  }

  static async join(roomId: string, loadout: Loadout, events: OnlineEvents, endpoint = matchEndpoint()): Promise<OnlineSession> {
    const room = await new Client(endpoint).joinById(roomId);
    const s = new OnlineSession(room, events);
    room.send('setup', loadout);
    s.#remember();
    return s;
  }

  /** Comes back to a match after a reload, if the server still keeps the seat. */
  static async resume(events: OnlineEvents, endpoint = matchEndpoint()): Promise<OnlineSession | null> {
    const token = sessionStorage.getItem('coreheist.reconnect');
    if (!token) return null;
    try {
      const room = await new Client(endpoint).reconnect(token);
      const s = new OnlineSession(room, events);
      s.#remember();
      return s;
    } catch {
      sessionStorage.removeItem('coreheist.reconnect');
      return null;
    }
  }

  get roomId(): string {
    return this.#room.roomId;
  }

  get started(): boolean {
    return this.#view !== null;
  }

  get result(): Result | null {
    return this.#view?.result ?? null;
  }

  view(): MatchView {
    if (!this.#view) throw new Error('the match has not started');
    return this.#view;
  }

  isHumanTurn(): boolean {
    return !!this.#view && !this.#view.result && this.#view.turn.own !== null;
  }

  /** Sends an intent. The answer comes back as a new view, or as a refusal. */
  submit(intent: Intent): { readonly ok: true } {
    this.#room.send('intent', intent);
    return { ok: true };
  }

  /** The other seat's call sign, once it has sent one. */
  get opponentName(): string | null {
    return this.side === null ? null : this.names[1 - this.side] ?? null;
  }

  /** What the two players are rated, from this seat; null for a guest. */
  rating(who: 'you' | 'them'): Rating | null {
    if (this.side === null) return null;
    return this.ratings[who === 'you' ? this.side : 1 - this.side] ?? null;
  }

  /** Sends a quick signal; the server drops it if the last one was too recent. */
  sendSignal(id: SignalId): void {
    this.#room.send('signal', id);
  }

  /** Asks to play again in this room (or takes the ask back). */
  askRematch(want = true): void {
    this.#room.send('rematch', want);
  }

  turns(): number {
    return this.#view ? Math.max(...this.#view.turn.number) : 0;
  }

  async leave(): Promise<void> {
    sessionStorage.removeItem('coreheist.reconnect');
    await this.#room.leave(true);
  }

  #remember(): void {
    sessionStorage.setItem('coreheist.reconnect', this.#room.reconnectionToken);
  }

  #listen(room: Room): void {
    room.onMessage('seat', (m: { side: Side; map: string; modifier?: Modifier; found?: boolean }) => { this.found = m.found === true; this.side = m.side; this.map = m.map; this.modifier = m.modifier ?? 'none'; this.#events.change(); });
    room.onMessage('players', (m: { names: [string | null, string | null]; ratings?: [Rating | null, Rating | null]; counts?: Counts }) => {
      this.names = m.names;
      this.ratings = m.ratings ?? [null, null];
      this.counts = m.counts ?? 'no';
      this.#events.change();
    });
    room.onMessage('noshow', () => this.#events.noShow());
    room.onMessage('rated', (m: { moves: [RatingMove, RatingMove] }) => {
      this.moves = m.moves;
      this.ratings = [m.moves[0].rating, m.moves[1].rating];
      this.#events.rated();
      this.#events.change();
    });
    room.onMessage('lobby', (m: { seats: number; ready: [boolean, boolean] }) => { this.lobby = m; this.#events.change(); });
    room.onMessage('view', (v: MatchView) => {
      this.#view = v;
      if (v.result) sessionStorage.removeItem('coreheist.reconnect');
      if (this.#restarting) {
        this.#restarting = false;
        this.#remember();
        this.#events.restarted();
      }
      this.#events.change();
    });
    room.onMessage('signal', (m: { side: Side; id: SignalId }) => {
      this.signal = { side: m.side, id: m.id, at: Date.now() };
      this.#events.change();
    });
    room.onMessage('rematch', (m: { asked: [boolean, boolean]; started?: boolean }) => {
      this.rematch = m.asked;
      if (m.started) {
        this.#restarting = true;
        this.moves = null;
      }
      this.#events.change();
    });
    room.onMessage('refused', (m: { error: string }) => this.#events.refused(m.error));
    room.onMessage('opponent', (m: { connected: boolean; awayMs?: number }) => {
      this.opponentConnected = m.connected;
      this.opponentAwayUntil = !m.connected && m.awayMs !== undefined ? Date.now() + m.awayMs : null;
      this.#events.change();
    });
    room.onMessage('clock', (m: { side: Side; ms: number; paused?: boolean }) => {
      this.clock = m.paused ? { side: m.side, endsAt: Infinity, paused: { ms: m.ms } } : { side: m.side, endsAt: Date.now() + m.ms };
      this.#events.change();
    });
    room.onDrop(() => { this.connected = false; this.#events.change(); });
    room.onReconnect(() => { this.connected = true; this.#remember(); this.#events.change(); });
    room.onLeave(() => this.#events.closed());
  }
}
