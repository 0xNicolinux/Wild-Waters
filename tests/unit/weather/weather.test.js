// Weather state machine, lightning and night-sky rolls (src/game/weather.js).
import { describe, it, expect } from 'vitest';
import { Weather } from '../../../src/game/weather.js';
import CFG from '../../../src/data/weather.json';

/** deterministic [0,1) sequence */
function seq(seed = 1) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const run = (w, secs, night = false, dt = 1 / 30) => { for (let t = 0; t < secs; t += dt) w.update(dt, night); };

describe('Weather', () => {
  it('blends toward the state targets instead of jumping', () => {
    const w = new Weather(CFG, seq(3));
    w.hold = true;
    w.set('storm');
    run(w, 1);
    expect(w.rain).toBeGreaterThan(0);
    expect(w.rain).toBeLessThan(0.2);
    run(w, 200);
    expect(w.rain).toBeCloseTo(CFG.states.storm.rain, 2);
    expect(w.cover).toBeCloseTo(CFG.states.storm.cover, 2);
  });

  it('only moves to states its transition table names', () => {
    const w = new Weather(CFG, seq(7));
    for (let i = 0; i < 200; i++) {
      const from = w.state;
      const to = w.pickNext();
      expect(Object.keys(CFG.states[from].next)).toContain(to);
      w.set(to);
    }
  });

  it('changes state when the timer runs out unless held', () => {
    const w = new Weather(CFG, seq(5));
    let first = null;
    for (let t = 0; t < CFG.states.clear.maxSec + 1 && !first; t += 0.5) { w.update(0.5, false); if (w.state !== 'clear') first = w.state; }
    expect(first).toBe('cloudy');
    const h = new Weather(CFG, seq(5)); h.hold = true;
    run(h, CFG.states.clear.maxSec + 1, false, 0.5);
    expect(h.state).toBe('clear');
  });

  it('strikes lightning in a storm and none in clear weather', () => {
    const clear = new Weather(CFG, seq(11)); clear.hold = true;
    run(clear, 120);
    expect(clear.thunder.length).toBe(0);
    const storm = new Weather(CFG, seq(11)); storm.hold = true; storm.set('storm', true);
    run(storm, 120);
    expect(storm.thunder.length).toBeGreaterThan(3);
  });

  it('delays thunder by the distance at the speed of sound', () => {
    const w = new Weather(CFG, seq(2));
    w.strike(1715);
    expect(w.thunder[0].delay).toBeCloseTo(5, 5);
  });

  it('flashes on a strike and goes dark again within two seconds', () => {
    const w = new Weather(CFG, seq(2)); w.hold = true;
    w.strike(800);
    w.update(1 / 60, false);
    expect(w.flash).toBeGreaterThan(0.5);
    expect(w.bolt.bolt).not.toBeNull();
    run(w, 2.5);
    expect(w.flash).toBeLessThan(0.01);
    expect(w.bolt.bolt).toBeNull();
  });

  it('dries the ground slowly after the rain stops', () => {
    const w = new Weather(CFG, seq(4)); w.hold = true;
    w.set('rain', true);
    run(w, 30);
    expect(w.wet).toBe(1);
    w.set('clear', true);
    run(w, 30);
    expect(w.wet).toBeGreaterThan(0.7);
    expect(w.wet).toBeLessThan(1);
  });

  it('rolls aurora once per night and fades it by day', () => {
    const w = new Weather({ ...CFG, night: { ...CFG.night, auroraChance: 1 } }, seq(9)); w.hold = true;
    run(w, 120, true);
    expect(w.aurora).toBeGreaterThan(0.5);
    run(w, 120, false);
    expect(w.aurora).toBeLessThan(0.01);
  });
});
