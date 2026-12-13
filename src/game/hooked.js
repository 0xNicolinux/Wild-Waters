// Where the one fish that matters is: swimming up to the float, nosing it, pulling against the line and
// finally lifted out. Pure (no rendering): it reads the fishing state and answers with a pose.

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export class Hooked {
  /** @param {{from:number, depth:number, lift:number, leapEvery:number, leapTime:number, leapHeight:number, leapClear:number}} cfg src/data/fishing.json "hooked" */
  constructor(cfg, rand = Math.random) {
    this.cfg = cfg; this.rand = rand;
    this.t = 0; this._clock = 0; this._side = 0; this._landed = 0; this._last = null;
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
    if (!fish) { this._last = null; this._side = this.rand() * Math.PI * 2; return null; }
    if (f.state === 'waiting') {
      // in from the side it came from; between nibbles it backs off a little and comes again
      const near = ease(f.approach), poke = f.sink > 0.01 ? 0 : 0.18 + 0.12 * Math.sin(this.t * 3);
      const r = lerp(C.from, 0.25 + poke, near), a = this._side + (1 - near) * 1.4;
      return this._pose(fish, { x: b.x + Math.sin(a) * r, y: -lerp(C.depth * 2, C.depth, near), z: b.z + Math.cos(a) * r, heading: a + Math.PI, pitch: -0.25 * near, hurry: 0.2 });
    }
    if (f.state === 'bite') return this._pose(fish, { x: b.x, y: -C.depth * 0.6, z: b.z, heading: this._side + Math.PI + Math.sin(this.t * 14) * 0.5, pitch: -0.5, hurry: 1 });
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

  _pose(fish, p) { return { ...p, length: Math.max(0.8, (fish.cm / 100) * 1.35), species: fish.species }; }
}
