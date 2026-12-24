/** One piece on the board: where it is, where it walks, what it is doing, and its health. */
import * as THREE from 'three/webgpu';
import type { ClassId } from '@coreheist/rules';
import { act, ACTION_MS, idle, run, vault } from './poses.ts';
import type { Action } from './poses.ts';
import type { Figure, Team, Theme } from './theme.ts';

interface Walk {
  /** Where the piece passes, tile by tile: it walks the real path instead of sliding through walls. */
  readonly points: readonly THREE.Vector3[];
  readonly start: number;
  readonly ms: number;
  /** Pulled or thrown instead of walking: it does not turn or run. */
  readonly passive: boolean;
}

const FADE_MS = 260;
let count = 0;

export class Actor {
  readonly id: string;
  readonly cls: ClassId;
  readonly team: Team;
  readonly ghost: boolean;
  readonly group = new THREE.Group();
  readonly figure: Figure;
  readonly #turn = new THREE.Group();
  readonly #foot: THREE.Object3D;
  readonly #health: THREE.Object3D;
  readonly #seed = (count++ * 0.618) % 1;
  readonly #top: number;
  #walk: Walk | null = null;
  #action: { readonly what: Action; readonly start: number } | null = null;
  #yaw: number;
  #flash = 0;
  #hurt = 0;
  #shield = 0;
  /** 0 there, 1 gone. */
  #gone = 1;
  #leaving = false;
  shielded = false;

  constructor(theme: Theme, id: string, cls: ClassId, team: Team, ghost: boolean, maxHp: number, yaw: number, size: number) {
    this.id = id;
    this.cls = cls;
    this.team = team;
    this.ghost = ghost;
    this.figure = theme.figure(cls, team, ghost);
    this.#foot = theme.foot(team, ghost);
    this.#foot.position.y = 0.016;
    this.#health = theme.health(cls, maxHp, team);
    this.#top = theme.figureTop * size;
    this.#health.scale.multiplyScalar(size ** 2);
    this.#health.position.y = this.#top + 0.1;
    this.#yaw = yaw;
    this.#turn.rotation.y = yaw;
    this.#turn.scale.setScalar(size);
    this.#turn.add(this.figure.object);
    this.group.add(this.#turn, this.#foot, this.#health);
  }

  get hp(): number {
    return this.#health.userData['hp'] as number;
  }
  set hp(hp: number) {
    if (hp < this.hp) {
      this.#hurt = 1;
      this.#health.userData['was'] = this.hp;
    }
    this.#health.userData['hp'] = hp;
  }

  /** Sets the health without showing a loss: the piece has just come into sight. */
  start(hp: number): void {
    this.#health.userData['hp'] = this.#health.userData['was'] = hp;
  }

  get walking(): boolean {
    return this.#walk !== null;
  }
  /** Dissolved: the board can forget it. */
  get left(): boolean {
    return this.#leaving && this.#gone >= 1;
  }
  get leaving(): boolean {
    return this.#leaving;
  }
  /** Doing something a person would notice, beside waiting. */
  get active(): boolean {
    return this.#walk !== null || this.#action !== null || this.#flash > 0 || this.#hurt > 0 || this.#leaving || this.#gone > 0 || this.#shield !== (this.shielded ? 1 : 0);
  }
  /** Over the head: signs, a carried core. */
  over(y = 0): THREE.Vector3 {
    return this.group.position.clone().setY(this.group.position.y + this.#top + y);
  }
  /** The middle of the body. */
  get heart(): THREE.Vector3 {
    return this.group.position.clone().setY(this.group.position.y + 0.65);
  }

  put(at: THREE.Vector3): void {
    this.#walk = null;
    this.group.position.copy(at);
  }

  go(points: readonly THREE.Vector3[], now: number, ms: number, passive = false): void {
    this.#walk = { points: [this.group.position.clone(), ...points], start: now, ms, passive };
  }

  do(what: Action, now: number): void {
    this.#action = { what, start: now };
  }

  face(at: THREE.Vector3): void {
    const dx = at.x - this.group.position.x;
    const dz = at.z - this.group.position.z;
    if (Math.hypot(dx, dz) > 0.05) this.#yaw = Math.atan2(dx, dz);
  }

  flash(): void {
    this.#flash = 1;
  }

  leave(): void {
    this.#leaving = true;
  }

  tick(now: number, dt: number, camera: THREE.Camera): void {
    let pose = null;
    const w = this.#walk;
    if (w) {
      const k = Math.max(0, Math.min(1, (now - w.start) / w.ms));
      const segs = w.points.length - 1;
      const f = k * segs;
      const i = Math.max(0, Math.min(segs - 1, Math.floor(f)));
      const a = w.points[i] as THREE.Vector3;
      const b = w.points[i + 1] as THREE.Vector3;
      const local = f - i;
      this.group.position.lerpVectors(a, b, local);
      const jump = Math.abs(a.y - b.y) > 0.01 || Math.hypot(a.x - b.x, a.z - b.z) > 1.6;
      if (jump && !w.passive) {
        // Up onto a crate, down from it, or a leap: an arc over the higher end.
        const far = Math.hypot(a.x - b.x, a.z - b.z);
        this.group.position.y = a.y + (b.y - a.y) * local + Math.sin(local * Math.PI) * (0.22 + 0.16 * far);
      }
      if (!w.passive) {
        this.face(b.clone().sub(a).add(this.group.position));
        pose = jump ? vault(local) : run(f * 1.15);
      }
      if (k >= 1) this.#walk = null;
    }
    let blend = 1 - Math.exp(-dt / 45);
    if (this.#action) {
      const k = (now - this.#action.start) / ACTION_MS[this.#action.what];
      // A fallen figure stays down until it has dissolved.
      if (k >= 1 && this.#action.what !== 'fall') this.#action = null;
      else {
        pose = act(this.#action.what, Math.max(0, Math.min(1, k)));
        blend = 1 - Math.exp(-dt / 22);
      }
    }
    this.figure.pose(pose ?? idle(now, this.#seed), blend);

    let gap = (this.#yaw - this.#turn.rotation.y) % (Math.PI * 2);
    if (gap > Math.PI) gap -= Math.PI * 2;
    if (gap < -Math.PI) gap += Math.PI * 2;
    this.#turn.rotation.y += gap * (1 - Math.exp(-dt / 55));

    this.#flash = Math.max(0, this.#flash - dt / 160);
    this.#hurt = Math.max(0, this.#hurt - dt / 700);
    this.#gone = this.#leaving ? Math.min(1, this.#gone + dt / FADE_MS) : Math.max(0, this.#gone - dt / FADE_MS);
    const shield = this.shielded ? 1 : 0;
    this.#shield += Math.sign(shield - this.#shield) * Math.min(Math.abs(shield - this.#shield), dt / 200);
    this.figure.set('flash', this.#flash ** 2);
    this.figure.set('gone', this.#gone);
    this.figure.set('shield', this.#shield);
    this.#health.userData['hurt'] = this.#hurt;
    this.#health.quaternion.copy(camera.quaternion);
    this.#health.visible = this.#gone < 0.5 && (this.hp > 0 || this.#hurt > 0.3);
    this.#foot.visible = this.#gone < 0.5;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.figure.dispose();
  }
}
