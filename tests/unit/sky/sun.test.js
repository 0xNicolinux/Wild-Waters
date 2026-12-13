import { describe, it, expect } from 'vitest';
import { TimeOfDay } from '../../../src/render/timeOfDay.js';

const elevation = (h) => Math.asin(new TimeOfDay(h).sun(h).y) * 180 / Math.PI;

describe('sun path', () => {
  it('clears the low mountains soon after 6h and before 18h', () => {
    expect(elevation(6.5)).toBeGreaterThan(9);
    expect(elevation(17.5)).toBeGreaterThan(9);
  });
  it('stays low enough at noon to be looked at', () => expect(elevation(12)).toBeLessThan(45));
  it('rises in the east and is down at night', () => {
    expect(new TimeOfDay(6).sun(6).x).toBeGreaterThan(0.8);
    expect(elevation(0)).toBeLessThan(-20);
  });
});

describe('moon path', () => {
  const moon = (h) => new TimeOfDay(h).sun((h + 12) % 24);
  it('crosses the sky through the night', () => {
    expect(moon(19).x).toBeGreaterThan(0.6);
    expect(Math.abs(moon(0).x)).toBeLessThan(0.1);
    expect(moon(5).x).toBeLessThan(-0.6);
  });
});
