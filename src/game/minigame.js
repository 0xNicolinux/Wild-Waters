// The fishing minigame (design/game-brief.md stage 1): keep a momentum-driven catch bar over the fish until
// the progress meter fills. Pure state + update. The track is 0 (bottom) .. 1 (top).

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const STEP = 1 / 120;

export class Minigame {
  /**
   * @param {object} cfg `minigame` block of src/data/fishing.json
   * @param {{difficulty:number, behaviour:string}} species difficulty 0..100; behaviour is a key of cfg.behaviours
   * @param {number} level fishing level, a taller bar per level
   * @param {() => number} [rand] 0..1
   */
  constructor(cfg, species, level, rand = Math.random) {
    this._pending = 0;
    this.cfg = cfg; this.rand = rand;
    this.d = clamp(species.difficulty / 100, 0, 1);
    this.how = cfg.behaviours[species.behaviour];
    this.barSize = cfg.barSize + cfg.barPerLevel * level;
    this.bar = 0;                                  // lower edge of the catch bar
    this.barVel = 0;
    this.fish = this.barSize / 2; this.fishVel = 0; this._target = this.fish; this._t = cfg.startGrace;
    this.progress = cfg.startProgress;
    this.perfect = true; this.time = 0; this.result = null;   // result: null | 'caught' | 'escaped'
    this.chest = null; this.gotChest = false; this.chestLost = false;
    this._chestAt = rand() < cfg.chest.chance ? lerp(...cfg.chest.appear, rand()) : Infinity;
  }

  /** true while the bar covers height y */
  covers(y) { return y >= this.bar && y <= this.bar + this.barSize; }

  /**
   * @param {number} dt seconds
   * @param {boolean} held primary button down: the bar rises, otherwise it falls
   * @param {{age:number, held:boolean}[]} [edges] ordered input changes, age in seconds at frame end
   * @returns {string[]} events: run (the fish dashes), chest (treasure grabbed)
   */
  update(dt, held, edges) {
    const ev = [];
    if (this.result || !(dt > 0) || !Number.isFinite(dt)) return ev;
    let from = 0;
    if (edges) {
      for (const edge of edges) {
        const to = clamp(dt - edge.age, from, dt);
        this._advance(to - from, !edge.held, ev);
        from = to;
      }
    }
    this._advance(dt - from, held, ev);
    return ev;
  }

  // Sample the button at the midpoint of each tick, even when a frame
  // ends partway through it. Keep the sampled value across frame boundaries.
  _advance(duration, held, ev) {
    while (duration > 0 && !this.result) {
      const part = Math.min(duration, STEP - this._pending);
      if (this._pending < STEP / 2) this._held = held;
      this._pending += part;
      duration -= part;
      if (this._pending < STEP - 1e-12) break;
      this._pending = 0;
      this._step(STEP, this._held, ev);
    }
  }

  _step(dt, held, ev) {
    const C = this.cfg;
    this.time += dt;
    this._moveBar(dt, held);
    this._moveFish(dt, ev);

    const inside = this.covers(this.fish);
    if (inside) this.progress += C.gain * dt;
    else if (this.time > C.startGrace) { this.progress -= C.drain * dt; this.perfect = false; }
    this.progress = clamp(this.progress, 0, 1);
    this._treasure(dt, ev);

    if (this.progress >= 1) this.result = 'caught';
    else if (this.progress <= 0) this.result = 'escaped';
  }

  _moveBar(dt, held) {
    const C = this.cfg, top = 1 - this.barSize;
    this.barVel = clamp(this.barVel + (held ? C.lift : -C.gravity) * dt, -C.barMaxSpeed, C.barMaxSpeed);
    this.bar += this.barVel * dt;
    if (this.bar <= 0) { this.bar = 0; this.barVel = this.barVel < -0.2 ? -this.barVel * C.bounce : 0; }
    else if (this.bar >= top) { this.bar = top; this.barVel = Math.min(0, this.barVel); }
  }

  _moveFish(dt, ev) {
    const F = this.cfg.fish, H = this.how;
    if ((this._t -= dt) <= 0) {
      this._t += lerp(...F.interval, this.d) * H.interval * (0.5 + this.rand());
      const jump = (this.rand() * 2 - 1) * lerp(...F.range, this.d) * H.range;
      const from = this._target;
      // drift back toward the depth this kind of fish likes, so it does not stick to an end
      this._target = clamp(lerp(this.fish + jump, H.home, F.homing), 0.03, 0.97);
      if (Math.abs(this._target - from) > F.dashAt) ev.push('run');
    }
    const max = lerp(...F.speed, this.d) * H.speed;
    const want = clamp((this._target - this.fish) * F.chase, -max, max);
    this.fishVel += (want - this.fishVel) * (1 - Math.exp(-F.accel * dt));
    this.fish = clamp(this.fish + this.fishVel * dt, 0, 1);
  }

  /**
   * The treasure chest: shows once, a short detour from the fish (so a good player can grab it without losing the
   * fish), stays `life` seconds and is lost if the bar does not hold it long enough. Events: chestShow, chest, chestLost.
   */
  _treasure(dt, ev) {
    const C = this.cfg.chest;
    if (!this.chest) {
      if (this.gotChest || this.chestLost || this.time < this._chestAt) return;
      const off = lerp(...C.near, this.rand());
      let y = this.fish + (this.rand() < 0.5 ? -off : off);
      if (y < C.margin || y > 1 - C.margin) y = this.fish + (y < C.margin ? off : -off);
      this.chest = { y: clamp(y, C.margin, 1 - C.margin), fill: 0, life: C.life };
      ev.push('chestShow');
      return;
    }
    const c = this.chest;
    c.life -= dt;
    const hit = c.y >= this.bar - C.reach && c.y <= this.bar + this.barSize + C.reach;
    c.fill = clamp(c.fill + (hit ? C.gain : -C.drain) * dt, 0, 1);
    if (c.fill >= 1) { this.chest = null; this.gotChest = true; ev.push('chest'); }
    else if (c.life <= 0) { this.chest = null; this.chestLost = true; ev.push('chestLost'); }
  }
}
