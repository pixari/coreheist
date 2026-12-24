import type * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { generateMap, MAPS, parseBoard } from '@coreheist/rules';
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
    t.ring('lastKnown'), t.mine(), t.smoke(), t.barricade(), t.core('own').object, t.core('enemy').object,
    t.figure('runner', 'own', false).object, t.figure('guard', 'enemy', false).object, t.figure('scout', 'own', true).object,
    t.foot('own', false), t.foot('enemy', true), t.health('scout', 3, 'own'), t.health('guard', 5, 'enemy'),
  ];
}

describe('vault theme', () => {
  it('reuses its geometries and materials: redrawing creates no new GPU objects', () => {
    const first = gpuObjects(redraw(vaultTheme));
    const many = gpuObjects(Array.from({ length: 100 }, () => redraw(vaultTheme)).flat());
    expect(many.size).toBe(first.size);
  });

  it('builds any map as a few meshes, within a phone\'s budget', () => {
    for (const map of ['alpha', 'bravo', 23, 301]) {
      const board = parseBoard(typeof map === 'number' ? generateMap(map) : (MAPS[map] as readonly string[]));
      let meshes = 0;
      let triangles = 0;
      vaultTheme.board(board, 0).traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        meshes++;
        triangles += m.geometry.getAttribute('position').count / 3;
      });
      expect(meshes).toBeLessThanOrEqual(8);
      expect(triangles).toBeLessThan(70_000);
    }
  });

  it('tells walls, crates and ground apart by height', () => {
    expect(vaultTheme.topOf('wall')).toBeGreaterThan(vaultTheme.topOf('high'));
    expect(vaultTheme.topOf('high')).toBeGreaterThan(vaultTheme.topOf('open'));
    expect(vaultTheme.liftOf('high')).toBe(vaultTheme.topOf('high'));
    expect(vaultTheme.liftOf('open')).toBe(0);
  });

  it('gives every class its own body, and each figure its own bones', () => {
    const [a, b] = [vaultTheme.figure('runner', 'own', false), vaultTheme.figure('runner', 'own', false)];
    const bodies = (['runner', 'scout', 'guard'] as const).map((c) => (vaultTheme.figure(c, 'own', false).object as THREE.Mesh).geometry);
    expect(new Set(bodies).size).toBe(3);
    expect((a.object as THREE.SkinnedMesh).skeleton).not.toBe((b.object as THREE.SkinnedMesh).skeleton);
  });
});
