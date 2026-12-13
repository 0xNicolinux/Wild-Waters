// Weather: a small state machine (clear -> cloudy -> rain -> storm ...) whose targets the sky blends toward,
// lightning strikes with their flash pulses and delayed thunder, and the nightly roll for aurora and meteor showers.
// Pure logic: no three.js, no DOM. The caller copies the fields onto the render uniforms.

/**
 * @typedef {{ t: number, dist: number, az: number, seed: number, pulses: {at: number, amp: number}[] }} Strike
 */
export class Weather {
  /**
   * @param {object} cfg  src/data/weather.json
   * @param {() => number} [rand] uniform [0,1) source (injected for tests)
   */
  constructor(cfg, rand = Math.random) {
    this.cfg = cfg;
    this.rand = rand;
    this.time = 0;
    this.hold = false;                 // true: never change state on its own
    this.state = cfg.start;
    this.timer = this.#duration(cfg.states[cfg.start]);
    const s = cfg.states[cfg.start];
    this.cover = s.cover; this.overcast = s.overcast; this.rain = s.rain; this.storm = s.lightningPerMin > 0 ? 1 : 0;
    this.wet = 0;
    this.flash = 0;
    /** @type {Strike[]} */ this.strikes = [];
    /** @type {{bolt: Strike|null, brightness: number}} */ this.bolt = { bolt: null, brightness: 0 };
    /** thunder to play: {delay (s), dist (m)}; drained by the caller */ this.thunder = [];
    this.aurora = 0; this.meteors = 0;
    this.auroraTarget = 0; this.meteorTarget = 0;
    this.wasNight = false;
  }

  #duration(s) { return s.minSec + (s.maxSec - s.minSec) * this.rand(); }

  /** Jump to a state; `instant` skips the blend. */
  set(name, instant = false) {
    const s = this.cfg.states[name];
    if (!s) throw new Error('no weather state ' + name);
    this.state = name;
    this.timer = this.#duration(s);
    if (instant) { this.cover = s.cover; this.overcast = s.overcast; this.rain = s.rain; this.storm = s.lightningPerMin > 0 ? 1 : 0; this.wet = s.rain > 0 ? 1 : this.wet; }
  }

  /** the next state, drawn from the current one's weights */
  pickNext() {
    const next = this.cfg.states[this.state].next;
    const keys = Object.keys(next);
    let total = 0; for (const k of keys) total += next[k];
    let r = this.rand() * total;
    for (const k of keys) { r -= next[k]; if (r < 0) return k; }
    return keys[keys.length - 1];
  }

  /**
   * Advance.
   * @param {number} dt seconds
   * @param {boolean} night is it night now (rolls aurora/meteors once per night)
   */
  update(dt, night) {
    this.time += dt;
    const c = this.cfg;
    if (!this.hold) {
      this.timer -= dt;
      if (this.timer <= 0) this.set(this.pickNext());
    }
    const s = c.states[this.state];
    const k = 1 - Math.exp(-c.blendPerSec * dt);
    this.cover += (s.cover - this.cover) * k;
    this.overcast += (s.overcast - this.overcast) * k;
    this.rain += (s.rain - this.rain) * k;
    this.storm += ((s.lightningPerMin > 0 ? 1 : 0) - this.storm) * k;
    this.wet = Math.min(1, Math.max(0, this.wet + (this.rain > 0.05 ? c.wet.risePerSec * this.rain : -c.wet.dryPerSec) * dt));

    // lightning: a Poisson process at the state's rate, scaled by how far the storm has built
    const perSec = (s.lightningPerMin / 60) * this.storm;
    if (perSec > 0 && this.rand() < 1 - Math.exp(-perSec * dt)) this.strike();
    this.#flash();

    // night sky: one roll as each night begins
    if (night && !this.wasNight) {
      this.auroraTarget = this.rand() < c.night.auroraChance ? 0.6 + 0.4 * this.rand() : 0;
      this.meteorTarget = this.rand() < c.night.meteorShowerChance ? c.night.meteorShowerRate : 0;
    }
    if (!night && this.wasNight) { this.auroraTarget = 0; this.meteorTarget = 0; }
    this.wasNight = night;
    const clear = 1 - this.overcast;            // clouds hide the show
    const kn = 1 - Math.exp(-0.05 * dt);
    this.aurora += (this.auroraTarget * clear - this.aurora) * kn;
    this.meteors += (this.meteorTarget - this.meteors) * kn;
  }

  /** Fire a strike now (also used by debug). Returns it. */
  strike(dist) {
    const L = this.cfg.lightning;
    const d = dist ?? L.minDist + (L.maxDist - L.minDist) * this.rand() ** 0.7;
    const n = L.minPulses + Math.floor(this.rand() * (L.maxPulses - L.minPulses + 1));
    const pulses = [];
    let at = 0;
    for (let i = 0; i < n; i++) { pulses.push({ at, amp: i === 0 ? 1 : 0.45 + 0.55 * this.rand() }); at += L.pulseSec + L.gapSec * (0.5 + this.rand()); }
    /** @type {Strike} */
    const st = { t: this.time, dist: d, az: this.rand() * Math.PI * 2, seed: Math.floor(this.rand() * 1000), pulses };
    this.strikes.push(st);
    this.thunder.push({ delay: d / 343, dist: d });
    return st;
  }

  /** flash brightness (0..~1) from the live strikes; the brightest visible one becomes the bolt */
  #flash() {
    const L = this.cfg.lightning;
    let f = 0, best = null, bestB = 0;
    this.strikes = this.strikes.filter((st) => this.time - st.t < 2);
    for (const st of this.strikes) {
      const age = this.time - st.t;
      const near = 1 / (1 + (st.dist / 1500) ** 2);
      let b = 0;
      for (const p of st.pulses) {
        const a = age - p.at;
        if (a >= 0) b = Math.max(b, p.amp * Math.exp(-a / L.pulseSec));
      }
      f += b * (0.35 + 0.65 * near);
      if (st.dist < L.boltMaxDist && b > bestB) { bestB = b; best = st; }
    }
    this.flash = Math.min(1.2, f);
    this.bolt.bolt = best; this.bolt.brightness = bestB;
  }
}
