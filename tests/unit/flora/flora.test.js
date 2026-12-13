import { describe, it, expect } from 'vitest';
import { plantsIn, fieldAt, hash, KINDS } from '../../../src/game/flora.js';
import CFG from '../../../src/data/flora.json';

// land rising to the west (x < 0), lake deepening to the east
const world = { heightAt: (x) => -x * 0.1, biome: () => ({ forest: 0, autumn: 0, snow: 0, meadow: 1, beach: 0 }), free: () => true };
// only the fields the test puts down
const cfg = { ...CFG, tufa: { ...CFG.tufa, spots: [{ x: 45, z: 0, r: 40 }] }, fields: { ...CFG.fields, chance: 0, list: [{ type: 'sunflower', x: -40, z: 0, r: 10 }, { type: 'lavender', x: -70, z: 20, r: 10 }, { type: 'poppy', x: -70, z: -25, r: 10 }] } };
const all = (w = world) => {
  const out = Object.fromEntries(KINDS.map((k) => [k, []]));
  for (let i = -20; i < 20; i++) for (let j = -10; j < 10; j++) { const c = plantsIn(cfg, i, j, w); for (const k of KINDS) out[k].push(...c[k]); }
  return out;
};

describe('small plants', () => {
  it('grow each in their own depth', () => {
    const p = all();
    for (const kind of KINDS) {
      expect(p[kind].length, kind).toBeGreaterThan(10);
      for (const q of p[kind]) { expect(q.y).toBeGreaterThanOrEqual(cfg[kind].y[0]); expect(q.y).toBeLessThanOrEqual(cfg[kind].y[1]); }
    }
  });
  it('are the same every time', () => {
    expect(plantsIn(cfg, -3, 2, world)).toEqual(plantsIn(cfg, -3, 2, world));
  });
  it('do not fall into rows: neighbouring draws are unrelated', () => {
    let sum = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) sum += (hash(i, 7, 1) - 0.5) * (hash(i, 7, 2) - 0.5);
    expect(Math.abs(sum / n * 12)).toBeLessThan(0.06);
  });
  it('spread evenly over a field', () => {
    const q = [0, 0, 0, 0];
    for (const f of all().sunflower) q[(f.x > -40) + 2 * (f.z > 0)]++;
    expect(Math.min(...q) / Math.max(...q)).toBeGreaterThan(0.65);
  });
  it('make fields of one kind, with no tall grass in them', () => {
    const p = all(), inside = (q, type) => fieldAt(cfg, q.x, q.z) === type;
    expect(p.sunflower.every((q) => inside(q, 'sunflower'))).toBe(true);
    expect(p.lavender.every((q) => inside(q, 'lavender'))).toBe(true);
    const red = p.flower.filter((q) => inside(q, 'poppy'));
    expect(red.length).toBeGreaterThan(100);
    expect(red.every((q) => q.color === cfg.fields.types.poppy.color)).toBe(true);
    for (const kind of ['grassMid', 'grassTall']) expect(p[kind].some((q) => fieldAt(cfg, q.x, q.z))).toBe(false);
  });
  it('keep off the beach, the snow and whatever is built', () => {
    for (const ground of [{ beach: 1 }, { snow: 1 }]) {
      const p = all({ ...world, biome: () => ({ forest: 0, autumn: 0, snow: 0, meadow: 0, beach: 0, ...ground }) });
      for (const kind of ['grass', 'grassTall', 'flower', 'sunflower']) expect(p[kind]).toEqual([]);
    }
    const p = all({ ...world, free: (x) => x > 0 });
    for (const kind of KINDS) expect(p[kind].every((q) => q.x > 0)).toBe(true);
  });
  it('takes the colour of the ground it is on', () => {
    const p = all({ ...world, biome: () => ({ forest: 0, autumn: 1, snow: 0, meadow: 0, beach: 0 }) });
    expect(p.grass.every((q) => q.biome === 'autumn')).toBe(true);
  });
});
