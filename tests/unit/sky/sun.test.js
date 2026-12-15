import { describe, it, expect } from 'vitest';
import { TimeOfDay } from '../../../src/render/timeOfDay.js';
import { G } from '../../../src/render/common.js';
import { AIRU } from '../../../src/render/air.js';
import { SKYU } from '../../../src/render/sky.js';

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

describe('lake light', () => {
  function sample(hour, overcast = 0, rain = 0) {
    const tod = new TimeOfDay(hour);
    tod.overcast = overcast;
    const oldRain = G.uRain.value;
    G.uRain.value = rain;
    tod.update(0);
    G.uRain.value = oldRain;
    return {
      mist: AIRU.uLakeMist.value,
      afterglow: SKYU.uAfterglow.value.clone(),
      direct: G.uSunCol.value.clone(),
    };
  }

  it('burns off the dawn layer and suppresses it during rain', () => {
    expect(sample(6.5).mist).toBe(1);
    expect(sample(7.5).mist).toBeGreaterThan(0);
    expect(sample(7.5).mist).toBeLessThan(sample(7).mist);
    expect(sample(9).mist).toBe(0);
    expect(sample(6.5, 1, 1).mist).toBe(0);
    expect(sample(17.5).mist).toBe(0);
  });

  it('gives evening light a redder hue than morning at equal solar elevations', () => {
    const dawn = sample(6.5), dusk = sample(17.5);
    expect(dusk.direct.y / dusk.direct.x).toBeLessThan(dawn.direct.y / dawn.direct.x);
    expect(dusk.afterglow.y).toBeLessThan(dawn.afterglow.y);
    expect(sample(17.5, 1).afterglow.length()).toBe(0);
  });

  it.each([0, 4, 12, 20])('leaves the normal sky and lake at hour %i', (hour) => {
    const { mist, afterglow } = sample(hour);
    expect(mist).toBe(0);
    expect(afterglow.length()).toBe(0);
  });
});
