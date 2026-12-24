/** Lights, reflections and the glow pass: how the vault is drawn. */
import * as THREE from 'three/webgpu';
import { float, pass, renderOutput, screenUV, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { Stage } from '../theme.ts';
import { lampPower, shine, VAULT, veil } from './shared.ts';

/** Screens narrower than this get lighter effects. */
const SMALL = 700;

export function makeStage(scene: THREE.Scene, renderer: THREE.WebGPURenderer, camera: THREE.Camera): Stage {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  scene.background = new THREE.Color(VAULT.background);
  const sky = new THREE.HemisphereLight(0xbfd0f0, 0x1c1712, 0.7);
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

  key.shadow.autoUpdate = false;
  let frames = 0;
  let small: boolean | null = null;
  return {
    setNight(on) {
      (scene.background as THREE.Color).set(on ? VAULT.night : VAULT.background);
      sky.intensity = on ? 0.3 : 0.7;
      sky.color.set(on ? 0x4f6be0 : 0xbfd0f0);
      key.intensity = on ? 0.55 : 1.25;
      key.color.set(on ? 0x5f7dff : 0xe8eeff);
      shine.value = on ? 0.5 : 1;
      lampPower.value = on ? 0.6 : 1;
      veil.value = on ? 0.36 : 0.58;
    },
    setGlow(on) {
      pipeline.outputNode = on ? rich : plain;
      pipeline.needsUpdate = true;
    },
    render(lively) {
      // Breathing hardly moves a shadow: at rest they are redrawn every fourth frame.
      key.shadow.needsUpdate = lively || frames++ % 4 === 0;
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
