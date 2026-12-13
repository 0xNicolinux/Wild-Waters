import { describe, it, expect } from 'vitest';
import { Boat, hullHalf, oarPose } from '../../../src/game/boat.js';
import CFG from '../../../src/data/boat.json';

const cfg = { ...CFG, dock: { x: 0, z: 0, yaw: 0 } };
const lake = () => true;
const shore = (x, z) => z < 10;                       // land from z = 10 on
const run = (boat, seconds, input) => { for (let t = 0; t < seconds; t += 1 / 60) boat.update(1 / 60, input); };

describe('boat', () => {
  it('rows forward along its heading and glides on after the oars stop', () => {
    const b = new Boat(cfg, lake);
    run(b, 5, { forward: 1, turn: 0 });
    expect(b.z).toBeGreaterThan(5);
    expect(Math.abs(b.x)).toBeLessThan(0.01);
    const z = b.z;
    run(b, 1, { forward: 0, turn: 0 });
    expect(b.z).toBeGreaterThan(z);
    run(b, 30, { forward: 0, turn: 0 });
    expect(Math.abs(b.speed)).toBeLessThan(0.01);
  });

  it('comes to rest much sooner when the rod is out', () => {
    const glide = new Boat(cfg, lake), held = new Boat(cfg, lake);
    for (const b of [glide, held]) run(b, 4, { forward: 1, turn: 0 });
    run(glide, 2, { forward: 0, turn: 0 });
    run(held, 2, { forward: 0, turn: 0, hold: true });
    expect(held.speed).toBeLessThan(glide.speed / 3);
  });

  it('turns to the right with D', () => {
    const b = new Boat(cfg, lake);
    run(b, 2, { forward: 0, turn: 1 });
    expect(b.yaw).toBeLessThan(0);                    // facing +z, right is -x
    expect(b.effort.right).toBeGreaterThan(0);
    expect(b.effort.left).toBeLessThan(0);
  });

  it('stops at the shore and can be backed off again', () => {
    const b = new Boat(cfg, shore);
    run(b, 20, { forward: 1, turn: 0 });
    const bow = b.z + cfg.hull.length / 2;
    expect(bow).toBeLessThan(10.01);
    expect(bow).toBeGreaterThan(9);
    run(b, 3, { forward: -1, turn: 0 });
    expect(b.z + cfg.hull.length / 2).toBeLessThan(bow - 0.5);
  });

  it('finds the nearest open water to moor in', () => {
    const b = new Boat(cfg, shore);
    expect(b.moorNear(0, 14)).toBe(true);
    expect(b.z).toBeLessThan(10);
    expect(new Boat(cfg, () => false).moorNear(0, 0)).toBe(false);
  });

  it('steps out onto land beside the hull, not into deep water', () => {
    const b = new Boat(cfg, lake);
    expect(b.landing(() => -3)).toBeNull();
    const spot = b.landing((x) => (x > 1.5 ? 0.4 : -3));
    expect(spot.x).toBeGreaterThan(1.5);
  });

  it('measures the distance to the keel line', () => {
    const b = new Boat(cfg, lake);
    expect(b.distance(0, 1)).toBeCloseTo(0);
    expect(b.distance(2, 0)).toBeCloseTo(2);
  });

  it('keeps the blades in the water only while pulling', () => {
    const pull = oarPose(cfg.stroke, 0.25, 1), back = oarPose(cfg.stroke, 0.75, 1), rest = oarPose(cfg.stroke, 0.25, 0);
    expect(pull.dip).toBeCloseTo(cfg.stroke.dipDrive);
    expect(back.dip).toBeCloseTo(cfg.stroke.dipRecover);
    expect(rest).toEqual({ sweep: 0, dip: cfg.stroke.dipRecover });
    expect(oarPose(cfg.stroke, 0.75, -1).dip).toBeCloseTo(cfg.stroke.dipDrive);
  });

  it('has a pointed bow and a flat stern', () => {
    expect(hullHalf(1)).toBe(0);
    expect(hullHalf(-1)).toBeGreaterThan(0.5);
    expect(hullHalf(0)).toBe(1);
  });
});
