// Where the one fish that matters is: swimming up to the float, nosing it, pulling against the line and
// finally lifted out. Pure (no rendering): it reads the fishing state and answers with a pose.

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export class Hooked {
  /** @param {{from:number, depth:number, rise:number, circle:number, lift:number, leapEvery:number, leapTime:number, leapHeight:number, leapClear:number}} cfg src/data/fishing.json "hooked" */
  constructor(cfg, rand = Math.random) {
    this.cfg = cfg; this.rand = rand;
    this.t = 0; this._clock = 0; this._side = 0; this._landed = 0; this._last = null;
    this.pos = null;                    // where it was last drawn while coming to the bait, so nothing jumps
  }

  /**
   * @param {number} dt seconds
   * @param {import('./fishing.js').Fishing} f
   * @param {{x:number,z:number}} player
   * @param {{x:number,y:number,z:number}} tip the rod tip, in the world
   * @returns {{x:number,y:number,z:number,heading:number,pitch:number,length:number,species:object,hurry:number}|null}
   *   heading 0 = +z; negative pitch = nose up; y is above the water surface, or in the world when `world` is set
   */
  update(dt, f, player, tip) {
    this.t += dt;
    const C = this.cfg, fish = f.fish, b = f.bob;
    if (f.state === 'caught' && fish) {
      // out of the water and up to where the catch hangs; from there on the rod shows it
      this._landed += dt / C.lift;
      if (this._landed >= 1) return null;
      const t = ease(this._landed), from = this._last ?? b, hang = Math.max(0.36, fish.cm / 100);
      const length = lerp(Math.max(0.8, (fish.cm / 100) * 1.35), hang, t);
      return { x: lerp(from.x, tip.x, t), y: lerp(0, tip.y - 0.25 - hang * 0.5, t), z: lerp(from.z, tip.z, t),
        heading: from.heading ?? 0, pitch: -lerp(0.4, Math.PI / 2, t), length, species: fish.species, hurry: 1, world: true };
    }
    if (f.state !== 'caught') this._landed = 0;
    if (f.state !== 'minigame') this._clock = this.cfg.leapEvery - 0.5;          // the first leap comes soon after the hook
    if (!fish) { this._last = this.pos = null; this._side = this.rand() * Math.PI * 2; return null; }
    if (f.state === 'waiting') return this._pose(fish, this._glide(dt, this._coming(f), 3.5));
    if (f.state === 'bite') {
      // the strike: straight onto the float and shaking it
      return this._pose(fish, this._glide(dt, { x: b.x, y: -C.depth * 0.6, z: b.z, heading: this._side + Math.PI + Math.sin(this.t * 14) * 0.5, pitch: -0.5, hurry: 1 }, 14));
    }
    this.pos = null;
    if (f.state === 'minigame') {
      // head away from the fisher, thrashing; it comes to the top as it is reeled close
      const away = Math.atan2(b.x - player.x, b.z - player.z), fight = Math.min(1, 0.3 + Math.abs(f.game?.fishVel ?? 0) * 2);
      const swing = Math.sin(this.t * 7) * 0.7 * fight, close = Math.max(0, 1 - (f.distance - 2) / 6);
      this._last = { x: b.x + Math.sin(away + 1.57) * swing * 0.4, z: b.z + Math.cos(away + 1.57) * swing * 0.4, heading: away + swing };
      // every so often it throws itself clear of the water, shaking
      this._clock = (this._clock + dt) % C.leapEvery;
      const leap = this._clock < C.leapTime && f.distance > C.leapClear ? this._clock / C.leapTime : null;
      return this._pose(fish, { ...this._last, y: leap === null ? -lerp(C.depth, 0.05, close) : Math.sin(leap * Math.PI) * C.leapHeight,
        pitch: leap === null ? Math.sin(this.t * 9) * 0.2 * fight : (leap - 0.5) * 2, hurry: leap === null ? fight : 1 });
    }
    return null;
  }

  /**
   * The way to the bait: up out of the deep, a wary turn round the float, then nosing in.
   * @returns {{x:number,y:number,z:number,heading:number,pitch:number,hurry:number}}
   */
  _coming(f) {
    const C = this.cfg, b = f.bob, k = f.approach, s = this._side;
    const RISE = 0.45, ROUND = 0.8;
    let r, a, deep, pitch = 0, hurry = 0.15;
    if (k < RISE) {
      const t = ease(k / RISE);
      r = lerp(C.from, C.circle, t); a = s - (1 - t) * 0.6; deep = lerp(C.rise, C.depth * 3, t); pitch = -0.45 * (1 - t) - 0.1;
    } else if (k < ROUND) {
      const t = (k - RISE) / (ROUND - RISE);
      r = lerp(C.circle, C.circle * 0.65, t); a = s + t * 3.6; deep = lerp(C.depth * 3, C.depth * 1.6, t);
    } else {
      // nosing the bait: a dart in while the float dips, then back off to look again
      const t = ease((k - ROUND) / (1 - ROUND));
      a = s + 3.6; r = lerp(C.circle * 0.65, f.sink > 0.01 ? 0.2 : 0.55 + 0.1 * Math.sin(this.t * 3), t); deep = lerp(C.depth * 1.6, C.depth, t);
      pitch = -0.25 * t; hurry = f.sink > 0.01 ? 0.9 : 0.2;
    }
    const x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r;
    // round the float it swims along the circle; otherwise nose first to the bait
    const turn = k >= RISE && k < ROUND ? ease(Math.min(1, (k - RISE) / 0.08)) * ease(Math.min(1, (ROUND - k) / 0.08)) : 0;
    const floor = Math.max(C.depth, (f.depthAt?.(x, z) ?? Infinity) - 0.1);
    return { x, y: -Math.min(deep, floor), z, heading: a + Math.PI - turn * Math.PI / 2, pitch, hurry };
  }

  /** follows `to` smoothly, turning the short way round */
  _glide(dt, to, rate) {
    if (!this.pos || dt <= 0) return (this.pos = { ...to });
    const k = 1 - Math.exp(-rate * dt), p = this.pos;
    for (const key of ['x', 'y', 'z', 'pitch', 'hurry']) p[key] += (to[key] - p[key]) * k;
    p.heading += Math.atan2(Math.sin(to.heading - p.heading), Math.cos(to.heading - p.heading)) * k;
    return { ...p };
  }

  _pose(fish, p) { return { ...p, length: Math.max(0.8, (fish.cm / 100) * 1.35), species: fish.species }; }
}
