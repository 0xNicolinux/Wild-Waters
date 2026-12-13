// Gerstner waves shared by shader and gameplay (src/game/waves.js).
import { describe, it, expect } from 'vitest';
import { waveSet, displace, heightAt, windScale } from '../../../src/game/waves.js';
import CFG from '../../../src/data/water.json';

const set = waveSet(CFG);
const sumAmp = CFG.waves.reduce((s, w) => s + w[2], 0);

describe('waves', () => {
  it('reports the height of the displaced point that lands on the asked position', () => {
    for (const [x, z, t] of [[0, 0, 0], [13.2, -7.5, 4.2], [-200, 310, 99]]) {
      const p = displace(set, x, z, t);
      expect(heightAt(set, p.x, p.z, t)).toBeCloseTo(p.y, 3);
    }
  });

  it('never rises above the sum of the amplitudes', () => {
    for (let i = 0; i < 300; i++) expect(Math.abs(heightAt(set, i * 1.7, i * -0.9, i * 0.13))).toBeLessThanOrEqual(sumAmp + 1e-9);
  });

  it('grows with the wind and stays put on a calm day', () => {
    // a lake: on a calm day only a small share of the waves is left
    expect(windScale(CFG, 1)).toBe(CFG.calm);
    expect(windScale(CFG, 0.5)).toBe(CFG.calm);
    expect(windScale(CFG, 2)).toBeCloseTo(CFG.calm + CFG.windGain, 6);
  });
});
