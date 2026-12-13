// Implements design/game-brief.md stage 4 (bote): the rowing boat on the lake. Pure state + update, so it can be
// tested with a fake lake. W/S rows forward/back, A/D pulls one oar harder than the other; the hull glides,
// stops at shallow water and solid things, and a step ashore is looked for around it. Values: src/data/boat.json.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);

/**
 * Half width of the hull at u = -1 (stern, a flat transom) .. 1 (bow, pointed), as a fraction of the half beam.
 * The water shader repeats this to keep the lake out of the boat.
 */
export function hullHalf(u) {
  const a = Math.min(1, Math.abs(u));
  return u >= 0 ? Math.pow(1 - a * a, 0.65) : 1 - 0.45 * a ** 4;
}

/**
 * Where an oar is in its stroke.
 * @param {object} stroke boat.json stroke
 * @param {number} phase 0..1; the first half is the pull
 * @param {number} effort -1..1, negative backs water, 0 rests the oar
 * @returns {{sweep:number, dip:number}} sweep: blade toward the bow (+) or stern; dip: blade down (+)
 */
export function oarPose(stroke, phase, effort) {
  const k = Math.min(1, Math.abs(effort));
  const p = effort < 0 ? (1 - phase) % 1 : phase;
  const A = stroke.reachAngle, B = stroke.finishAngle;
  const sweep = p < 0.5 ? A - (A + B) * ease(p * 2) : -B + (A + B) * ease((p - 0.5) * 2);
  const wet = clamp(Math.sin(p * TAU) * 2.5, 0, 1);
  const dip = stroke.dipRecover + (stroke.dipDrive - stroke.dipRecover) * wet * k;
  return { sweep: sweep * k, dip };
}

export class Boat {
  /**
   * @param {object} cfg src/data/boat.json
   * @param {(x:number,z:number)=>boolean} open true where the hull may float
   */
  constructor(cfg, open) {
    this.cfg = cfg; this.open = open;
    this.x = 0; this.z = 0; this.yaw = 0;
    this.speed = 0; this.spin = 0; this.phase = 0;
    this.effort = { right: 0, left: 0 };                   // by the rower's hands; their right oar is on the +x side
    this.moor(cfg.dock.x, cfg.dock.z, (cfg.dock.yaw * Math.PI) / 180);
  }

  /** puts the boat somewhere, at rest */
  moor(x, z, yaw = this.yaw) {
    Object.assign(this, { x, z, yaw, speed: 0, spin: 0, phase: 0 });
    this.effort.right = this.effort.left = 0;
  }

  /** moors in the closest open water around (x,z); @returns {boolean} false when there is none within 60 m */
  moorNear(x, z) {
    for (let r = 0; r <= 60; r += 1) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
        for (const yaw of [a + Math.PI / 2, a]) {
          if (this._blocked(px, pz, yaw) === 0) { this.moor(px, pz, yaw); return true; }
        }
      }
    }
    return false;
  }

  /** a point of the hull in world space; side +1 is the +x side of boat space */
  point(side, forward) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { x: this.x + side * c + forward * s, z: this.z - side * s + forward * c };
  }

  /** how many points round the hull would be aground or inside something */
  _blocked(x, z, yaw) {
    const L = this.cfg.hull.length / 2, W = this.cfg.hull.beam / 2;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    let n = 0;
    for (const u of [-1, -0.5, 0, 0.5, 1]) {
      const w = W * hullHalf(u);
      for (const side of w > 0.05 ? [-w, w] : [0]) {
        if (!this.open(x + side * c + u * L * s, z - side * s + u * L * c)) n++;
      }
    }
    return n;
  }

  /**
   * @param {number} dt seconds
   * @param {{forward:number, turn:number, hold?:boolean}} input -1..1; turn +1 is to the right; hold: the rod is out, so the
   *   blades are dragged to bring the hull to rest
   * @returns {boolean} true when the blades bite the water (for splashes)
   */
  update(dt, input) {
    const c = this.cfg, forward = clamp(input.forward, -1, 1), turn = clamp(input.turn, -1, 1);
    // turning right takes a harder pull on the +x oar, which is in the rower's right hand (they face the stern)
    const k = 1 - Math.exp(-6 * dt);
    this.effort.right += (clamp(forward + turn, -1, 1) - this.effort.right) * k;
    this.effort.left += (clamp(forward - turn, -1, 1) - this.effort.left) * k;

    const rowing = forward !== 0 || turn !== 0;
    const before = this.phase;
    if (rowing) this.phase = (this.phase + dt * c.stroke.rate) % 1;
    const bit = rowing && (before === 0 || this.phase < before);

    // each pull pushes; between pulls the hull runs on
    const surge = 1 + c.stroke.surge * Math.sin(this.phase * TAU);
    const want = forward > 0 ? forward * c.speed * surge : forward * c.backSpeed * surge;
    const rate = forward !== 0 ? c.accel : input.hold ? c.fishDrag : c.glide;
    this.speed += (want - this.speed) * (1 - Math.exp(-rate * dt));
    this.spin += (-turn * c.turnRate - this.spin) * (1 - Math.exp(-c.turnAccel * dt));

    const yaw = this.yaw + this.spin * dt;
    const x = this.x + Math.sin(yaw) * this.speed * dt, z = this.z + Math.cos(yaw) * this.speed * dt;
    // a hull already touching may still move as long as it gets no worse, so it can always be backed off
    const now = this._blocked(this.x, this.z, this.yaw);
    if (this._blocked(x, z, yaw) <= now) { this.x = x; this.z = z; this.yaw = yaw; }
    else if (this._blocked(this.x, this.z, yaw) <= now) { this.yaw = yaw; this.speed *= -0.2; }
    else { this.speed *= -0.2; this.spin = 0; }
    return bit;
  }

  /** metres from (x,z) to the keel line */
  distance(x, z) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), L = this.cfg.hull.length / 2;
    const along = clamp((x - this.x) * s + (z - this.z) * c, -L, L);
    return Math.hypot(x - this.x - along * s, z - this.z - along * c);
  }

  /**
   * Somewhere to step out to: the nearest dry ground, deck or shallows around the hull.
   * @param {(x:number,z:number)=>number} heightAt walkable height (the lake surface is 0)
   * @returns {{x:number,z:number}|null}
   */
  landing(heightAt) {
    const { near, far, maxDepth } = this.cfg.landing;
    for (let r = near; r <= far + 1e-6; r += 0.3) {
      let best = null, top = -maxDepth;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU, x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r;
        const h = heightAt(x, z);
        if (h > top) { top = h; best = { x, z }; }
      }
      if (best) return best;
    }
    return null;
  }
}
