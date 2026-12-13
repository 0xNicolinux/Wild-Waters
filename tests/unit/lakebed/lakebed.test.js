import { describe, it, expect } from 'vitest';
import { shapeBed, riseAt } from '../../../src/game/lakebed.js';

const cfg = { minDepth: 1, crown: 0.7, ridges: [{ width: 10, height: 3, points: [[20, 0], [20, 40]] }], mounds: [] };
const grid = { nx: 11, nz: 5, xmin: 0, zmin: 0, cell: 4 };
const floor = (h) => new Float32Array(grid.nx * grid.nz).fill(h);

describe('the lake floor', () => {
  it('rises along the moraine and nowhere far from it', () => {
    expect(riseAt(cfg, 20, 20)).toBeGreaterThan(1.5);
    expect(riseAt(cfg, 40, 20)).toBe(0);
  });
  it('never breaks the surface', () => {
    const h = floor(-2); shapeBed(cfg, h, grid);
    expect(Math.max(...h)).toBeCloseTo(-0.7, 5);
  });
  it('leaves the shore and the land alone', () => {
    for (const y of [-0.5, 3]) { const h = floor(y); shapeBed(cfg, h, grid); expect(h).toEqual(floor(y)); }
  });
});
