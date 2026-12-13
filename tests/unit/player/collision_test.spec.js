import { describe, it, expect } from 'vitest';
import { Solids, pushOut, plantShapes } from '../../../src/game/collision.js';

const world = (...shapes) => { const s = new Solids(); shapes.forEach((q) => s.add(q)); return s; };

describe('solid shapes', () => {
  it('stops a walker at a wall, however big the step', () => {
    const s = world({ x: 0, z: 0, hw: 3, hd: 2, yaw: 0 });
    const [x, z] = s.move(0, -6, 0, 6, 0.4);
    expect(x).toBeCloseTo(0);
    expect(z).toBeCloseTo(-2.4);
  });
  it('turns a box with its yaw', () => {
    const b = { x: 0, z: 0, hw: 3, hd: 1, yaw: Math.PI / 2 };
    expect(pushOut(b, 0, 2.5, 0.4)).not.toBeNull();
    expect(pushOut(b, 2.5, 0, 0.4)).toBeNull();
  });
  it('slides round a trunk instead of sticking', () => {
    const s = world({ x: 0, z: 0, r: 1 });
    let x = -3, z = 0.3;
    for (let i = 0; i < 80; i++) [x, z] = s.move(x, z, x + 0.1, z, 0.4);
    expect(x).toBeGreaterThan(1.4);
    expect(Math.hypot(x, z)).toBeGreaterThan(1.39);
  });
  it('lets the walker under a crown but not the camera', () => {
    const s = world({ x: 0, z: 0, r: 3, y0: 2, y1: 8, camOnly: true });
    expect(s.move(-5, 0, 0, 0, 0.4)[0]).toBeCloseTo(0);
    expect(s.reach({ x: -6, y: 4, z: 0 }, { x: 0, y: 4, z: 0 })).toBeLessThan(0.5);
    expect(s.reach({ x: -6, y: 1, z: 0 }, { x: 0, y: 1, z: 0 })).toBe(1);
  });
  it('ignores what has been cleared away', () => {
    const s = world({ x: 0, z: 0, r: 1, alive: () => false });
    expect(s.move(-3, 0, 0, 0, 0.4)[0]).toBeCloseTo(0);
  });
  it('leaves pebbles walkable and lays a log along its yaw', () => {
    expect(plantShapes('rock', 0, 0, 0, 0.7, 0)).toEqual([]);
    const [log] = plantShapes('log', 0, 0, 0, 1, Math.PI / 2);
    expect(log.z).toBeCloseTo(3.4);
    expect(log.z1).toBeCloseTo(-3.2);
  });
});
