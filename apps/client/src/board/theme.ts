import type * as THREE from 'three/webgpu';
import type { ClassId, Tile } from '@coreheist/rules';

/** Whose colour a thing takes: the person's side, or the opponent's. */
export type Team = 'own' | 'enemy';

/** Flat marks on a tile, drawn just above its top. */
export type MarkKind = 'move' | 'leap' | 'attack' | 'pass' | 'target' | 'goal' | 'hover'
  /** Where a seen enemy could strike next turn: a faint warning tint. */
  | 'threat'
  /** One step of the previewed path. */
  | 'step';

/** Rings around a tile or a piece. */
export type RingKind = 'reach' | 'lastKnown' | 'exposed' | 'selected'
  /** The end of the previewed move: tap again to go. */
  | 'destination'
  /** The enemy the previewed attack hits. */
  | 'aim';

/** What the board needs to draw a match after `Theme.stage` set the scene up. */
export interface Stage {
  /** Night dims and cools the table; day restores it. */
  setNight(on: boolean): void;
  /** Draws one frame. */
  render(): void;
  /** The canvas changed size (CSS pixels). */
  resize(width: number, height: number): void;
}

/**
 * The look of the board. `render.ts` decides what to draw and where; a theme decides how it looks.
 * Every object a theme returns is built from geometries and materials it shares between calls, so a
 * redraw never creates new GPU objects, and the board never disposes them.
 *
 * Coordinates: an object is placed with its origin at the centre of its tile, at ground level (the
 * top of an open tile is y = 0). High ground is `liftOf('high')` higher; the board lifts pieces there.
 */
export interface Theme {
  /** Lights, background, effects; returns how to draw frames. */
  stage(scene: THREE.Scene, renderer: THREE.WebGPURenderer, camera: THREE.Camera): Stage;
  /** Ambience that depends only on the board's size (painted lamp light, the floor around it). */
  backdrop(width: number, height: number): THREE.Object3D;
  /** How far above ground a piece on this tile stands (high ground). */
  liftOf(tile: Tile): number;
  /** The top of a tile, for marks and fog drawn over it. */
  topOf(tile: Tile): number;
  /** A tile: `pick` is the mesh the pointer hits; `node` holds it and its decoration. `base` is whose base it is. */
  tile(tile: Tile, base: Team | null): { node: THREE.Object3D; pick: THREE.Mesh };
  pedestal(team: Team): THREE.Object3D;
  lane(): THREE.Object3D;
  /** A piece; a decoy is drawn as a ghost of its look. */
  piece(cls: ClassId, team: Team, ghost: boolean): THREE.Object3D;
  /** One hit point above a piece, full or lost. */
  pip(full: boolean): THREE.Object3D;
  /** Height above a piece's feet where its hit points and a carried core go. */
  readonly pieceTop: number;
  core(team: Team): THREE.Object3D;
  mark(kind: MarkKind): THREE.Object3D;
  ring(kind: RingKind): THREE.Object3D;
  /** The veil over a tile this side does not see; the board places it on the tile's top. */
  fog(tile: Tile): THREE.Object3D;
  mine(): THREE.Object3D;
  smoke(): THREE.Object3D;
  barricade(): THREE.Object3D;
  /** Animates the theme's own materials (pulses); `t` in milliseconds. */
  tick(t: number): void;
}
