import { describe, it, expect } from 'vitest';
import { Hooked } from '../../../src/game/hooked.js';
import CFG from '../../../src/data/fishing.json';

const fish = { species: CFG.species[0], cm: 40 };
const player = { x: 0, z: 0 };
const state = (over) => ({ fish, bob: { x: 0, y: 0, z: 8 }, sink: 0, approach: 0, distance: 8, game: { fishVel: 0.3 }, ...over });
const make = () => new Hooked(CFG.hooked, () => 0.5);

describe('the fish on the line', () => {
  it('is not there when nothing is coming', () => {
    expect(make().update(0.1, state({ state: 'waiting', fish: null }), player)).toBeNull();
  });
  it('closes in on the float as the bite nears', () => {
    const h = make(), from = (approach) => { const p = h.update(0, state({ state: 'waiting', approach }), player); return Math.hypot(p.x, p.z - 8); };
    expect(from(0.05)).toBeGreaterThan(from(1) + 2);
  });
  it('leaps out of the water while it is fought', () => {
    const h = make();
    let top = -1, low = 1;
    for (let i = 0; i < 100; i++) { const p = h.update(0.05, state({ state: 'minigame' }), player); top = Math.max(top, p.y); low = Math.min(low, p.y); }
    expect(top).toBeGreaterThan(0.4);
    expect(low).toBeLessThan(0);
  });
});

describe('landing the catch', () => {
  const tip = { x: 0.4, y: 2.6, z: 1.5 };
  it('ends hanging under the rod tip, not on the fisher', () => {
    const h = make();
    h.update(0.05, state({ state: 'minigame' }), player, tip);
    let p;
    for (let t = 0; t < CFG.hooked.lift - 0.01; t += 0.01) p = h.update(0.01, state({ state: 'caught' }), player, tip) ?? p;
    expect(p.x).toBeCloseTo(tip.x, 1);
    expect(p.z).toBeCloseTo(tip.z, 1);
    expect(p.y).toBeLessThan(tip.y);
    expect(p.y).toBeGreaterThan(tip.y - 1.2);
  });
  it('is gone once it hangs there, so there is only one fish', () => {
    const h = make();
    let p;
    for (let t = 0; t <= CFG.hooked.lift + 0.1; t += 0.05) p = h.update(0.05, state({ state: 'caught' }), player, tip);
    expect(p).toBeNull();
  });
  it('does not leap when already close to the fisher', () => {
    const h = make();
    for (let i = 0; i < 100; i++) expect(h.update(0.05, state({ state: 'minigame', distance: 2 }), player, tip).y).toBeLessThan(0);
  });
});
