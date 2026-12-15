import { describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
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

  it('retains each stroke when a fish leaves the instanced school', () => {
    const scene = new Scene(), view = makeSchools(scene, 2);
    const phases = [.3, .7];
    const schools = { t: 400, each(f) { for (const ph of phases) f(0, 0, 0, 0, 1, { color: '#ffffff' }, ph, 0); } };
    view.update(schools);
    const [mesh] = scene.children;
    expect(mesh.count).toBe(2);
    phases.shift();
    schools.t += .1;
    view.update(schools);
    expect(mesh.count).toBe(1);
    expect(mesh.geometry.attributes.aPhase.getX(0)).toBeCloseTo(.7 + .6, 5);
    expect(scene.children).toHaveLength(1);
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
