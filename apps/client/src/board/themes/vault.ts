/**
 * The hybrid vault (the owner's choice, 2026-12-19): a bank vault of steel, brass and concrete under
 * lamp light, with the game's marks drawn as holograms. The person's side is blue, the opponent
 * orange. One light casts shadows; the rest is painted once per map (`../vault/lightmap.ts`), so the
 * scene stays light enough for a phone.
 */
import * as THREE from 'three/webgpu';
import { abs, cameraPosition, clamp, dot, float, Fn, fract, normalWorld, positionLocal, positionWorld, sin, smoothstep, time, uv, vec3, vec4 } from 'three/tsl';
import type { Team, Theme } from '../theme.ts';
import { buildVault, HIGH_TOP, TILE_TOP } from '../vault/architecture.ts';
import { makeAir } from '../vault/air.ts';
import { Builder } from '../vault/builder.ts';
import { VaultEffects } from '../vault/effects.ts';
import { bakeLight } from '../vault/lightmap.ts';
import { flat, foot, healthBar, markOf, ringOf } from '../vault/marks.ts';
import { makeFigure } from '../vault/operatives.ts';
import { boardMaterial, keyed, once, rgb, setLight, TileField, VAULT } from '../vault/shared.ts';
import { makeStage } from '../vault/stage.ts';

export { VAULT };

const teamColor = (team: Team): number => (team === 'own' ? VAULT.own : VAULT.enemy);
const field = once(() => new TileField());

const solid = (geo: THREE.BufferGeometry, shadow = true, what: 'solid' | 'water' = 'solid'): THREE.Mesh => {
  const m = new THREE.Mesh(geo, boardMaterial(what));
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
};

// ---------------------------------------------------------------- the core

const crystal = once(() => new THREE.OctahedronGeometry(0.2, 0).scale(0.82, 1.25, 0.82));
const halo = once(() => new THREE.TorusGeometry(0.31, 0.013, 6, 48));
const beacon = once(() => new THREE.CylinderGeometry(0.02, 0.1, 2.2, 12, 1, true).translate(0, 1.1, 0));
const crystalMat = keyed((color: number) => {
  const m = new THREE.MeshBasicNodeMaterial();
  const c = rgb(color);
  m.fragmentNode = Fn(() => {
    const eye = cameraPosition.sub(positionWorld).normalize();
    const facing = clamp(dot(eye, normalWorld), 0, 1);
    const inner = sin(positionLocal.y.mul(22).add(time.mul(3))).mul(0.25).add(0.75);
    return vec4(c.mul(inner.mul(0.8).add(0.25)).add(vec3(1, 1, 1).mul(facing.pow(6).mul(0.9))).add(c.mul(float(1).sub(facing).pow(2).mul(2.4))), 1);
  })();
  return m;
});
const glowMat = keyed((color: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.5) }));
const beaconMat = keyed((color: number) => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const c = rgb(color);
  m.fragmentNode = Fn(() => {
    const p = uv();
    const run = smoothstep(0.35, 0.5, abs(fract(p.y.mul(3).sub(time.mul(0.6))).sub(0.5))).mul(0.5).add(0.6);
    return vec4(c.mul(float(1).sub(p.y).pow(1.8).mul(run).mul(0.55)), 1);
  })();
  return m;
});

// ---------------------------------------------------------------- things cards put on the board

const barricadeGeo = once(() => {
  const b = new Builder();
  const plate = { color: 0x7c8698, rough: 0.4, metal: 0.7 };
  const stripe = { color: 0xffc23d, rough: 0.5, glow: 0.5 };
  b.slab(0.9, 0.1, 0.5, { color: 0x2c313b, rough: 0.5, metal: 0.6 }, 0.02);
  b.at(0, 0, 0).slab(0.86, 0.6, 0.2, plate, 0.04, 0.05);
  for (const ry of [0, Math.PI]) {
    b.at(0, 0, 0, ry);
    for (let i = 0; i < 4; i++) b.quad([-0.38 + i * 0.2, 0.36, 0.105], [-0.28 + i * 0.2, 0.36, 0.105], [-0.2 + i * 0.2, 0.54, 0.105], [-0.3 + i * 0.2, 0.54, 0.105], stripe);
  }
  b.at(0, 0, 0).slab(0.9, 0.04, 0.24, stripe, 0.01, 0.64);
  for (const s of [1, -1]) b.at(s * 0.3, 0.02, 0.2, 0, -0.5).slab(0.07, 0.4, 0.05, plate, 0.01);
  return b.build();
});
const mineGeo = once(() => {
  const b = new Builder();
  b.shape(new THREE.CylinderGeometry(0.2, 0.26, 0.07, 8).translate(0, 0.035, 0), { color: 0x3a2026, rough: 0.4, metal: 0.7 });
  b.shape(new THREE.TorusGeometry(0.17, 0.015, 6, 24).rotateX(Math.PI / 2).translate(0, 0.075, 0), { color: VAULT.mine, glow: 3 });
  b.shape(new THREE.SphereGeometry(0.06, 10, 7).translate(0, 0.08, 0), { color: VAULT.mine, glow: 4, kind: 3 });
  return b.build();
});
const smokeGeo = once(() => new THREE.IcosahedronGeometry(0.5, 3));
const smokeMat = once(() => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const p = positionWorld;
  const swell = sin(p.x.mul(5).add(time.mul(0.9))).add(sin(p.z.mul(6).sub(time.mul(0.7)))).add(sin(p.y.mul(7).add(time.mul(1.1)))).mul(0.045);
  m.positionNode = positionLocal.mul(float(1).add(swell));
  m.fragmentNode = Fn(() => {
    const facing = clamp(dot(cameraPosition.sub(p).normalize(), normalWorld), 0, 1);
    const shade = smoothstep(0, 1, p.y).mul(0.3).add(0.16).add(swell.mul(0.9));
    return vec4(vec3(0.85, 0.95, 1.15).mul(shade), smoothstep(0.08, 0.7, facing).mul(0.78));
  })();
  return m;
});

// ---------------------------------------------------------------- the theme

let hall: { readonly mesh: THREE.Mesh; readonly nx: number; readonly nz: number }[] = [];
let last: THREE.Group | null = null;

export const vaultTheme: Theme = {
  figureTop: 1.36,

  stage: makeStage,
  effects: (scene) => new VaultEffects(scene),

  board(board, side) {
    last?.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    const built = buildVault(board, side);
    setLight(board, bakeLight(board, built.lamps));
    field().reset(board);
    const g = new THREE.Group();
    const main = solid(built.board);
    g.add(main);
    if (built.water) g.add(solid(built.water, false, 'water'));
    hall = built.hall.map((geo, i) => {
      const mesh = solid(geo, false);
      g.add(mesh);
      return { mesh, nx: i === 0 ? 1 : i === 1 ? -1 : 0, nz: i === 2 ? 1 : i === 3 ? -1 : 0 };
    });
    g.add(makeAir(board.width, board.height));
    last = g;
    return g;
  },

  setTiles(seen, threat) {
    field().set(0, seen);
    field().set(1, threat);
  },

  liftOf: (t) => (t === 'high' ? HIGH_TOP : 0),
  topOf: (t) => TILE_TOP[t],

  figure: makeFigure,
  foot(team, ghost) {
    const m = new THREE.Mesh(flat(1.12), foot(`${teamColor(team)}/${ghost ? 1 : 0}`));
    m.renderOrder = 2;
    return m;
  },
  health: (cls, max, team) => healthBar(cls, max, team === 'enemy'),

  core(team) {
    const c = team === 'own' ? VAULT.own : 0xff8a30;
    const g = new THREE.Group();
    const spin = new THREE.Group();
    const a = new THREE.Mesh(halo(), glowMat(c));
    const b = new THREE.Mesh(halo(), glowMat(c));
    a.rotation.x = Math.PI / 2.4;
    b.rotation.x = -Math.PI / 2.4;
    spin.add(new THREE.Mesh(crystal(), crystalMat(c)), a, b);
    const ray = new THREE.Mesh(beacon(), beaconMat(c));
    ray.renderOrder = 10;
    g.add(spin, ray);
    return { object: g, spin };
  },

  mark: markOf,
  ring: ringOf,

  mine: () => solid(mineGeo(), false),
  smoke() {
    const g = new THREE.Group();
    for (const [x, y, z, s] of [[-0.18, 0.3, 0.14, 0.85], [0.2, 0.34, 0.1, 0.8], [0, 0.55, -0.16, 0.95]] as const) {
      const m = new THREE.Mesh(smokeGeo(), smokeMat());
      m.position.set(x, y, z);
      m.scale.setScalar(s);
      m.renderOrder = 8;
      g.add(m);
    }
    return g;
  },
  barricade: () => solid(barricadeGeo()),

  tick(dt, camera) {
    // The hall is open towards the camera, like a doll's house.
    for (const h of hall) h.mesh.visible = camera.position.x * h.nx + camera.position.z * h.nz < 1;
    return field().tick(dt);
  },
};
