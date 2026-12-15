import { describe, expect, it } from 'vitest';
import { makeWater } from '../../../src/render/water.js';

function samples(uniforms) {
  const { x: second, y: growth } = uniforms.uReflectionStride.value;
  let distance = 0, stride = 2.5;
  return Array.from({ length: uniforms.uReflectionSteps.value }, (_, i) => {
    distance += stride;
    stride = i === 0 ? second : stride * growth;
    return distance;
  });
}

describe('water reflections', () => {
  it('keeps both banks in range when switching presets on the lake and the stream', () => {
    const water = makeWater(32, 32);
    const original = Array.from({ length: 18 }, (_, i) => 2.5 * (1.3 ** (i + 1) - 1) / 0.3);
    for (const steps of [18, 12, 8, 18]) {
      water.setReflectionSteps(steps);
      for (const mesh of water.scene.children) {
        const ray = samples(mesh.material.uniforms);
        expect(ray).toHaveLength(steps);
        expect(ray[0]).toBeCloseTo(original[0], 8);
        expect(ray.at(-1)).toBeCloseTo(original.at(-1), 8);
        if (steps === 18) ray.forEach((d, i) => expect(d).toBeCloseTo(original[i], 8));
      }
    }
    water.dispose();
  });
});
