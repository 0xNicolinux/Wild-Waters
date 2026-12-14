import { describe, it, expect } from 'vitest';
import { siteProblem, Camps, Roast } from '../../../src/game/camp.js';
import CFG from '../../../src/data/camp.json';
import { TimeOfDay } from '../../../src/render/timeOfDay.js';

const flat = { heightAt: () => 2 };
const at = { x: 0, z: 0, yaw: 0, region: 'vila' };
const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });

describe('camp site', () => {
  it('accepts flat dry ground', () => expect(siteProblem(flat, CFG, [], at)).toBe(null));
  it('rejects water, slopes and trees', () => {
    expect(siteProblem({ heightAt: () => 0.1 }, CFG, [], at)).toBe('water');
    expect(siteProblem({ heightAt: (x) => 5 + x }, CFG, [], at)).toBe('steep');
    expect(siteProblem({ ...flat, blocked: () => true }, CFG, [], at)).toBe('trees');
  });
  it('allows many camps in one region, only not crowded', () => {
    expect(siteProblem(flat, CFG, [{ x: CFG.minSpacing + 5, z: 0, region: 'vila' }], at)).toBe(null);
    expect(siteProblem(flat, CFG, [{ x: CFG.minSpacing - 5, z: 0, region: 'vila' }], at)).toBe('near');
  });
});

describe('camps', () => {
  it('survive a reload and can be taken down', () => {
    const storage = memory(), a = new Camps(storage);
    a.add(at);
    const b = new Camps(storage);
    expect(b.near(1, 1, 3)).toMatchObject({ region: 'vila' });
    b.remove(b.list[0]);
    expect(new Camps(storage).list).toEqual([]);
  });
});

describe('marshmallow', () => {
  const roast = (seconds) => {
    const r = new Roast(CFG.roast);
    for (let t = 0; t < seconds; t += 0.05) { const done = r.update(0.05, true); if (done) return done; }
    return r.update(0.05, false);
  };
  it('is raw, golden or burnt depending on how long it stays', () => expect([roast(0.5), roast(2.4), roast(8)]).toEqual(['raw', 'golden', 'burnt']));
  it('says nothing while nobody holds it', () => expect(new Roast(CFG.roast).update(1, false)).toBe(null));
});

describe('sleeping', () => {
  it('moves the clock forward, into the next day when needed', () => {
    const tod = new TimeOfDay(21);
    tod.sleepTo(5);
    expect([tod.hour, tod.day]).toEqual([5, 1]);
    tod.sleepTo(12);
    expect([tod.hour, tod.day]).toEqual([12, 1]);
  });
});
