import { describe, it, expect } from 'vitest';
import { legScale, strideAt } from '../../../src/character/mocap.js';

// the old fisher the clips were baked for: hips 0.70 over the root, ankle 0.10 (leg 0.60)
const BAKED_LEG = 0.6;
const CLIPS = { walk: { stride: 1.0 }, run: { stride: 2.0 } };

describe('mocap clips on a body of another size', () => {
  it('is 1 on the body the clips were baked for', () => {
    expect(legScale(0.7, 0.1, BAKED_LEG)).toBeCloseTo(1);
  });

  it('grows with the leg, not with the height of the hips alone', () => {
    // the MPFB fisher: hips 1.009, ankle 0.066 -> leg 0.943
    expect(legScale(1.009, 0.066, BAKED_LEG)).toBeCloseTo(0.943 / 0.6);
  });

  it('falls back to 1 when the measure is missing or broken', () => {
    expect(legScale(1, 0.1, 0)).toBe(1);
    expect(legScale(0.1, 0.2, BAKED_LEG)).toBe(1);
  });

  it('blends the stride from walk to run and scales it', () => {
    expect(strideAt(CLIPS, 0, 1.5)).toBeCloseTo(1.5);
    expect(strideAt(CLIPS, 1, 1.5)).toBeCloseTo(3);
    expect(strideAt(CLIPS, 0.5, 1)).toBeCloseTo(1.5);
  });

  it('a longer stride means fewer cycles for the same ground', () => {
    const ground = 2.1;                                  // one second of walking
    expect(ground / strideAt(CLIPS, 0, 1.57)).toBeLessThan(ground / strideAt(CLIPS, 0, 1));
  });
});

describe('stride fit per clip', () => {
  it('corrects walk and run separately before the body scale', () => {
    const fit = { walk: 0.5, run: 2 };
    expect(strideAt(CLIPS, 0, 1, fit)).toBeCloseTo(0.5);
    expect(strideAt(CLIPS, 1, 1, fit)).toBeCloseTo(4);
    expect(strideAt(CLIPS, 1, 1.5, fit)).toBeCloseTo(6);
  });

  it('without a fit is the plain blended stride', () => {
    expect(strideAt(CLIPS, 0.5, 1)).toBeCloseTo(strideAt(CLIPS, 0.5, 1, { walk: 1, run: 1 }));
  });
});
