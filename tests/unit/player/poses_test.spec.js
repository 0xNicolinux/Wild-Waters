import { describe, it, expect } from 'vitest';
import { pose, JOINTS } from '../../../src/character/poses.js';
import CFG from '../../../src/data/animation.json';

const still = { t: 0, phase: 0, move: 0, run: 0, state: 'idle', charge: 0, since: 0, reeling: false, camp: 'free' };
const at = (s) => pose(CFG, { ...still, ...s });

describe('fisher poses', () => {
  it('gives finite angles to every joint in every state', () => {
    for (const state of ['idle', 'charging', 'flying', 'waiting', 'bite', 'minigame', 'caught']) {
      for (const camp of ['free', 'building', 'sitting']) {
        const out = at({ state, camp, t: 3.7, since: 0.2, charge: 0.5, reeling: true });
        for (const n of JOINTS) expect(out.joints[n].every(Number.isFinite)).toBe(true);
      }
    }
  });
  it('swings the legs opposite ways and the free arm against its leg', () => {
    const w = at({ move: 1, phase: Math.PI / 2 }).joints;
    expect(w.LeftUpLeg[0]).toBeLessThan(0);
    expect(w.RightUpLeg[0]).toBeGreaterThan(0);
    expect(w.LeftArm[0]).toBeGreaterThan(0);
  });
  it('only ever bends a knee backwards', () => {
    for (let phase = 0; phase < 7; phase += 0.3) {
      const w = at({ move: 1, run: 1, phase }).joints;
      expect(Math.min(w.LeftLeg[0], w.RightLeg[0])).toBeGreaterThanOrEqual(0);
    }
  });
  it('takes longer, higher steps when running', () => {
    const walk = at({ move: 1, phase: Math.PI / 2 }).joints, run = at({ move: 1, run: 1, phase: Math.PI / 2 }).joints;
    expect(Math.abs(run.LeftUpLeg[0])).toBeGreaterThan(Math.abs(walk.LeftUpLeg[0]));
  });
});
