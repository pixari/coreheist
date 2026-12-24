/** Lights, reflections and the glow pass: how the vault is drawn. */
import * as THREE from 'three/webgpu';
import { float, pass, renderOutput, screenUV, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { Stage } from '../theme.ts';
import { lampPower, VAULT, veil } from './shared.ts';

/** Screens narrower than this get lighter effects. */
const SMALL = 700;

/** A dark room with a few long lamps: what steel and water reflect. */
function reflections(renderer: THREE.WebGPURenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x0b0f17);
  const add = (w: number, h: number, x: number, y: number, z: number, c: number, k: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  add(9, 1.2, 0, 7, -3, 0xffe2bd, 9);
  add(9, 1.2, 0, 7, 3, 0xdfe9ff, 7);
  add(1.4, 8, -8, 3, 0, 0x6fb0ff, 5);
  add(1.4, 8, 8, 3, 0, 0xff9a66, 5);
  add(8, 2, 0, 1.5, -9, 0x8fb2e6, 1.6);
  add(8, 2, 0, 1.5, 9, 0x8fb2e6, 1.6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const t = pmrem.fromScene(room, 0.03).texture;
  room.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  });
  return t;
}

export function makeStage(scene: THREE.Scene, renderer: THREE.WebGPURenderer, camera: THREE.Camera): Stage {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  scene.background = new THREE.Color(VAULT.background);
  const sky = new THREE.HemisphereLight(0xbfd0f0, 0x1c1712, 0.4);
  // The only light with shadows: the board stays cheap to draw.
  const key = new THREE.DirectionalLight(0xe8eeff, 1.25);
  key.position.set(-6, 13, 7);
  key.castShadow = true;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const sc = key.shadow.camera;
  sc.left = -12; sc.right = 12; sc.top = 11; sc.bottom = -11; sc.near = 2; sc.far = 30;
  sc.updateProjectionMatrix();
  scene.add(sky, key);

  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;
  const colour = pass(scene, camera).getTextureNode('output');
  const glow = bloom(colour, 0.4, 0.5, 0.9);
  const edge = screenUV.sub(0.5).length().mul(1.05);
  const vignette = float(1).sub(edge.mul(edge).mul(0.55));
  const finish = (c: typeof colour | ReturnType<typeof colour.add>) => renderOutput(vec4(c.rgb.mul(vignette), 1));
  const rich = finish(colour.add(glow));
  const plain = finish(colour);
  pipeline.outputNode = rich;

  let small: boolean | null = null;
  let started = false;
  return {
    start() {
      if (started) return;
      started = true;
      scene.environment = reflections(renderer);
      scene.environmentIntensity = 0.55;
    },
    setNight(on) {
      (scene.background as THREE.Color).set(on ? VAULT.night : VAULT.background);
      sky.intensity = on ? 0.16 : 0.4;
      sky.color.set(on ? 0x7f9ae8 : 0xbfd0f0);
      key.intensity = on ? 0.5 : 1.25;
      key.color.set(on ? 0x8fa8ff : 0xe8eeff);
      scene.environmentIntensity = on ? 0.3 : 0.55;
      lampPower.value = on ? 0.85 : 1;
      veil.value = on ? 0.2 : 0.3;
    },
    setGlow(on) {
      pipeline.outputNode = on ? rich : plain;
      pipeline.needsUpdate = true;
    },
    render() {
      pipeline.render();
    },
    resize(width) {
      const now = width < SMALL;
      if (now === small) return;
      small = now;
      // On a small screen bloom would swallow the pieces, and a smaller shadow map is enough.
      glow.strength.value = now ? 0.28 : 0.4;
      key.shadow.mapSize.set(now ? 1024 : 2048, now ? 1024 : 2048);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    },
  };
}
