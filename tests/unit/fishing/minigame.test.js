// Catch minigame rules (src/game/minigame.js).
import { describe, it, expect } from 'vitest';
import { Minigame } from '../../../src/game/minigame.js';
import CFG from '../../../src/data/fishing.json';

const C = CFG.minigame;
const DT = 1 / 60;
const species = (id) => CFG.species.find((s) => s.id === id);
/** deterministic 0..1 sequence */
const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const bot = (g) => g.fish > g.bar + g.barSize / 2 + g.barVel * 0.25;
function run(g, held) {
  for (let i = 0; i < 3600 && !g.result; i++) g.update(DT, held(g));
  return g.result;
}
const winRate = (id, level) => {
  let n = 0;
  for (let seed = 1; seed <= 40; seed++) if (run(new Minigame(C, species(id), level, seeded(seed * 977)), bot) === 'caught') n++;
  return n / 40;
};

describe('catch bar', () => {
  it('rises while held and falls when released, inside the track', () => {
    const g = new Minigame(C, species('lambari'), 0, seeded(1));
    for (let i = 0; i < 20; i++) g.update(DT, true);
    const up = g.bar;
    expect(up).toBeGreaterThan(0);
    for (let i = 0; i < 120; i++) g.update(DT, false);
    expect(g.bar).toBeLessThan(up);
    expect(g.bar).toBeGreaterThanOrEqual(0);
  });

  it('grows with the fishing level', () => {
    const s = species('lambari');
    expect(new Minigame(C, s, 10).barSize).toBeGreaterThan(new Minigame(C, s, 0).barSize);
  });
});

describe('difficulty', () => {
  it('lets a player who follows the fish catch the common ones', () => {
    expect(winRate('lambari', 0)).toBeGreaterThanOrEqual(0.95);
    expect(winRate('truta', 0)).toBeGreaterThanOrEqual(0.8);
  });

  it('makes the legendary harder than the common fish, and easier with levels', () => {
    expect(winRate('lua', 0)).toBeLessThan(winRate('lambari', 0) + 0.001);
    expect(winRate('lua', 10)).toBeGreaterThanOrEqual(winRate('lua', 0));
  });
});

describe('treasure and perfect', () => {
  it('grabs the chest when the bar stays on it', () => {
    const always = { ...C, chest: { ...C.chest, chance: 1 } };
    const g = new Minigame(always, species('lambari'), 0, seeded(3));
    let got = false;
    for (let i = 0; i < 600 && !got; i++) {
      g.progress = 0.5;                                   // keep the fish on the line
      const at = g.chest?.y ?? g.fish;
      got = g.update(DT, at > g.bar + g.barSize / 2 + g.barVel * 0.25).includes('chest');
    }
    expect(got).toBe(true);
  });

  it('is no longer perfect once the fish leaves the bar', () => {
    const g = new Minigame(C, species('truta'), 0, seeded(5));
    run(g, () => false);
    expect(g.perfect).toBe(false);
  });
});

describe('treasure chest (appears near the fish, shows, expires)', () => {
  const always = { ...C, chest: { ...C.chest, chance: 1 } };
  const hold = (g, until) => {
    const ev = [];
    for (let i = 0; i < 1200 && !until(g, ev); i++) { g.progress = 0.5; ev.push(...g.update(DT, false)); }
    return ev;
  };

  it('appears within reach of the fish, so a short detour grabs it', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const g = new Minigame(always, species('lambari'), 0, seeded(seed * 131));
      let fishAt = null;
      hold(g, (m) => { if (m.chest && fishAt === null) fishAt = m.fish; return !!m.chest; });
      expect(g.chest, `seed ${seed}`).not.toBeNull();
      const gap = Math.abs(g.chest.y - fishAt);
      expect(gap).toBeGreaterThanOrEqual(C.chest.near[0] - 0.05);
      expect(gap).toBeLessThanOrEqual(C.chest.near[1] + 0.05);
    }
  });

  it('announces itself and, if ignored, is lost after its time', () => {
    const g = new Minigame(always, species('lambari'), 0, seeded(7));
    const ev = hold(g, (m) => m.time > C.chest.appear[1] + C.chest.life + 0.5);
    expect(ev).toContain('chestShow');
    expect(ev).toContain('chestLost');
    expect(g.chest).toBeNull();
    expect(g.gotChest).toBe(false);
    expect(g.chestLost).toBe(true);
  });

  it('shows only once per fight', () => {
    const g = new Minigame(always, species('lambari'), 0, seeded(9));
    const ev = hold(g, (m) => m.time > 15);
    expect(ev.filter((e) => e === 'chestShow')).toHaveLength(1);
  });
});

describe('fixed-step replays', () => {
  function replay(intervals) {
    const g = new Minigame({ ...C, chest: { ...C.chest, chance: 1 } }, species('truta'), 0, seeded(78));
    const events = [];
    // All times in milliseconds. Several taps fit inside a single slow frame.
    const changes = [7, 24, 39, 55, 317, 479, 1040, 1090, 2222, 2317, 2789, 2890];
    let held = false, t = 0;
    for (let i = 0; !g.result && t < 60000; i++) {
      const dt = intervals[i % intervals.length];
      t += dt;
      const edges = [];
      while (changes.length && changes[0] <= t) {
        held = !held;
        edges.push({ age: (t - changes.shift()) / 1000, held });
      }
      events.push(...g.update(dt / 1000, held, edges));
    }
    return { result: g.result, time: g.time, bar: g.bar, fish: g.fish, events };
  }

  it('preserves timing, motion and events through jitter, pauses and multiple clicks', () => {
    const reference = replay([1000 / 120]);
    expect(reference.result).toBeTruthy();
    for (const intervals of [[1000 / 30], [1000 / 60], [1000 / 144], [4, 0, 7, 98, 13, 22]]) {
      expect(replay(intervals)).toEqual(reference);
    }
  });

  it('registers a tap entirely between draws and retains the partial tick', () => {
    const g = new Minigame(C, species('lambari'), 0, seeded(1));
    g.update(0.006, false, [{ age: 0.004, held: true }, { age: 0.001, held: false }]);
    expect(g.time).toBe(0);
    g.update(0, false);
    g.update(0.003, false);
    expect(g.bar).toBeGreaterThan(0);
    expect(g.time).toBe(1 / 120);
  });

  it('stops immediately at a win without repeating rewards', () => {
    const g = new Minigame(C, species('lambari'), 0, seeded(1));
    g.progress = 0.999999;
    g.update(0.1, false);
    expect(g.result).toBe('caught');
    expect(g.update(0.1, true)).toEqual([]);
    expect(g.time).toBe(1 / 120);
  });
});
