// The "automatic" graphics setting: watch the frame rate and step the preset down when it stays low.
// It never steps back up, so the picture does not keep changing.

const DOWN = { high: 'medium', medium: 'low' };

export class AutoQuality {
  /** @param {{minFps:number, seconds:number, warmup:number}} cfg src/data/quality.json auto */
  constructor(cfg, level = 'high') {
    this.cfg = cfg; this.level = level;
    this._reset();
  }

  _reset() { this._wait = this.cfg.warmup; this._time = 0; this._frames = 0; }

  /** @param {number} dt seconds of one played frame @returns {string|null} the new level, when it changes */
  sample(dt) {
    if (this._wait > 0) { this._wait -= dt; return null; }
    this._time += dt; this._frames++;
    if (this._time < this.cfg.seconds) return null;
    const slow = this._frames / this._time < this.cfg.minFps;
    const next = slow ? DOWN[this.level] : null;
    this._reset();
    if (next) this.level = next;
    return next ?? null;
  }
}
