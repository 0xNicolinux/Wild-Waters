// Player movement rules (src/game/player.js). Terrain is a fake: a plane that falls into a lake at x > 10.
import { describe, it, expect } from 'vitest';
import { Player } from '../../../src/game/player.js';
import CFG from '../../../src/data/player.json';

const shore = { heightAt: (x) => (x > 10 ? -(x - 10) * 0.2 : 0.5) };   // 0.45 m deep at x = 12.25
const flat = { heightAt: () => 0 };
const run = (p, secs, wish, yaw = 0, fast = false) => { for (let t = 0; t < secs; t += 1 / 60) p.update(1 / 60, wish, fast, yaw); };

describe('Player', () => {
  it('walks forward relative to the camera at walk speed', () => {
    const p = new Player(flat, CFG, 0, 0);
    run(p, 2, { x: 0, z: 1 });
    expect(p.speed).toBeCloseTo(CFG.walkSpeed, 1);
    expect(p.pos.z).toBeGreaterThan(CFG.walkSpeed * 1.5);
    expect(Math.abs(p.pos.x)).toBeLessThan(1e-6);
  });

  it('runs faster with run held', () => {
    const p = new Player(flat, CFG, 0, 0);
    run(p, 2, { x: 0, z: 1 }, 0, true);
    expect(p.speed).toBeCloseTo(CFG.runSpeed, 1);
  });

  it('turns the camera heading into world direction', () => {
    const p = new Player(flat, CFG, 0, 0);
    run(p, 1, { x: 0, z: 1 }, Math.PI / 2);          // camera looking along +x
    expect(p.pos.x).toBeGreaterThan(1);
    expect(Math.abs(p.pos.z)).toBeLessThan(1e-6);
    expect(p.yaw).toBeCloseTo(Math.PI / 2, 1);
  });

  it('wades into the shallows but never deeper than maxWadeDepth', () => {
    const p = new Player(shore, CFG, 9, 0);
    run(p, 20, { x: 0, z: 1 }, Math.PI / 2, true);
    expect(p.depthAt(p.pos.x, p.pos.z)).toBeLessThanOrEqual(CFG.maxWadeDepth);
    expect(p.pos.x).toBeGreaterThan(11);
  });

  it('jumps once from the ground and lands back on it', () => {
    const p = new Player(flat, CFG, 0, 0);
    p.update(1 / 60, { x: 0, z: 0 }, false, 0, true);
    expect(p.air).toBe(true);
    let top = 0, frames = 0;
    while (p.air && frames++ < 200) { p.update(1 / 60, { x: 0, z: 0 }, false, 0, true && frames < 10); top = Math.max(top, p.pos.y); }
    expect(top).toBeGreaterThan(0.5);
    expect(p.pos.y).toBe(0);
    expect(p.air).toBe(false);
  });

  it('stands on the terrain', () => {
    const p = new Player(shore, CFG, 5, 0);
    expect(p.pos.y).toBe(0.5);
  });
});
