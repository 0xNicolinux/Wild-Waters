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
  it('splash: fish leap out of the water', () => expect(run(make(), 60).length).toBeGreaterThan(4));
  it('a startled frog hops to the water and floats there, never vanishing', () => {
    const f = make(); run(f, 2);
    const before = alive(f, 'frog').length, frog = alive(f, 'frog')[0];
    const splashes = [];
    for (let i = 0; i < 200; i++) {
      splashes.push(...f.update(0.05, { focus: { x: 0, z: 0 }, night: false, threats: [{ x: frog.x - 1, z: frog.z }] }));
      expect(alive(f, 'frog')).toContain(frog);
      expect(frog.y).toBeGreaterThanOrEqual(Math.min(world.heightAt(frog.x), -CFG.frog.sink) - 1e-9);
      if (frog.jump === undefined && world.heightAt(frog.x) < 0) break;
    }
    expect(frog.afloat).toBe(true);
    expect(frog.y).toBeCloseTo(-CFG.frog.sink);          // head and back above the surface, not on the bed
    expect(splashes.length).toBeGreaterThan(0);
    expect(alive(f, 'frog').length).toBeGreaterThanOrEqual(before);
  });
  it('sits on dry ground until something comes', () => {
    const f = make(); run(f, 20);
    for (const a of alive(f, 'frog')) expect(world.heightAt(a.x)).toBeGreaterThan(0);
  });
  it('ducklings stay behind their mother', () => {
    const f = make(); run(f, 30);
    const brood = f.groups.duckling.find((b) => b.list.length);
    expect(brood).toBeTruthy();
    const mother = brood.mother.list[0], first = brood.list[0];
    expect(Math.hypot(mother.x - first.x, mother.z - first.z)).toBeLessThan(1.5);
  });
  it('stand along a slope instead of sinking their front into it', () => {
    const f = make(); run(f, 20);
    for (const type of ['rabbit', 'deer', 'capybara']) {
      for (const a of alive(f, type)) {
        expect(Math.tan(-a.pitch)).toBeCloseTo(-0.1 * Math.sin(a.yaw), 3);
        expect(a.y).toBeGreaterThanOrEqual(world.heightAt(a.x) - 1e-9);
      }
    }
  });
  it('never put a frog into the ground, sitting or jumping', () => {
    const bumpy = { ...world, heightAt: (x, z) => 0.09 + 0.06 * Math.sin(x * 9) * Math.sin(z * 9) };
    const f = new Fauna(CFG, bumpy, seeded()), r = CFG.frog.foot;
    const check = () => {
      for (const a of alive(f, 'frog')) {
        for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
          if (a.jump === undefined) expect(a.y).toBeGreaterThanOrEqual(bumpy.heightAt(a.x + dx * a.size, a.z + dz * a.size) - 1e-9);
          else expect(a.y).toBeGreaterThanOrEqual(bumpy.heightAt(a.x, a.z) - 1e-9);
        }
      }
    };
    run(f, 2); check();
    const threats = alive(f, 'frog').map((a) => ({ x: a.x, z: a.z }));
    for (let i = 0; i < 12; i++) { f.update(0.05, { focus: { x: 0, z: 0 }, night: false, threats }); check(); }
  });
});
