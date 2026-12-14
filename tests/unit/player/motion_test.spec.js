import { describe, it, expect } from 'vitest';
import CFG from '../../../src/data/animation.json';
import { BODY, idlePose, gaitPose, airPose, kneelPose, swimPose, mixPose, cadence } from '../../../src/character/motion.js';

const C = CFG.motion;
// measures of the fisherman's skeleton (fisher3_m.glb, identity-rest T)
const BODY_M = { thigh: 0.46, shin: 0.44, leg: 0.9, ankle: 0.08, hipY: 1.01, hipJoint: 0.94, hipW: 0.1, foot: 0.14 };
const finite = (p) => BODY.every((n) => p.rot[n].every(Number.isFinite)) && p.hips.every(Number.isFinite);

const frac = (v) => v - Math.floor(v);
/** is foot i (0 left) on the ground at this phase: the left foot lands at phase 0, the right half a cycle later */
const down = (phase, i, gait) => frac(phase + i * 0.5) < gait.duty;

/** speed of each planted foot against the body, over one cycle (m/s) */
function plantedSpeed(speed, run) {
  const gait = run ? C.run : C.walk, f = cadence(C, speed, run, BODY_M.leg), dt = 1 / (600 * f), out = [];
  for (let k = 0; k < 600; k++) {
    const pa = k / 600, pb = (k + 1) / 600;
    const a = gaitPose(C, { phase: pa, speed, run, lean: 0 }, BODY_M), b = gaitPose(C, { phase: pb, speed, run, lean: 0 }, BODY_M);
    for (const i of [0, 1]) if (down(pa, i, gait) && down(pb, i, gait)) out.push((b.feet[i][2] - a.feet[i][2]) / dt);
  }
  return out;
}

describe('hand-written motion', () => {
  it('gives finite angles to every joint in every pose', () => {
    for (const p of [idlePose(C, 3.1, BODY_M), gaitPose(C, { phase: 0.3, speed: 2, run: 0, lean: 0 }, BODY_M),
      gaitPose(C, { phase: 0.8, speed: 5, run: 1, lean: 0.1 }, BODY_M), airPose(C, 0.2), kneelPose(C, 2, BODY_M),
      swimPose(C, 1, 0.4, 0), swimPose(C, 1, 0.4, 1)]) expect(finite(p)).toBe(true);
  });
  it('moves a planted foot back at the walking speed so it does not skate', () => {
    const v = plantedSpeed(2, 0);
    expect(v.length).toBeGreaterThan(100);
    for (const s of v) expect(s).toBeCloseTo(-2, 1);
  });
  it('moves a planted foot back at the running speed', () => {
    for (const s of plantedSpeed(4.5, 1)) expect(s).toBeCloseTo(-4.5, 1);
  });
  it('has both feet down at times walking and never running', () => {
    const both = (gait) => {
      let n = 0;
      for (let k = 0; k < 200; k++) if (down(k / 200, 0, gait) && down(k / 200, 1, gait)) n++;
      return n;
    };
    expect(both(C.walk)).toBeGreaterThan(0);
    expect(both(C.run)).toBe(0);
  });
  it('swings the arms against the legs', () => {
    // the left foot lands ahead at phase 0: the left arm is back (+x), the right arm forward (-x)
    const p = gaitPose(C, { phase: 0, speed: 2, run: 0, lean: 0 }, BODY_M);
    expect(p.feet[0][2]).toBeGreaterThan(p.feet[1][2]);
    expect(p.rot.LeftArm[0]).toBeGreaterThan(0);
    expect(p.rot.RightArm[0]).toBeLessThan(0);
  });
  it('takes steps more often running than walking, and less often with longer legs', () => {
    expect(cadence(C, 4.5, 1, 0.9)).toBeGreaterThan(cadence(C, 2, 0, 0.9));
    expect(cadence(C, 2, 0, 1.0)).toBeLessThan(cadence(C, 2, 0, 0.8));
  });
  it('kneels with the hips lower than standing', () => {
    expect(kneelPose(C, 0, BODY_M).hips[1]).toBeLessThan(-0.3);
  });
  it('mixes poses in between and keeps the ends', () => {
    const a = idlePose(C, 0, BODY_M), b = kneelPose(C, 0, BODY_M);
    expect(mixPose(a, b, 0)).toBe(a);
    expect(mixPose(a, b, 0.5).hips[1]).toBeCloseTo((a.hips[1] + b.hips[1]) / 2, 5);
  });
});
