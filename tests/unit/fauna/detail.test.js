import { it, expect, vi } from 'vitest';
import { Scene, PerspectiveCamera, Matrix4 } from 'three';
import { makeFauna } from '../../../src/render/fauna.js';
import cfg from '../../../src/data/fauna.json';

it('keeps the same animated meshes across distance, flock size and camera culling', () => {
  const context = new Proxy({}, { get: () => () => context });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  try {
    const scene = new Scene(), view = makeFauna(scene, cfg), camera = new PerspectiveCamera(60, 1, .1, 500);
    const actor = { x: 0, z: 0, y: 0, phase: 1, gait: .5, head: 0, pitch: 0, yaw: 0, size: 1 };
    const matrix = new Matrix4();
    for (const type of Object.keys(cfg).filter(k => !k.startsWith('_'))) {
      const step = z => {
        camera.position.z = z;
        view.update({ each: f => f(actor, type) }, () => .3, camera);
      };
      step(3);
      expect(scene.children.map(o => o.name)).toEqual(['fauna:' + type]);
      const group = scene.children[0];
      const parts = group.children.filter(m => m.isInstancedMesh);
      expect(parts.length).toBeGreaterThan(0);
      const geometries = parts.map(m => m.geometry.uuid);
      step(100);
      expect(scene.children[0]).toBe(group);
      expect(parts.map(m => m.geometry.uuid)).toEqual(geometries);
      for (const m of parts) {
        m.getMatrixAt(0, matrix);
        expect(matrix.elements.every(Number.isFinite)).toBe(true);
      }
      step(-100);
      expect(scene.children).toHaveLength(0);
      step(3);
      expect(scene.children[0]).toBe(group);
    }
    view.update({ each: f => { for (let i = 0; i < 5; ++i) f({ ...actor, z: -i }, 'bird'); } }, () => 0, camera);
    expect(view.counts.bird).toBe(5);
    expect(scene.children[0].children.every(m => m.count >= 5 && m.count % 5 === 0)).toBe(true);
  } finally { vi.unstubAllGlobals(); }
}, 20000);
