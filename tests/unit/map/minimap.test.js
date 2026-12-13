import { describe, it, expect } from 'vitest';
import { onEdge } from '../../../src/ui/minimap.js';
import { tint } from '../../../src/ui/terrainPaint.js';

describe('minimap markers', () => {
  it('holds a marker on the edge of the panel', () => {
    expect(onEdge(0, 200, 100, 10)).toEqual([100, 10]);
    const [x, y] = onEdge(Math.PI / 2, 200, 100, 10);
    expect([Math.round(x), Math.round(y)]).toEqual([190, 50]);
  });
});

describe('map tints', () => {
  it('paints water bluer than land', () => {
    const [r, , b] = tint(-10), [r2, , b2] = tint(10);
    expect(b - r).toBeGreaterThan(b2 - r2);
  });
});
