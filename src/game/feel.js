// The weight of the fight made felt: a camera that leans in and jolts. Pure numbers; main.js moves the camera
// and the sound. Values: src/data/fishing.json "feel".

export class Feel {
  /** @param {object} cfg fishing.json feel  @param {() => number} [rand] */
  constructor(cfg, rand = Math.random) {
    this.cfg = cfg; this.rand = rand;
    this.trauma = 0; this.zoom = 0;
  }

  /** a jolt: `event` is a key of cfg.kick, `heft` scales it (1 = an average fish) */
  kick(event, heft = 1) {
    const k = this.cfg.kick[event];
    if (k) this.trauma = Math.min(1, this.trauma + k * heft);
  }

  /**
   * @param {number} dt @param {boolean} fighting a fish is on the line
   * @returns {{x:number, y:number, zoom:number}} camera offset in metres and degrees of field of view to take away
   */
  update(dt, fighting) {
    this.trauma = Math.max(0, this.trauma - this.cfg.decay * dt);
    this.zoom += ((fighting ? this.cfg.zoom : 0) - this.zoom) * (1 - Math.exp(-this.cfg.zoomRate * dt));
    const a = this.trauma * this.trauma * this.cfg.shake;
    return { x: (this.rand() * 2 - 1) * a, y: (this.rand() * 2 - 1) * a, zoom: this.zoom };
  }
}
