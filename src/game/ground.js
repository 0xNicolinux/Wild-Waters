// The height of the ground at any point, on the same triangles the terrain is drawn with (render/terrain.js
// splits each cell from its +x corner to its +z corner), so whatever stands on it is seen standing on it.

/**
 * @param {{relief:ArrayLike<number>, nx:number, nz:number, xmin:number, zmin:number, cell:number}} g heights in rows of nx
 * @returns {number} metres; points outside the grid take its edge
 */
export function heightOnGrid({ relief, nx, nz, xmin, zmin, cell }, x, z) {
  const fx = Math.min(nx - 1.001, Math.max(0, (x - xmin) / cell)), fz = Math.min(nz - 1.001, Math.max(0, (z - zmin) / cell));
  const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * nx + i;
  const a = relief[k], b = relief[k + 1], c = relief[k + nx], d = relief[k + nx + 1];
  return tx + tz < 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
}
