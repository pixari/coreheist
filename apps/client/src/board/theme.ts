import type * as THREE from 'three/webgpu';
import type { Board, ClassId, Pos, Side, Tile } from '@coreheist/rules';
import type { Pose } from './poses.ts';

/** Whose colour a thing takes: the person's side, or the opponent's. */
export type Team = 'own' | 'enemy';

/** Flat marks on a tile, drawn just above its top. */
export type MarkKind = 'move' | 'leap' | 'attack' | 'pass' | 'target' | 'goal' | 'hover'
  /** One step of the previewed path. */
  | 'step';

/** Rings around a tile or a piece. */
export type RingKind = 'reach' | 'lastKnown' | 'exposed' | 'selected'
  /** The end of the previewed move: tap again to go. */
  | 'destination'
  /** The enemy the previewed attack hits. */
  | 'aim';

/** What an effect is about; the theme gives it a colour. */
export type Hue = 'own' | 'enemy' | 'hit' | 'blood' | 'heal' | 'scan' | 'trick' | 'gold' | 'dust' | 'white';

/** What the board needs to draw a match after `Theme.stage` set the scene up. */
export interface Stage {
  /** Night dims and cools the table; day restores it. */
  setNight(on: boolean): void;
  /** The glow around bright things: off on slow devices. */
  setGlow(on: boolean): void;
  /** Draws one frame. `lively`: pieces are moving, so shadows must follow. */
  render(lively: boolean): void;
  /** The canvas changed size (CSS pixels). */
  resize(width: number, height: number): void;
}

/** A piece that can be posed. Its geometry and material are shared with its like. */
export interface Figure {
  readonly object: THREE.Object3D;
  /** Takes a pose, or goes part of the way there (`blend` from 0 to 1). */
  pose(p: Pose, blend?: number): void;
  /** `flash`: struck, white; `gone`: 0 whole, 1 dissolved; `shield`: protected. */
  set(name: 'flash' | 'gone' | 'shield', value: number): void;
  dispose(): void;
}

/** Short effects. Positions are in the board's space. */
export interface Effects {
  sparks(at: THREE.Vector3, hue: Hue, count: number, speed?: number, options?: { size?: number; ms?: number; fall?: number; up?: number }): void;
  /** A ring that runs outwards on the ground. */
  wave(at: THREE.Vector3, hue: Hue, size: number, ms?: number): void;
  column(at: THREE.Vector3, hue: Hue, ms?: number, height?: number, width?: number): void;
  dome(at: THREE.Vector3, hue: Hue, size?: number, ms?: number): void;
  beam(from: THREE.Vector3, to: THREE.Vector3, hue: Hue, ms?: number, width?: number): void;
  /** A number or a sign that rises and fades: `-1`, `+2`, `!`. */
  sign(at: THREE.Vector3, text: string, hue: Hue): void;
  /** Lights up what is around for a moment. */
  light(at: THREE.Vector3, hue: Hue, reach: number, ms: number, power?: number): void;
  /** The vault's lamps beat in this colour until it is turned off. */
  alarm(hue: Hue | null): void;
  clear(): void;
  /** Returns whether anything is still moving. */
  tick(now: number, dt: number, camera: THREE.Camera): boolean;
}

/**
 * The look of the board. `scene.ts` decides what to draw and where; a theme decides how it looks.
 * Every object a theme returns is built from geometries and materials it shares between calls, so a
 * redraw never creates new GPU objects, and the board never disposes them.
 *
 * Coordinates: an object is placed with its origin at the centre of its tile, at ground level (the
 * top of an open tile is y = 0). High ground is `liftOf('high')` higher; the board lifts pieces there.
 */
export interface Theme {
  /** Lights, background, glow; returns how to draw frames. */
  stage(scene: THREE.Scene, renderer: THREE.WebGPURenderer, camera: THREE.Camera): Stage;
  effects(scene: THREE.Scene): Effects;
  /** Everything that never moves: tiles, bases, pedestals, the room around them. Replaces the last map's. */
  board(board: Board, side: Side): THREE.Object3D;
  /** The tiles the person sees, and those a seen enemy could strike next turn. Eased by `tick`. */
  setTiles(seen: readonly Pos[], threat: readonly Pos[]): void;
  /** How far above ground a piece on this tile stands (high ground). */
  liftOf(tile: Tile): number;
  /** The top of a tile, for marks drawn over it. */
  topOf(tile: Tile): number;
  /** A piece; a decoy is drawn as a ghost of its look. */
  figure(cls: ClassId, team: Team, ghost: boolean): Figure;
  /** The disc of light under a piece. */
  foot(team: Team, ghost: boolean): THREE.Object3D;
  /** Class and health over a piece: `userData.hp` is what it shows, `userData.hurt` (0 to 1) lights the lost points. */
  health(cls: ClassId, max: number, team: Team): THREE.Object3D;
  /** Height above a piece's feet where its health and a carried core go. */
  readonly figureTop: number;
  /** A core; the board turns `spin`. */
  core(team: Team): { readonly object: THREE.Object3D; readonly spin: THREE.Object3D };
  mark(kind: MarkKind): THREE.Object3D;
  ring(kind: RingKind): THREE.Object3D;
  mine(): THREE.Object3D;
  smoke(): THREE.Object3D;
  barricade(): THREE.Object3D;
  /** Eases the tiles and opens the room towards the camera. Returns whether anything is still moving. */
  tick(dt: number, camera: THREE.Camera): boolean;
}
