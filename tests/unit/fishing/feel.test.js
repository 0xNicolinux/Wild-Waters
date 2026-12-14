import { describe, it, expect } from 'vitest';
import { Feel } from '../../../src/game/feel.js';
import CFG from '../../../src/data/fishing.json';

const still = () => 1;

describe('fight feel', () => {
  it('jolts harder for a heavier fish and dies away', () => {
    const light = new Feel(CFG.feel, still), heavy = new Feel(CFG.feel, still);
    light.kick('run', 0.6); heavy.kick('run', 1.6);
    expect(heavy.update(0.01, true).x).toBeGreaterThan(light.update(0.01, true).x);
    expect(heavy.update(5, false).x).toBe(0);
  });

  it('leans in while the fish is on and backs off after', () => {
    const f = new Feel(CFG.feel, still);
    for (let i = 0; i < 120; i++) f.update(1 / 60, true);
    expect(f.zoom).toBeCloseTo(CFG.feel.zoom, 1);
    for (let i = 0; i < 180; i++) f.update(1 / 60, false);
    expect(f.zoom).toBeCloseTo(0, 1);
  });
});
