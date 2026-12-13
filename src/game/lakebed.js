// Gives the lake floor the forms a glacier leaves behind: moraine ridges and drumlins. It edits the height
// grid before anything reads it, so the ground, the water colour, fish and boats all agree.
// Values: src/data/lakebed.json.

/** distance from (x,z) to the segment a-b */
function toSegment(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
const bell = (d) => (d < 1 ? (1 - d * d) ** 2 : 0);

/** how much the floor rises at (x,z) before the depth limits */
export function riseAt(cfg, x, z) {
  let rise = 0;
  for (const r of cfg.ridges) {
    let d = Infinity;
    for (let i = 1; i < r.points.length; i++) d = Math.min(d, toSegment(x, z, r.points[i - 1], r.points[i]));
    // a moraine is lumpy along its crest
    rise = Math.max(rise, r.height * bell(d / r.width) * (0.8 + 0.2 * Math.sin(x * 0.31 + z * 0.23)));
  }
  for (const m of cfg.mounds) {
    const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw);
    rise = Math.max(rise, m.height * bell(Math.hypot((dx * s + dz * c) / (m.length / 2), (dx * c - dz * s) / (m.width / 2))));
  }
  return rise;
}

/**
 * @param {object} cfg src/data/lakebed.json
 * @param {Float32Array} relief heights, row by row (z), edited in place
 * @param {{nx:number, nz:number, xmin:number, zmin:number, cell:number}} grid
 */
export function shapeBed(cfg, relief, { nx, nz, xmin, zmin, cell }) {
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i, h = relief[k];
      if (h > -cfg.minDepth) continue;
      const rise = riseAt(cfg, xmin + i * cell, zmin + j * cell);
      if (rise > 0) relief[k] = Math.max(h, Math.min(h + rise, -cfg.crown));
    }
  }
}
