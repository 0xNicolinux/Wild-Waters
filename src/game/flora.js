// Where the small plants grow: grass in three heights, wild flowers and flower fields on open ground, cattails
// in the margin, weeds on the bed. Pure and repeatable: a cell always grows the same plants.
// Values: src/data/flora.json; drawn by src/render/flora.js.

export const KINDS = ['grass', 'grassMid', 'grassTall', 'flower', 'sunflower', 'lavender', 'cattail', 'weed', 'pebble', 'boulder', 'ledge', 'log', 'tufa'];
const GRASS = ['grass', 'grassMid', 'grassTall'];
const WET = ['cattail', 'weed', 'pebble', 'boulder', 'ledge', 'log', 'tufa'];

/** 0..1, the same for the same numbers, unrelated for neighbouring ones */
export function hash(a, b, c = 0) {
  let h = Math.imul((a | 0) ^ 0x2c1b3c6d, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15) ^ (b | 0), 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13) ^ (c | 0), 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 16), 0x165667b1);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** smooth noise 0..1: the clumps plants come in */
export function patchNoise(x, z, size, salt) {
  const fx = x / size, fz = z / size, i = Math.floor(fx), j = Math.floor(fz);
  const s = (t) => t * t * (3 - 2 * t), u = s(fx - i), v = s(fz - j);
  const a = hash(i, j, salt), b = hash(i + 1, j, salt), c = hash(i, j + 1, salt), d = hash(i + 1, j + 1, salt);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/** @returns {string|null} the kind of flower field (a key of cfg.fields.types) that covers (x,z) */
export function fieldAt(cfg, x, z) {
  const F = cfg.fields, edge = 0.8 + 0.4 * patchNoise(x, z, 5, 91);
  for (const f of F.list) if (Math.hypot(x - f.x, z - f.z) < f.r * edge) return f.type;
  const types = Object.keys(F.types), ci = Math.floor(x / F.macro), cj = Math.floor(z / F.macro);
  for (let j = cj - 1; j <= cj + 1; j++) {
    for (let i = ci - 1; i <= ci + 1; i++) {
      if (hash(i, j, 201) >= F.chance) continue;
      const cx = (i + 0.25 + 0.5 * hash(i, j, 202)) * F.macro, cz = (j + 0.25 + 0.5 * hash(i, j, 203)) * F.macro;
      const r = F.radius[0] + (F.radius[1] - F.radius[0]) * hash(i, j, 204);
      if (Math.hypot(x - cx, z - cz) < r * edge) return types[Math.floor(hash(i, j, 205) * types.length)];
    }
  }
  return null;
}

/**
 * The plants of one cell of the grid.
 * @param {object} cfg src/data/flora.json
 * @param {number} i @param {number} j cell indices
 * @param {{heightAt:(x:number,z:number)=>number, biome:(x:number,z:number)=>{forest:number,autumn:number,snow:number,meadow:number,beach:number},
 *   free:(x:number,z:number)=>boolean}} world free: nothing built there
 * @returns {Record<string, {x:number,y:number,z:number,size:number,yaw:number,tone:number,biome?:string,color?:number}[]>}
 */
export function plantsIn(cfg, i, j, world) {
  const out = Object.fromEntries(KINDS.map((k) => [k, []]));
  // tries on a jittered grid: even, without rows
  const scatter = (kind, k, side, place) => {
    for (let n = 0; n < side * side; n++) {
      const r = (salt) => hash(i * 1009 + n, j * 9176 + k, salt);
      const x = (i + (n % side + r(1)) / side) * cfg.cell, z = (j + (Math.floor(n / side) + r(2)) / side) * cfg.cell;
      const extra = place(x, z, r);
      if (!extra) continue;
      const c = cfg[kind], y = world.heightAt(x, z);
      if (y < c.y[0] || y > c.y[1] || !world.free(x, z)) continue;
      let biome;
      if (!WET.includes(kind)) {
        const slope = Math.hypot(world.heightAt(x + 1, z) - world.heightAt(x - 1, z), world.heightAt(x, z + 1) - world.heightAt(x, z - 1)) / 2;
        if (slope > c.maxSlope) continue;
        const b = world.biome(x, z);
        if (b.beach > c.maxBeach || b.snow > 0.2) continue;
        biome = b.autumn > b.meadow && b.autumn > b.forest ? 'autumn' : b.forest > b.meadow ? 'forest' : 'meadow';
        if (!GRASS.includes(kind) && biome === 'forest') continue;
      }
      out[kind].push({ x, y, z, size: c.size[0] + (c.size[1] - c.size[0]) * r(4), yaw: r(5) * Math.PI * 2, tone: r(6), biome, ...extra });
    }
  };
  // the edge of a clump is ragged: the odds fade in over the noise
  const clump = (c, k, x, z, r) => patchNoise(x, z, c.patch, k + 11) + (r(3) - 0.5) * 0.25 <= c.share;
  KINDS.forEach((kind, k) => {
    const c = cfg[kind];
    if (kind === 'sunflower' || kind === 'lavender') {
      scatter(kind, k, c.side, (x, z) => (cfg.fields.types[fieldAt(cfg, x, z)]?.kind === kind ? { color: 0 } : null));
      return;
    }
    // tufa only grows where springs come up
    if (kind === 'tufa') {
      scatter(kind, k, c.side, (x, z) => (c.spots.some((s) => Math.hypot(x - s.x, z - s.z) < s.r) ? {} : null));
      return;
    }
    // tall grass and wild flowers leave the fields to their own kind
    const open = kind === 'grassMid' || kind === 'grassTall' || kind === 'flower';
    scatter(kind, k, c.side, (x, z, r) => {
      if (!clump(c, k, x, z, r) || (open && fieldAt(cfg, x, z))) return null;
      // flowers of one clump tend to share a colour
      return kind === 'flower' ? { color: Math.floor(((patchNoise(x, z, c.patch * 0.8, 71) * 2.6 + r(7) * 0.25) % 1) * c.colors.length) } : {};
    });
    if (kind === 'flower') {
      scatter(kind, k + 40, c.fieldSide, (x, z) => {
        const type = cfg.fields.types[fieldAt(cfg, x, z)];
        return type?.kind === 'flower' ? { color: type.color } : null;
      });
    }
  });
  return out;
}
