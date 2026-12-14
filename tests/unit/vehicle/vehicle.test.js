import { describe, it, expect } from 'vitest';
import { Vehicle, nearestVehicle } from '../../../src/game/vehicle.js';
import CFG from '../../../src/data/vehicles.json';
import { Progress } from '../../../src/game/progress.js';
import SHOP from '../../../src/data/shop.json';
import BAITS from '../../../src/data/baits.json';
import ITEMS from '../../../src/data/inventory.json';

const def = (id) => CFG.list.find((d) => d.id === id);
const flat = { heightAt: () => 1 };
const make = (id = 'car') => { const v = new Vehicle(def(id), CFG); v.x = 0; v.z = 0; v.yaw = 0; return v; };
const drive = (v, seconds, input, world = flat) => { for (let t = 0; t < seconds; t += 1 / 60) v.update(1 / 60, { forward: 0, turn: 0, ...input }, world); };

describe('land vehicles', () => {
  it('reach their own top speed, each faster than the last', () => {
    const tops = ['bicycle', 'motorcycle', 'car'].map((id) => { const v = make(id); drive(v, 12, { forward: 1 }); return v.speed; });
    expect(tops).toEqual([def('bicycle').speed, def('motorcycle').speed, def('car').speed]);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  });
  it('cost more the faster they go', () => {
    expect(def('bicycle').price).toBeLessThan(def('motorcycle').price);
    expect(def('motorcycle').price).toBeLessThan(def('car').price);
  });
  it('turn only while rolling, to the rider\'s right on turn +1', () => {
    const still = make(); drive(still, 1, { turn: 1 });
    expect(still.yaw).toBe(0);
    const v = make(); drive(v, 2, { forward: 1, turn: 1 });
    expect(v.x).toBeLessThan(0);                       // heading +z, the right hand side is -x
  });
  it('turn the pedals forward going ahead, backward in reverse, and not at all braking or coasting', () => {
    const v = make('bicycle'); drive(v, 3, { forward: 1 });
    const ahead = v.pedalled;
    expect(ahead).toBeGreaterThan(0);
    drive(v, 0.3, {}); drive(v, 0.3, { forward: -1 });             // coasting, then braking
    expect(v.pedalled).toBe(ahead);
    drive(v, 4, { forward: -1 });                                  // now backing up
    expect(v.speed).toBeLessThan(0);
    expect(v.pedalled).toBeLessThan(ahead);
  });
  it('make a bicycle the rider\'s legs reach: the lowest pedal within a leg of the hip', () => {
    const d = def('bicycle'), k = d.scale, LEG = 0.56, ANKLE = 0.09, JOINT = 0.04;
    const hip = { y: d.seat.y * k + d.rider.hipsAboveSeat - JOINT, z: d.seat.z * k };
    for (let a = 0; a < 6.3; a += 0.3) {
      const y = (d.crank.y + d.crank.radius * Math.cos(a)) * k + ANKLE, z = (d.crank.z + d.crank.radius * Math.sin(a)) * k;
      expect(Math.hypot(hip.y - y, hip.z - z)).toBeLessThan(LEG);
    }
  });
  it('lie over on a side slope, the car by its four wheels', () => {
    const slope = { heightAt: (x) => 1 + x * 0.3 };                // higher to the left (+x, heading +z)
    const car = make(); car.settle(slope.heightAt);
    expect(car.tilt).toBeCloseTo(Math.atan(0.3), 3);
    const bike = make('bicycle'); bike.settle(slope.heightAt);
    expect(bike.tilt).toBe(0);                                     // two wheels in line stay upright
  });
  it('stop at the water and at a bank too steep', () => {
    const lake = { heightAt: (x, z) => (z > 10 ? -1 : 1) };
    const v = make(); drive(v, 8, { forward: 1 }, lake);
    expect(v.z).toBeLessThan(10); expect(v.speed).toBe(0);
    const wall = { heightAt: (x, z) => Math.max(0, z - 10) * 3 };
    const w = make(); drive(w, 8, { forward: 1 }, wall);
    expect(w.z).toBeLessThan(10);
  });
  it('lose speed against something solid', () => {
    const blocked = { heightAt: () => 1, move: (x, z) => [x, z] };
    const v = make(); v.speed = 10; drive(v, 0.5, { forward: 1 }, blocked);
    expect(v.z).toBe(0); expect(v.speed).toBeLessThan(1);
  });
  it('let the rider down on dry ground beside them, or not at all', () => {
    const v = make();
    expect(v.dismount(flat).x).toBeGreaterThan(v.def.radius);
    expect(v.dismount({ heightAt: (x) => (x > 0 ? -2 : 1) }).x).toBeLessThan(0);
    expect(v.dismount({ heightAt: () => -2 })).toBeNull();
  });
  it('are mounted only from close by', () => {
    const v = make();
    expect(nearestVehicle([v], 1, 0)).toBe(v);
    expect(nearestVehicle([v], 30, 0)).toBeNull();
  });
  it('keep camp upgrades bought at the market', () => {
    const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const wallet = { coins: 300, spend(n) { if (n > this.coins) return false; this.coins -= n; return true; } };
    const p = new Progress(storage, SHOP, BAITS, ITEMS);
    expect(p.buyCampUpgrade(wallet, { id: 'lights', price: 250 })).toBe(true);
    expect(p.buyCampUpgrade(wallet, { id: 'cabin', price: 2200 })).toBe(false);
    expect([...new Progress(storage, SHOP, BAITS, ITEMS).campUpgrades]).toEqual(['lights']);
  });
  it('are bought once and stay bought', () => {
    const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const wallet = { coins: 1000, add() {}, spend(n) { if (n > this.coins) return false; this.coins -= n; return true; } };
    const p = new Progress(storage, SHOP, BAITS, ITEMS);
    expect(p.buyVehicle(wallet, def('car'))).toBe(false);
    expect(p.buyVehicle(wallet, def('bicycle'))).toBe(true);
    expect(p.buyVehicle(wallet, def('bicycle'))).toBe(false);
    expect(new Progress(storage, SHOP, BAITS, ITEMS).vehicles.has('bicycle')).toBe(true);
  });
});
