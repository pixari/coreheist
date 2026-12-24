/** The air of the vault: dust adrift in the lamp light. */
import * as THREE from 'three/webgpu';
import { attribute, cameraWorldMatrix, cos, Fn, length, positionGeometry, sin, smoothstep, texture, time, uv, vec3, vec4 } from 'three/tsl';
import { boardUv, lampPower, lightTex, once } from './shared.ts';
import { chance } from './architecture.ts';

const MOTES = 90;

const moteMat = once(() => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const seed = attribute<'vec4'>('seed', 'vec4').xyzw;
  const t = time.mul(0.12);
  const drift = vec3(sin(t.add(seed.w.mul(40))).mul(0.5), sin(t.mul(1.3).add(seed.w.mul(17))).mul(0.3), cos(t.mul(0.8).add(seed.w.mul(29))).mul(0.5));
  // Each mote faces the camera: its corners are laid along the camera's right and up.
  const right = vec3(1, 0, 0).transformDirection(cameraWorldMatrix);
  const up = vec3(0, 1, 0).transformDirection(cameraWorldMatrix);
  const size = seed.w.mul(0.035).add(0.02);
  m.positionNode = seed.xyz.add(drift).add(right.mul(positionGeometry.x.mul(size))).add(up.mul(positionGeometry.y.mul(size)));
  m.fragmentNode = Fn(() => {
    const glow = texture(lightTex(), boardUv(0)).rgb.mul(lampPower);
    const twinkle = sin(time.mul(0.7).add(seed.w.mul(60))).mul(0.4).add(0.6);
    return vec4(glow.mul(smoothstep(1, 0, length(uv().mul(2).sub(1)))).mul(twinkle).mul(0.9), 1);
  })();
  return m;
});

/** Dust over a map of this size. */
export function makeAir(width: number, height: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2, 2);
  g.index = quad.index;
  for (const name of ['position', 'normal', 'uv']) g.setAttribute(name, quad.getAttribute(name));
  const seeds = new Float32Array(MOTES * 4);
  for (let i = 0; i < MOTES; i++) seeds.set([(chance(i, 1) - 0.5) * width, 0.4 + chance(i, 2) * 2, (chance(i, 3) - 0.5) * height, chance(i, 4)], i * 4);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = MOTES;
  const m = new THREE.Mesh(g, moteMat());
  m.frustumCulled = false;
  m.renderOrder = 9;
  return m;
}
