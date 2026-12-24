/**
 * The operatives: one mesh each on a small rigid skeleton. The silhouette tells the class from above
 * and at phone size: the runner is slim with a trailing scarf, the scout is hooded with a drone, the
 * guard is broad behind a shield.
 */
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, clamp, dot, float, Fn, mix, normalWorld, output, positionWorld, smoothstep, texture, time, uniform, vec3, vec4 } from 'three/tsl';
import type { ClassId } from '@coreheist/rules';
import type { Figure, Team } from '../theme.ts';
import { BONES } from '../poses.ts';
import type { Bone, Pose } from '../poses.ts';
import { Builder } from './builder.ts';
import type { Surface } from './builder.ts';
import { boardUv, flashLight, keyed, lampPower, lightTex, noise, reflection, rgb, shine, VAULT } from './shared.ts';

/** Where each bone starts, standing at rest, and which bone carries it. */
const REST: Readonly<Record<Bone, { readonly at: readonly [number, number, number]; readonly on: Bone | null }>> = {
  root: { at: [0, 0, 0], on: null },
  hips: { at: [0, 0.5, 0], on: 'root' },
  chest: { at: [0, 0.6, 0], on: 'hips' },
  head: { at: [0, 0.9, 0.01], on: 'chest' },
  armL: { at: [0.185, 0.85, 0], on: 'chest' },
  foreL: { at: [0.2, 0.67, 0], on: 'armL' },
  armR: { at: [-0.185, 0.85, 0], on: 'chest' },
  foreR: { at: [-0.2, 0.67, 0], on: 'armR' },
  legL: { at: [0.085, 0.5, 0], on: 'hips' },
  shinL: { at: [0.09, 0.27, 0], on: 'legL' },
  legR: { at: [-0.085, 0.5, 0], on: 'hips' },
  shinR: { at: [-0.09, 0.27, 0], on: 'legR' },
  gear: { at: [0, 0.86, -0.12], on: 'chest' },
};
/** The scout's drone floats by the shoulder, the guard's shield hangs on the left forearm. */
const GEAR: Readonly<Record<ClassId, { readonly at: readonly [number, number, number]; readonly on: Bone }>> = {
  runner: { at: [0, 0.86, -0.1], on: 'chest' },
  scout: { at: [-0.3, 1.16, -0.06], on: 'chest' },
  guard: { at: [0.23, 0.6, 0.06], on: 'hips' },
};

/** Figures are drawn a little larger than life, to be read from above. */
const SCALE = 1.12;

function buildFigure(cls: ClassId, team: Team): THREE.BufferGeometry {
  const own = team === 'own';
  const light = own ? VAULT.own : VAULT.enemy;
  const SUIT: Surface = { color: own ? 0x2b3444 : 0x40302b, rough: 0.8, metal: 0.05 };
  const PLATE: Surface = { color: own ? 0x2f6fc4 : 0xc8561f, rough: 0.34, metal: 0.55 };
  const PALE: Surface = { color: own ? 0x9db6da : 0xe0b397, rough: 0.35, metal: 0.45 };
  const DARK: Surface = { color: own ? 0x1b212d : 0x2a1d19, rough: 0.45, metal: 0.6 };
  const GLOW: Surface = { color: light, glow: 1.7 };
  const wide = cls === 'guard' ? 1.28 : cls === 'runner' ? 0.86 : 1;
  const b = new Builder();
  const on = (bone: Bone): Builder => { b.bone = BONES.indexOf(bone); return b; };
  const tube = (r1: number, r2: number, h: number, seg = 10): THREE.BufferGeometry => new THREE.CylinderGeometry(r1, r2, h, seg);
  const ball = (r: number, w = 12, h = 9): THREE.BufferGeometry => new THREE.SphereGeometry(r, w, h);

  for (const s of [1, -1] as const) {
    const L = s === 1;
    // Legs: thigh, knee, shin, boot.
    on(L ? 'legL' : 'legR').at(s * 0.088 * wide, 0.385, 0).shape(tube(0.075 * wide, 0.056 * wide, 0.25), SUIT);
    b.at(s * 0.105 * wide, 0.34, 0.012).slab(0.09 * wide, 0.15, 0.12, PLATE, 0.03);
    on(L ? 'shinL' : 'shinR').at(s * 0.09 * wide, 0.16, 0).shape(tube(0.054 * wide, 0.045 * wide, 0.22), SUIT);
    b.at(s * 0.09 * wide, 0.235, 0.045).slab(0.09 * wide, 0.075, 0.055, PALE, 0.022);
    b.at(s * 0.09 * wide, 0.09, 0.034).slab(0.082 * wide, 0.14, 0.07, PLATE, 0.02);
    b.at(s * 0.09 * wide, 0, 0.03).slab(0.105 * wide, 0.085, 0.22, DARK, 0.03);
    // Arms: shoulder plate, upper arm, forearm guard, fist.
    on(L ? 'armL' : 'armR').at(s * 0.19 * wide, 0.765, 0).shape(tube(0.05 * wide, 0.043 * wide, 0.19), SUIT);
    b.at(s * 0.2 * wide, 0.865, 0, 0, 0, 0, [1, 0.8, 1.05]).shape(ball((cls === 'guard' ? 0.115 : 0.085) * (cls === 'runner' ? 0.9 : 1)), PLATE);
    on(L ? 'foreL' : 'foreR').at(s * 0.2 * wide, 0.585, 0).shape(tube(0.043 * wide, 0.05 * wide, 0.16), SUIT);
    b.at(s * 0.2 * wide, 0.51, 0).slab(0.105 * wide, 0.14, 0.11, PLATE, 0.03);
    b.at(s * 0.2 * wide, 0.47, 0).shape(ball(0.052 * wide, 10, 7), DARK);
    b.at(s * 0.2 * wide, 0.548, 0, 0).slab(0.112 * wide, 0.024, 0.117, GLOW, 0.004);
  }
  // Hips and belt.
  on('hips').at(0, 0.45, 0).slab(0.23 * wide, 0.1, 0.16, SUIT, 0.03);
  b.at(0, 0.53, 0).slab(0.245 * wide, 0.04, 0.175, DARK, 0.012);
  b.at(0, 0.525, 0.088).slab(0.06, 0.05, 0.02, PALE, 0.008);
  // Trunk.
  on('chest').at(0, 0.62, 0, 0, 0, 0, [wide, 1, 0.72]).shape(tube(0.12, 0.108, 0.13, 12), SUIT);
  b.at(0, 0.765, 0, 0, 0, 0, [wide, 1, 0.68]).shape(tube(0.175, 0.125, 0.21, 12), SUIT);
  b.at(0, 0.69, 0.055).slab(0.25 * wide, 0.18, 0.11, PLATE, 0.05);
  b.at(0, 0.735, 0.112).slab(0.05, 0.05, 0.012, GLOW, 0.006);
  b.at(0, 0.69, -0.1).slab(0.2 * wide, 0.19, 0.09, DARK, 0.03);
  b.at(0, 0.72, -0.148).slab(0.03, 0.13, 0.012, GLOW, 0.004);
  b.at(0, 0.885, 0).shape(tube(0.05, 0.065, 0.06), DARK);
  // Head: a helmet with a lit visor.
  on('head').at(0, 0.985, 0, 0, 0, 0, [0.95, 1.05, 1.08]).shape(ball(0.105, 16, 12), cls === 'scout' ? DARK : PLATE);
  if (cls !== 'scout') {
    b.at(0, 0.965, 0.075).slab(0.165, 0.05, 0.07, GLOW, 0.02);
    b.at(0, 0.905, 0.05).slab(0.11, 0.055, 0.1, DARK, 0.02);
  }

  if (cls === 'runner') {
    // A swept crest, bright shins and a long scarf.
    b.at(0, 1.045, -0.04, 0, -0.45).slab(0.035, 0.075, 0.2, PALE, 0.012);
    for (const s of [1, -1]) {
      on(s === 1 ? 'shinL' : 'shinR').at(s * 0.125, 0.14, -0.02, 0, 0.35).slab(0.018, 0.2, 0.055, GLOW, 0.006);
      on('chest').at(s * 0.06, 0.83, -0.12, 0, 0.9).shape(tube(0.03, 0.042, 0.14), PALE);
    }
    on('gear').at(0, 0.845, 0, 0, 0, 0, [1, 0.7, 0.9]).shape(new THREE.TorusGeometry(0.095, 0.04, 8, 16).rotateX(Math.PI / 2), { color: light, rough: 0.8, glow: 0.35 });
    const cloth: Surface = { color: light, rough: 0.8, glow: 0.45 };
    b.at(0.04, 0.83, -0.13, 0.12, -1.0).slab(0.1, 0.02, 0.26, cloth, 0.004);
    b.at(0.06, 0.7, -0.33, 0.2, -0.75).slab(0.085, 0.018, 0.26, cloth, 0.004);
    b.at(-0.04, 0.8, -0.16, -0.2, -1.1).slab(0.075, 0.018, 0.24, cloth, 0.004);
  } else if (cls === 'scout') {
    // A hood over one big lens, a short cloak, and the drone.
    const CLOAK: Surface = { color: own ? 0x3f6397 : 0x9a5636, rough: 0.9 };
    on('head').at(0, 1.0, -0.018, 0, -0.12, 0, [1, 1.08, 1.12]).shape(new THREE.SphereGeometry(0.128, 16, 10, Math.PI * 0.78, Math.PI * 1.44, 0, Math.PI * 0.72), CLOAK);
    b.at(0, 1.1, -0.07, 0, -0.7).shape(new THREE.ConeGeometry(0.075, 0.13, 10), CLOAK);
    b.at(0, 0.98, 0.095, 0, Math.PI / 2).shape(tube(0.062, 0.055, 0.06, 16), PALE);
    b.at(0, 0.98, 0.128, 0, Math.PI / 2).shape(tube(0.046, 0.046, 0.012, 16), { color: VAULT.screen, glow: 3.2 });
    on('chest').at(0, 0.66, -0.02, 0, 0, 0, [1, 1, 0.85]).shape(new THREE.CylinderGeometry(0.15, 0.29, 0.44, 14, 2, true, Math.PI * 0.42, Math.PI * 1.16), CLOAK);
    b.at(0, 0.66, -0.02, 0, 0, 0, [0.985, 1, 0.83]).shape(new THREE.CylinderGeometry(0.15, 0.29, 0.44, 14, 2, true, Math.PI * 0.42, Math.PI * 1.16).scale(-1, 1, 1), DARK);
    on('gear').at(-0.3, 1.16, -0.06, 0, 0, 0, [1, 0.55, 1]).shape(ball(0.07, 14, 8), PALE);
    b.at(-0.3, 1.16, -0.06).shape(new THREE.TorusGeometry(0.115, 0.014, 6, 24).rotateX(Math.PI / 2), DARK);
    b.at(-0.3, 1.155, 0.005).shape(ball(0.026, 8, 6), { color: VAULT.screen, glow: 4 });
    for (const a of [0.8, 2.4, 3.9, 5.5]) b.at(-0.3 + Math.cos(a) * 0.115, 1.165, -0.06 + Math.sin(a) * 0.115).shape(ball(0.018, 6, 5), GLOW);
  } else {
    // A crest, a heavy collar, and the shield: a curved plate with a lit frame.
    b.at(0, 1.06, 0).slab(0.045, 0.06, 0.2, PALE, 0.015);
    on('chest').at(0, 0.87, -0.01).slab(0.34, 0.06, 0.24, DARK, 0.03);
    for (const s of [1, -1]) b.at(s * 0.255, 0.9, 0, 0, 0, -s * 0.35).slab(0.15, 0.04, 0.19, PALE, 0.02);
    on('gear');
    const cx = 0.17;
    const curve = (r: number, h: number, half: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, h, 12, 1, true, -half, half * 2);
    b.at(cx, 0.53, -0.03).shape(curve(0.36, 0.64, 0.62), { ...PLATE, color: own ? 0x36598c : 0x94502f });
    b.at(cx, 0.53, -0.03).shape(curve(0.345, 0.64, 0.62).scale(-1, 1, 1), DARK);
    for (const y of [0.225, 0.835]) b.at(cx, y, -0.03).shape(curve(0.37, 0.035, 0.64), GLOW);
    for (const a of [-0.62, 0.62]) b.at(cx + Math.sin(a) * 0.365, 0.53, -0.03 + Math.cos(a) * 0.365, a).slab(0.035, 0.31, 0.02, GLOW, 0.004).slab(0.035, 0.31, 0.02, GLOW, 0.004, -0.31);
    b.at(cx, 0.53, 0.335, 0, Math.PI / 2).shape(new THREE.RingGeometry(0.07, 0.095, 6).rotateX(-Math.PI / 2), GLOW);
    b.at(cx, 0.4, 0.325).slab(0.02, 0.26, 0.02, PALE, 0.004);
  }
  return b.buildSkinned();
}
const geometry = keyed((spec: string) => {
  const [cls, team] = spec.split('/') as [ClassId, Team];
  return buildFigure(cls, team);
});

/** A value each figure sets for itself, though all share the material. */
const own = (name: 'flash' | 'gone' | 'shield', from: number) =>
  uniform(from).onObjectUpdate(({ object }) => (object?.userData[name] as number | undefined) ?? from);

const material = keyed((spec: string) => {
  const [team, ghost] = spec.split('/') as [Team, string];
  const isGhost = ghost === '1';
  const m = new THREE.MeshStandardNodeMaterial({ transparent: isGhost, depthWrite: true });
  const tint = attribute<'vec3'>('tint', 'vec3');
  const surf = attribute<'vec4'>('surf', 'vec4');
  const flash = own('flash', 0);
  const gone = own('gone', 0);
  const shield = own('shield', 0);
  const c = rgb(team === 'own' ? VAULT.own : VAULT.enemy);
  m.colorNode = tint;
  m.roughnessNode = surf.x;
  m.metalnessNode = surf.y;
  const lit = texture(lightTex(), boardUv(0.1)).rgb;
  m.emissiveNode = tint.mul(lit).mul(lampPower).mul(0.55).add(tint.mul(0.1)).add(tint.mul(surf.z)).add(tint.mul(flashLight())).add(reflection(normalWorld, surf.x).mul(mix(vec3(0.045), tint, surf.y)).mul(shine));
  // Dissolving: grains go out one by one, from the feet up, with a hot edge.
  const grain = texture(noise(), positionWorld.xy.add(positionWorld.zy).mul(0.9)).g.mul(0.55).add(positionWorld.y.mul(0.3)).add(0.02);
  m.maskNode = grain.greaterThan(gone.mul(1.1));
  m.outputNode = Fn(() => {
    const eye = cameraPosition.sub(positionWorld).normalize();
    const rim = float(1).sub(clamp(dot(eye, normalWorld), 0, 1)).pow(2.5);
    const hot = smoothstep(0.12, 0, grain.sub(gone.mul(1.1))).mul(smoothstep(0, 0.05, gone));
    let out = output.rgb.add(c.mul(rim.mul(0.4))).add(c.mul(hot.mul(3)));
    out = mix(out, vec3(3, 2.6, 2.2), flash) as typeof out;
    out = out.add(vec3(0.24, 1, 0.63).mul(rim.mul(2).add(0.08)).mul(shield)) as typeof out;
    if (!isGhost) return vec4(out, 1);
    // A decoy: a hologram with scan lines.
    const line = smoothstep(0.2, 0.8, positionWorld.y.mul(46).sub(time.mul(4)).sin().mul(0.5).add(0.5));
    return vec4(c.mul(rim.mul(2.2).add(0.35)).add(tint.mul(0.15)), line.mul(0.45).add(0.25).mul(rim.add(0.5)));
  })();
  return m;
});

const inverses = keyed((cls: ClassId) => BONES.map((b) => {
  const [x, y, z] = b === 'gear' ? GEAR[cls].at : REST[b].at;
  return new THREE.Matrix4().makeTranslation(-x, -y, -z);
}));

/** Builds a figure ready to be posed. Its geometry and material are shared; only its bones are its own. */
export function makeFigure(cls: ClassId, team: Team, ghost: boolean): Figure {
  const mesh = new THREE.SkinnedMesh(geometry(`${cls}/${team}`), material(`${team}/${ghost ? 1 : 0}`));
  const bones = new Map<Bone, THREE.Bone>();
  for (const name of BONES) {
    const bone = new THREE.Bone();
    const { at, on } = name === 'gear' ? GEAR[cls] : REST[name];
    const from = on ? (on === 'gear' ? GEAR[cls].at : REST[on].at) : [0, 0, 0];
    bone.position.set(at[0] - (from[0] as number), at[1] - (from[1] as number), at[2] - (from[2] as number));
    bones.set(name, bone);
    if (on) bones.get(on)?.add(bone);
  }
  const root = bones.get('root') as THREE.Bone;
  const hips = bones.get('hips') as THREE.Bone;
  mesh.add(root);
  mesh.bind(new THREE.Skeleton([...bones.values()], inverses(cls)), new THREE.Matrix4());
  mesh.castShadow = !ghost;
  mesh.receiveShadow = !ghost;
  // The bounds of a posed figure are not worth computing: a match has at most a dozen.
  mesh.frustumCulled = false;
  mesh.scale.setScalar(SCALE);
  mesh.userData = { flash: 0, gone: 0, shield: 0 };
  return {
    object: mesh,
    pose(p: Pose, blend = 1) {
      for (const [name, bone] of bones) {
        const t = p.turns[name];
        const [x, y, z] = t ?? [0, 0, 0];
        bone.rotation.set(bone.rotation.x + (x - bone.rotation.x) * blend, bone.rotation.y + (y - bone.rotation.y) * blend, bone.rotation.z + (z - bone.rotation.z) * blend);
      }
      hips.position.y += (REST.hips.at[1] + p.sink - hips.position.y) * blend;
      root.position.set(0, root.position.y + (p.lift - root.position.y) * blend, root.position.z + (p.push - root.position.z) * blend);
    },
    set(name, value) {
      mesh.userData[name] = value;
    },
    dispose() {
      mesh.skeleton.dispose();
    },
  };
}
