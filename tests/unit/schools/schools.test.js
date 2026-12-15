import { describe, it, expect } from 'vitest';
import { Fishing } from '../../../src/game/fishing.js';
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
    run(s, CFG.habits[k.species.behaviour].fear.calmAfter + 0.5);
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
    expect(dist(k, lure)).toBeLessThan(CFG.habits[k.species.behaviour].lure.ring + 1.5);
  });
});

describe('temperament', () => {
  const of = (behaviour) => {
    const s = make(); run(s, 1);
    s.list = [s.list[0]];
    const k = s.list[0];
    Object.assign(k, { species: { ...k.species, behaviour, when: 'any' }, x: 0, z: 0, speed: CFG.habits[behaviour].speed[0], resting: false, beat: 0 });
    return { s, k };
  };
  it('a lurking kind hangs still between dashes, a cruising one keeps going', () => {
    const still = (behaviour) => { const { s, k } = of(behaviour); let n = 0; for (let i = 0; i < 600; i++) { run(s, 1 / 30); n += k.resting; } return n / 600; };
    expect(still('dart')).toBeGreaterThan(0.6);
    expect(still('floater')).toBeLessThan(0.2);
  });
  it('a wary kind flees from further off than a slow bottom feeder', () => {
    const fled = (behaviour) => { const { s, k } = of(behaviour); run(s, 0.2, { threats: [{ x: k.x + 5, z: k.z }] }); return k.fear > 0; };
    expect(fled('floater')).toBe(true);
    expect(fled('sinker')).toBe(false);
  });
});


describe('a school inspecting a float', () => {
  function single() {
    const s = new Schools({ ...CFG, count: 1 }, [FISHING.species[0]], deep, () => 'vila', seeded());
    run(s, 1);
    const k = s.list[0];
    Object.assign(k, { x: 0, z: 0, heading: 0, beat: 10, resting: false });
    return { s, k };
  }

  it('slows to inspect a float, approaches it, and forgets it when removed', () => {
    const { s, k } = single();
    const lure = { x: 0, z: 3 };
    run(s, 1 / 30, { lure });
    expect(k.z).toBeLessThan(k.speed / 60);
    run(s, 1, { lure });
    expect(k.z).toBeGreaterThan(k.speed / 2);
    run(s, 1 / 30);
    expect(k.interest).toBe(0);
  });

  it('flees the closer threat, regroups without biting, then recovers', () => {
    const { s, k } = single();
    const threat = { x: 0, z: -1 };
    const lure = { x: 0, z: 2 };
    run(s, 1 / 30, { threats: [threat, { x: 0, z: 2 }], lure });
    expect(k.heading).toBeCloseTo(0);
    expect(s.at(k.x, k.z, 1)).toBeNull();
    run(s, CFG.habits.calm.fear.calmAfter + 0.1, { lure });
    expect(k.fear).toBe(0);
    expect(k.interest).toBe(0);
    expect(s.at(k.x, k.z, 1)).toBeNull();
    run(s, CFG.habits.calm.fear.caution, { lure });
    expect(k.interest).toBeGreaterThan(0);
    expect(s.at(k.x, k.z, 1)).toBe(k.species);
  });

  it('removes only the remaining waiting bonus if the school is startled after splash', () => {
    const { s, k } = single();
    const f = new Fishing(FISHING, {
      groundAt: () => -3, waterAt: () => 0, schoolAt: (x, z, r) => s.at(x, z, r),
    }, () => 0.5);
    f.state = 'flying';
    const ctx = { player: focus, yaw: 0, rain: 0, night: false };
    expect(f.update(1 / 30, {}, ctx)).toContain('splash');
    f.update(0.2, {}, ctx);
    const remaining = f._t - FISHING.bite.approach;
    run(s, 1 / 30, { threats: [{ x: k.x, z: k.z - 1 }] });
    f.update(0.1, {}, ctx);
    f.update(0.1, {}, ctx);
    expect(f._t - FISHING.bite.approach).toBeCloseTo(remaining * FISHING.school.speedup - 0.2);
  });
});
