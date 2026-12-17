import { describe, expect, it, vi } from 'vitest';
import { Scene, Matrix4 } from 'three';
import { FishStroke } from '../../../src/render/fishMesh.js';
import { makeSchools } from '../../../src/render/schools.js';
import { fishModel } from '../../../src/render/tackle.js';

describe('fish animation', () => {
  it('keeps the tail in phase across frame rates when resting and fleeing', () => {
    function swim(fps) {
      const stroke = new FishStroke(.5);
      for (const hurry of [-.4, 1, 0, -.4]) {
        for (let i = 0; i < fps; i++) stroke.update(1 / fps, .73, hurry, 0);
      }
      return stroke;
    }
    const slow = swim(30), fast = swim(144);
    expect(fast.phase).toBeCloseTo(slow.phase, 8);
    expect(fast.wag).toBeCloseTo(slow.wag, 8);
  });

  it('eases into a sprint and banks over the short arc at the yaw seam', () => {
    const stroke = new FishStroke();
    stroke.update(0, 1, -.4, Math.PI - .01);
    const idle = stroke.wag;
    stroke.update(1 / 60, 1, 1, -Math.PI + .01);
    expect(stroke.bank).toBeLessThan(0);
    expect(Math.abs(stroke.bank)).toBeLessThan(.025);
    expect(stroke.wag).toBeGreaterThan(idle);
    expect(stroke.wag).toBeLessThan(.2);
    stroke.update(.5, 1, 1, -Math.PI + .01);
    expect(stroke.wag).toBeCloseTo(.42, 3);
  });

  it('keeps the same species mesh and stroke when neighbours leave a distant school', () => {
    const context = new Proxy({}, { get: () => () => context });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    try {
      const scene = new Scene(), view = makeSchools(scene, 5);
      const phases = [.3, .4, .5, .6, .7];
      let z = 1;
      const schools = { t: 400, each(f) { for (const ph of phases) f(0, 0, z, 0, 1, { id: 'tilapia' }, ph, 0); } };
      view.update(schools);
      const [group] = scene.children;
      const mesh = group.children[0], before = new Matrix4(), after = new Matrix4();
      expect(mesh.count).toBe(5);
      mesh.getMatrixAt(4, before);
      phases.splice(0, 4);
      z = 40;
      view.update(schools);
      expect(scene.children[0].children[0]).toBe(mesh);
      expect(mesh.count).toBe(1);
      mesh.getMatrixAt(0, after);
      expect(after.elements[14] - before.elements[14]).toBeCloseTo(39);
      expect(after.elements.slice(0, 12)).toEqual(before.elements.slice(0, 12));
    } finally { vi.unstubAllGlobals(); }
  });

  it('anchors paired fins at their roots and synchronizes the animated shadow', () => {
    const gradient = { addColorStop() {} };
    const ctx = new Proxy({}, { get: () => () => gradient });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    try {
      const swim = { uPhase: { value: 2 }, uWag: { value: .3 } };
      const fish = fishModel(swim);
      fish.paint({ id: 'tucunare' }, 90);
      const sides = new Set();
      for (const mesh of fish.group.children) {
        const { aFin, position, uv } = mesh.geometry.attributes;
        expect(aFin.count).toBe(position.count);
        expect(mesh.userData.shadow.uniforms.uPhase).toBe(swim.uPhase);
        for (let i = 0; i < aFin.count; i++) {
          if (aFin.getY(i) === 0) continue;
          sides.add(aFin.getY(i));
          if (uv.getY(i) < .021) expect(aFin.getX(i)).toBe(0);
        }
      }
      expect(sides).toEqual(new Set([-1, 1]));
    } finally { vi.unstubAllGlobals(); }
  });
});
