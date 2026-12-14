// What should be heard and how loud: the beds that follow place, hour and wind, the animals that call now and
// then, and the footfalls. Pure (no audio), so it can be tested. Values: src/data/audio.json.

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** loudness and left/right of something at (dx,dz) from the listener, who looks along yaw (0 = +z) */
export function spatial(dx, dz, yaw, range) {
  const d = Math.hypot(dx, dz), gain = clamp01(1 - d / range) ** 2;
  // the listener's right, looking along +z, is -x
  return { gain, pan: d < 0.5 ? 0 : Math.max(-1, Math.min(1, -(dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d)) };
}

/**
 * The beds, each 0..1 of its voice's gain. Nothing is constant: crickets swell and die away through the night,
 * and wind is heard only when the weather blows. A still lake makes no sound of its own.
 * @param {object} cfg audio.json beds  @param {{night:boolean, wind:number, rain:number, t:number}} now
 */
export function beds(cfg, { night, wind, rain, t }) {
  const swell = clamp01(0.5 + Math.sin((t / cfg.nightEvery) * Math.PI * 2) * 1.2);
  return {
    night: night ? swell * (1 - clamp01(rain)) : 0,
    wind: clamp01((wind - cfg.windFrom) / (cfg.windFull - cfg.windFrom)),
  };
}

/**
 * The sound of a vehicle: louder under power than rolling free, the pitch rising with the speed. No gear steps:
 * on a game's few seconds of run-up they are heard as changing gear without end.
 * @param {object} def vehicles.json entry  @param {number} speed m/s  @param {number} throttle -1..1
 * @returns {{level:number, rate:number}}
 */
export function engineSound(def, speed, throttle) {
  const s = def.sound, k = clamp01(Math.abs(speed) / def.speed), moving = clamp01(Math.abs(speed) / 1.5);
  const driven = throttle !== 0 && throttle * speed >= 0 ? s.power * (0.65 + 0.35 * k) : s.coast * moving;
  return { level: Math.max(s.idle, driven), rate: s.rate[0] + (s.rate[1] - s.rate[0]) * k };
}

/** animals that call: by the hour and place, and from where the real ones stand */
export class Calls {
  constructor(cfg, rand = Math.random) {
    this.cfg = cfg; this.rand = rand; this.wait = {};
  }

  _due(key, dt, [a, b]) {
    this.wait[key] ??= this.rand() * b;
    if ((this.wait[key] -= dt) > 0) return false;
    this.wait[key] = a + (b - a) * this.rand();
    return true;
  }

  /**
   * @param {number} dt seconds
   * @param {{night:boolean, rain:number, x:number, z:number, yaw:number}} now
   * @param {Record<string, {x:number,z:number}[]>} animals where each source kind stands
   * @returns {{voice:string, gain:number, pan:number}[]}
   */
  update(dt, now, animals) {
    const out = [], quiet = 1 - clamp01(now.rain);
    for (const [voice, c] of Object.entries(this.cfg.calls)) {
      if (c.when !== 'any' && (c.when === 'night') !== now.night) continue;
      if (!this._due(voice, dt, c.every)) continue;
      out.push({ voice, gain: quiet * (0.4 + 0.6 * this.rand()), pan: this.rand() * 1.6 - 0.8 });
    }
    for (const [kind, c] of Object.entries(this.cfg.sources)) {
      const near = (animals[kind] ?? []).filter((a) => Math.hypot(a.x - now.x, a.z - now.z) < c.range);
      if (!near.length || !this._due(kind, dt, now.night ? c.nightEvery ?? c.every : c.every)) continue;
      const a = near[Math.floor(this.rand() * near.length)], s = spatial(a.x - now.x, a.z - now.z, now.yaw, c.range);
      out.push({ voice: c.voice, gain: s.gain * quiet, pan: s.pan });
    }
    return out.filter((o) => o.gain > 0.01);
  }
}

/** counts ground covered and says when a foot comes down */
export class Steps {
  constructor(cfg) { this.cfg = cfg; this.gone = 0; this.last = null; }

  /** @returns {boolean} @param {{x:number,z:number}} at @param {string} gait land | wade | swim | none */
  update(at, gait) {
    const moved = this.last ? Math.hypot(at.x - this.last.x, at.z - this.last.z) : 0;
    this.last = { x: at.x, z: at.z };
    if (gait === 'none' || moved > 3) return false;              // standing elsewhere all at once is not walking
    this.gone += moved;
    if (this.gone < this.cfg.step[gait]) return false;
    this.gone = 0;
    return true;
  }
}
