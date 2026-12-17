import { it, expect, vi } from 'vitest';
import { Scene, Vector3, Box3 } from 'three';
import { makeFauna } from '../../../src/render/fauna.js';
import cfg from '../../../src/data/fauna.json';

it('uses one near rig per animal, follows the waterline and returns to the instanced batch', () => {
  // Only the canvas used by the fish texture painter needs a DOM substitute.
  const context = new Proxy({}, { get: () => () => context });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  try {
    const scene = new Scene(), view = makeFauna(scene, cfg), camera = new Vector3(0, 1, 1);
    const actor = { x: 0, z: 0, y: 0, phase: 1, gait: .5, head: 0, pitch: 0, yaw: 0, size: 1, color: 0, glow: 0 };
    const rigs = () => scene.children.filter(o => o.name.startsWith('fauna:'));
    const bounds = new Box3();
    for (const type of Object.keys(view.counts)) {
      view.update({ each: f => f(actor, type) }, () => .3, camera);
      expect(view.counts[type]).toBe(1);
      expect(rigs().map(o => o.name)).toEqual(['fauna:' + type]);
      const [rig] = rigs();
      if (type === 'duck') expect(rig.position.y).toBeCloseTo(.3);
      const nose = new Vector3(1, 0, 0).applyQuaternion(rig.children[0].quaternion);
      expect(nose.z).toBeCloseTo(1);
      bounds.setFromObject(rig, true);
      expect([...bounds.min, ...bounds.max].every(Number.isFinite)).toBe(true);
    }
    const flock = { each: f => { for (let i = 0; i < 5; ++i) f(actor, 'bird'); } };
    view.update(flock, () => 0, camera);
    expect(rigs()).toHaveLength(2);
    camera.z = 100;
    view.update(flock, () => 0, camera);
    expect(rigs()).toHaveLength(0);
    expect(view.counts.bird).toBe(5);
  } finally {
    vi.unstubAllGlobals();
  }
}, 20000);
