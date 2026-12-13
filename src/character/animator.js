// Puts the poses (character/poses.js) on the fisher's skeleton every frame, easing from one to the next.
import { pose, JOINTS } from './poses.js';

export class Animator {
  /** @param {import('./fisherman.js').Fisherman} fisher  @param {object} cfg src/data/animation.json */
  constructor(fisher, cfg) {
    this.fisher = fisher; this.cfg = cfg;
    this.t = 0; this.phase = 0; this.state = 'idle'; this.since = 0; this.move = 0;
    const hips = fisher.bone.mixamorigHips;
    this.hipsY = hips.position.y; this.hips = 0;
    this.now = Object.fromEntries(JOINTS.map((n) => [n, null]));
  }

  /**
   * @param {number} dt
   * @param {{speed:number, walkSpeed:number, runSpeed:number, state:string, charge:number, reeling:boolean, camp:string}} s
   */
  update(dt, s) {
    this.t += dt;
    this.since = s.state === this.state ? this.since + dt : 0;
    this.state = s.state;
    this.move = Math.min(1, s.speed / s.walkSpeed);
    const run = Math.max(0, Math.min(1, (s.speed - s.walkSpeed) / (s.runSpeed - s.walkSpeed)));
    const stride = this.cfg.walk.stride + (this.cfg.run.stride - this.cfg.walk.stride) * run;
    // the cycle follows the ground covered, so the feet do not skate
    this.phase = this.move > 0.02 ? this.phase + (s.speed * dt * Math.PI * 2) / stride : 0;
    const out = pose(this.cfg, { ...s, t: this.t, phase: this.phase, move: this.move > 0.02 ? this.move : 0, run, since: this.since });
    const k = 1 - Math.exp(-this.cfg.blend * dt);
    for (const n of JOINTS) {
      const bone = this.fisher.bone['mixamorig' + n], want = out.joints[n];
      if (!bone) continue;
      const now = (this.now[n] ??= [...want]);
      for (let i = 0; i < 3; i++) now[i] += (want[i] - now[i]) * k;
      bone.rotation.set(now[0], now[1], now[2]);
    }
    this.hips += (out.hips - this.hips) * k;
    this.fisher.bone.mixamorigHips.position.y = this.hipsY + (s.camp === 'sitting' ? 0 : this.hips);
  }
}
