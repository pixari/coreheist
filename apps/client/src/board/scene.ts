import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CLASSES, key, tileAt } from '@coreheist/rules';
import type { Board, ClassId, MatchView, MoveOption, Pos, Side } from '@coreheist/rules';
import { Actor } from './actor.ts';
import { CameraMoves } from './camera.ts';
import { timeline, walkMs } from './moments.ts';
import type { Moment } from './moments.ts';
import { ACTION_MS } from './poses.ts';
import { Quality } from './quality.ts';
import type { Effects, Hue, Stage, Team, Theme } from './theme.ts';
import { vaultTheme } from './themes/vault.ts';

/** What the board lights up. The match layer computes it; the board only draws it. */
export interface Highlights {
  readonly moves: readonly MoveOption[];
  readonly attacks: readonly Pos[];
  readonly reach: readonly Pos[];
  readonly leaps: readonly Pos[];
  readonly passes: readonly Pos[];
  readonly targets: readonly Pos[];
  /** The previewed move: the tiles walked, the last one is where the unit ends. */
  readonly path: readonly Pos[];
  /** The previewed attack's target. */
  readonly aim: Pos | null;
  /** Where seen enemies could strike next turn. */
  readonly threat: readonly Pos[];
}

/** A tile for the pointer to hit. */
const BLOCK = new THREE.BoxGeometry(1, 1, 1);
/** On a phone, held either way (its short side in CSS pixels), figures are drawn larger, to be told apart. */
const SMALL = 600;
/** The picture may fall this far behind the game before it hurries. */
const LAG_MS = 700;
/** With nothing happening, 30 frames a second are enough: a phone stays cool. */
const CALM_MS = 31;

interface CoreSpot {
  readonly object: THREE.Object3D;
  readonly spin: THREE.Object3D;
  /** On a tile, over a unit, or not to be seen. */
  goal: { readonly at: THREE.Vector3 } | { readonly unit: string } | null;
  /** On its way to a new place. */
  from: THREE.Vector3 | null;
  start: number;
  shown: boolean;
}

/**
 * The 3D board. It is drawn only from a view and the person's highlights. What to draw and where is
 * decided here; how it looks comes from the theme.
 */
export class BoardScene {
  readonly #theme: Theme;
  readonly #stage: Stage;
  readonly renderer: THREE.WebGPURenderer;
  readonly #scene = new THREE.Scene();
  readonly #camera: THREE.PerspectiveCamera;
  readonly #controls: OrbitControls;
  readonly #raycaster = new THREE.Raycaster();
  readonly #overlay = new THREE.Group();
  readonly #actors = new Map<string, Actor>();
  /** Pieces on their way out: fallen, or gone into the fog. */
  readonly #leaving: Actor[] = [];
  readonly #cores: CoreSpot[] = [];
  readonly #selected: THREE.Object3D;
  readonly #effects: Effects;
  readonly #moves = new CameraMoves();
  readonly #quality = new Quality();
  /** What the scene will show, in order of time. */
  #queue: { readonly at: number; readonly run: () => void }[] = [];
  /** When the last batch of events has been shown. */
  #freeAt = 0;
  /** Events already shown; -1 before the first view of a match. */
  #heard = -1;
  readonly #tiles: THREE.Mesh[] = [];
  readonly #hover: THREE.Object3D;
  #width = 0;
  #height = 0;
  #data: Board | null = null;
  #night: boolean | null = null;
  /** The static board, as the theme built it. */
  #room: THREE.Object3D | null = null;

  constructor(canvas: HTMLCanvasElement, theme: Theme = vaultTheme) {
    this.#theme = theme;
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.#quality.level.pixels));
    this.renderer.shadowMap.enabled = true;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.#moves.still = motion.matches;
    motion.addEventListener('change', () => { this.#moves.still = motion.matches; });
    this.#camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    this.#controls = new OrbitControls(this.#camera, canvas);
    this.#controls.enableDamping = true;
    this.#controls.maxPolarAngle = Math.PI * 0.42;
    this.#controls.minDistance = 8;
    this.#controls.maxDistance = 60;
    // Mouse and trackpad: dragging rotates (a click without a drag picks a tile, in the client),
    // the right button pans, the wheel or a pinch zooms. Two-finger sideways swipes rotate (wheel()).
    this.#controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.#controls.enableZoom = false;
    canvas.addEventListener('wheel', (e) => this.#wheel(e), { passive: false });
    // Touch: one finger rotates, two fingers pinch to zoom and drag to pan. A tap is handled by the client.
    this.#controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    // The controls' zoom is off so the wheel zooms only through wheel(), but a pinch needs it: it is
    // on while fingers are down. (Off, OrbitControls ignored the pinch on phones.)
    const fingers = new Set<number>();
    canvas.addEventListener('pointerdown', (e) => {
      this.#moves.skip();
      if (e.pointerType === 'mouse') return;
      fingers.add(e.pointerId);
      this.#controls.enableZoom = true;
    });
    const lift = (e: PointerEvent): void => {
      fingers.delete(e.pointerId);
      if (fingers.size === 0) this.#controls.enableZoom = false;
    };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);

    this.#stage = theme.stage(this.#scene, this.renderer, this.#camera);
    this.#effects = theme.effects(this.#scene);
    this.#scene.add(this.#overlay);
    this.#hover = theme.mark('hover');
    this.#hover.visible = false;
    this.#selected = theme.ring('selected');
    this.#selected.visible = false;
    this.#scene.add(this.#hover, this.#selected);
  }

  async init(): Promise<void> {
    await this.renderer.init();
    this.renderer.setAnimationLoop((t) => this.#frame(t));
  }

  /** How far the camera is from what it looks at: smaller is closer (zoomed in). */
  get distance(): number {
    return this.#camera.position.distanceTo(this.#controls.target);
  }

  get backend(): string {
    const b = (this.renderer as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend;
    return b?.isWebGPUBackend ? 'WebGPU' : 'WebGL';
  }

  /** Where the centre of tile `p` is on the screen, in CSS pixels (for the browser test). */
  screenOf(p: Pos): { x: number; y: number } {
    const v = this.#at(p, 0).project(this.#camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  /** Screen space the HUD covers at the top and the bottom (CSS pixels): the board is framed between. */
  #insets = { top: 0, bottom: 0, left: 0, right: 0 };
  #size = { w: 1, h: 1 };

  setInsets(top: number, bottom: number, left = 0, right = 0): void {
    const next = { top: Math.round(top), bottom: Math.round(bottom), left: Math.round(left), right: Math.round(right) };
    const was = this.#insets;
    if (next.top === was.top && next.bottom === was.bottom && next.left === was.left && next.right === was.right) return;
    this.#insets = next;
    this.#dirty = true;
    this.#refit();
  }

  resize(w: number, h: number): void {
    this.#dirty = true;
    this.renderer.setSize(w, h, false);
    this.#size = { w, h };
    this.#camera.aspect = w / h;
    this.#camera.updateProjectionMatrix();
    this.#stage.resize(w, h);
    this.#fit();
  }

  /** Turns the camera around the board by `angle` radians (positive: to the left). */
  rotateBy(angle: number): void {
    this.#orbit((sp) => { sp.theta += angle; });
  }

  /** Tilts the camera up or down by `angle` radians, within the allowed range. */
  tiltBy(angle: number): void {
    this.#orbit((sp) => { sp.phi = THREE.MathUtils.clamp(sp.phi + angle, 0.15, this.#controls.maxPolarAngle); });
  }

  /** Moves the camera closer (factor < 1) or farther (factor > 1), within the allowed range. */
  zoomBy(factor: number): void {
    this.#orbit((sp) => { sp.radius = THREE.MathUtils.clamp(sp.radius * factor, this.#controls.minDistance, this.#controls.maxDistance); });
  }

  /** Back to the starting view of the board. */
  resetView(): void {
    this.#fit();
  }

  #orbit(change: (sp: THREE.Spherical) => void): void {
    const target = this.#controls.target;
    const offset = this.#camera.position.clone().sub(target);
    const sp = new THREE.Spherical().setFromVector3(offset);
    change(sp);
    sp.makeSafe();
    this.#camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(sp));
    this.#camera.lookAt(target);
    this.#controls.update();
  }

  /** A trackpad pinch (ctrlKey) or a wheel zooms; a two-finger sideways swipe rotates. */
  #wheel(e: WheelEvent): void {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 16 : 1;
    const dx = e.deltaX * scale;
    const dy = e.deltaY * scale;
    if (e.ctrlKey || Math.abs(dy) >= Math.abs(dx)) this.zoomBy(Math.exp(dy * (e.ctrlKey ? 0.01 : 0.002)));
    else this.rotateBy(dx * 0.005);
  }

  /**
   * Frames the whole board for the screen's shape. On a tall screen (a phone held upright) the camera
   * looks from the own base so the board's long side runs up the screen. The board fills the free box
   * between the HUD's bars (or beside a screen's panel), measured by projecting its corners.
   */
  #fit(): void {
    if (!this.#data) return;
    const { w, h } = this.#size;
    const { top, bottom, left, right } = this.#insets;
    const free = Math.max(h * 0.4, h - top - bottom);
    const freeW = Math.max(w * 0.4, w - left - right);
    const tall = w < h;
    const side = this.#ownBaseX < 0 ? -1 : 1;
    const target = this.#controls.target.set(0, 0, 0);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.#camera.fov / 2));
    let elevation = 0.92;
    const place = (d: number): void => {
      const back = Math.cos(elevation) * d;
      this.#camera.position.set(tall ? side * back : 0, Math.sin(elevation) * d, tall ? 0 : back);
      this.#camera.lookAt(target);
      this.#camera.updateMatrixWorld();
    };
    const x = this.#width / 2 + 0.1;
    const z = this.#height / 2 + 0.1;
    const corners = [-x, x].flatMap((cx) => [-z, z].flatMap((cz) => [0, 0.85].map((y) => new THREE.Vector3(cx, y, cz))));
    /** The board's box on the screen at distance `d`, in CSS pixels from the middle of the picture. */
    const box = (d: number): { l: number; r: number; t: number; b: number } => {
      place(d);
      const out = { l: Infinity, r: -Infinity, t: -Infinity, b: Infinity };
      for (const c of corners) {
        const v = c.clone().applyMatrix4(this.#camera.matrixWorldInverse);
        const px = ((v.x / -v.z) / tan) * (h / 2);
        const py = ((v.y / -v.z) / tan) * (h / 2);
        out.l = Math.min(out.l, px); out.r = Math.max(out.r, px); out.b = Math.min(out.b, py); out.t = Math.max(out.t, py);
      }
      return out;
    };
    const closest = (): number => {
      let near: number = this.#controls.minDistance;
      let far: number = this.#controls.maxDistance;
      for (let i = 0; i < 20; i++) {
        const d = (near + far) / 2;
        const s = box(d);
        if (s.r - s.l <= freeW * (tall ? 0.98 : 0.94) && s.t - s.b <= free * 0.97) far = d;
        else near = d;
      }
      return far;
    };
    // The tilt that makes the tiles largest: steep where the board can use the height, lower where it can't.
    let best = { far: Infinity, elevation };
    for (const e of [0.8, 0.88, 0.96, 1.03]) {
      elevation = e;
      const far = closest();
      // A steeper view shows more of each tile, so it wins unless it needs a clearly longer way back.
      if (far < best.far * 1.03) best = { far, elevation: e };
    }
    elevation = best.elevation;
    const { far } = best;
    const s = box(far);
    this.#camera.setViewOffset(w, h, (right - left) / 2 + (s.l + s.r) / 2, (bottom - top) / 2 - (s.t + s.b) / 2, w, h);
    this.#controls.update();
    this.#fitted = { sp: this.#spherical(), target: this.#controls.target.clone() };
  }

  /** Where #fit last put the camera, around its target: the person's turns, tilts and zooms are measured from it. */
  #fitted: { readonly sp: THREE.Spherical; readonly target: THREE.Vector3 } | null = null;

  #spherical(): THREE.Spherical {
    return new THREE.Spherical().setFromVector3(this.#camera.position.clone().sub(this.#controls.target));
  }

  /**
   * Frames the board again for new insets, keeping what the person did to the camera: the turn, the
   * tilt, the zoom and the pan they gave it stay on top of the new framing. A bar that grows or a card
   * that is picked never throws the board back to the starting view.
   */
  #refit(): void {
    const was = this.#fitted;
    const sp = this.#spherical();
    const pan = this.#controls.target.clone();
    this.#fit();
    const now = this.#fitted;
    if (!was || !now || now === was) return;
    const radius = THREE.MathUtils.clamp(now.sp.radius * (sp.radius / was.sp.radius), this.#controls.minDistance, this.#controls.maxDistance);
    const phi = THREE.MathUtils.clamp(now.sp.phi + sp.phi - was.sp.phi, 0.15, this.#controls.maxPolarAngle);
    const kept = new THREE.Spherical(radius, phi, now.sp.theta + sp.theta - was.sp.theta);
    kept.makeSafe();
    const target = this.#controls.target.copy(now.target).add(pan.sub(was.target));
    this.#camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(kept));
    this.#camera.lookAt(target);
    this.#controls.update();
    this.#fitted = { sp: now.sp, target: now.target };
  }

  #ownBaseX = -1;

  /** A point `y` above where a piece on tile `p` stands (high ground is raised). */
  #at(p: Pos, y = 0): THREE.Vector3 {
    const lift = this.#data ? this.#theme.liftOf(tileAt(this.#data, p)) : 0;
    return new THREE.Vector3(p.x - (this.#width - 1) / 2, y + lift, p.y - (this.#height - 1) / 2);
  }

  /** A point `y` above the top of tile `p` (a wall's top, a crate's top, the ground). */
  #over(p: Pos, y = 0): THREE.Vector3 {
    const top = this.#data ? this.#theme.topOf(tileAt(this.#data, p)) : 0;
    return new THREE.Vector3(p.x - (this.#width - 1) / 2, y + top, p.y - (this.#height - 1) / 2);
  }

  /**
   * Puts a theme object on tile `p` in the overlay, `y` above the tile's top (`top`, for flat marks)
   * or above where a piece stands (`stand`).
   */
  #mark(obj: THREE.Object3D, p: Pos, y = 0.012, from: 'top' | 'stand' = 'top'): void {
    const at = from === 'top' ? this.#over(p, y) : this.#at(p, y);
    obj.position.add(at);
    this.#overlay.add(obj);
  }

  /** Builds the static board for a new match. */
  setBoard(v: MatchView): void {
    this.#dirty = true;
    this.#overlay.clear();
    for (const a of [...this.#actors.values(), ...this.#leaving]) a.dispose();
    this.#actors.clear();
    this.#leaving.length = 0;
    this.#queue = [];
    this.#freeAt = 0;
    this.#heard = -1;
    this.#effects.clear();
    this.#moves.clear();
    this.#quality.settle();
    this.#selected.visible = false;
    this.#data = v.board;
    this.#side = v.side;
    const { width, height } = v.board;
    this.#width = width;
    this.#height = height;
    this.#room?.removeFromParent();
    this.#room = this.#theme.board(v.board, v.side);
    this.#scene.add(this.#room);
    // What the pointer hits: a plain block per tile, never drawn.
    this.#tiles.length = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const top = this.#theme.topOf(tileAt(v.board, { x, y }));
        const block = new THREE.Mesh(BLOCK);
        block.scale.set(1, top + 0.2, 1);
        block.position.set(x - (width - 1) / 2, top / 2 - 0.1, y - (height - 1) / 2);
        block.updateMatrixWorld();
        block.userData = { pos: { x, y } };
        this.#tiles.push(block);
      }
    }
    for (const c of this.#cores) c.object.removeFromParent();
    this.#cores.length = 0;
    for (const owner of [0, 1]) {
      const { object, spin } = this.#theme.core(owner === v.side ? 'own' : 'enemy');
      object.visible = false;
      this.#scene.add(object);
      this.#cores.push({ object, spin, goal: null, from: null, start: 0, shown: false });
    }
    const baseX = (side: Side): number => {
      const own = v.board.bases[side];
      return own.reduce((sum, p) => sum + p.x, 0) / Math.max(1, own.length) - (width - 1) / 2;
    };
    this.#ownBaseX = baseX(v.side);
    this.#enterNext = true;
    this.#fit();
  }

  #side: Side = 0;
  /** A new board has not been seen yet: the camera makes its entrance when the match comes into view. */
  #enterNext = false;

  /** Night dims the light and turns it blue; day restores it. */
  #setNight(on: boolean): void {
    if (on === this.#night) return;
    this.#night = on;
    this.#stage.setNight(on);
  }

  #enlist(id: string, cls: ClassId, team: Team, ghost: boolean, at: Pos): Actor {
    let a = this.#actors.get(id);
    if (a && (a.cls !== cls || a.team !== team || a.ghost !== ghost || a.leaving)) {
      this.#dismiss(a);
      a = undefined;
    }
    if (!a) {
      // Pieces face the other side of the table.
      const yaw = (team === 'own') === (this.#ownBaseX < 0) ? Math.PI / 2 : -Math.PI / 2;
      a = new Actor(this.#theme, id, cls, team, ghost, CLASSES[cls].hp, yaw, Math.min(this.#size.w, this.#size.h) < SMALL ? 1.16 : 1);
      a.put(this.#at(at));
      this.#actors.set(id, a);
      this.#scene.add(a.group);
    }
    return a;
  }

  #dismiss(a: Actor): void {
    if (this.#actors.get(a.id) === a) this.#actors.delete(a.id);
    a.leave();
    if (!this.#leaving.includes(a)) this.#leaving.push(a);
  }

  /** Redraws everything that changes during a match. */
  update(v: MatchView, h: Highlights, selected: string | null, goal: readonly Pos[] = []): void {
    this.#dirty = true;
    this.#setNight(v.modifier === 'night');
    this.#show(v);
    this.#lay(v, h, goal);
    this.#chosen = selected;
  }

  #chosen: string | null = null;

  /** Plays what is new in the view: the events first, then every piece ends where the view says. */
  #show(v: MatchView): void {
    const now = performance.now();
    // The first view of a match (also after a reconnection) is shown as it stands.
    const first = this.#heard === -1;
    const fresh = first || v.events.length < this.#heard ? [] : v.events.slice(this.#heard);
    this.#heard = v.events.length;

    type Shown = { readonly cls: ClassId; readonly team: Team; readonly pos: Pos; readonly hp: number; readonly ghost: boolean; readonly shielded: boolean };
    const shown = new Map<string, Shown>();
    for (const u of v.units) if (u.pos) shown.set(u.id, { cls: u.cls, team: 'own', pos: u.pos, hp: u.hp, ghost: false, shielded: u.shielded });
    for (const e of v.enemies) shown.set(e.id, { cls: e.cls, team: 'enemy', pos: e.pos, hp: e.hp, ghost: false, shielded: false });
    for (const d of v.decoys) shown.set(d.id, { cls: d.cls, team: 'own', pos: d.pos, hp: CLASSES[d.cls].hp, ghost: true, shielded: false });

    // What this moment brought into sight: a scan shows there.
    const before = this.#seen;
    this.#seen = new Set(v.seen.map(key));
    const revealed = v.seen.filter((p) => !before.has(key(p)));
    const { moments, ms } = timeline(fresh);
    const start = Math.max(now, Math.min(this.#freeAt, now + LAG_MS));
    // A piece that comes into sight walking starts where its seen path starts.
    for (const m of moments) {
      if (m.do !== 'walk' || this.#actors.has(m.unit)) continue;
      const s = shown.get(m.unit);
      if (s) this.#enlist(m.unit, s.cls, s.team, s.ghost, m.path[0] ?? s.pos).start(s.hp);
    }
    const settle = (): void => {
      for (const [id, s] of shown) {
        const was = this.#actors.get(id);
        const a = this.#enlist(id, s.cls, s.team, s.ghost, s.pos);
        a.shielded = s.shielded;
        if (was) a.hp = s.hp;
        else a.start(s.hp);
        const to = this.#at(s.pos);
        if (!a.walking && a.group.position.distanceTo(to) > 0.01) a.go([to], performance.now(), walkMs(1));
      }
      for (const a of [...this.#actors.values()]) if (!shown.has(a.id)) this.#dismiss(a);
      for (const [owner, c] of v.cores.entries()) {
        const spot = this.#cores[owner];
        if (!spot) continue;
        this.#moveCore(spot, c.at === 'pedestal' ? { at: this.#at(c.pos, 0.62) } : c.at === 'ground' ? { at: this.#at(c.pos, 0.42) } : c.at === 'unit' ? { unit: c.unit } : null, first);
      }
      // A stolen core sets the vault's lamps off, in the colour of the side that lost it. At the end
      // they beat in the winner's colour.
      const winner = v.result?.winner ?? null;
      const lost = v.result ? undefined : ([v.side, v.side === 0 ? 1 : 0] as const).find((s) => v.cores[s].at === 'unit' || v.cores[s].at === 'carried');
      this.#effects.alarm(winner !== null ? (winner === v.side ? 'own' : 'enemy') : lost === undefined ? null : lost === v.side ? 'blood' : 'enemy');
      this.#theme.setTiles(v.seen, this.#threat);
    };
    if (moments.length === 0) {
      if (this.#queue.length === 0) settle();
      else this.#queue.push({ at: this.#freeAt, run: settle });
      return;
    }
    for (const m of moments) this.#queue.push({ at: start + m.at, run: () => this.#play(m, v, revealed) });
    this.#freeAt = start + ms;
    this.#queue.push({ at: this.#freeAt, run: settle });
    // The seen area follows the walk at once: the fog itself is eased.
    this.#theme.setTiles(v.seen, this.#threat);
  }

  #threat: readonly Pos[] = [];
  #seen: ReadonlySet<number> = new Set();

  #play(m: Moment, v: MatchView, revealed: readonly Pos[]): void {
    const now = performance.now();
    const fx = this.#effects;
    const of = (id: string): Actor | undefined => this.#actors.get(id);
    const hueOf = (a: Actor | undefined): Hue => (a?.team === 'enemy' ? 'enemy' : 'own');
    switch (m.do) {
      case 'walk': {
        const a = of(m.unit);
        if (!a) return;
        const points = m.path.map((p) => this.#at(p));
        const last = points.at(-1);
        // Already there: it has just come into sight on its only seen tile.
        if (last && points.length === 1 && a.group.position.distanceTo(last) < 0.01) return;
        fx.sparks(a.group.position, 'dust', 5, 1.2, { size: 0.16, ms: 420, fall: 1 });
        a.go(points, now, m.ms);
        return;
      }
      case 'strike':
      case 'shove': {
        const a = of(m.unit);
        const t = of(m.target);
        if (a && t) a.face(t.group.position);
        a?.do(m.do, now);
        return;
      }
      case 'hurt': {
        const t = of(m.unit);
        if (!t) return;
        const by = of(m.by);
        if (by) t.face(by.group.position);
        t.flash();
        t.do('stagger', now);
        t.hp = Math.max(0, t.hp - m.damage);
        const strong = m.damage > 1 || m.surprise;
        const at = t.heart;
        if (by) at.lerp(by.heart, 0.35);
        fx.sparks(at, 'hit', strong ? 34 : 20, strong ? 5.5 : 4.2);
        fx.sparks(at, hueOf(t), 10, 2.6, { size: 0.16 });
        fx.wave(this.#ground(t), 'hit', strong ? 3.4 : 2.4);
        fx.light(at, 'hit', strong ? 4.5 : 3.4, 320, strong ? 5 : 3.5);
        if (m.damage > 0) fx.sign(t.over(0.25), `-${Math.min(3, m.damage)}`, t.team === 'own' ? 'blood' : 'gold');
        this.#moves.shake(strong ? 0.75 : 0.5);
        if (strong) this.#moves.push(0.05, 200);
        return;
      }
      case 'down': {
        const t = of(m.unit);
        if (!t) return;
        t.hp = 0;
        t.do('fall', now);
        const at = this.#ground(t);
        const hue = hueOf(t);
        fx.wave(at, hue, 5.5, 800);
        fx.column(at, hue, 1000, 5, 1.1);
        fx.sparks(t.heart, hue, 46, 6, { ms: 800, up: 1.4 });
        fx.light(at, hue, 6, 700, 6);
        this.#moves.shake(0.9);
        this.#moves.push(0.1, 420);
        this.#actors.delete(t.id);
        this.#leaving.push(t);
        this.#queue.push({ at: now + ACTION_MS.fall, run: () => t.leave() });
        return;
      }
      case 'return': {
        const s = v.units.find((u) => u.id === m.unit) ?? v.enemies.find((e) => e.id === m.unit);
        if (!s) return;
        const a = this.#enlist(m.unit, s.cls, v.units.some((u) => u.id === m.unit) ? 'own' : 'enemy', false, m.tile);
        a.start(s.hp);
        a.do('rise', now);
        fx.column(this.#ground(a), hueOf(a), 1100, 4.5);
        fx.wave(this.#ground(a), hueOf(a), 2.6, 700);
        return;
      }
      case 'drag': {
        const a = of(m.unit);
        const by = of(m.by);
        const to = this.#at(m.to);
        if (m.rope && a && by) fx.beam(by.heart, a.heart, 'trick', 420, 0.16);
        if (!a) return;
        a.do('dragged', now);
        a.go([to], now, ACTION_MS.dragged, true);
        fx.sparks(a.group.position, 'dust', 14, 2.4, { size: 0.16, fall: 2 });
        fx.wave(this.#ground(a), m.rope ? 'trick' : 'white', 2);
        this.#moves.shake(0.4);
        return;
      }
      case 'swap': {
        const [a, b] = [of(m.unit), of(m.with)];
        if (!a || !b) return;
        const [pa, pb] = [a.group.position.clone(), b.group.position.clone()];
        fx.beam(a.heart, b.heart, 'trick', 450, 0.2);
        for (const [x, to] of [[a, pb], [b, pa]] as const) {
          x.flash();
          x.put(to);
          fx.column(to, 'trick', 700, 3.2);
          fx.sparks(to, 'trick', 16, 2.6);
        }
        return;
      }
      case 'mark': {
        const [a, t] = [of(m.unit), of(m.target)];
        if (a && t) {
          a.face(t.group.position);
          fx.beam(a.over(-0.2), t.heart, 'scan', 520, 0.08);
        }
        a?.do('cast', now);
        if (t) {
          fx.sign(t.over(0.25), '!', 'scan');
          fx.wave(this.#ground(t), 'scan', 2.2, 700);
        }
        return;
      }
      case 'bump': {
        fx.wave(this.#at(m.tile, 0.05), 'white', 1.8);
        const a = of(m.unit);
        if (a) fx.sign(a.over(0.25), '!', 'gold');
        this.#moves.shake(0.3);
        return;
      }
      case 'blast': {
        const at = this.#at(m.tile, 0.05);
        fx.sparks(at, 'hit', 50, 6.5, { size: 0.15, ms: 650, up: 1.8 });
        fx.sparks(at, 'dust', 24, 2.6, { size: 0.35, ms: 900, fall: 0.5 });
        fx.wave(at, 'blood', 4.5, 700);
        fx.light(at, 'hit', 6, 520, 8);
        this.#moves.shake(1);
        this.#moves.push(0.06, 260);
        const a = of(m.unit);
        if (!a) return;
        a.flash();
        a.do('stagger', now);
        a.hp = Math.max(0, a.hp - m.damage);
        fx.sign(a.over(0.25), `-${Math.min(3, m.damage)}`, a.team === 'own' ? 'blood' : 'gold');
        return;
      }
      case 'puff':
        fx.sparks(this.#at(m.tile, 0.6), 'trick', 26, 2.4, { size: 0.14, ms: 700, fall: 1 });
        fx.wave(this.#at(m.tile, 0.05), 'trick', 2);
        return;
      case 'card':
        if (m.card === 'scan' && !m.tile && m.side === v.side && revealed.length > 0) {
          const mid = (of: (p: Pos) => number): number => Math.round(revealed.reduce((sum, p) => sum + of(p), 0) / revealed.length);
          return this.#playCard({ ...m, tile: { x: mid((p) => p.x), y: mid((p) => p.y) } }, now);
        }
        return this.#playCard(m, now);
      case 'core': {
        const spot = this.#cores[m.owner];
        if (!spot?.shown) return;
        const at = spot.object.position.clone();
        const hue: Hue = m.owner === this.#side ? 'own' : 'enemy';
        if (m.what === 'taken') {
          fx.column(at.clone().setY(0), hue, 1500, 8, 1.4);
          fx.wave(at.clone().setY(at.y - 0.3), hue, 7, 1000);
          fx.wave(at.clone().setY(at.y - 0.3), 'white', 4, 600);
          fx.sparks(at, hue, 60, 5, { ms: 1000, up: 2, fall: 3 });
          fx.light(at, hue, 8, 1100, 6);
          this.#moves.shake(0.6);
          this.#moves.push(0.12, 700);
        } else {
          fx.wave(at.clone().setY(at.y - 0.3), hue, 3.4, 700);
          fx.sparks(at, hue, 24, 3.2);
          if (m.what === 'home') fx.column(at.clone().setY(0), hue, 1000, 4);
        }
        return;
      }
      case 'end': {
        const won = m.winner === this.#side;
        for (const a of this.#actors.values()) if ((a.team === 'own') === won && m.winner !== null && !a.ghost) a.do('cheer', now);
        if (m.winner === null) return;
        const hue: Hue = won ? 'own' : 'enemy';
        fx.alarm(hue);
        const base = v.board.bases[m.winner];
        for (const [i, p] of base.entries()) {
          this.#queue.push({ at: now + i * 120, run: () => {
            fx.column(this.#at(p), hue, 2200, 9, 1.3);
            fx.sparks(this.#at(p, 0.5), 'gold', 40, 6, { ms: 1300, up: 2.4, fall: 5 });
          } });
        }
        const heart = base[Math.floor(base.length / 2)];
        if (heart) {
          fx.light(this.#at(heart, 1.2), 'gold', 10, 1800, 3.5);
          for (const [i, size] of [4, 6.5, 9].entries()) {
            this.#queue.push({ at: now + i * 260, run: () => { fx.wave(this.#at(heart, 0.06), i === 1 ? 'gold' : hue, size, 1300); } });
          }
          // A second, higher burst once the first has fallen.
          this.#queue.push({ at: now + 800, run: () => { fx.sparks(this.#at(heart, 2.2), 'gold', 90, 7, { ms: 1700, up: 1.4, fall: 3.5 }); } });
        }
        this.#moves.shake(0.5);
        this.#moves.push(0.18, 1600);
        return;
      }
    }
  }

  /** A card shows on the unit or the tile it was played on; the enemy's stay as secret as in the view. */
  #playCard(m: Extract<Moment, { do: 'card' }>, now: number): void {
    const fx = this.#effects;
    const a = m.unit ? this.#actors.get(m.unit) : undefined;
    const at = a ? this.#ground(a) : m.tile ? this.#at(m.tile, 0.05) : null;
    if (!at) return;
    a?.do('cast', now);
    switch (m.card) {
      case 'medkit':
        fx.sparks(at, 'heal', 26, 1.6, { up: 3, fall: -2, ms: 900 });
        fx.column(at, 'heal', 900, 2.6);
        if (a) fx.sign(a.over(0.25), '+2', 'heal');
        break;
      case 'shield':
        fx.dome(at, 'heal', 1.05, 900);
        fx.wave(at, 'heal', 2.2);
        break;
      case 'sprint':
        fx.wave(at, 'own', 2.4, 420);
        fx.sparks(at, 'own', 22, 3.6, { up: 0.4, fall: 1 });
        break;
      case 'aim':
      case 'assault':
        fx.column(at, 'blood', 800, 2.8);
        fx.wave(at, 'blood', 2.2);
        break;
      case 'silence':
        fx.dome(at, 'trick', 0.95, 800);
        break;
      case 'scan':
        fx.wave(at, 'scan', 7, 1100);
        fx.wave(at, 'scan', 4, 800);
        fx.column(at, 'scan', 900, 5, 0.5);
        break;
      case 'smoke':
        fx.sparks(at, 'dust', 40, 2.6, { size: 0.4, ms: 1000, fall: 0.2 });
        break;
      case 'barricade':
        fx.sparks(at, 'dust', 24, 2.4, { size: 0.22, fall: 3 });
        fx.wave(at, 'gold', 2.6);
        this.#moves.shake(0.35);
        break;
      case 'quickReturn':
        break;
      default:
        fx.wave(at, 'trick', 2.4);
        fx.sparks(at, 'trick', 18, 2.4);
    }
  }

  /** Just above the ground under a piece. */
  #ground(a: Actor): THREE.Vector3 {
    return a.group.position.clone().setY(a.group.position.y + 0.05);
  }

  #moveCore(c: CoreSpot, goal: CoreSpot['goal'], atOnce: boolean): void {
    const same = goal === c.goal || (goal && c.goal && ('at' in goal ? 'at' in c.goal && goal.at.equals(c.goal.at) : 'unit' in c.goal && goal.unit === c.goal.unit));
    if (same) return;
    c.from = c.shown && goal && !atOnce ? c.object.position.clone() : null;
    c.start = performance.now();
    c.goal = goal;
    c.shown = goal !== null;
    c.object.visible = c.shown;
  }

  /** Lays the marks of this moment on the tiles. */
  #lay(v: MatchView, h: Highlights, goal: readonly Pos[]): void {
    this.#threat = h.threat;
    if (this.#queue.length > 0 || this.#heard >= 0) this.#theme.setTiles(v.seen, h.threat);
    this.#overlay.clear();
    const t = this.#theme;
    for (const m of h.moves) this.#mark(t.mark('move'), m.to);
    for (const p of h.leaps) this.#mark(t.mark('leap'), p);
    for (const p of h.attacks) this.#mark(t.mark('attack'), p);
    for (const p of h.reach) this.#mark(t.ring('reach'), p, 0.03);
    for (const p of goal) this.#mark(t.mark('goal'), p, 0.014);
    for (const p of h.passes) this.#mark(t.mark('pass'), p);
    for (const p of h.targets) this.#mark(t.mark('target'), p);
    for (const p of h.path.slice(0, -1)) this.#mark(t.mark('step'), p, 0.03);
    const end = h.path.at(-1);
    if (end) this.#mark(t.ring('destination'), end, 0.035);
    if (h.aim) this.#mark(t.ring('aim'), h.aim, 0.03, 'stand');
    // Night: a unit that attacked is seen by the enemy until its next turn; mark it with a bright ring.
    for (const p of [...v.units.filter((u) => u.exposed && u.pos).map((u) => u.pos as Pos), ...v.enemies.filter((e) => e.exposed).map((e) => e.pos)]) {
      this.#mark(t.ring('exposed'), p, 0.03, 'stand');
    }
    // Own mines, hidden from the enemy.
    for (const p of v.mines) this.#mark(t.mine(), p, 0);
    for (const p of Object.values(v.lastKnown)) this.#mark(t.ring('lastKnown'), p, 0.06);
    for (const p of v.smoke) if (tileAt(v.board, p) !== 'wall') this.#mark(t.smoke(), p, 0, 'stand');
    for (const p of v.barricades) this.#mark(t.barricade(), p, 0);
  }

  /** The tile under a point of the canvas, in client pixels. */
  pick(clientX: number, clientY: number): Pos | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.#raycaster.setFromCamera(ndc, this.#camera);
    const hit = this.#raycaster.intersectObjects(this.#tiles, false)[0];
    return hit ? (hit.object.userData['pos'] as Pos) : null;
  }

  setHover(p: Pos | null): void {
    this.#hover.visible = p !== null;
    if (p && this.#data) this.#hover.position.copy(this.#over(p, 0.015));
  }

  /** True while the last actions are still being shown. */
  get busy(): boolean {
    return this.#queue.length > 0 || [...this.#actors.values()].some((a) => a.walking);
  }

  /**
   * While a screen covers the board (the menu), the board is a still backdrop: it is drawn only after
   * it changes, not every frame, so a phone's battery and a slow machine's main thread are spared.
   */
  get backdrop(): boolean {
    return this.#behindScreen;
  }

  set backdrop(on: boolean) {
    if (!on && this.#enterNext) {
      this.#enterNext = false;
      this.#moves.enter();
    }
    this.#behindScreen = on;
    this.#dirty = true;
  }

  #behindScreen = false;
  /** Something changed since the last drawing. */
  #dirty = true;
  /** Frames still to draw after the last change, so eased things come to rest behind a screen too. */
  #rest = 0;
  #last = 0;
  #measured = 0;

  #frame(t: number): void {
    const now = performance.now();
    if (this.#measured && this.#quality.frame(t - this.#measured)) this.#applyQuality();
    this.#measured = 0;
    const lively = this.#queue.length > 0 || this.#moves.active || this.#easing || [...this.#actors.values(), ...this.#leaving].some((a) => a.active) || this.#cores.some((c) => c.from);
    if (this.#dirty || lively) this.#rest = 3;
    if (this.#behindScreen && this.#rest === 0) return;
    if (this.#rest === 0 && !this.#controlsMoved && t - this.#last < CALM_MS) return;
    if (this.#rest > 0) this.#rest--;
    this.#dirty = false;
    const dt = Math.min(100, Math.max(1, t - this.#last));
    this.#last = t;
    this.#step(now, dt);
    this.#controlsMoved = this.#controls.update();
    this.#moves.around(now, dt, this.#camera, this.#controls.target, () => this.#stage.render(lively));
    this.#measured = t;
  }

  #controlsMoved = false;
  #easing = false;

  /** Everything that moves, one frame further. */
  #step(now: number, dt: number): void {
    const due = this.#queue.filter((q) => q.at <= now);
    if (due.length) {
      this.#queue = this.#queue.filter((q) => q.at > now);
      for (const q of due.sort((a, b) => a.at - b.at)) q.run();
    }
    for (const a of this.#actors.values()) a.tick(now, dt, this.#camera);
    for (let i = this.#leaving.length - 1; i >= 0; i--) {
      const a = this.#leaving[i] as Actor;
      a.tick(now, dt, this.#camera);
      if (a.left) {
        a.dispose();
        this.#leaving.splice(i, 1);
      }
    }
    for (const c of this.#cores) this.#tickCore(c, now, dt);
    const chosen = this.#chosen ? this.#actors.get(this.#chosen) : undefined;
    this.#selected.visible = !!chosen;
    if (chosen) this.#selected.position.copy(chosen.group.position).setY(chosen.group.position.y + 0.02);
    const fog = this.#theme.tick(dt, this.#camera);
    this.#easing = this.#effects.tick(now, dt, this.#camera) || fog;
  }

  #tickCore(c: CoreSpot, now: number, dt: number): void {
    if (!c.goal) return;
    c.spin.rotation.y += dt * 0.0016;
    const carrier = 'unit' in c.goal ? this.#actors.get(c.goal.unit) : undefined;
    if ('unit' in c.goal && !carrier) return;
    const to = 'at' in c.goal ? c.goal.at.clone() : (carrier as Actor).over(0.5);
    to.y += Math.sin(now / 520) * 0.045;
    if (c.from) {
      const k = Math.min(1, (now - c.start) / 380);
      const e = k * k * (3 - 2 * k);
      c.object.position.lerpVectors(c.from, to, e);
      c.object.position.y += Math.sin(k * Math.PI) * 0.9;
      if (k >= 1) c.from = null;
    } else c.object.position.copy(to);
  }

  #applyQuality(): void {
    const { pixels, glow } = this.#quality.level;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixels));
    this.renderer.setSize(this.#size.w, this.#size.h, false);
    this.#stage.setGlow(glow);
    this.#dirty = true;
  }
}
