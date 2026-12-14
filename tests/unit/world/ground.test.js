import { describe, it, expect } from 'vitest';
import { heightOnGrid } from '../../../src/game/ground.js';

// one 4 m cell with a single raised corner: the two triangles of the drawn ground differ from a smooth blend
const grid = { relief: [0, 0, 0, 1], nx: 2, nz: 2, xmin: 0, zmin: 0, cell: 4 };

describe('ground height', () => {
  it('follows the triangles the terrain is drawn with', () => {
    expect(heightOnGrid(grid, 1, 1)).toBeCloseTo(0);        // the flat half
    expect(heightOnGrid(grid, 3, 3)).toBeCloseTo(0.5);      // the half that rises to the corner
    expect(heightOnGrid(grid, 4, 4)).toBeCloseTo(1, 2);
  });
  it('stays inside the grid', () => expect(heightOnGrid(grid, -50, -50)).toBe(0));
});
