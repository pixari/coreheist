/**
 * The hybrid vault (the owner's choice, 2026-12-19): a vault at night, concrete, crates and
 * consoles under lamp light, with the game's marks drawn as holograms. The person's side is blue, the
 * opponent orange. One light casts shadows; lamp and screen light are painted (additive pools), so the
 * scene stays light enough for a phone.
 */
import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { ClassId, Tile } from '@coreheist/rules';
import type { MarkKind, RingKind, Stage, Team, Theme } from '../theme.ts';
import { colour } from '../../ui/tokens.ts';

/** The vault's colours, all from the design tokens. */
export const VAULT = {
  own: colour('own'),
  enemy: colour('enemy'),
  screen: colour('screen'),
  move: colour('move'),
  leap: colour('leap'),
  attack: colour('attack'),
  pass: colour('pass'),
  target: colour('target'),
  goal: colour('goal'),
  flash: colour('flash'),
  mine: colour('mine'),
  lamp: colour('lamp'),
  background: colour('background'),
  night: colour('night'),
} as const;

/** Heights: open ground's top is y = 0. */
const WALL_TOP = 1.05;
const HIGH_TOP = 0.45;
const FLOOR = -0.14;
/** Screens narrower than this get lighter effects. */
const SMALL = 700;

const glow = (c: number, k: number): THREE.Color => new THREE.Color(c).multiplyScalar(k);

/** Builds a value once, on first use. */
function once<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= make());
}

/** Builds one value per key, on first use. */
function keyed<K, T>(make: (k: K) => T): (k: K) => T {
  const m = new Map<K, T>();
  return (k) => {
    let v = m.get(k);
    if (v === undefined) {
      v = make(k);
      m.set(k, v);
    }
    return v;
  };
}

// ---------------------------------------------------------------- textures (no DOM: data textures)

/** A small deterministic noise texture: concrete, wood. `border` darkens the edge (tile joints). */
function grain(size: number, rgb: readonly [number, number, number], amp: number, border: number, seed: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  let s = seed >>> 0;
  const rand = (): number => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = x < border || y < border || x >= size - border || y >= size - border ? -28 : 0;
      const n = rand() * amp + edge;
      const i = (y * size + x) * 4;
      data[i] = Math.max(0, Math.min(255, rgb[0] + n));
      data[i + 1] = Math.max(0, Math.min(255, rgb[1] + n));
      data[i + 2] = Math.max(0, Math.min(255, rgb[2] + n));
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** A soft round spot of light, white in the middle and clear at the edge (tinted by the material). */
const spot = once(() => {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
      const a = Math.max(0, 1 - d) ** 2;
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
});

const concrete = once(() => grain(64, [84, 86, 90], 20, 1, 7));
const wallConcrete = once(() => grain(64, [112, 114, 120], 24, 0, 11));
const wood = once(() => grain(64, [150, 108, 60], 26, 3, 13));

// ---------------------------------------------------------------- geometries

const TILE_TOP: Readonly<Record<Tile, number>> = { open: 0, slow: -0.01, wall: WALL_TOP, high: HIGH_TOP, terminal: 0 };

/** A tile's block, from FLOOR to its top. */
const block = keyed((spec: string) => {
  const [top, width] = spec.split('/').map(Number) as [number, number];
  const h = top - FLOOR;
  return new THREE.BoxGeometry(width, h, width).translate(0, FLOOR + h / 2, 0);
});
const flatPlane = keyed((size: number) => new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2));
const flatEdges = once(() => new THREE.EdgesGeometry(flatPlane(0.86)));
const stripe = once(() => new THREE.PlaneGeometry(0.8, 0.025).rotateX(-Math.PI / 2));
const baseStripe = once(() => new THREE.PlaneGeometry(0.9, 0.1).rotateX(-Math.PI / 2));
const console_ = once(() => new THREE.BoxGeometry(0.32, 0.5, 0.2).translate(0, 0.25, -0.26));
const screen = once(() => new THREE.PlaneGeometry(0.24, 0.18).translate(0, 0.36, -0.159));
const pedestalGeo = once(() => new THREE.CylinderGeometry(0.34, 0.42, 0.16, 32).translate(0, 0.08, 0));
const pedestalRim = once(() => new THREE.TorusGeometry(0.34, 0.014, 8, 48).rotateX(Math.PI / 2).translate(0, 0.16, 0));
const laneGeo = once(() => new THREE.PlaneGeometry(0.9, 0.2).rotateX(-Math.PI / 2));
const torso = keyed((cls: ClassId) => new THREE.CapsuleGeometry(0.17 * (cls === 'runner' ? 0.8 : cls === 'guard' ? 1.2 : 1), 0.28, 6, 16));
const head = once(() => new THREE.SphereGeometry(0.13, 20, 16));
const visor = once(() => new THREE.BoxGeometry(0.2, 0.06, 0.08));
const antenna = once(() => new THREE.CylinderGeometry(0.015, 0.015, 0.25));
const antennaTip = once(() => new THREE.SphereGeometry(0.04, 10, 8));
const shield = once(() => new THREE.BoxGeometry(0.38, 0.42, 0.06));
const feetRing = once(() => new THREE.RingGeometry(0.4, 0.47, 40).rotateX(-Math.PI / 2));
const pipGeo = once(() => new THREE.SphereGeometry(0.055, 10, 8));
const gem = once(() => new THREE.OctahedronGeometry(0.17));
const haloGeo = once(() => new THREE.TorusGeometry(0.28, 0.012, 8, 48).rotateX(Math.PI / 2));
const reachGeo = once(() => new THREE.RingGeometry(0.4, 0.47, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2));
const lastKnownGeo = once(() => new THREE.RingGeometry(0.28, 0.34, 6).rotateX(-Math.PI / 2));
const exposedGeo = once(() => new THREE.TorusGeometry(0.48, 0.035, 8, 32).rotateX(Math.PI / 2));
const selectedGeo = once(() => new THREE.RingGeometry(0.5, 0.56, 40).rotateX(-Math.PI / 2));
const stepGeo = once(() => new THREE.CircleGeometry(0.09, 16).rotateX(-Math.PI / 2));
const destinationGeo = once(() => new THREE.RingGeometry(0.3, 0.37, 32).rotateX(-Math.PI / 2));
const aimRingGeo = once(() => new THREE.RingGeometry(0.42, 0.47, 40).rotateX(-Math.PI / 2));
/** The reticle's four ticks: a cross broken in the middle. */
const aimTicksGeo = once(() => {
  const parts = [[0, 0.58], [0, -0.58], [0.58, 0], [-0.58, 0]].map(([x, z]) => {
    const g = new THREE.PlaneGeometry(x === 0 ? 0.035 : 0.24, x === 0 ? 0.24 : 0.035).rotateX(-Math.PI / 2);
    return g.translate(x as number, 0, z as number);
  });
  return mergeFlat(parts);
});

/** Joins flat geometries without indices into one, so a mark is one draw call. */
function mergeFlat(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    pos.push(...(g.getAttribute('position').array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return out;
}
const fogGeo = once(() => new THREE.BoxGeometry(1, 0.04, 1));
const mineGeo = once(() => new THREE.CylinderGeometry(0.18, 0.22, 0.06, 16).translate(0, 0.03, 0));
const mineLight = once(() => new THREE.SphereGeometry(0.05, 10, 8).translate(0, 0.07, 0));
const smokeGeo = once(() => new THREE.SphereGeometry(0.42, 14, 10).translate(0, 0.35, 0));
const barricadeGeo = once(() => new THREE.BoxGeometry(0.88, 0.5, 0.88).translate(0, 0.25, 0));

// ---------------------------------------------------------------- materials

const floorMat = keyed((tint: number) => new THREE.MeshStandardMaterial({ map: concrete(), color: tint, roughness: 0.85, metalness: 0.05 }));
const wetMat = once(() => new THREE.MeshStandardMaterial({ map: concrete(), color: 0x6f8a95, roughness: 0.15, metalness: 0.4 }));
const wallMat = once(() => new THREE.MeshStandardMaterial({ map: wallConcrete(), roughness: 0.9, metalness: 0.1 }));
const crateMat = once(() => new THREE.MeshStandardMaterial({ map: wood(), roughness: 0.7, metalness: 0.1 }));
const metalMat = keyed((color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.7 }));
/** Light that adds to what is under it: glows, painted pools. Shared per colour, strength and opacity. */
const light = keyed((spec: string) => {
  const [color, k, opacity, pool] = spec.split('/').map(Number) as [number, number, number, number];
  return new THREE.MeshBasicMaterial({
    color: glow(color, k),
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    ...(pool ? { map: spot(), blending: THREE.AdditiveBlending } : {}),
  });
});
const lineMat = keyed((spec: string) => {
  const [color, k] = spec.split('/').map(Number) as [number, number];
  return new THREE.LineBasicMaterial({ color: glow(color, k) });
});
const bodyMat = keyed((spec: string) => {
  const [team, ghost] = spec.split('/') as [Team, string];
  const c = team === 'own' ? VAULT.own : VAULT.enemy;
  return new THREE.MeshStandardMaterial({
    color: team === 'own' ? 0x4d5f7a : 0x7a5a4a,
    emissive: c,
    emissiveIntensity: 0.2,
    roughness: 0.45,
    metalness: 0.4,
    transparent: ghost === '1',
    opacity: ghost === '1' ? 0.4 : 1,
  });
});
const fogMat = once(() => new THREE.MeshBasicMaterial({ color: 0x020305, transparent: true, opacity: 0.84, depthWrite: false }));
const smokeMat = once(() => new THREE.MeshStandardMaterial({ color: 0x8a96a3, transparent: true, opacity: 0.55, depthWrite: false }));
/** Materials that pulse together: goal tiles, exposed rings. */
const pulsing = once(() => [
  light(`${VAULT.goal}/1.6/0.5/0`), light(`${VAULT.flash}/2/0.9/0`), light(`${VAULT.move}/2.4/0.95/0`), light(`${VAULT.attack}/2.4/0.95/0`),
] as const);
/** Painted lamp light: dimmer at night. */
const lampMat = once(() => light(`${VAULT.lamp}/1/0.4/1`));

const teamColor = (team: Team): number => (team === 'own' ? VAULT.own : VAULT.enemy);
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, castShadow = false): THREE.Mesh => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
};

// ---------------------------------------------------------------- the theme

export const vaultTheme: Theme = {
  pieceTop: 1.3,

  stage(scene, renderer, camera): Stage {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    scene.background = new THREE.Color(VAULT.background);
    scene.fog = new THREE.FogExp2(VAULT.background, 0.02);
    const sky = new THREE.HemisphereLight(0xc8d2e8, 0x2a2018, 1.3);
    // The only light with shadows: the board stays cheap to draw.
    const moon = new THREE.DirectionalLight(0xdfe6ff, 1.6);
    moon.position.set(-7, 13, 9);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.bias = -0.0005;
    const sc = moon.shadow.camera;
    sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12;
    sc.updateProjectionMatrix();
    scene.add(sky, moon);

    const pipeline = new THREE.RenderPipeline(renderer);
    const color = pass(scene, camera).getTextureNode('output');
    const glowPass = bloom(color, 0.5, 0.4, 0.8);
    pipeline.outputNode = color.add(glowPass);
    let small: boolean | null = null;
    return {
      setNight(on) {
        const bg = on ? VAULT.night : VAULT.background;
        scene.background = new THREE.Color(bg);
        (scene.fog as THREE.FogExp2).color.set(bg);
        sky.intensity = on ? 0.55 : 1.3;
        moon.intensity = on ? 0.7 : 1.6;
        moon.color.set(on ? 0x9fb4ff : 0xdfe6ff);
        lampMat().opacity = on ? 0.22 : 0.4;
      },
      render() {
        pipeline.render();
      },
      resize(width) {
        const now = width < SMALL;
        if (now === small) return;
        small = now;
        // On a small screen bloom would swallow the pieces, and a smaller shadow map is enough.
        glowPass.strength.value = now ? 0.35 : 0.5;
        moon.shadow.mapSize.set(now ? 1024 : 2048, now ? 1024 : 2048);
        moon.shadow.map?.dispose();
        moon.shadow.map = null;
      },
    };
  },

  backdrop(width, height) {
    const g = new THREE.Group();
    // Painted lamp light: a pool every few tiles, no real lights.
    for (let x = 2; x < width; x += 5) {
      for (let y = 2; y < height; y += 6) {
        const pool = new THREE.Mesh(flatPlane(5), lampMat());
        pool.position.set(x - (width - 1) / 2 + ((y / 6) % 2) * 2, 0.006, y - (height - 1) / 2);
        pool.renderOrder = 1;
        g.add(pool);
      }
    }
    return g;
  },

  liftOf: (t) => (t === 'high' ? HIGH_TOP : 0),
  topOf: (t) => TILE_TOP[t],

  tile(t, base) {
    const node = new THREE.Group();
    const top = TILE_TOP[t];
    let pick: THREE.Mesh;
    if (t === 'wall') pick = mesh(block(`${top}/0.98`), wallMat(), true);
    else if (t === 'high') {
      // A crate stands on the floor; the floor tile under it is what the pointer hits too.
      node.add(mesh(block(`0/0.99`), floorMat(0xffffff)));
      pick = mesh(block(`${top}/0.86`), crateMat(), true);
    } else if (t === 'slow') pick = mesh(block(`${top}/0.99`), wetMat());
    else pick = mesh(block(`${top}/0.99`), floorMat(base === 'own' ? 0x86a8d8 : base === 'enemy' ? 0xd8a086 : 0xffffff));
    node.add(pick);
    if (t === 'slow') {
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(stripe(), light(`${0x9fd8ff}/1/0.35/0`));
        s.position.set(0, top + 0.004, -0.25 + i * 0.25);
        node.add(s);
      }
    }
    if (t === 'terminal') {
      node.add(mesh(console_(), metalMat(0x222831), true));
      node.add(new THREE.Mesh(screen(), light(`${VAULT.screen}/2/1/0`)));
      const pool = new THREE.Mesh(flatPlane(1.7), light(`${VAULT.screen}/1/0.55/1`));
      pool.position.y = 0.006;
      node.add(pool);
    }
    if (base) {
      const s = new THREE.Mesh(baseStripe(), light(`${teamColor(base)}/1.4/1/0`));
      s.position.set(0, top + 0.004, 0.38);
      node.add(s);
    }
    return { node, pick };
  },

  pedestal(team) {
    const g = new THREE.Group();
    g.add(mesh(pedestalGeo(), metalMat(0x2a2f38), true), new THREE.Mesh(pedestalRim(), light(`${teamColor(team)}/2/1/0`)));
    return g;
  },

  lane() {
    const m = new THREE.Mesh(laneGeo(), light(`${0xffffff}/1/0.25/0`));
    m.position.y = 0.006;
    return m;
  },

  piece(cls: ClassId, team: Team, ghost: boolean) {
    const c = teamColor(team);
    const body = bodyMat(`${team}/${ghost ? 1 : 0}`);
    const accent = light(`${c}/2.2/${ghost ? 0.4 : 1}/0`);
    const figure = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): void => {
      const m = mesh(geo, mat, !ghost);
      m.position.set(x, y, z);
      figure.add(m);
    };
    add(torso(cls), body, 0, 0.36, 0);
    add(head(), body, 0, 0.72, 0);
    add(visor(), accent, 0, 0.74, 0.1);
    if (cls === 'scout') {
      add(antenna(), accent, 0.07, 0.92, -0.03);
      add(antennaTip(), accent, 0.07, 1.05, -0.03);
    }
    if (cls === 'guard') add(shield(), accent, 0, 0.4, 0.26);
    figure.scale.setScalar(1.25);
    if (cls === 'runner') figure.rotation.x = 0.12;
    const turned = new THREE.Group();
    turned.add(figure);
    // Pieces face the other side of the table.
    turned.rotation.y = team === 'own' ? Math.PI / 2 : -Math.PI / 2;
    const ring = new THREE.Mesh(feetRing(), light(`${c}/2.2/${ghost ? 0.35 : 1}/0`));
    ring.position.y = 0.012;
    const pool = new THREE.Mesh(flatPlane(1.4), light(`${c}/1/${ghost ? 0.2 : 0.45}/1`));
    pool.position.y = 0.01;
    const g = new THREE.Group();
    g.add(turned, ring, pool);
    return g;
  },

  pip(full) {
    return new THREE.Mesh(pipGeo(), light(full ? `${0x6fe36f}/1.8/1/0` : `${0x334455}/1/0.9/0`));
  },

  core(team) {
    const c = team === 'own' ? VAULT.own : 0xffa040;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(gem(), light(`${c}/3/1/0`)), new THREE.Mesh(haloGeo(), light(`${c}/2/1/0`)));
    return g;
  },

  mark(kind: MarkKind) {
    if (kind === 'hover') return new THREE.Mesh(flatPlane(0.96), light(`${0xffffff}/1/0.18/0`));
    if (kind === 'goal') return new THREE.Mesh(flatPlane(0.86), pulsing()[0]);
    if (kind === 'threat') return new THREE.Mesh(flatPlane(0.98), light(`${VAULT.attack}/1/0.1/0`));
    if (kind === 'step') return new THREE.Mesh(stepGeo(), light(`${VAULT.move}/2.2/1/0`));
    const c = VAULT[kind];
    const g = new THREE.Group();
    g.add(new THREE.Mesh(flatPlane(0.86), light(`${c}/1/0.22/0`)), new THREE.LineSegments(flatEdges(), lineMat(`${c}/1.8`)));
    return g;
  },

  ring(kind: RingKind) {
    if (kind === 'reach') return new THREE.Mesh(reachGeo(), light(`${VAULT.attack}/2/1/0`));
    if (kind === 'lastKnown') return new THREE.Mesh(lastKnownGeo(), light(`${VAULT.enemy}/1.5/0.8/0`));
    if (kind === 'exposed') {
      const m = new THREE.Mesh(exposedGeo(), pulsing()[1]);
      m.position.y = 0.05;
      return m;
    }
    if (kind === 'destination') return new THREE.Mesh(destinationGeo(), pulsing()[2]);
    if (kind === 'aim') {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(aimRingGeo(), pulsing()[3]), new THREE.Mesh(aimTicksGeo(), light(`${VAULT.attack}/2.4/1/0`)));
      g.position.y = 0.04;
      return g;
    }
    return new THREE.Mesh(selectedGeo(), light(`${0xffffff}/1.6/0.95/0`));
  },

  fog() {
    const m = new THREE.Mesh(fogGeo(), fogMat());
    m.position.y = 0.03;
    // Drawn after the painted light, so a lamp does not shine through the fog.
    m.renderOrder = 2;
    return m;
  },

  mine() {
    const g = new THREE.Group();
    g.add(mesh(mineGeo(), metalMat(0x2a0a10)), new THREE.Mesh(mineLight(), light(`${VAULT.mine}/2.5/1/0`)));
    return g;
  },

  smoke() {
    return new THREE.Mesh(smokeGeo(), smokeMat());
  },

  barricade() {
    return mesh(barricadeGeo(), crateMat(), true);
  },

  tick(t) {
    const [goal, flash, destination, aim] = pulsing();
    goal.opacity = 0.35 + 0.25 * Math.sin(t / 220);
    flash.opacity = 0.6 + 0.35 * Math.sin(t / 220);
    // The previewed move and attack beat faster: they wait for the second tap.
    destination.opacity = 0.65 + 0.3 * Math.sin(t / 140);
    aim.opacity = 0.65 + 0.3 * Math.sin(t / 140);
  },
};
