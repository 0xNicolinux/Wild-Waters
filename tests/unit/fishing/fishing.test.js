// Fishing loop rules (src/game/fishing.js). World is a fake: land for z < 5, a 2 m deep lake beyond.
import { describe, it, expect } from 'vitest';
import { Fishing, pickSpecies, qualityOf, rollFish, fightOf, speciesWeight } from '../../../src/game/fishing.js';
import { fishValue } from '../../../src/game/wallet.js';
import BAITS from '../../../src/data/baits.json';
import ECONOMY from '../../../src/data/economy.json';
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
/** holds while the fish is above where the bar is heading */
const follow = (f) => (f.game && f.game.fish > f.game.bar + f.game.barSize / 2 + f.game.barVel * 0.25 ? hold : none);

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

  it('drops a weak cast close and caps a full one', () => {
    const C = CFG.cast;
    const land = (seconds, tipZ = 1) => {
      const f = make(), c = { ...ctx, tip: { x: 0, y: 2, z: tipZ } };
      // shallow lake starting right at the player, so short casts also land in water
      f.world = { groundAt: () => -2, waterAt: () => 0 };
      cast(f, seconds, c); until(f, 'waiting', () => none, c);
      return f.bob.z;
    };
    expect(land(0)).toBeCloseTo(C.minDistance, 0);
    expect(land(C.chargeTime)).toBeCloseTo(C.maxDistance, 0);
    expect(land(C.chargeTime, -1)).toBeCloseTo(C.maxDistance, 0);   // rod tip behind the head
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
    expect(f.state).toBe('minigame');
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

describe('catch', () => {
  it('lands the fish when the bar follows it', () => {
    const f = make();
    hooked(f);
    expect(until(f, 'caught', follow)).toContain('caught');
    expect(f.fish.kg).toBeGreaterThan(0);
    expect(f.fish.first).toBe(true);
    expect(f.xp).toBeGreaterThan(0);
  });

  it('loses the fish when the bar is left alone', () => {
    const strong = { ...CFG, species: CFG.species.filter((s) => s.id === 'truta') };
    const f = new Fishing(strong, world, () => 0.5);
    hooked(f);
    expect(until(f, 'idle')).toContain('escaped');
  });

  it('counts the first catch of a species only once', () => {
    const f = make();
    hooked(f); until(f, 'caught', follow);
    for (let t = 0; t <= CFG.bite.cardDelay; t += DT) f.update(DT, none, ctx);
    f.update(DT, press, ctx);
    hooked(f); until(f, 'caught', follow);
    expect(f.fish.first).toBe(false);
  });

  it('keeps the catch card open until a click after the delay', () => {
    const f = make();
    hooked(f); until(f, 'caught', follow);
    f.update(DT, press, ctx);
    expect(f.state).toBe('caught');
    for (let t = 0; t <= CFG.bite.cardDelay; t += DT) f.update(DT, none, ctx);
    f.update(DT, press, ctx);
    expect(f.state).toBe('idle');
  });
});

describe('progression', () => {
  it('rates quality by size alone', () => {
    const [a, b, c] = CFG.quality.cuts;
    expect(qualityOf(a - 0.01, CFG.quality.cuts)).toBe(0);
    expect(qualityOf(a, CFG.quality.cuts)).toBe(1);
    expect(qualityOf(b, CFG.quality.cuts)).toBe(2);
    expect(qualityOf(c, CFG.quality.cuts)).toBe(3);
  });

  it('makes a heavier fish of a kind harder, longer and better paid', () => {
    const s = CFG.species.find((x) => x.id === 'tucunare');
    const small = fightOf(CFG.fight, s, s.kg[0], 0), big = fightOf(CFG.fight, s, s.kg[1], 1);
    expect(big.difficulty).toBeGreaterThan(small.difficulty + 20);
    expect(big.stamina).toBeGreaterThan(small.stamina);
    expect(big.weightClass).toBeGreaterThan(small.weightClass);
    const paid = (f) => fishValue(ECONOMY, { species: s, kg: 3, quality: 1, ...f });
    expect(paid(big)).toBeGreaterThan(paid(small));
  });

  it('measures a longer shore distance further out', () => {
    const f = make();
    expect(f.shoreDistance(0, 30)).toBeGreaterThan(f.shoreDistance(0, 8));
  });

  it('levels up with experience and casts further', () => {
    const near = make(), far = make();
    far.xp = CFG.levels[9];
    expect(far.level).toBe(10);
    cast(near); cast(far);
    until(near, 'waiting'); until(far, 'waiting');
    expect(far.bob.z).toBeGreaterThan(near.bob.z);
  });

  it('bites sooner when the float lands in the bubbles', () => {
    const wait = (bubbles) => {
      const f = make();
      cast(f); until(f, 'waiting');
      const at = { x: f.bob.x, z: f.bob.z };
      const g = make();
      if (bubbles) { g.bubbles = at; g._bubbleT = 60; }
      cast(g); until(g, 'waiting');
      let n = 0;
      while (g.state === 'waiting') { g.update(DT, none, ctx); n++; }
      return n;
    };
    expect(wait(true)).toBeLessThan(wait(false));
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

describe('casting onto a school', () => {
  const species = CFG.species.find((s) => s.id === 'traira');
  const over = (found) => new Fishing(CFG, { ...world, schoolAt: () => found }, () => 0.5);
  const waitFor = (f) => { cast(f); until(f, 'waiting'); const wait = f._t - CFG.bite.approach; until(f, 'bite'); return wait; };

  it('bites sooner and is the fish that swims there', () => {
    const plain = over(null), on = over(species);
    const slow = waitFor(plain), fast = waitFor(on);
    expect(fast).toBeCloseTo(slow / CFG.school.speedup, 6);
    expect(on.fish.species.id).toBe('traira');
  });

  it('means nothing with a bait that species never takes', () => {
    const f = over(species);
    f.bait = { likes: { traira: 0 }, other: 1 };
    waitFor(f);
    expect(f.fish.species.id).not.toBe('traira');
  });
});

describe('the fish coming to the float', () => {
  it('is settled before the bite and is the one that bites', () => {
    const f = make();
    cast(f); until(f, 'waiting');
    expect(f.approach).toBe(0);
    let seen = null;
    for (let i = 0; i < 2000 && f.state === 'waiting'; i++) {
      f.update(0.02, { pressed: false, held: false, released: false, wheel: 0 }, { tip: { x: 0, y: 2, z: 1 }, player: { x: 0, z: 0 }, yaw: 0, night: false, rain: 0 });
      if (f.fish && !seen) seen = f.fish;
      if (f.state === 'waiting' && seen) expect(f.approach).toBeGreaterThanOrEqual(0);
    }
    expect(f.state).toBe('bite');
    expect(f.fish).toBe(seen);
  });
});

describe('bait and the coming fish', () => {
  it('a better bait brings rarer and bigger fish', () => {
    const [plain, live] = ['massa', 'peixinho'].map((id) => BAITS.list.find((b) => b.id === id));
    const rare = CFG.species.find((s) => s.rarity === 'Raro'), common = CFG.species.find((s) => s.id === 'truta');
    const share = (b) => speciesWeight(rare, { ...b, likes: {} }) / speciesWeight(common, { ...b, likes: {} });
    expect(share(live)).toBeGreaterThan(share(plain) * 2);
    expect(live.sizeBonus).toBeGreaterThan(plain.sizeBonus);
  });

  it('gives the fish its whole approach, however keen the bite', () => {
    const f = new Fishing({ ...CFG, bite: { ...CFG.bite, wait: [0.1, 0.2] } }, world, () => 0.5);
    cast(f); until(f, 'waiting');
    let seen = 0;
    while (f.state === 'waiting' && !f.fish) f.update(DT, none, ctx);
    for (; f.state === 'waiting'; seen += DT) f.update(DT, none, ctx);
    expect(seen).toBeGreaterThanOrEqual(CFG.bite.approach - 0.1);
  });
});

it('keeps ambient randomness separate and forwards taps within a fight frame', () => {
  const f = new Fishing(CFG, world, () => 0.5, () => 0.99);
  hooked(f);
  expect(f.game.rand()).toBe(0.99);
  f.update(0.04, { ...none, pressed: true, released: true, edges: [
    { age: 0.038, held: true }, { age: 0.009, held: false },
  ] }, ctx);
  expect(f.game.bar).toBeGreaterThan(0);
});
