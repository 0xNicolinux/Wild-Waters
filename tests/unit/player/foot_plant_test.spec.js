import { describe, it, expect } from 'vitest';
import { plant } from '../../../src/character/ik.js';

describe('feet on uneven ground', () => {
  it('changes nothing on flat ground', () => {
    const p = plant(10, [10, 10], 0.3);
    expect(p.drop).toBe(0);
    expect(p.lifts.every((l) => l === 0)).toBe(true);
  });

  it('drops the hips for the foot standing lower, lifts the higher one', () => {
    const p = plant(10, [10.12, 9.9], 0.3);
    expect(p.drop).toBeCloseTo(-0.1);
    expect(p.lifts[0]).toBeCloseTo(0.12);
    expect(p.lifts[1]).toBeCloseTo(-0.1);
  });

  it('never raises the hips when both feet stand higher', () => {
    expect(plant(10, [10.1, 10.05], 0.3).drop).toBe(0);
  });

  it('a cliff edge is limited to what the legs can absorb', () => {
    const p = plant(10, [10, 7], 0.3);
    expect(p.lifts[1]).toBeCloseTo(-0.3);
    expect(p.drop).toBeCloseTo(-0.3);
  });
});
