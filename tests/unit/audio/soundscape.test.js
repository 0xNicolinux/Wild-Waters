import { describe, it, expect } from 'vitest';
import { spatial, beds, engineSound, Calls, Steps } from '../../../src/game/audio/soundscape.js';
import CFG from '../../../src/data/audio.json';
import VEHICLES from '../../../src/data/vehicles.json';

const now = (over) => ({ night: false, rain: 0, water: 0, x: 0, z: 0, yaw: 0, ...over });
const hear = (calls, seconds, state, animals = {}) => { const out = []; for (let t = 0; t < seconds; t += 0.1) out.push(...calls.update(0.1, state, animals)); return out; };

describe('where a sound comes from', () => {
  it('fades with distance and is gone past its range', () => {
    expect(spatial(0, 2, 0, 30).gain).toBeGreaterThan(spatial(0, 20, 0, 30).gain);
    expect(spatial(0, 40, 0, 30).gain).toBe(0);
  });
  it('is on the side it stands, for a listener looking along +z or turned about', () => {
    expect(spatial(5, 0, 0, 30).pan).toBeLessThan(-0.9);
    expect(spatial(5, 0, Math.PI, 30).pan).toBeGreaterThan(0.9);
  });
});

describe('the beds', () => {
  const b = (over) => beds(CFG.beds, { night: false, wind: 1, rain: 0, t: 0, ...over });
  it('are silent on a calm day: a still lake makes no sound', () => {
    expect(b()).toEqual({ night: 0, wind: 0 });
  });
  it('bring wind only when it blows', () => {
    expect(b({ wind: 2 }).wind).toBeGreaterThan(0.5);
  });
  it('let the crickets come and go at night', () => {
    const levels = Array.from({ length: 56 }, (_, t) => b({ night: true, t }).night);
    expect(Math.max(...levels)).toBe(1);
    expect(levels.filter((v) => v === 0).length).toBeGreaterThan(10);
  });
});

describe('vehicle sound', () => {
  const car = VEHICLES.list.find((d) => d.id === 'car'), bike = VEHICLES.list.find((d) => d.id === 'bicycle');
  it('idles low and roars under power', () => {
    expect(engineSound(car, 0, 0).level).toBeLessThan(0.3);
    expect(engineSound(car, 8, 1).level).toBeGreaterThan(engineSound(car, 8, 0).level);
  });
  it('only ever rises in pitch and loudness as it gathers speed', () => {
    const at = Array.from({ length: 19 }, (_, v) => engineSound(car, v, 1));
    for (let i = 1; i < at.length; i++) { expect(at[i].rate).toBeGreaterThanOrEqual(at[i - 1].rate); expect(at[i].level).toBeGreaterThanOrEqual(at[i - 1].level); }
  });
  it('lets a bicycle tick only when rolling with the pedals still', () => {
    expect(engineSound(bike, 5, 1).level).toBe(0);
    expect(engineSound(bike, 5, 0).level).toBeGreaterThan(0);
    expect(engineSound(bike, 0, 0).level).toBe(0);
  });
});

describe('animal calls', () => {
  it('birds by day only', () => {
    const heard = (night) => hear(new Calls(CFG, () => 0.5), 40, now({ night })).map((c) => c.voice);
    expect(heard(false)).toContain('bird');
    expect(heard(true)).not.toContain('bird');
  });
  it('a frog is heard only when one is near', () => {
    expect(hear(new Calls(CFG, () => 0.5), 40, now(), { frog: [{ x: 4, z: 0 }] }).some((c) => c.voice === 'frog')).toBe(true);
    expect(hear(new Calls(CFG, () => 0.5), 40, now(), { frog: [{ x: 500, z: 0 }] }).some((c) => c.voice === 'frog')).toBe(false);
  });
  it('the rain hushes them', () => {
    expect(hear(new Calls(CFG, () => 0.5), 40, now({ rain: 1 }))).toEqual([]);
  });
});

describe('footfalls', () => {
  it('come once per stride and not while standing or after a jump across the map', () => {
    const s = new Steps(CFG);
    let n = 0;
    for (let i = 0; i <= 100; i++) n += s.update({ x: i * 0.1, z: 0 }, 'land');
    expect(n).toBeGreaterThanOrEqual(11); expect(n).toBeLessThanOrEqual(13);
    expect(s.update({ x: 10, z: 0 }, 'land')).toBe(false);
    expect(s.update({ x: 500, z: 0 }, 'land')).toBe(false);
  });
});

describe('the voices', () => {
  it('every one the game asks for is defined with takes and a loudness', () => {
    const asked = ['night', 'wind', 'rain', 'bird', 'frog', 'duck', 'thunder', 'step', 'sand', 'wood', 'wade', 'swim', 'land', 'splash', 'leap', 'cast', 'reel', 'plop', 'bite', 'hooked', 'caught', 'escaped', 'coin', 'click', 'oar', 'car', 'motorcycle', 'bicycle'];
    for (const name of asked) {
      expect(CFG.voices[name]?.files.length, name).toBeGreaterThan(0);
      expect(CFG.voices[name].gain, name).toBeGreaterThan(0);
    }
  });
});
