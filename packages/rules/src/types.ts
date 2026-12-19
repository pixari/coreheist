/** Core types of the rules engine. Everything here is plain JSON. */

export type Side = 0 | 1;
export const other = (side: Side): Side => (side === 0 ? 1 : 0);

export interface Pos {
  readonly x: number;
  readonly y: number;
}

export type ClassId = 'runner' | 'scout' | 'guard';
export type CardId =
  | 'sprint'
  | 'throw'
  | 'quickReturn'
  | 'scan'
  | 'decoy'
  | 'silence'
  | 'smoke'
  | 'barricade'
  | 'aim'
  | 'assault'
  | 'shield'
  | 'medkit'
  | 'mine'
  | 'hook'
  | 'swap';

export type Variant = 'A' | 'B';
export type Modifier = 'none' | 'thickFog' | 'lane' | 'night';

export interface MatchConfig {
  readonly seed: number;
  /** A map from the catalog, by id, or rows of the map text. */
  readonly map: string | readonly string[];
  readonly squads: readonly [readonly ClassId[], readonly ClassId[]];
  readonly decks: readonly [readonly CardId[], readonly CardId[]];
  readonly variant?: Variant;
  readonly modifier?: Modifier;
}

export type Tile = 'open' | 'slow' | 'wall' | 'high' | 'terminal';

export interface Board {
  readonly width: number;
  readonly height: number;
  /** Row-major tiles. */
  readonly tiles: readonly Tile[];
  readonly bases: readonly [readonly Pos[], readonly Pos[]];
  readonly pedestals: readonly [Pos, Pos];
  /** Tiles of the lane, empty unless the Lane modifier is on. */
  readonly lane: readonly Pos[];
}

export interface Unit {
  readonly id: string;
  readonly side: Side;
  readonly cls: ClassId;
  hp: number;
  /** null while downed. */
  pos: Pos | null;
  /** Own turn number at whose start a downed unit returns; null if on the board; -1 never. */
  returnsAt: number | null;
  carrying: boolean;
  shieldUntil: number | null;
  silentUntil: number | null;
  /** Night: after attacking, the unit is seen by the enemy until the start of its own turn with this number. */
  exposedUntil: number | null;
}

export type CoreState =
  | { readonly at: 'pedestal' }
  | { readonly at: 'ground'; readonly pos: Pos }
  | { readonly at: 'unit'; readonly unit: string };

export interface Decoy {
  readonly id: string;
  readonly side: Side;
  readonly cls: ClassId;
  readonly pos: Pos;
  /** Expires at the start of the owner's turn with this number. */
  readonly until: number;
}

/** A hidden mine: the first enemy that steps on it stops there and takes damage. */
export interface Mine {
  readonly id: string;
  readonly side: Side;
  readonly pos: Pos;
  /** Expires at the start of the owner's turn with this number. */
  readonly until: number;
}

export interface AreaEffect {
  readonly side: Side;
  readonly tiles: readonly Pos[];
  /** Expires at the start of the owner's turn with this number. */
  readonly until: number;
}

export interface TurnState {
  side: Side;
  /** Units that have started an activation this turn. */
  activated: string[];
  /** The unit whose activation is open, if any. */
  active: string | null;
  /** Half-steps spent by the active unit. */
  spent: number;
  /** The active unit has taken its action. */
  acted: boolean;
  attacksLeft: number;
  cardPlayed: boolean;
  mustDiscard: number;
  /** Own units the enemy saw at the start of this turn (for surprise). */
  seenAtStart: string[];
  /** Per-unit bonuses for this turn only. */
  sprint: string[];
  aim: string[];
  assault: string[];
  scan: Pos[];
  /** Units that leapt from high ground this turn (their next attack is a surprise). */
  leapt: string[];
  /** Enemies a Scout marked this turn: the side's attacks on them are surprise attacks. */
  marked: string[];
  /** Scouts that have marked this turn (once each). */
  markers: string[];
}

export type EndReason = 'capture' | 'elimination' | 'draw' | 'forfeit';

export interface Result {
  readonly winner: Side | null;
  readonly reason: EndReason;
  /** Turn number of the side that was playing when the match ended. */
  readonly turn: number;
}

export type Audience = 'both' | Side;

export type GameEvent =
  | { type: 'turnStarted'; side: Side; turn: number }
  | { type: 'drew'; side: Side; card?: CardId }
  | { type: 'discarded'; side: Side; card: CardId }
  | { type: 'moved'; unit: string; path: Pos[] }
  | { type: 'bumped'; unit: string; into: string; at: Pos }
  | { type: 'attacked'; unit: string; target: string; damage: number; surprise: boolean }
  | { type: 'shoved'; unit: string; target: string; to: Pos }
  | { type: 'marked'; unit: string; target: string }
  | { type: 'downed'; unit: string; at: Pos }
  | { type: 'returned'; unit: string; at: Pos }
  | { type: 'coreTaken'; owner: Side }
  | { type: 'coreDropped'; owner: Side; at: Pos }
  | { type: 'coreRecovered'; owner: Side }
  | { type: 'corePassed'; owner: Side; from: string; to: string }
  | { type: 'cardPlayed'; side: Side; card: CardId; target?: Pos; unit?: string }
  | { type: 'cardFizzled'; side: Side; card: CardId; at: Pos }
  | { type: 'decoyVanished'; id: string; at: Pos }
  | { type: 'mineTriggered'; unit: string; at: Pos; damage: number }
  | { type: 'mineExpired'; at: Pos }
  | { type: 'hooked'; unit: string; target: string; to: Pos }
  | { type: 'swapped'; unit: string; with: string }
  | { type: 'turnEnded'; side: Side }
  | { type: 'matchEnded'; result: Result };

export interface AddressedEvent {
  readonly to: Audience;
  readonly event: GameEvent;
}

export interface MatchState {
  readonly version: 1;
  readonly config: MatchConfig;
  readonly board: Board;
  readonly variant: Variant;
  readonly modifier: Modifier;
  rng: [number, number, number, number];
  first: Side;
  units: Unit[];
  cores: [CoreState, CoreState];
  decks: [CardId[], CardId[]];
  hands: [CardId[], CardId[]];
  turnNumber: [number, number];
  turn: TurnState;
  decoys: Decoy[];
  mines: Mine[];
  smoke: AreaEffect[];
  barricades: AreaEffect[];
  /** Per side: enemy id -> last position seen. */
  lastKnown: [Record<string, Pos>, Record<string, Pos>];
  events: AddressedEvent[];
  result: Result | null;
}

export type Intent =
  | { type: 'move'; unit: string; to: Pos }
  | { type: 'attack'; unit: string; target: string }
  | { type: 'passCore'; unit: string; to: string }
  | { type: 'leap'; unit: string; to: Pos }
  | { type: 'shove'; unit: string; target: string }
  | { type: 'mark'; unit: string; target: string }
  | { type: 'discard'; card: CardId }
  | { type: 'endTurn' }
  /** Gives the match up, at any moment, also in the opponent's turn: the opponent wins by forfeit. */
  | { type: 'concede' }
  | ({ type: 'playCard' } & CardPlay);

export type CardPlay =
  | { card: 'sprint' | 'silence' | 'aim' | 'assault' | 'shield' | 'medkit'; unit: string }
  | { card: 'quickReturn'; unit: string }
  | { card: 'throw'; unit: string; to: string }
  | { card: 'scan' | 'smoke' | 'barricade'; at: Pos }
  | { card: 'decoy'; at: Pos; looksLike: ClassId }
  | { card: 'mine'; at: Pos }
  | { card: 'hook'; unit: string; target: string }
  | { card: 'swap'; unit: string; with: string };

export type ApplyResult =
  | { readonly ok: true; readonly state: MatchState; readonly events: readonly AddressedEvent[] }
  | { readonly ok: false; readonly error: string };
