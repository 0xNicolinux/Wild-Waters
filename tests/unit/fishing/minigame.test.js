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
