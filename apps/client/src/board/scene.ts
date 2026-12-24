import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CLASSES, key, same, tileAt } from '@coreheist/rules';
import type { Board, ClassId, MatchView, MoveOption, Pos } from '@coreheist/rules';
import type { Stage, Team, Theme } from './theme.ts';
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

const TWEEN_MS = 220;

interface Tween {
  readonly obj: THREE.Object3D;
  /** Where the piece passes, tile by tile: it walks the real path instead of sliding through walls. */
  readonly points: readonly THREE.Vector3[];
  readonly to: THREE.Vector3;
  readonly start: number;
  readonly ms: number;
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
  readonly #board = new THREE.Group();
  readonly #overlay = new THREE.Group();
  readonly #pieces = new Map<string, THREE.Group>();
  readonly #tiles: THREE.Mesh[] = [];
  readonly #hover: THREE.Object3D;
  #tweens: Tween[] = [];
  #width = 0;
  #height = 0;
  #data: Board | null = null;
  #night: boolean | null = null;
  #backdrop: THREE.Object3D | null = null;

  constructor(canvas: HTMLCanvasElement, theme: Theme = vaultTheme) {
    this.#theme = theme;
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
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
    this.#scene.add(this.#board, this.#overlay);
    this.#hover = theme.mark('hover');
    this.#hover.visible = false;
    this.#scene.add(this.#hover);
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
    this.#fit();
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

  /**
   * Frames the whole board for the screen's shape. On a tall screen (a phone held upright) the camera
   * looks from the own base so the board's long side runs up the screen.
   */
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

  #fit(): void {
    if (!this.#data) return;
    // Frame the board in the free box between the HUD's bars (or beside a screen's panel), and centre
    // the picture on that box.
    const { w, h } = this.#size;
    const { top, bottom, left, right } = this.#insets;
    const free = Math.max(h * 0.4, h - top - bottom);
    const freeW = Math.max(w * 0.4, w - left - right);
    this.#camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h);
    const aspect = freeW / free;
    const tall = this.#camera.aspect < 1;
    const across = tall ? this.#height : this.#width;
    const depth = tall ? this.#width : this.#height;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.#camera.fov / 2)) * (free / h);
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
    this.#board.clear();
    this.#tiles.length = 0;
    for (const g of this.#pieces.values()) g.removeFromParent();
    this.#pieces.clear();
    this.#data = v.board;
    this.#width = v.board.width;
    this.#height = v.board.height;
    const b = v.board;
    if (this.#backdrop) this.#scene.remove(this.#backdrop);
    this.#backdrop = this.#theme.backdrop(b.width, b.height);
    this.#scene.add(this.#backdrop);
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) {
        const p = { x, y };
        const base = b.bases.findIndex((side) => side.some((q) => same(q, p)));
        const team: Team | null = base === -1 ? null : base === v.side ? 'own' : 'enemy';
        const { node, pick } = this.#theme.tile(tileAt(b, p), team);
        node.position.set(x - (b.width - 1) / 2, 0, y - (b.height - 1) / 2);
        pick.userData = { pos: p };
        this.#board.add(node);
        this.#tiles.push(pick);
      }
    }
    for (const [i, ped] of b.pedestals.entries()) {
      const m = this.#theme.pedestal(i === v.side ? 'own' : 'enemy');
      m.position.copy(this.#over(ped));
      this.#board.add(m);
    }
    for (const lane of b.lane) {
      const m = this.#theme.lane();
      m.position.add(this.#over(lane));
      this.#board.add(m);
    }
    const own = b.bases[v.side] ?? [];
    this.#ownBaseX = own.reduce((sum, p) => sum + p.x, 0) / Math.max(1, own.length) - (b.width - 1) / 2;
    this.#fit();
  }

  #piece(id: string, cls: ClassId, team: Team, ghost: boolean): THREE.Group {
    const g = new THREE.Group();
    g.add(this.#theme.piece(cls, team, ghost));
    g.userData = { id, cls, team, ghost };
    return g;
  }

  #pips(g: THREE.Group, hp: number, max: number): void {
    for (const c of [...g.children]) if (c.userData['pip']) c.removeFromParent();
    for (let i = 0; i < max; i++) {
      const pip = this.#theme.pip(i < hp);
      pip.position.set((i - (max - 1) / 2) * 0.15, this.#theme.pieceTop - 0.25, 0);
      pip.userData = { pip: true };
      g.add(pip);
    }
  }

  #place(id: string, cls: ClassId, team: Team, p: Pos, hp: number, ghost = false, path: readonly Pos[] = []): THREE.Group {
    let g = this.#pieces.get(id);
    if (!g || g.userData['cls'] !== cls || g.userData['team'] !== team || g.userData['ghost'] !== ghost) {
      g?.removeFromParent();
      g = this.#piece(id, cls, team, ghost);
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
    this.#stage.setNight(on);
  }

  /** Redraws everything that changes during a match. */
  update(v: MatchView, h: Highlights, selected: string | null, goal: readonly Pos[] = []): void {
    this.#dirty = true;
    this.#setNight(v.modifier === 'night');
    const alive = new Set<string>();
    const paths = new Map<string, readonly Pos[]>();
    for (const e of v.events) if (e.type === 'moved') paths.set(e.unit, e.path);
    for (const u of v.units) {
      if (!u.pos) continue;
      alive.add(u.id);
      this.#place(u.id, u.cls, 'own', u.pos, u.hp, false, paths.get(u.id));
    }
    for (const e of v.enemies) {
      alive.add(e.id);
      this.#place(e.id, e.cls, 'enemy', e.pos, e.hp, false, paths.get(e.id));
    }
    for (const d of v.decoys) {
      alive.add(d.id);
      this.#place(d.id, d.cls, 'own', d.pos, CLASSES[d.cls].hp, true);
    }
    for (const [id, g] of this.#pieces) {
      if (!alive.has(id)) {
        g.removeFromParent();
        this.#pieces.delete(id);
      }
    }

    this.#overlay.clear();
    const t = this.#theme;
    const seen = new Set(v.seen.map(key));
    for (let y = 0; y < v.board.height; y++) {
      for (let x = 0; x < v.board.width; x++) {
        const p = { x, y };
        if (!seen.has(key(p))) this.#mark(t.fog(tileAt(v.board, p)), p, 0);
      }
    }
    for (const p of h.threat) this.#mark(t.mark('threat'), p, 0.008);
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
    for (const p of v.smoke) this.#mark(t.smoke(), p, 0, 'stand');
    for (const p of v.barricades) this.#mark(t.barricade(), p, 0);
    // Cores: a gem in the owner's colour, on its pedestal, on the ground, or above its carrier.
    for (const [owner, c] of v.cores.entries()) {
      const gem = t.core(owner === v.side ? 'own' : 'enemy');
      if (c.at === 'pedestal' || c.at === 'ground') {
        this.#mark(gem, c.pos, c.at === 'pedestal' ? 0.45 : 0.3, 'stand');
      } else if (c.at === 'unit') {
        const carrier = this.#pieces.get(c.unit);
        if (carrier) {
          gem.position.set(0, t.pieceTop + 0.1, 0);
          gem.userData = { pip: true };
          carrier.add(gem);
        }
      }
    }
    if (selected) {
      const u = v.units.find((x) => x.id === selected);
      if (u?.pos) this.#mark(t.ring('selected'), u.pos, 0.02, 'stand');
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
    if (p && this.#data) this.#hover.position.copy(this.#over(p, 0.015));
  }

  /** True while units are still sliding to their new tiles. */
  get busy(): boolean {
    return this.#tweens.length > 0;
  }

  /**
   * While a screen covers the board (the menu), the board is a still backdrop: it is drawn only after
   * it changes, not every frame, so a phone's battery and a slow machine's main thread are spared.
   */
  get backdrop(): boolean {
    return this.#behindScreen;
  }

  set backdrop(on: boolean) {
    this.#behindScreen = on;
    this.#dirty = true;
  }

  #behindScreen = false;
  /** Something changed since the last drawing. */
  #dirty = true;

  #frame(t: number): void {
    if (this.#behindScreen && !this.#dirty && this.#tweens.length === 0) return;
    this.#dirty = false;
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
    this.#theme.tick(t);
    this.#controls.update();
    this.#stage.render();
  }
}
