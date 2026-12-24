/**
 * Short effects: sparks, shock waves, columns and beams of light, floating numbers. Everything comes
 * from small pools made once; what is not in use is not drawn.
 */
import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { abs, clamp, float, Fn, fract, length, mix, normalView, sin, smoothstep, texture, time, uniform, uv, vec3, vec4 } from 'three/tsl';
import type { Effects, Hue } from '../theme.ts';
import { alarm, alarmColour, flashes, once, VAULT } from './shared.ts';
import { flat } from './marks.ts';

export const HUES: Readonly<Record<Hue, number>> = {
  own: VAULT.own, enemy: VAULT.enemy, hit: 0xffb45a, blood: VAULT.attack, heal: VAULT.move, scan: VAULT.screen, trick: VAULT.target, gold: VAULT.pass, dust: 0x8d97a6, white: 0xffffff,
};

/** Writes a hue's linear colour into a vector. */
const ink = new THREE.Color();
const paint = (to: THREE.Vector3, hue: Hue): THREE.Vector3 => {
  ink.set(HUES[hue]);
  return to.set(ink.r, ink.g, ink.b);
};

const SPARKS = 220;
interface Spark { life: number; ms: number; size: number; drag: number; fall: number; readonly at: THREE.Vector3; readonly go: THREE.Vector3; readonly colour: THREE.Color }
interface Timed { readonly mesh: THREE.Mesh; start: number; ms: number; frame: (k: number) => void }

const objectValue = (name: string, from = 0) => uniform(from).onObjectUpdate(({ object }) => (object?.userData[name] as number | undefined) ?? from);
const objectColour = () => uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => object?.userData['colour'] as THREE.Vector3);

const additive = (shape: (k: ReturnType<typeof objectValue>) => Node<'float'>): THREE.Material => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const k = objectValue('k');
  const c = objectColour();
  m.fragmentNode = Fn(() => vec4(c.mul(clamp(shape(k), 0, 4)), 1))();
  return m;
};

const waveMat = once(() => additive((k) => {
  const r = length(uv().mul(2).sub(1));
  const front = float(1).sub(float(1).sub(k).pow(3)).mul(0.94);
  const ring = smoothstep(0.14, 0, abs(r.sub(front)));
  return ring.add(smoothstep(front, 0, r).mul(0.25).mul(smoothstep(front.add(0.01), front, r))).mul(float(1).sub(k).pow(1.4)).mul(1.8);
}));
const columnMat = once(() => additive((k) => {
  const p = uv();
  const rise = smoothstep(0, 0.25, k);
  const streaks = smoothstep(0.25, 0.5, abs(fract(p.x.mul(9).add(p.y.mul(0.4)).sub(time.mul(0.4))).sub(0.5))).mul(0.6).add(0.4);
  return float(1).sub(p.y).pow(1.6).mul(streaks).mul(smoothstep(rise, rise.sub(0.2), p.y)).mul(float(1).sub(k)).mul(1.5);
}));
const beamMat = once(() => additive((k) => {
  const p = uv();
  const run = smoothstep(0.2, 0, abs(fract(p.x.mul(2).sub(time.mul(3))).sub(0.5))).mul(0.8).add(0.7);
  return smoothstep(0.5, 0.1, abs(p.y.sub(0.5))).mul(run).mul(float(1).sub(k)).mul(2);
}));
const domeMat = once(() => additive((k) => {
  const rim = float(1).sub(abs(normalView.z)).pow(2.2);
  const hex = smoothstep(0.42, 0.5, abs(fract(uv().x.mul(16)).sub(0.5))).max(smoothstep(0.42, 0.5, abs(fract(uv().y.mul(8)).sub(0.5))));
  return rim.add(hex.mul(0.25)).mul(sin(k.mul(Math.PI))).mul(1.3);
}));

const columnGeo = once(() => new THREE.CylinderGeometry(0.42, 0.42, 1, 20, 1, true).translate(0, 0.5, 0));
const domeGeo = once(() => new THREE.SphereGeometry(0.72, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2));
const beamGeo = once(() => new THREE.PlaneGeometry(1, 1));

/** Numbers and signs drawn once into one picture, a cell each. */
const GLYPHS = ['-1', '-2', '-3', '+1', '+2', '!'] as const;
export type Glyph = (typeof GLYPHS)[number];
const glyphs = once(() => {
  const c = document.createElement('canvas');
  c.width = 128 * GLYPHS.length;
  c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.font = "700 96px 'Chakra Petch', system-ui, sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  GLYPHS.forEach((s, i) => {
    g.lineWidth = 18;
    g.strokeStyle = '#000';
    g.strokeText(s, 64 + i * 128, 68);
    g.fillStyle = '#fff';
    g.fillText(s, 64 + i * 128, 68);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
});
const glyphMat = once(() => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false });
  const cell = objectValue('cell');
  const k = objectValue('k');
  const c = objectColour();
  m.fragmentNode = Fn(() => {
    const t = texture(glyphs(), uv().mul(vec3(1 / GLYPHS.length, 1, 1).xy).add(vec3(cell.div(GLYPHS.length), 0, 0).xy));
    return vec4(mix(vec3(0), c.mul(1.6), t.r), t.a.mul(smoothstep(1, 0.7, k)));
  })();
  return m;
});

/** A soft dot, for sparks. */
const dotMat = once(() => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.max(0, 1 - Math.hypot(x - 15.5, y - 15.5) / 15.5) ** 1.6 * 255;
      data.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  m.map = new THREE.DataTexture(data, size, size);
  m.map.magFilter = THREE.LinearFilter;
  m.map.needsUpdate = true;
  return m;
});

export class VaultEffects implements Effects {
  readonly #root = new THREE.Group();
  readonly #dots: THREE.InstancedMesh;
  readonly #sparks: Spark[] = [];
  readonly #timed: Timed[] = [];
  readonly #lights: { start: number; ms: number; readonly rgb: THREE.Vector3 }[] = flashes.map(() => ({ start: 0, ms: 0, rgb: new THREE.Vector3() }));
  #now = 0;
  #alarmGoal = 0;
  #seed = 7;
  readonly #m = new THREE.Matrix4();
  readonly #q = new THREE.Quaternion();
  readonly #s = new THREE.Vector3();
  readonly #c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.#dots = new THREE.InstancedMesh(beamGeo(), dotMat(), SPARKS);
    this.#dots.setColorAt(0, new THREE.Color());
    this.#dots.count = 0;
    this.#dots.visible = false;
    this.#dots.frustumCulled = false;
    this.#dots.renderOrder = 12;
    this.#root.add(this.#dots);
    scene.add(this.#root);
  }

  #rand(): number {
    this.#seed = (this.#seed * 1664525 + 1013904223) >>> 0;
    return this.#seed / 2 ** 32;
  }

  /** Takes a free mesh of a kind from the pool, or makes one. */
  #take(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, hue: Hue, ms: number, frame: (k: number, mesh: THREE.Mesh) => void): THREE.Mesh {
    let mesh = this.#root.children.find((c) => c.name === name && !c.visible) as THREE.Mesh | undefined;
    if (!mesh) {
      mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.userData = { k: 0, colour: new THREE.Vector3() };
      mesh.renderOrder = 11;
      mesh.frustumCulled = false;
      this.#root.add(mesh);
    }
    const m = mesh;
    m.visible = true;
    m.userData['k'] = 0;
    paint(m.userData['colour'] as THREE.Vector3, hue);
    this.#timed.push({ mesh: m, start: this.#now, ms, frame: (k) => { m.userData['k'] = k; frame(k, m); } });
    return m;
  }

  sparks(at: THREE.Vector3, hue: Hue, count: number, speed = 3, options: { size?: number; ms?: number; fall?: number; up?: number } = {}): void {
    const { size = 0.1, ms = 480, fall = 7, up = 1 } = options;
    for (let i = 0; i < count; i++) {
      if (this.#sparks.length >= SPARKS) this.#sparks.shift();
      const a = this.#rand() * Math.PI * 2;
      const v = speed * (0.35 + this.#rand() * 0.65);
      const lift = this.#rand() * up;
      this.#sparks.push({
        life: 0, ms: ms * (0.6 + this.#rand() * 0.6), size: size * (0.6 + this.#rand() * 0.8), drag: 2.2, fall,
        at: at.clone(), go: new THREE.Vector3(Math.cos(a) * v, lift * v, Math.sin(a) * v), colour: new THREE.Color(HUES[hue]).multiplyScalar(2.2),
      });
    }
  }

  wave(at: THREE.Vector3, hue: Hue, size: number, ms = 520): void {
    const m = this.#take('wave', flat(1), waveMat(), hue, ms, () => undefined);
    m.position.copy(at);
    m.scale.setScalar(size);
  }

  column(at: THREE.Vector3, hue: Hue, ms = 900, height = 4, width = 1): void {
    const m = this.#take('column', columnGeo(), columnMat(), hue, ms, () => undefined);
    m.position.copy(at);
    m.scale.set(width, height, width);
  }

  dome(at: THREE.Vector3, hue: Hue, size = 1, ms = 700): void {
    const m = this.#take('dome', domeGeo(), domeMat(), hue, ms, (k, mesh) => mesh.scale.setScalar(size * (0.8 + 0.25 * (1 - (1 - k) ** 3))));
    m.position.copy(at);
  }

  beam(from: THREE.Vector3, to: THREE.Vector3, hue: Hue, ms = 320, width = 0.12): void {
    const m = this.#take('beam', beamGeo(), beamMat(), hue, ms, () => undefined);
    const d = to.clone().sub(from);
    m.position.copy(from).addScaledVector(d, 0.5);
    m.scale.set(d.length(), width, 1);
    // The beam lies along the line and turns its flat side up, where the camera is.
    const x = d.normalize();
    const z = new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
  }

  sign(at: THREE.Vector3, text: string, hue: Hue): void {
    const cell = (GLYPHS as readonly string[]).indexOf(text);
    if (cell < 0) return;
    const y = at.y;
    const m = this.#take('sign', beamGeo(), glyphMat(), hue, 1000, (k, mesh) => {
      const pop = k < 0.12 ? k / 0.12 : 1 + 0.35 * Math.max(0, 1 - (k - 0.12) / 0.14);
      mesh.scale.setScalar(0.95 * pop + 0.001);
      mesh.position.y = y + 0.55 * (1 - (1 - k) ** 3);
      mesh.quaternion.copy(this.#q);
    });
    m.userData['cell'] = cell;
    m.renderOrder = 30;
    m.position.copy(at);
  }

  light(at: THREE.Vector3, hue: Hue, reach: number, ms: number, power = 3): void {
    const i = (this.#lights[0] as { start: number; ms: number }).start + (this.#lights[0] as { ms: number }).ms < this.#now ? 0 : 1;
    const l = this.#lights[i];
    if (!l) return;
    l.start = this.#now;
    l.ms = ms;
    paint(l.rgb, hue).multiplyScalar(power);
    (flashes[i] as (typeof flashes)[number]).at.value.set(at.x, at.y + 0.5, at.z, reach);
  }

  alarm(hue: Hue | null): void {
    this.#alarmGoal = hue ? 1 : 0;
    if (hue) paint(alarmColour.value, hue);
  }

  /** Clears everything at once: a new map. */
  clear(): void {
    this.#sparks.length = 0;
    for (const t of this.#timed) t.mesh.visible = false;
    this.#timed.length = 0;
    this.#alarmGoal = 0;
    alarm.value = 0;
  }

  /** Returns whether anything is still moving. */
  tick(now: number, dt: number, camera: THREE.Camera): boolean {
    this.#now = now;
    this.#q.copy(camera.quaternion);
    for (let i = this.#timed.length - 1; i >= 0; i--) {
      const t = this.#timed[i] as Timed;
      const k = (now - t.start) / t.ms;
      if (k >= 1) {
        t.mesh.visible = false;
        this.#timed.splice(i, 1);
      } else t.frame(Math.max(0, k));
    }
    const s = Math.min(0.05, dt / 1000);
    for (let i = this.#sparks.length - 1; i >= 0; i--) {
      const p = this.#sparks[i] as Spark;
      p.life += dt;
      if (p.life >= p.ms) { this.#sparks.splice(i, 1); continue; }
      p.go.multiplyScalar(Math.max(0, 1 - p.drag * s));
      p.go.y -= p.fall * s;
      p.at.addScaledVector(p.go, s);
      if (p.at.y < 0.03) { p.at.y = 0.03; p.go.y *= -0.4; }
    }
    this.#sparks.forEach((p, i) => {
      const k = p.life / p.ms;
      this.#dots.setMatrixAt(i, this.#m.compose(p.at, this.#q, this.#s.setScalar(p.size * (1.2 - k * 0.8))));
      this.#dots.setColorAt(i, this.#c.copy(p.colour).multiplyScalar((1 - k) ** 1.5));
    });
    this.#dots.count = this.#sparks.length;
    this.#dots.visible = this.#sparks.length > 0;
    if (this.#sparks.length) {
      this.#dots.instanceMatrix.needsUpdate = true;
      if (this.#dots.instanceColor) this.#dots.instanceColor.needsUpdate = true;
    }
    let lit = false;
    this.#lights.forEach((l, i) => {
      const k = l.ms ? (now - l.start) / l.ms : 1;
      const f = flashes[i] as (typeof flashes)[number];
      if (k >= 1) f.colour.value.setScalar(0);
      else { f.colour.value.copy(l.rgb).multiplyScalar((1 - Math.max(0, k)) ** 2); lit = true; }
    });
    alarm.value += (this.#alarmGoal - alarm.value) * Math.min(1, s * 4);
    return lit || this.#timed.length > 0 || this.#sparks.length > 0;
  }
}
