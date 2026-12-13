import { describe, it, expect } from 'vitest';
import { Discovery } from '../../../src/game/discovery.js';
import { toMap } from '../../../src/ui/map.js';
import MAP from '../../../src/data/map.json';
import REGIONS from '../../../src/data/regions.json';

const memory = (init = {}) => ({ data: { ...init }, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });

describe('discovery', () => {
  it('knows only the village at the start', () => {
    const d = new Discovery(memory(), MAP);
    expect(REGIONS.anchors.filter((a) => d.has(a.id)).map((a) => a.id)).toEqual(['vila']);
  });
  it('announces a region only the first time', () => {
    const d = new Discovery(memory(), MAP);
    expect([d.enter('mata'), d.enter('mata'), d.enter('vila')]).toEqual([true, false, false]);
  });
  it('remembers across reloads', () => {
    const storage = memory();
    new Discovery(storage, MAP).enter('enseada');
    expect(new Discovery(storage, MAP).has('enseada')).toBe(true);
  });
  it('keeps the islands locked', () => {
    const d = new Discovery(memory(), MAP);
    expect(d.enter(REGIONS.islands.id)).toBe(false);
  });
  it('survives a broken save', () => {
    expect(new Discovery(memory({ 'wildwaters.regions': '{oops' }), MAP).has('vila')).toBe(true);
  });
});

describe('map projection', () => {
  it('puts north up and the centre in the middle', () => {
    expect(toMap(0, 0, 100)).toEqual([0.5, 0.5]);
    expect(toMap(-100, -100, 100)).toEqual([0, 0]);
  });
  it('fits every region on the sheet', () => {
    for (const a of REGIONS.anchors) for (const u of toMap(a.x, a.z, MAP.halfSize)) expect(u > 0.05 && u < 0.95).toBe(true);
  });
});
