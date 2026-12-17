import { describe, it, expect } from 'vitest';
import { lakeTime } from '../../../src/ui/hud.js';
import { fishValue, Wallet } from '../../../src/game/wallet.js';
import { AutoQuality } from '../../../src/game/autoQuality.js';
import { bearing, compassPoint, backgroundFor } from '../../../src/ui/geo.js';
import { loadSettings } from '../../../src/ui/settings.js';
import ECONOMY from '../../../src/data/economy.json';
import MENU from '../../../src/data/menu.json';
import FISHING from '../../../src/data/fishing.json';

const memory = (init = {}) => ({ data: { ...init }, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });
const cfg = { pricePerKg: { a: 100 }, qualityMultiplier: [1, 1.25, 1.5, 2], minimum: 1 };

describe('economy', () => {
  it('pays price x weight x quality', () => {
    expect(fishValue(cfg, { species: { id: 'a' }, kg: 2, quality: 0 })).toBe(200);
    expect(fishValue(cfg, { species: { id: 'a' }, kg: 2, quality: 3 })).toBe(400);
  });
  it('never pays below the minimum', () => expect(fishValue(cfg, { species: { id: 'a' }, kg: 0.001, quality: 0 })).toBe(1));
  it('has a price for every species', () => {
    for (const s of FISHING.species) expect(ECONOMY.pricePerKg[s.id]).toBeGreaterThan(0);
  });
});

describe('wallet', () => {
  it('starts at zero and survives a reload', () => {
    const store = memory();
    const w = new Wallet(store);
    expect(w.coins).toBe(0);
    w.add(30); w.add(-5); w.add(NaN);
    expect(new Wallet(store).coins).toBe(30);
  });
  it('ignores a corrupt save', () => expect(new Wallet(memory({ 'wildwaters.coins': 'abc' })).coins).toBe(0));
});

describe('automatic quality', () => {
  const run = (q, fps, seconds) => {
    const changes = [];
    for (let i = 0; i < fps * seconds; i++) { const l = q.sample(1 / fps); if (l) changes.push(l); }
    return changes;
  };
  const auto = { minFps: 40, seconds: 4, warmup: 3 };
  it('keeps high on a fast machine', () => expect(run(new AutoQuality(auto), 60, 30)).toEqual([]));
  it('steps down to low on a slow one, then stops', () => expect(run(new AutoQuality(auto), 20, 60)).toEqual(['medium', 'low']));
});

describe('settings', () => {
  it('falls back to defaults and clamps', () => {
    expect(loadSettings(memory()).quality).toBe('auto');
    const s = loadSettings(memory({ 'wildwaters.settings': '{"volume":9,"quality":"ultra"}' }));
    expect(s.volume).toBe(1);
    expect(s.quality).toBe('auto');
  });
});

describe('hud geography', () => {
  it('turns yaw into a compass bearing', () => {
    expect(bearing(Math.PI)).toBe(0);
    expect(bearing(Math.PI / 2)).toBe(90);
    expect(bearing(0)).toBe(180);
    expect(compassPoint(312)).toBe('NW');
    expect(compassPoint(359)).toBe('N');
  });
  it('picks the background by hour', () => {
    const b = MENU.backgrounds;
    expect([0, 6, 12, 18, 23].map((h) => backgroundFor(b, h))).toEqual(['night', 'dawn', 'day', 'dusk', 'night']);
  });
});

describe('lake clock', () => {
  it('pads hours and minutes and wraps at midnight', () => {
    expect(lakeTime(6.05)).toBe('06:03');
    expect(lakeTime(23.999)).toBe('23:59');
    expect(lakeTime(24)).toBe('00:00');
  });
});
