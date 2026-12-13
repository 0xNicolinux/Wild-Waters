// Weather sound, synthesised with Web Audio (no files): a rain hiss that follows the rain, and thunder —
// a crack for near strikes, then a long low rumble, arriving after the light by distance / 343 m/s.
// Browsers start audio only after a gesture, so the context is created on the first click or key.

/** filled noise buffer: 'white' or 'brown' */
function noise(ctx, secs, kind) {
  const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return b;
}

export class WeatherAudio {
  /** @param {EventTarget} target where the unlocking gesture is heard */
  constructor(target = window) {
    this.ctx = null;
    this.volume = 0.8;
    const unlock = () => { this.#start(); target.removeEventListener('pointerdown', unlock); target.removeEventListener('keydown', unlock); };
    target.addEventListener('pointerdown', unlock);
    target.addEventListener('keydown', unlock);
  }

  #start() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);
    this.brown = noise(ctx, 8, 'brown');
    // rain: two bands of looping noise, a hiss and a patter
    const white = noise(ctx, 3, 'white');
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0; this.rainGain.connect(this.master);
    for (const [type, f, q, g] of [['highpass', 1800, 0.4, 0.35], ['bandpass', 600, 0.8, 0.25]]) {
      const src = ctx.createBufferSource(); src.buffer = white; src.loop = true;
      src.playbackRate.value = 0.9 + Math.random() * 0.2;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const gg = ctx.createGain(); gg.gain.value = g;
      src.connect(fl).connect(gg).connect(this.rainGain); src.start();
    }
  }

  /** @param {number} v master volume 0..1 */
  setVolume(v) {
    this.volume = v;
    if (this.ctx) this.master.gain.value = v;
  }

  /** @param {number} rain 0..1 */
  setRain(rain) {
    if (!this.ctx) return;
    this.rainGain.gain.setTargetAtTime(Math.min(1, rain) * 0.5, this.ctx.currentTime, 0.5);
  }

  /**
   * Thunder after `delay` seconds from a strike `dist` metres away.
   * @param {number} delay @param {number} dist
   */
  thunder(delay, dist) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const near = Math.max(0, 1 - dist / 5000);
    const loud = 0.25 + 0.75 * near * near;
    const dur = 3 + 4 * (1 - near) + Math.random() * 2;
    // rumble: brown noise through a lowpass that closes as it rolls on
    const src = ctx.createBufferSource(); src.buffer = this.brown; src.playbackRate.value = 0.6 + 0.3 * Math.random();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220 + 900 * near, t0); lp.frequency.exponentialRampToValueAtTime(90, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(loud, t0 + 0.08 + 0.5 * (1 - near));
    // a few rolls in the tail
    let t = t0 + 0.6;
    while (t < t0 + dur - 0.8) { g.gain.setTargetAtTime(loud * (0.3 + 0.6 * Math.random()), t, 0.25); t += 0.4 + Math.random() * 0.8; }
    g.gain.setTargetAtTime(0.0001, t0 + dur - 0.8, 0.5);
    src.connect(lp).connect(g).connect(this.master); src.start(t0); src.stop(t0 + dur + 1);
    // the crack of a close strike
    if (near > 0.6) {
      const c = ctx.createBufferSource(); c.buffer = noise(ctx, 0.4, 'white');
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const cg = ctx.createGain(); cg.gain.setValueAtTime(0.9 * near, t0); cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      c.connect(hp).connect(cg).connect(this.master); c.start(t0);
    }
  }
}
