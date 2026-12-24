/**
 * The holograms on the board: one plane each, drawn by its material. All are readable by shape as well
 * as by colour: moves have a dot, attacks have corners, a card's targets breathe, the way home flows.
 */
import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { abs, atan, clamp, float, Fn, fract, length, max, min, mix, PI, sin, smoothstep, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import type { MarkKind, RingKind } from '../theme.ts';
import { keyed, once, rgb, VAULT } from './shared.ts';

export const flat = keyed((size: number) => new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2));

type F = Node<'float'>;
type V2 = Node<'vec2'>;

/** A material that adds a colour to what is under it: `shape` gives its strength over the plane, from -1 to 1. */
function holo(color: number, shape: (q: V2) => F, strength = 1): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const c = rgb(color);
  m.fragmentNode = Fn(() => {
    const a = shape(vec2(uv().mul(2).sub(1)));
    // Bright lines are lit from within; the fill stays thin so the floor shows through.
    return vec4(c.mul(a.mul(0.6).add(0.32)).mul(strength), clamp(a, 0, 1));
  })();
  return m;
}

/** Distance from a rounded square of half size `s`: negative inside. */
const box = (q: V2, s: number, r: number): F => {
  const d = abs(q).sub(s - r);
  return length(max(d, vec2(0))).add(min(max(d.x, d.y), float(0))).sub(r);
};
const line = (d: F, w: number): F => smoothstep(w, w * 0.35, abs(d));
const inside = (d: F): F => smoothstep(0.02, -0.02, d);
const angle = (q: V2): F => atan(q.y, q.x).div(PI.mul(2)).add(0.5);
const beat = (speed: number): F => sin(time.mul(speed)).mul(0.5).add(0.5);

const material = keyed((kind: MarkKind | RingKind): THREE.Material => {
  switch (kind) {
    case 'move': return holo(VAULT.move, (q) => {
      const d = box(q, 0.86, 0.2);
      return line(d, 0.055).mul(0.95).add(inside(d).mul(smoothstep(-0.7, 0, d).mul(0.3).add(0.1))).add(inside(length(q).sub(0.09)).mul(0.6));
    });
    case 'leap': return holo(VAULT.leap, (q) => {
      const d = box(q, 0.86, 0.2);
      const v = abs(fract(q.y.add(abs(q.x).mul(0.8)).mul(1.4).add(time.mul(0.8))).sub(0.5));
      return line(d, 0.055).add(inside(box(q, 0.6, 0.1)).mul(smoothstep(0.3, 0.42, v)).mul(0.65)).add(inside(d).mul(0.1));
    });
    case 'attack': return holo(VAULT.attack, (q) => {
      const d = box(q, 0.9, 0.12);
      const corner = smoothstep(0.42, 0.5, min(abs(q.x), abs(q.y)));
      return line(d, 0.08).mul(corner).mul(1.2).add(inside(d).mul(smoothstep(-0.8, 0, d).mul(0.4).add(0.12)));
    }, 1.2);
    case 'pass': return holo(VAULT.pass, (q) => {
      const d = box(q, 0.86, 0.2);
      return line(d, 0.055).add(line(length(q).sub(beat(4).mul(0.3).add(0.35)), 0.05).mul(0.8)).add(inside(d).mul(0.12));
    });
    case 'target': return holo(VAULT.target, (q) => {
      const d = box(q, 0.88, 0.16);
      return line(d, 0.055).add(inside(d).mul(beat(4.5).mul(0.2).add(0.12)));
    });
    case 'goal': return holo(VAULT.goal, (q) => {
      const d = box(q, 0.92, 0.1);
      const flow = abs(fract(q.x.sub(abs(q.y).mul(0.7)).mul(1.1).add(time.mul(0.9))).sub(0.5));
      return line(d, 0.06).add(inside(d).mul(smoothstep(0.22, 0.34, flow).mul(0.45).add(0.12)));
    });
    case 'hover': return holo(0xffffff, (q) => {
      const d = box(q, 0.94, 0.12);
      return line(d, 0.05).mul(0.8).add(inside(d).mul(0.08));
    });
    case 'step': return holo(VAULT.move, (q) => inside(length(q).sub(0.5)).mul(0.95), 1.6);
    case 'destination': return holo(VAULT.move, (q) => {
      const r = length(q);
      return line(r.sub(0.72), 0.07).add(line(r.sub(fract(time.mul(1.3)).mul(0.7)), 0.06).mul(float(1).sub(fract(time.mul(1.3)))));
    }, 1.8);
    case 'reach': return holo(VAULT.attack, (q) => {
      const d = box(q, 0.88, 0.1);
      return line(d, 0.07).mul(smoothstep(0.5, 0.58, min(abs(q.x), abs(q.y))));
    }, 1.4);
    case 'aim': return holo(VAULT.attack, (q) => {
      const r = length(q);
      const a = fract(angle(q).mul(4).add(time.mul(0.35)));
      const arcs = line(r.sub(0.74), 0.05).mul(smoothstep(0.18, 0.22, a));
      const ticks = smoothstep(0.035, 0.015, min(abs(q.x), abs(q.y))).mul(smoothstep(0.55, 0.6, r)).mul(smoothstep(0.98, 0.93, r));
      return arcs.add(ticks).add(inside(r.sub(0.7)).mul(beat(9).mul(0.14).add(0.06)));
    }, 2);
    case 'selected': return holo(0xffffff, (q) => {
      const r = length(q);
      const a = fract(angle(q).mul(3).add(time.mul(0.25)));
      return line(r.sub(0.9), 0.05).mul(smoothstep(0.12, 0.16, a)).add(smoothstep(0.55, 0.88, r).mul(smoothstep(0.9, 0.88, r)).mul(0.3));
    }, 1.5);
    case 'exposed': return holo(VAULT.flash, (q) => {
      const r = length(q);
      const rays = smoothstep(0.32, 0.4, abs(fract(angle(q).mul(12)).sub(0.5)));
      return line(r.sub(0.78), 0.05).add(rays.mul(smoothstep(0.8, 0.84, r)).mul(smoothstep(1, 0.94, r))).mul(beat(6).mul(0.5).add(0.5));
    }, 1.8);
    case 'lastKnown': return holo(VAULT.enemy, (q) => {
      const r = length(q);
      const a = fract(angle(q).mul(8));
      const sweep = fract(time.mul(0.5));
      return line(r.sub(0.55), 0.06).mul(smoothstep(0.35, 0.42, a)).add(line(r.sub(sweep.mul(0.9)), 0.05).mul(float(1).sub(sweep)).mul(0.7)).add(inside(r.sub(0.12)).mul(0.8));
    }, 1.2);
  }
});

export function markOf(kind: MarkKind): THREE.Object3D {
  const m = new THREE.Mesh(flat(kind === 'step' ? 0.3 : 1), material(kind));
  m.renderOrder = kind === 'hover' || kind === 'step' ? 4 : 3;
  return m;
}
export function ringOf(kind: RingKind): THREE.Object3D {
  const m = new THREE.Mesh(flat(kind === 'selected' || kind === 'exposed' ? 1.3 : kind === 'aim' ? 1.35 : 1), material(kind));
  m.renderOrder = 4;
  return m;
}

/** The disc of light under a piece, in its side's colour. */
export const foot = keyed((spec: string) => {
  const [color, ghost] = spec.split('/').map(Number) as [number, number];
  return holo(color, (q) => {
    const r = length(q);
    return line(r.sub(0.78), 0.07).add(smoothstep(0.2, 0.78, r).mul(smoothstep(0.8, 0.76, r)).mul(0.32)).mul(ghost ? 0.5 : 1);
  }, 1.5);
});

/** Health over a piece: one block per point, always upright towards the camera and never hidden. */
const healthMat = once(() => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false });
  const get = (name: string, from: number) => uniform(from).onObjectUpdate(({ object }) => (object?.userData[name] as number | undefined) ?? from);
  const hp = get('hp', 3);
  const top = get('max', 3);
  const enemy = get('enemy', 0);
  const was = get('was', 3);
  const hurt = get('hurt', 0);
  m.fragmentNode = Fn(() => {
    const p = uv();
    const i = p.x.mul(top).floor();
    const cell = vec2(fract(p.x.mul(top)).sub(0.5).mul(2), p.y.sub(0.5).mul(2));
    const body = smoothstep(0.86, 0.78, abs(cell.x)).mul(smoothstep(0.62, 0.5, abs(cell.y)));
    const full = smoothstep(0.01, 0.02, hp.sub(i));
    const c = mix(vec3(0.03, 0.75, 0.24), vec3(0.95, 0.2, 0.03), enemy).mul(0.8);
    const lost = mix(vec3(0.05, 0.06, 0.08), vec3(1, 0.85, 0.75), hurt.mul(smoothstep(0.01, 0.02, was.sub(i))));
    return vec4(mix(vec3(0.004, 0.006, 0.01), mix(lost, c, full), body), float(0.82).add(body.mul(0.18)));
  })();
  return m;
});
const healthGeo = once(() => new THREE.PlaneGeometry(1, 1));

export function healthBar(max: number, enemy: boolean): THREE.Mesh {
  const m = new THREE.Mesh(healthGeo(), healthMat());
  m.userData = { hp: max, was: max, max, enemy: enemy ? 1 : 0, hurt: 0 };
  m.scale.set(0.17 * max + 0.06, 0.16, 1);
  m.renderOrder = 20;
  return m;
}
