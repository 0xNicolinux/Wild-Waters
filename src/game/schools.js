// Fish one can see: schools of the species that live here at this hour, wandering under the surface, keeping
// out of the shallows and bolting from boats and waders. Pure state + update (no rendering), so it can be
// tested with a fake lake. Values: src/data/schools.json; species: src/data/fishing.json.
import { pickSpecies } from './fishing.js';

const TAU = Math.PI * 2;
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;

export class Schools {
  /**
   * @param {object} cfg src/data/schools.json
   * @param {object[]} species src/data/fishing.json species
   * @param {(x:number,z:number)=>number} depthAt water depth, positive under the lake surface
   * @param {(x:number,z:number)=>string} regionAt
   * @param {() => number} [rand]
   */
  constructor(cfg, species, depthAt, regionAt, rand = Math.random) {
    this.cfg = cfg; this.species = species; this.depthAt = depthAt; this.regionAt = regionAt; this.rand = rand;
    this.list = [];
    this.t = 0;
  }

  _range([a, b]) { return lerp(a, b, this.rand()); }

  /** a new school somewhere in the ring around the focus, or null if that spot is not water enough */
  _spawn(focus, night, from) {
    const c = this.cfg, a = this.rand() * TAU, r = lerp(from, c.far, this.rand());
    const x = focus.x + Math.sin(a) * r, z = focus.z + Math.cos(a) * r;
    if (this.depthAt(x, z) < c.minDepth) return null;
    const s = pickSpecies(this.species, night, this.rand, this.regionAt(x, z));
    const [lo, hi] = c.size[s.rarity];
    const n = lo + Math.floor(this.rand() * (hi - lo + 1));
    // loose formation: each fish has its own place and its own rhythm
    const fish = Array.from({ length: n }, () => ({
      side: (this.rand() * 2 - 1) * c.spread, along: (this.rand() * 2 - 1) * c.spread, up: this.rand() - 0.5,
      cm: lerp(s.cm[0], s.cm[1], this.rand() * this.rand()), phase: this.rand() * TAU,
    }));
    return { species: s, night, x, z, heading: this.rand() * TAU, depth: this._range(c.depth), speed: this._range(c.speed), fear: 0, age: 0, fish };
  }

  /**
   * @param {number} dt seconds
   * @param {{focus:{x:number,z:number}, night:boolean, threats:{x:number,z:number}[], lure?:{x:number,z:number}|null}} world
   *   focus: where the schools are kept (the player); threats: what makes noise in the water; lure: a float on the water
   */
  update(dt, { focus, night, threats, lure = null }) {
    const c = this.cfg, F = c.fear;
    const first = this.t === 0;
    this.t += dt;
    this.list = this.list.filter((s) => Math.hypot(s.x - focus.x, s.z - focus.z) <= c.drop && (s.species.when === 'any' || (s.species.when === 'night') === night));
    for (let tries = 0; this.list.length < c.count && tries < (first ? c.count * 6 : 2); tries++) {
      // the first ones may be close; later ones arrive from further out, so none pops up at the feet
      const s = this._spawn(focus, night, first ? c.near : (c.near + c.far) / 2);
      if (s) { if (first) s.age = c.fadeIn; this.list.push(s); }
    }
    for (const s of this.list) {
      s.age += dt;
      for (const q of threats) {
        if (Math.hypot(s.x - q.x, s.z - q.z) >= F.radius) continue;
        s.fear = F.calmAfter;
        s.flee = Math.atan2(s.x - q.x, s.z - q.z);
      }
      s.fear = Math.max(0, s.fear - dt);
      const scared = s.fear / F.calmAfter;
      // wander; when frightened, turn hard away from what caused it
      s.heading += scared > 0 ? wrap(s.flee - s.heading) * Math.min(1, dt * 6)
        : Math.sin(this.t * 0.37 + s.fish[0].phase * 5) * c.turn * 0.4 * dt;
      // a school that finds a float stays about it
      let speed = lerp(s.speed, F.speed, scared);
      if (lure && !scared) {
        const d = Math.hypot(lure.x - s.x, lure.z - s.z);
        if (d < c.lure.radius) {
          s.heading += wrap(Math.atan2(lure.x - s.x, lure.z - s.z) - s.heading) * Math.min(1, dt * 2);
          speed *= Math.min(1, d / c.lure.radius);
        }
      }
      // shallows ahead: turn until there is water again
      const ahead = (h) => this.depthAt(s.x + Math.sin(h) * c.lookAhead, s.z + Math.cos(h) * c.lookAhead);
      if (ahead(s.heading) < c.minDepth) {
        const left = ahead(s.heading - 1.2), right = ahead(s.heading + 1.2);
        s.heading += (right >= left ? 1 : -1) * c.turn * 3 * dt;
      }
      const x = s.x + Math.sin(s.heading) * speed * dt, z = s.z + Math.cos(s.heading) * speed * dt;
      if (this.depthAt(x, z) >= c.minDepth) { s.x = x; s.z = z; }
      else s.heading += Math.PI * dt;
    }
  }

  /** @returns {object|null} species of the closest school reaching within r of (x,z) */
  at(x, z, r) {
    let best = null, near = r + this.cfg.spread;
    for (const s of this.list) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d <= near) { near = d; best = s.species; }
    }
    return best;
  }

  /**
   * Calls f for every fish with its place in the world.
   * @param {(x:number,y:number,z:number,heading:number,length:number,species:object,phase:number,hurry:number)=>void} f
   */
  each(f) {
    const c = this.cfg;
    for (const s of this.list) {
      const scared = s.fear / c.fear.calmAfter, open = 1 + scared * (c.fear.scatter - 1);
      const sin = Math.sin(s.heading), cos = Math.cos(s.heading), grown = Math.min(1, s.age / c.fadeIn);
      for (const q of s.fish) {
        const side = q.side * open + Math.sin(this.t * 0.9 + q.phase) * 0.18;
        const along = q.along * open + Math.sin(this.t * 0.6 + q.phase * 2) * 0.22;
        const x = s.x + cos * side + sin * along, z = s.z - sin * side + cos * along;
        const bed = -this.depthAt(x, z);
        if (bed > -0.12) continue;                    // never out of the water
        const length = Math.max(c.minLength, q.cm / 100) * grown;
        const y = Math.min(-0.1, Math.max(bed + 0.08, -s.depth - q.up * 0.3));
        f(x, y, z, s.heading + Math.cos(this.t * 0.9 + q.phase) * 0.18, length, s.species, q.phase, scared);
      }
    }
  }
}
