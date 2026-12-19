import type * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { vaultTheme } from '../src/board/themes/vault.ts';
import type { Theme } from '../src/board/theme.ts';

/** Every material and geometry under an object. */
function gpuObjects(objs: readonly THREE.Object3D[]): Set<unknown> {
  const out = new Set<unknown>();
  for (const o of objs) {
    o.traverse((x) => {
      const m = x as THREE.Mesh;
      if (m.material) out.add(m.material);
      if (m.geometry) out.add(m.geometry);
    });
  }
  return out;
}

/** One turn's worth of overlay and pieces, as the board builds them. */
function redraw(t: Theme): THREE.Object3D[] {
  return [
    t.mark('move'), t.mark('attack'), t.mark('goal'), t.mark('target'), t.ring('reach'), t.ring('exposed'), t.ring('selected'),
    t.ring('lastKnown'), t.fog('wall'), t.fog('open'), t.mine(), t.smoke(), t.barricade(), t.core('own'), t.core('enemy'),
    t.piece('runner', 'own', false), t.piece('guard', 'enemy', false), t.piece('scout', 'own', true), t.pip(true), t.pip(false),
  ];
}

describe('vault theme', () => {
  it('reuses its geometries and materials: redrawing creates no new GPU objects', () => {
    const first = gpuObjects(redraw(vaultTheme));
    const many = gpuObjects(Array.from({ length: 100 }, () => redraw(vaultTheme)).flat());
    expect(many.size).toBe(first.size);
    const tiles = (['open', 'slow', 'wall', 'high', 'terminal'] as const).map((k) => vaultTheme.tile(k, null).node);
    expect(gpuObjects([...tiles, ...tiles.map(() => vaultTheme.tile('open', 'own').node)]).size).toBe(gpuObjects([...tiles, vaultTheme.tile('open', 'own').node]).size);
  });

  it('tells walls, crates and ground apart by height', () => {
    expect(vaultTheme.topOf('wall')).toBeGreaterThan(vaultTheme.topOf('high'));
    expect(vaultTheme.topOf('high')).toBeGreaterThan(vaultTheme.topOf('open'));
    expect(vaultTheme.liftOf('high')).toBe(vaultTheme.topOf('high'));
    expect(vaultTheme.liftOf('open')).toBe(0);
  });
});
