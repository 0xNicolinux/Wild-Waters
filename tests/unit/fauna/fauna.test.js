import { describe, it, expect } from 'vitest';
import { Fauna } from '../../../src/game/fauna.js';
import CFG from '../../../src/data/fauna.json';

// land rising to the west (x < 0), lake deepening to the east
const world = { heightAt: (x) => -x * 0.1, biome: () => ({ forest: 0, autumn: 0, snow: 0, meadow: 1, beach: 0 }), free: () => true };
const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const make = () => new Fauna(CFG, world, seeded());
const none = [];
const run = (f, seconds, { focus = { x: 0, z: 0 }, night = false, threats = none } = {}) => {
  const splashes = [];
  for (let t = 0; t < seconds; t += 0.05) splashes.push(...f.update(0.05, { focus, night, threats }));
  return splashes;
};
const alive = (f, type) => f.groups[type].flatMap((g) => g.list);

describe('animals', () => {
  it('live where they belong', () => {
    const f = make(); run(f, 20);
    for (const type of ['rabbit', 'deer', 'capybara']) {
      expect(alive(f, type).length).toBeGreaterThan(0);
      for (const a of alive(f, type)) expect(world.heightAt(a.x)).toBeGreaterThanOrEqual(CFG[type].y[0] - 0.05);
    }
    for (const type of ['duck', 'minnow']) {
      expect(alive(f, type).length).toBeGreaterThan(0);
      for (const a of alive(f, type)) expect(a.x).toBeGreaterThan(0);
    }
  });
  it('keep their hours', () => {
    const f = make(); run(f, 3);
    expect(alive(f, 'butterfly').length).toBeGreaterThan(0);
    expect(alive(f, 'firefly')).toEqual([]);
    run(f, 3, { night: true });
    expect(alive(f, 'firefly').length).toBeGreaterThan(0);
    expect(alive(f, 'butterfly')).toEqual([]);
    expect(alive(f, 'duckling')).toEqual([]);
  });
  it('run from whoever comes close', () => {
    const f = make(); run(f, 1);
    const a = alive(f, 'rabbit')[0], at = { x: a.x + 1, z: a.z };
    run(f, 1.5, { threats: [at] });
    expect(Math.hypot(a.x - at.x, a.z - at.z)).toBeGreaterThan(2.5);
  });
  it('splash: fish leap out of the water and a startled frog dives in', () => {
    const f = make();
    expect(run(f, 30).length).toBeGreaterThan(4);
    const frog = alive(f, 'frog')[0];
    run(f, 1, { threats: [{ x: frog.x - 1, z: frog.z }] });
    expect(alive(f, 'frog')).not.toContain(frog);
  });
  it('ducklings stay behind their mother', () => {
    const f = make(); run(f, 30);
    const brood = f.groups.duckling.find((b) => b.list.length);
    expect(brood).toBeTruthy();
    const mother = brood.mother.list[0], first = brood.list[0];
    expect(Math.hypot(mother.x - first.x, mother.z - first.z)).toBeLessThan(1.5);
  });
});
