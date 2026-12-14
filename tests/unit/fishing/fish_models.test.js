import { describe, it, expect } from 'vitest';
import FISHING from '../../../src/data/fishing.json';
import MODELS from '../../../src/data/fishModels.json';

describe('fish models', () => {
  it('has a shape for every species, with its profile running tail to nose', () => {
    for (const { id } of FISHING.species) {
      const spec = MODELS[id];
      expect(spec, id).toBeDefined();
      const xs = spec.profile.map((p) => p[0]);
      expect(xs, id).toEqual([...xs].sort((a, b) => a - b));
      for (const [, top, bottom] of spec.profile) expect(top, id).toBeGreaterThan(bottom);
      expect(Object.keys(spec.fins).length, id).toBeLessThanOrEqual(8);
      for (const fin of Object.values(spec.fins)) expect(spec.colors[fin.color], id).toBeDefined();
    }
  });
});
