import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CLASSES, key, same, tileAt } from '@coreheist/rules';
import type { Board, ClassId, MatchView, Pos } from '@coreheist/rules';
import type { Highlights } from './input.ts';

/** Colours: the person's side is always blue, the bot's always orange. */
export const COLORS = {
  own: 0x4aa3ff,
  enemy: 0xff7a45,
  open: 0xd9d4c7,
  slow: 0x8f7f5c,
  high: 0xc29a5b,
  terminal: 0x3fd0e0,
  leap: 0xff9f43,
  wall: 0x3b3f48,
  fog: 0x0b0d12,
  move: 0x4cd08a,
  attack: 0xff4d4d,
  pass: 0xffd23f,
  target: 0xb48cff,
  hover: 0xffffff,
  goal: 0xffd23f,
  smoke: 0x9aa0a6,
  barricade: 0x7a5230,
  background: 0x14171d,
  night: 0x07090f,
  flash: 0xfff1a8,
  mine: 0xe23b3b,
} as const;

const TWEEN_MS = 220;
/** How much higher than the ground a high-ground tile's top is. */
const HIGH_LIFT = 0.45;

interface Tween {
  readonly obj: THREE.Object3D;
  /** Where the piece passes, tile by tile: it walks the real path instead of sliding through walls. */
  readonly points: readonly THREE.Vector3[];
  readonly to: THREE.Vector3;
  readonly start: number;
  readonly ms: number;
}

function classGeometry(cls: ClassId): THREE.BufferGeometry {
  if (cls === 'runner') return new THREE.ConeGeometry(0.3, 0.7, 20);
  if (cls === 'scout') return new THREE.CylinderGeometry(0.24, 0.24, 0.6, 20);
  return new THREE.BoxGeometry(0.5, 0.55, 0.5);
}

/** The 3D board. It is drawn only from a view and the person's highlights. */
export class BoardScene {
  readonly renderer: THREE.WebGPURenderer;
  readonly #scene = new THREE.Scene();
  readonly #camera: THREE.PerspectiveCamera;
  readonly #controls: OrbitControls;
  readonly #raycaster = new THREE.Raycaster();
  readonly #board = new THREE.Group();
  readonly #overlay = new THREE.Group();
  readonly #pieces = new Map<string, THREE.Group>();
  readonly #tiles: THREE.Mesh[] = [];
  readonly #hover: THREE.Mesh;
  #tweens: Tween[] = [];
  #pulse: THREE.MeshBasicMaterial[] = [];
  #width = 0;
  #height = 0;
  #data: Board | null = null;
  readonly #sun = new THREE.DirectionalLight(0xffffff, 2.2);
  readonly #sky = new THREE.HemisphereLight(0xdfe8ff, 0x302820, 1.1);
  #night = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.#scene.background = new THREE.Color(COLORS.background);
    this.#camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    this.#controls = new OrbitControls(this.#camera, canvas);
    this.#controls.enableDamping = true;
    this.#controls.maxPolarAngle = Math.PI * 0.42;
    this.#controls.minDistance = 8;
    this.#controls.maxDistance = 60;
    this.#controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    // Touch: one finger rotates, two fingers pinch to zoom and drag to pan. A tap is handled by the client.
    this.#controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    const sun = this.#sun;
    sun.position.set(-6, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera as THREE.OrthographicCamera;
    s.left = -14; s.right = 14; s.top = 14; s.bottom = -14;
    this.#scene.add(sun, this.#sky);
    this.#scene.add(this.#board, this.#overlay);

    this.#hover = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.98),
      new THREE.MeshBasicMaterial({ color: COLORS.hover, transparent: true, opacity: 0.25, depthWrite: false }),
    );
    this.#hover.rotation.x = -Math.PI / 2;
    this.#hover.visible = false;
    this.#scene.add(this.#hover);
  }

  async init(): Promise<void> {
    await this.renderer.init();
    this.renderer.setAnimationLoop((t) => this.#frame(t));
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

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.#camera.aspect = w / h;
    this.#camera.updateProjectionMatrix();
    this.#fit();
  }

  /**
   * Frames the whole board for the screen's shape. On a tall screen (a phone held upright) the camera
   * looks from the own base so the board's long side runs up the screen.
   */
  #fit(): void {
    if (!this.#data) return;
    const aspect = this.#camera.aspect;
    const tall = aspect < 1;
    const across = tall ? this.#height : this.#width;
    const depth = tall ? this.#width : this.#height;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.#camera.fov / 2));
    const elevation = Math.atan2(0.95, 0.75);
    const fitAcross = (across / 2 + 0.5) / (tanHalf * aspect);
    const fitDepth = ((depth * Math.sin(elevation)) / 2 + 0.5) / tanHalf;
    const d = Math.min(this.#controls.maxDistance, Math.max(fitAcross, fitDepth) * 1.2);
    const up = d * Math.sin(elevation);
    const back = d * Math.cos(elevation);
    const ownX = this.#ownBaseX;
    if (tall) this.#camera.position.set(ownX < 0 ? -back : back, up, 0);
    else this.#camera.position.set(0, up, back);
    this.#controls.target.set(0, 0, tall ? 0 : 0.5);
    this.#controls.update();
  }

  #ownBaseX = -1;

  /** World position of the centre of a tile, at height y. */
  /** A point above tile `p`, `y` above its top (high ground is raised). */
  #at(p: Pos, y = 0): THREE.Vector3 {
    const lift = this.#data && tileAt(this.#data, p) === 'high' ? HIGH_LIFT : 0;
    return new THREE.Vector3(p.x - (this.#width - 1) / 2, y + lift, p.y - (this.#height - 1) / 2);
  }

  /** Builds the static board for a new match. */
  setBoard(v: MatchView): void {
    this.#board.clear();
    this.#tiles.length = 0;
    for (const g of this.#pieces.values()) g.removeFromParent();
    this.#pieces.clear();
    this.#data = v.board;
    this.#width = v.board.width;
    this.#height = v.board.height;
    const b = v.board;
    const box = new THREE.BoxGeometry(0.96, 1, 0.96);
    const mats = {
      open: new THREE.MeshStandardMaterial({ color: COLORS.open, roughness: 0.9 }),
      slow: new THREE.MeshStandardMaterial({ color: COLORS.slow, roughness: 1 }),
      wall: new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 0.7 }),
      high: new THREE.MeshStandardMaterial({ color: COLORS.high, roughness: 0.8 }),
      terminal: new THREE.MeshStandardMaterial({ color: COLORS.terminal, emissive: COLORS.terminal, emissiveIntensity: 0.35, roughness: 0.4 }),
      base0: new THREE.MeshStandardMaterial({ color: new THREE.Color(COLORS.open).lerp(new THREE.Color(COLORS.own), 0.45) }),
      base1: new THREE.MeshStandardMaterial({ color: new THREE.Color(COLORS.open).lerp(new THREE.Color(COLORS.enemy), 0.45) }),
    };
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) {
        const p = { x, y };
        const t = tileAt(b, p);
        const base = b.bases.findIndex((side) => side.some((q) => same(q, p)));
        const side = v.side === 0 ? base : base === -1 ? -1 : 1 - base;
        const h = t === 'wall' ? 1.1 : t === 'slow' ? 0.12 : t === 'high' ? 0.2 + HIGH_LIFT : 0.2;
        const mat = t === 'wall' ? mats.wall : side === 0 ? mats.base0 : side === 1 ? mats.base1 : t === 'slow' ? mats.slow : t === 'high' ? mats.high : t === 'terminal' ? mats.terminal : mats.open;
        const m = new THREE.Mesh(box, mat);
        m.scale.y = h;
        m.position.copy(this.#at(p, h / 2 - 0.2 - (t === 'high' ? HIGH_LIFT : 0)));
        m.receiveShadow = true;
        m.castShadow = t === 'wall' || t === 'high';
        m.userData = { pos: p };
        this.#board.add(m);
        this.#tiles.push(m);
        if (t === 'high') {
          // A low obstacle you can climb: a crate with a bright rim, unlike the dark walls.
          const rim = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0xffe2a8 }));
          rim.scale.copy(m.scale);
          rim.position.copy(m.position);
          this.#board.add(rim);
        }
      }
    }
    for (const [i, ped] of b.pedestals.entries()) {
      const own = i === v.side;
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.44, 0.16, 24),
        new THREE.MeshStandardMaterial({ color: own ? COLORS.own : COLORS.enemy, roughness: 0.5 }),
      );
      m.position.copy(this.#at(ped, 0.08));
      m.receiveShadow = true;
      this.#board.add(m);
    }
    for (const lane of b.lane) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.25), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(this.#at(lane, 0.011));
      this.#board.add(m);
    }
    const own = b.bases[v.side] ?? [];
    this.#ownBaseX = own.reduce((sum, p) => sum + p.x, 0) / Math.max(1, own.length) - (b.width - 1) / 2;
    this.#fit();
  }

  #piece(id: string, cls: ClassId, color: number, opacity = 1): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1, transparent: opacity < 1, opacity });
    const body = new THREE.Mesh(classGeometry(cls), mat);
    body.position.y = 0.35;
    body.castShadow = true;
    g.add(body);
    g.userData = { id, cls, color, opacity };
    return g;
  }

  #pips(g: THREE.Group, hp: number, max: number): void {
    for (const c of [...g.children]) if (c.userData['pip']) c.removeFromParent();
    for (let i = 0; i < max; i++) {
      const on = i < hp;
      const pip = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshBasicMaterial({ color: on ? 0x6fe36f : 0x444444 }),
      );
      pip.position.set((i - (max - 1) / 2) * 0.15, 0.95, 0);
      pip.userData = { pip: true };
      g.add(pip);
    }
  }

  #place(id: string, cls: ClassId, color: number, p: Pos, hp: number, opacity = 1, path: readonly Pos[] = []): THREE.Group {
    let g = this.#pieces.get(id);
    if (!g || g.userData['cls'] !== cls || g.userData['color'] !== color || g.userData['opacity'] !== opacity) {
      g?.removeFromParent();
      g = this.#piece(id, cls, color, opacity);
      g.position.copy(this.#at(p));
      this.#pieces.set(id, g);
      this.#scene.add(g);
    } else {
      const to = this.#at(p);
      if (!g.position.equals(to) && !this.#tweens.some((t) => t.obj === g && t.to.equals(to))) {
        this.#tweens = this.#tweens.filter((t) => t.obj !== g);
        const last = path[path.length - 1];
        const via = last && same(last, p) ? path.slice(0, -1).map((q) => this.#at(q)) : [];
        const points = [g.position.clone(), ...via, to];
        this.#tweens.push({ obj: g, points, to, start: performance.now(), ms: TWEEN_MS * Math.max(1, (points.length - 1) * 0.6) });
      }
    }
    this.#pips(g, hp, CLASSES[cls].hp);
    return g;
  }

  /** Night dims the light and turns it blue; day restores it. */
  #setNight(on: boolean): void {
    if (on === this.#night) return;
    this.#night = on;
    this.#sun.intensity = on ? 0.7 : 2.2;
    this.#sun.color.set(on ? 0x9fb4ff : 0xffffff);
    this.#sky.intensity = on ? 0.45 : 1.1;
    this.#scene.background = new THREE.Color(on ? COLORS.night : COLORS.background);
  }

  /** Redraws everything that changes during a match. */
  update(v: MatchView, h: Highlights, selected: string | null, goal: readonly Pos[] = []): void {
    this.#setNight(v.modifier === 'night');
    const alive = new Set<string>();
    const paths = new Map<string, readonly Pos[]>();
    for (const e of v.events) if (e.type === 'moved') paths.set(e.unit, e.path);
    for (const u of v.units) {
      if (!u.pos) continue;
      alive.add(u.id);
      this.#place(u.id, u.cls, COLORS.own, u.pos, u.hp, 1, paths.get(u.id));
    }
    for (const e of v.enemies) {
      alive.add(e.id);
      this.#place(e.id, e.cls, COLORS.enemy, e.pos, e.hp, 1, paths.get(e.id));
    }
    for (const d of v.decoys) {
      alive.add(d.id);
      this.#place(d.id, d.cls, COLORS.own, d.pos, CLASSES[d.cls].hp, 0.45);
    }
    for (const [id, g] of this.#pieces) {
      if (!alive.has(id)) {
        g.removeFromParent();
        this.#pieces.delete(id);
      }
    }

    this.#overlay.clear();
    const flat = (p: Pos, color: number, opacity: number, y = 0.012, size = 0.96): void => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(this.#at(p, y));
      this.#overlay.add(m);
    };
    const seen = new Set(v.seen.map(key));
    for (let y = 0; y < v.board.height; y++) {
      for (let x = 0; x < v.board.width; x++) {
        const p = { x, y };
        if (!seen.has(key(p))) {
          const wall = tileAt(v.board, p) === 'wall';
          const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), new THREE.MeshBasicMaterial({ color: COLORS.fog, transparent: true, opacity: 0.78, depthWrite: false }));
          m.position.copy(this.#at(p, wall ? 0.92 : 0.03));
          this.#overlay.add(m);
        }
      }
    }
    for (const m of h.moves) flat(m.to, COLORS.move, 0.45);
    for (const p of h.leaps) flat(p, COLORS.leap, 0.5);
    for (const p of h.attacks) flat(p, COLORS.attack, 0.6);
    for (const p of h.reach) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: COLORS.attack, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(this.#at(p, 0.03));
      this.#overlay.add(ring);
    }
    this.#pulse = [];
    for (const p of goal) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96), new THREE.MeshBasicMaterial({ color: COLORS.goal, transparent: true, opacity: 0.6, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(this.#at(p, 0.014));
      this.#overlay.add(m);
      this.#pulse.push(m.material);
    }
    for (const p of h.passes) flat(p, COLORS.pass, 0.6);
    for (const p of h.targets) flat(p, COLORS.target, 0.35);

    // Night: a unit that attacked is seen by the enemy until its next turn; mark it with a bright ring.
    for (const p of [...v.units.filter((u) => u.exposed && u.pos).map((u) => u.pos as Pos), ...v.enemies.filter((e) => e.exposed).map((e) => e.pos)]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 28), new THREE.MeshBasicMaterial({ color: COLORS.flash, transparent: true, opacity: 0.9 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(this.#at(p, 0.08));
      this.#overlay.add(ring);
      this.#pulse.push(ring.material);
    }
    // Own mines: a small red disc, hidden from the enemy.
    for (const p of v.mines) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.06, 16), new THREE.MeshStandardMaterial({ color: COLORS.mine, emissive: COLORS.mine, emissiveIntensity: 0.4 }));
      disc.position.copy(this.#at(p, 0.05));
      this.#overlay.add(disc);
    }
    for (const p of Object.values(v.lastKnown)) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 24), new THREE.MeshBasicMaterial({ color: COLORS.enemy, transparent: true, opacity: 0.7 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(this.#at(p, 0.06));
      this.#overlay.add(ring);
    }
    for (const p of v.smoke) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshStandardMaterial({ color: COLORS.smoke, transparent: true, opacity: 0.55, depthWrite: false }));
      puff.position.copy(this.#at(p, 0.35));
      this.#overlay.add(puff);
    }
    for (const p of v.barricades) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.9), new THREE.MeshStandardMaterial({ color: COLORS.barricade }));
      m.position.copy(this.#at(p, 0.25));
      m.castShadow = true;
      this.#overlay.add(m);
    }
    // Cores: a gem in the owner's colour, on its pedestal, on the ground, or above its carrier.
    for (const [owner, c] of v.cores.entries()) {
      const color = owner === v.side ? COLORS.own : COLORS.enemy;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }));
      if (c.at === 'pedestal' || c.at === 'ground') {
        gem.position.copy(this.#at(c.pos, c.at === 'pedestal' ? 0.45 : 0.3));
        this.#overlay.add(gem);
      } else if (c.at === 'unit') {
        const carrier = this.#pieces.get(c.unit);
        if (carrier) {
          gem.position.set(0, 1.2, 0);
          gem.userData = { pip: true };
          carrier.add(gem);
        }
      }
    }
    if (selected) {
      const u = v.units.find((x) => x.id === selected);
      if (u?.pos) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.46, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(this.#at(u.pos, 0.02));
        this.#overlay.add(ring);
      }
    }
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
    if (p && this.#data) this.#hover.position.copy(this.#at(p, tileAt(this.#data, p) === 'wall' ? 0.92 : 0.015));
  }

  /** True while units are still sliding to their new tiles. */
  get busy(): boolean {
    return this.#tweens.length > 0;
  }

  #frame(t: number): void {
    this.#tweens = this.#tweens.filter((tw) => {
      const k = Math.max(0, Math.min(1, (t - tw.start) / tw.ms));
      const segs = tw.points.length - 1;
      const f = k * segs;
      const i = Math.max(0, Math.min(segs - 1, Math.floor(f)));
      const a = tw.points[i] as THREE.Vector3;
      const b = tw.points[i + 1] as THREE.Vector3;
      const local = f - i;
      tw.obj.position.lerpVectors(a, b, local);
      // A small hop when climbing onto or off a crate.
      if (Math.abs(a.y - b.y) > 0.01) tw.obj.position.y = Math.max(a.y, b.y) * Math.sin(local * Math.PI) + (1 - Math.sin(local * Math.PI)) * tw.obj.position.y;
      return k < 1;
    });
    for (const m of this.#pulse) m.opacity = 0.45 + 0.35 * Math.sin(t / 220);
    this.#controls.update();
    this.renderer.render(this.#scene, this.#camera);
  }
}
