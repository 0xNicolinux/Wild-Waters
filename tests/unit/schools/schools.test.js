import { describe, it, expect } from 'vitest';
import { Schools } from '../../../src/game/schools.js';
import CFG from '../../../src/data/schools.json';
import FISHING from '../../../src/data/fishing.json';

const seeded = () => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const deep = () => 3;
const shore = (x) => (x > 10 ? -1 : 3);                  // land from x = 10 on
const focus = { x: 0, z: 0 };
const make = (depth = deep) => new Schools(CFG, FISHING.species, depth, () => 'vila', seeded());
const run = (s, seconds, extra = {}) => { for (let t = 0; t < seconds; t += 1 / 30) s.update(1 / 30, { focus, night: false, threats: [], ...extra }); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

describe('schools', () => {
  it('fills the water around the player with fish of this place and hour', () => {
    const s = make(); run(s, 1);
    expect(s.list).toHaveLength(CFG.count);
    for (const k of s.list) {
      expect(k.species.when).not.toBe('night');
      expect(k.species.region ?? 'vila').toBe('vila');
      expect(dist(k, focus)).toBeLessThanOrEqual(CFG.drop);
    }
  });

  it('sends day fish away at night', () => {
    const s = make(); run(s, 1);
    run(s, 2, { night: true });
    expect(s.list.every((k) => k.species.when !== 'day')).toBe(true);
  });

  it('keeps every fish under water and out of the shallows', () => {
    const s = make(shore); run(s, 40);
    expect(s.list.every((k) => k.x <= 10)).toBe(true);
    s.each((x, y) => { expect(x).toBeLessThanOrEqual(10); expect(y).toBeLessThan(0); });
  });

  it('bolts away from something noisy and calms down again', () => {
    const s = make(); run(s, 1);
    const k = s.list[0], boat = { x: k.x + 1, z: k.z };
    const before = dist(k, boat);
    run(s, 2, { threats: [boat] });
    expect(dist(k, boat)).toBeGreaterThan(before + 1.5);
    run(s, CFG.fear.calmAfter + 0.5);
    expect(k.fear).toBe(0);
  });

  it('has no fish where there is no water', () => {
    const s = make(() => -1); run(s, 3);
    expect(s.list).toEqual([]);
  });
});

describe('the float', () => {
  it('finds the school under it and keeps it there', () => {
    const s = make(); run(s, 1);
    const k = s.list[0], lure = { x: k.x + 2, z: k.z };
    expect(s.at(k.x, k.z, 0.5)).toBeTruthy();
    expect(s.at(k.x + 500, k.z, 0.5)).toBeNull();
    run(s, 12, { lure });
    expect(dist(k, lure)).toBeLessThan(1.5);
  });
});
