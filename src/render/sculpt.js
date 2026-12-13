// Turns a handful of rounded shapes into one continuous skin: the shapes are melted together as distance
// fields and meshed (surface nets). Colour and joint weight blend where shapes meet, so limbs bend smoothly.
import * as THREE from 'three';

/** ellipsoid at c with radii r, optionally pitched about x */
export const egg = (c, r, color, opt = {}) => ({ c, r, color, ...opt });
/** tapered rounded limb from a to b */
export const bone = (a, b, ra, rb, color, opt = {}) => ({ a, b, ra, rb, color, ...opt });

function distance(s, x, y, z) {
  if (s.r) {
    let px = x - s.c[0], py = y - s.c[1], pz = z - s.c[2];
    if (s.pitch) { const co = Math.cos(s.pitch), si = Math.sin(s.pitch); [py, pz] = [py * co + pz * si, -py * si + pz * co]; }
    const k0 = Math.hypot(px / s.r[0], py / s.r[1], pz / s.r[2]), k1 = Math.hypot(px / s.r[0] ** 2, py / s.r[1] ** 2, pz / s.r[2] ** 2);
    return k1 ? k0 * (k0 - 1) / k1 : -Math.min(...s.r);
  }
  const bx = s.b[0] - s.a[0], by = s.b[1] - s.a[1], bz = s.b[2] - s.a[2], px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2];
  const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (s.ra + (s.rb - s.ra) * h);
}

/** polynomial smooth minimum */
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/**
 * @param {object[]} shapes from egg() and bone(); opt: part (what moves it), pivot (its joint), belly (colour underneath)
 * @param {number} cell size of the mesh grid, metres
 * @param {number} [soft] how far shapes reach to blend, metres
 * @returns {THREE.BufferGeometry} position, normal, aCol, aPart, aPivot, aWeight
 */
export function sculpt(shapes, cell, soft = cell * 3) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const s of shapes) {
    const pts = s.r ? [[s.c, Math.max(...s.r)]] : [[s.a, s.ra], [s.b, s.rb]];
    for (const [p, r] of pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - r - cell * 2); hi[k] = Math.max(hi[k], p[k] + r + cell * 2); }
  }
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell) + 1);
  const field = (x, y, z) => shapes.reduce((d, s) => melt(d, distance(s, x, y, z), soft), 1e3);
  const grid = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) grid[at(i, j, k)] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);

  // one vertex in each cell the surface passes through, at the mean of its edge crossings
  const pos = [], ids = new Int32Array(nx * ny * nz).fill(-1);
  const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const EDGES = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) EDGES.push([a, a | bit]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = CORNERS.map(([a, b, c]) => grid[at(i + a, j + b, k + c)]);
    let n = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of EDGES) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      x += CORNERS[a][0] + (CORNERS[b][0] - CORNERS[a][0]) * t; y += CORNERS[a][1] + (CORNERS[b][1] - CORNERS[a][1]) * t; z += CORNERS[a][2] + (CORNERS[b][2] - CORNERS[a][2]) * t; n++;
    }
    if (!n) continue;
    ids[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (k + z / n) * cell);
  }
  // a quad across every grid edge that crosses the surface
  const index = [], step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const p = at(i, j, k);
    for (let axis = 0; axis < 3; axis++) {
      const inside = grid[p] < 0;
      if (inside === grid[p + step[axis]] < 0) continue;
      const u = step[(axis + 1) % 3], w = step[(axis + 2) % 3];
      const q = [ids[p - u - w], ids[p - w], ids[p], ids[p - u]];
      if (q.some((id) => id < 0)) continue;
      if (inside) index.push(q[0], q[1], q[2], q[0], q[2], q[3]); else index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }

  const count = pos.length / 3, normal = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const part = new Float32Array(count), pivot = new Float32Array(count * 3), weight = new Float32Array(count);
  const colors = shapes.map((s) => [new THREE.Color(s.color), s.belly && new THREE.Color(s.belly)]);
  const n = new THREE.Vector3(), c = new THREE.Color(), mix = new THREE.Color(), e = cell * 0.5;
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    n.set(field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)).normalize().toArray(normal, v * 3);
    const d = shapes.map((s) => distance(s, x, y, z)), near = Math.min(...d);
    let total = 0, moving = 0, best = null, bestW = 0;
    mix.setRGB(0, 0, 0);
    shapes.forEach((s, i) => {
      const w = Math.exp(-(d[i] - near) / (cell * 1.2));
      const [main, belly] = colors[i];
      c.copy(main);
      if (belly) c.lerp(belly, THREE.MathUtils.smoothstep(-n.y, -0.15, 0.6));
      mix.r += c.r * w; mix.g += c.g * w; mix.b += c.b * w; total += w;
      // the joint weight blends more widely than the colour, so the skin stretches instead of tearing
      if (s.part) { const soft_ = Math.max(0, 1 - (d[i] - near) / (soft * 2)); if (soft_ > bestW) { bestW = soft_; best = s; } }
    });
    mix.multiplyScalar(1 / total).toArray(col, v * 3);
    if (best) {
      const still = shapes.reduce((m, s, i) => (s.part === best.part ? m : Math.min(m, d[i])), 1e3), own = shapes.reduce((m, s, i) => (s.part === best.part ? Math.min(m, d[i]) : m), 1e3);
      moving = THREE.MathUtils.clamp(0.5 + (still - own) / (soft * 2), 0, 1);
      part[v] = best.part; weight[v] = moving; pivot.set(best.pivot, v * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  g.setAttribute('aPivot', new THREE.BufferAttribute(pivot, 3));
  g.setAttribute('aWeight', new THREE.BufferAttribute(weight, 1));
  g.setIndex(index);
  return g;
}
