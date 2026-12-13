// Implements the user's request of 2026-12-13: nothing solid can be walked or looked through.
// Solid things as simple shapes on the ground plane, with the heights they fill, in a grid. Pure.
//   circle {x,z,r}   box {x,z,hw,hd,yaw} (yaw as three.js: 0 faces +z)   segment {x,z,x1,z1,r}
// y0..y1 is the height they fill; camOnly shapes (leaf crowns) stop the camera but never the walker.

const CELL = 8;

/** nearest way out of a shape for a round body: {dx,dz} to add, or null if it is clear */
export function pushOut(s, x, z, r) {
  if (s.hw !== undefined) {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    const lx = (x - s.x) * c - (z - s.z) * n, lz = (x - s.x) * n + (z - s.z) * c;
    const qx = Math.max(-s.hw, Math.min(s.hw, lx)), qz = Math.max(-s.hd, Math.min(s.hd, lz));
    let dx = lx - qx, dz = lz - qz;
    const d = Math.hypot(dx, dz);
    if (d >= r) return null;
    if (d > 1e-6) { dx *= (r - d) / d; dz *= (r - d) / d; }
    else if (s.hw - Math.abs(lx) < s.hd - Math.abs(lz)) { dx = (lx < 0 ? -1 : 1) * (s.hw - Math.abs(lx) + r); dz = 0; }
    else { dx = 0; dz = (lz < 0 ? -1 : 1) * (s.hd - Math.abs(lz) + r); }
    return { dx: dx * c + dz * n, dz: -dx * n + dz * c };
  }
  let px = s.x, pz = s.z;
  if (s.x1 !== undefined) {
    const ax = s.x1 - s.x, az = s.z1 - s.z, t = Math.max(0, Math.min(1, ((x - s.x) * ax + (z - s.z) * az) / (ax * ax + az * az || 1)));
    px += ax * t; pz += az * t;
  }
  const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz), min = s.r + r;
  if (d >= min) return null;
  if (d < 1e-6) return { dx: min, dz: 0 };
  return { dx: (dx / d) * (min - d), dz: (dz / d) * (min - d) };
}

export class Solids {
  constructor() { this.cells = new Map(); this.extra = () => []; }

  /** @param {object} s a shape; s.alive() may turn it off (a rock cleared by a camp) */
  add(s) {
    const reach = s.hw !== undefined ? Math.hypot(s.hw, s.hd) : s.r;
    const ax = Math.min(s.x, s.x1 ?? s.x) - reach, bx = Math.max(s.x, s.x1 ?? s.x) + reach;
    const az = Math.min(s.z, s.z1 ?? s.z) - reach, bz = Math.max(s.z, s.z1 ?? s.z) + reach;
    for (let i = Math.floor(ax / CELL); i <= Math.floor(bx / CELL); i++) {
      for (let j = Math.floor(az / CELL); j <= Math.floor(bz / CELL); j++) {
        const key = i * 100000 + j;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(s);
      }
    }
  }

  /** shapes that may touch (x,z); this.extra() supplies the ones that come and go (camps) */
  near(x, z, reach = 1) {
    const out = new Set(this.extra());
    for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) {
      for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
        for (const s of this.cells.get(i * 100000 + j) ?? []) if (!s.alive || s.alive()) out.add(s);
      }
    }
    return out;
  }

  /** walks a round body from (x,z) to (nx,nz), sliding along whatever is in the way; @returns {[number,number]} */
  move(x, z, nx, nz, r) {
    const dist = Math.hypot(nx - x, nz - z), steps = Math.max(1, Math.ceil(dist / 0.2));
    const sx = (nx - x) / steps, sz = (nz - z) / steps;
    for (let k = 0; k < steps; k++) {
      x += sx; z += sz;
      const list = this.near(x, z, r + 0.5);
      for (let pass = 0; pass < 3; pass++) {
        for (const s of list) {
          if (s.camOnly) continue;
          const p = pushOut(s, x, z, r);
          if (p) { x += p.dx; z += p.dz; }
        }
      }
    }
    return [x, z];
  }

  /**
   * How far the camera may sit on the line from the player's head to where it wants to be.
   * @returns {number} 0..1 of that line
   */
  reach(from, to, r = 0.3) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz), steps = Math.ceil(len / 0.25);
    const list = this.near((from.x + to.x) / 2, (from.z + to.z) / 2, Math.hypot(dx, dz) / 2 + 1);
    const inside = (s, x, y, z) => y >= (s.y0 ?? -Infinity) && y <= (s.y1 ?? Infinity) && !!pushOut(s, x, z, r);
    // a crown the player already stands under does not count
    const blockers = [...list].filter((s) => !s.noCam && !inside(s, from.x, from.y, from.z));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      if (blockers.some((s) => inside(s, from.x + dx * t, from.y + dy * t, from.z + dz * t))) return (k - 1) / steps;
    }
    return 1;
  }
}

/**
 * The solid shapes of one scattered plant or rock (src/render/veg.js species; sizes follow its builders).
 * @param {string} name @param {number} x @param {number} y @param {number} z @param {number} s scale @param {number} yaw
 */
export function plantShapes(name, x, y, z, s, yaw) {
  const tall = s * (0.84 + 0.34 * ((yaw * 7.13) % 1));
  const trunk = (r, h) => ({ x, z, r: r * s, y0: y - 2, y1: y + h * tall });
  const crown = (r, from, to) => ({ x, z, r: r * s, y0: y + from * tall, y1: y + to * tall, camOnly: true });
  switch (name) {
    case 'pine': case 'snowpine': return [trunk(0.5, 20), crown(3.4, 3, 9), crown(2.2, 9, 15), crown(1.1, 15, 21)];
    case 'broad_a': return [trunk(0.75, 13), crown(5.5, 11.5, 21)];
    case 'broad_b': return [trunk(0.75, 10), crown(6.5, 9, 16)];
    case 'autumn': return [trunk(0.7, 8), crown(4.4, 6.5, 16)];
    case 'flower': return [trunk(0.7, 14), crown(5.8, 13.5, 21)];
    case 'snag': return [trunk(0.55, 12)];
    case 'rock': case 'rock_sand': return s < 0.9 ? [] : [{ x, z, r: 1.05 * s, y0: y - 2, y1: y + 1.2 * tall }];
    case 'log': {
      const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
      return [{ x: x - 3.4 * c, z: z + 3.4 * n, x1: x + 3.2 * c, z1: z - 3.2 * n, r: 0.45 * s, y0: y - 1, y1: y + 0.9 * tall }];
    }
    default: return [];
  }
}
