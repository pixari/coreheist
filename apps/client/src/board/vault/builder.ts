/**
 * Builds one geometry out of many shapes. Each shape carries its own surface (colour, roughness,
 * metalness, glow) as vertex attributes, so a whole map or a whole figure is one draw call.
 */
import * as THREE from 'three/webgpu';

/** What the board material does with a surface, beside its colour. */
export const KIND = { plain: 0, water: 1, screen: 2, lamp: 3 } as const;

export interface Surface {
  /** sRGB colour. */
  readonly color: number;
  readonly rough?: number;
  readonly metal?: number;
  /** Light the surface gives by itself, as a multiple of its colour. */
  readonly glow?: number;
  readonly kind?: (typeof KIND)[keyof typeof KIND];
}

type V3 = readonly [number, number, number];

export class Builder {
  readonly #pos: number[] = [];
  readonly #nor: number[] = [];
  readonly #col: number[] = [];
  readonly #surf: number[] = [];
  readonly #bone: number[] = [];
  readonly #m = new THREE.Matrix4();
  readonly #n = new THREE.Matrix3();
  readonly #c = new THREE.Color();
  readonly #v = new THREE.Vector3();
  /** The bone the next shapes belong to (figures only). */
  bone = 0;

  /** Moves and turns the shapes added next. */
  at(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, scale: V3 | number = 1): this {
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    this.#m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), s);
    this.#n.getNormalMatrix(this.#m);
    return this;
  }

  get triangles(): number {
    return this.#pos.length / 9;
  }

  #vertex(p: V3, n: V3, s: Surface): void {
    this.#v.set(...p).applyMatrix4(this.#m);
    this.#pos.push(this.#v.x, this.#v.y, this.#v.z);
    this.#v.set(...n).applyMatrix3(this.#n).normalize();
    this.#nor.push(this.#v.x, this.#v.y, this.#v.z);
    this.#c.set(s.color);
    this.#col.push(this.#c.r, this.#c.g, this.#c.b);
    this.#surf.push(s.rough ?? 0.7, s.metal ?? 0, s.glow ?? 0, s.kind ?? 0);
    this.#bone.push(this.bone);
  }

  /** A flat four-sided face, corners in counter-clockwise order seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, s: Surface): this {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
    const n: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const p of [a, b, c, a, c, d]) this.#vertex(p, n, s);
    return this;
  }

  /**
   * A block standing on y = `y0`, `h` high, centred on x and z, with its top edges cut by `cut` so
   * they catch the light. `sides` leaves out faces nobody sees: [+x, -x, +z, -z].
   */
  slab(w: number, h: number, d: number, s: Surface, cut = 0.02, y0 = 0, sides: readonly boolean[] = [true, true, true, true]): this {
    const x = w / 2;
    const z = d / 2;
    const t = y0 + h;
    const m = t - cut;
    // An edge without a side keeps its full width, so neighbouring blocks join.
    const xp = sides[0] ? x - cut : x;
    const xn = sides[1] ? -x + cut : -x;
    const zp = sides[2] ? z - cut : z;
    const zn = sides[3] ? -z + cut : -z;
    this.quad([xn, t, zp], [xp, t, zp], [xp, t, zn], [xn, t, zn], s);
    if (sides[0]) this.quad([x, m, z], [x, m, -z], [xp, t, zn], [xp, t, zp], s).quad([x, y0, z], [x, y0, -z], [x, m, -z], [x, m, z], s);
    if (sides[1]) this.quad([-x, m, -z], [-x, m, z], [xn, t, zp], [xn, t, zn], s).quad([-x, y0, -z], [-x, y0, z], [-x, m, z], [-x, m, -z], s);
    if (sides[2]) this.quad([-x, m, z], [x, m, z], [xp, t, zp], [xn, t, zp], s).quad([-x, y0, z], [x, y0, z], [x, m, z], [-x, m, z], s);
    if (sides[3]) this.quad([x, m, -z], [-x, m, -z], [xn, t, zn], [xp, t, zn], s).quad([x, y0, -z], [-x, y0, -z], [-x, m, -z], [x, m, -z], s);
    return this;
  }

  /** Any three.js geometry. */
  shape(geo: THREE.BufferGeometry, s: Surface): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) this.#vertex([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], s);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.#pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.#nor, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.#col, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.#surf, 4));
    return g;
  }

  /** For a figure: every vertex follows one bone. */
  buildSkinned(): THREE.BufferGeometry {
    const g = this.build();
    const n = this.#bone.length;
    const idx = new Uint16Array(n * 4);
    const wgt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      idx[i * 4] = this.#bone[i] as number;
      wgt[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4));
    return g;
  }
}
