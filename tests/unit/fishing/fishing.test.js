// Fishing loop rules (src/game/fishing.js). World is a fake: land for z < 5, a 2 m deep lake beyond.
import { describe, it, expect } from 'vitest';
import { Fishing, pickSpecies, rollFish } from '../../../src/game/fishing.js';
import CFG from '../../../src/data/fishing.json';

const world = { groundAt: (x, z) => (z > 5 ? -2 : 0.5), waterAt: () => 0 };
const ctx = { tip: { x: 0, y: 2, z: 1 }, player: { x: 0, z: 0 }, yaw: 0, night: false, rain: 0 };
const none = { pressed: false, held: false, released: false, wheel: 0 };
const press = { ...none, pressed: true, held: true };
const hold = { ...none, held: true };
const DT = 1 / 60;
const make = () => new Fishing(CFG, world, () => 0.5);

/** runs until the state changes (or 60 s pass); input may depend on the fishing state */
function until(f, state, input = () => none, c = ctx) {
  const ev = [];
  for (let i = 0; i < 3600 && f.state !== state; i++) ev.push(...f.update(DT, input(f), c));
  return ev;
}
function cast(f, seconds = 0.9, c = ctx) {
  f.update(DT, press, c);
  for (let t = 0; t < seconds; t += DT) f.update(DT, hold, c);
  f.update(DT, { ...none, released: true }, c);
}
function hooked(f) {
  cast(f); until(f, 'waiting'); until(f, 'bite');
  f.update(DT, press, ctx);
}
const careful = (f) => (f.tension < 0.75 ? hold : none);

describe('casting', () => {
  it('flies out and floats on the water', () => {
    const f = make();
    cast(f);
    expect(until(f, 'waiting')).toContain('splash');
    expect(f.bob.z).toBeGreaterThan(8);
    expect(f.bob.y).toBeCloseTo(0, 1);
  });

  it('charges further the longer it is held', () => {
    const near = make(), far = make();
    cast(near, 0.3); cast(far, 1.0);
    until(near, 'waiting'); until(far, 'waiting');
    expect(far.bob.z).toBeGreaterThan(near.bob.z + 3);
  });

  it('is lost when it lands on the ground', () => {
    const f = make(), back = { ...ctx, yaw: Math.PI };
    cast(f, 0.9, back);
    expect(until(f, 'idle', () => none, back)).toContain('ground');
    expect(f.message).not.toBe('');
  });
});

describe('bite and hook', () => {
  it('nibbles before it bites, and a click in the window hooks it', () => {
    const f = make();
    cast(f); until(f, 'waiting');
    expect(until(f, 'bite')).toContain('nibble');
    expect(f.update(DT, press, ctx)).toContain('hooked');
    expect(f.state).toBe('fighting');
  });

  it('gets away when the window passes', () => {
    const f = make();
    cast(f); until(f, 'waiting'); until(f, 'bite');
    expect(until(f, 'idle')).toContain('missed');
  });

  it('reels the line in on a click while waiting', () => {
    const f = make();
    cast(f); until(f, 'waiting');
    expect(f.update(DT, press, ctx)).toContain('reeled');
    expect(f.state).toBe('idle');
  });
});

describe('fight', () => {
  it('lands the fish when the tension is managed', () => {
    const f = make();
    hooked(f);
    expect(until(f, 'caught', careful)).toContain('caught');
    expect(f.fish.kg).toBeGreaterThan(0);
  });

  it('lets a slack fish escape', () => {
    const f = make();
    hooked(f);
    expect(until(f, 'idle')).toContain('escaped');
  });

  it('snaps the line when a strong fish is forced', () => {
    const strong = { ...CFG, species: CFG.species.filter((s) => s.id === 'lua') };
    const f = new Fishing(strong, world, () => 0.5), night = { ...ctx, night: true };
    cast(f, 0.9, night); until(f, 'waiting', () => none, night); until(f, 'bite', () => none, night);
    f.update(DT, press, night);
    expect(until(f, 'idle', () => hold, night)).toContain('snapped');
  });

  it('keeps the catch card open until a click after the delay', () => {
    const f = make();
    hooked(f); until(f, 'caught', careful);
    f.update(DT, press, ctx);
    expect(f.state).toBe('caught');
    for (let t = 0; t <= CFG.bite.cardDelay; t += DT) f.update(DT, none, ctx);
    f.update(DT, press, ctx);
    expect(f.state).toBe('idle');
  });
});

describe('species', () => {
  it('only offers night fish at night', () => {
    for (let r = 0; r < 1; r += 0.05) {
      expect(pickSpecies(CFG.species, false, () => r).when).not.toBe('night');
      expect(pickSpecies(CFG.species, true, () => r).when).not.toBe('day');
    }
  });

  it('rolls weight and length inside the species range', () => {
    for (const s of CFG.species) for (const r of [0, 0.5, 1]) {
      const f = rollFish(s, () => r);
      expect(f.kg).toBeGreaterThanOrEqual(s.kg[0]);
      expect(f.kg).toBeLessThanOrEqual(s.kg[1]);
      expect(f.cm).toBeLessThanOrEqual(s.cm[1]);
    }
  });
});
