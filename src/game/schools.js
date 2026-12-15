// Fish one can see: schools of the species that live here at this hour, wandering under the surface, keeping
// out of the shallows and bolting from boats and waders. Pure state + update (no rendering), so it can be
// tested with a fake lake. Values: src/data/schools.json; species: src/data/fishing.json.
import { pickSpecies } from './fishing.js';

const TAU = Math.PI * 2;
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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

  /** how a species carries itself (cfg.habits, by its behaviour in fishing.json) */
  _habit(species) { return this.cfg.habits[species.behaviour] ?? this.cfg.habits.calm; }

  /** a new school somewhere in the ring around the focus, or null if that spot is not water enough */
  _spawn(focus, night, from) {
    const c = this.cfg, a = this.rand() * TAU, r = lerp(from, c.far, this.rand());
    const x = focus.x + Math.sin(a) * r, z = focus.z + Math.cos(a) * r;
    if (this.depthAt(x, z) < c.minDepth) return null;
    const s = pickSpecies(this.species, night, this.rand, this.regionAt(x, z));
    const [lo, hi] = c.size[s.rarity];
    const n = lo + Math.floor(this.rand() * (hi - lo + 1));
    const h = this._habit(s);
    // loose formation: each fish has its own place, rhythm and nerve
    const fish = Array.from({ length: n }, () => ({
      side: (this.rand() * 2 - 1) * h.spread, along: (this.rand() * 2 - 1) * h.spread, up: this.rand() - 0.5,
      cm: lerp(s.cm[0], s.cm[1], this.rand() * this.rand()), phase: this.rand() * TAU,
      away: this.rand() * TAU, nerve: 0.4 + this.rand() * 1.2,
    }));
    return { species: s, night, x, z, heading: this.rand() * TAU, depth: this._range(h.depth), speed: this._range(h.speed), fear: 0, caution: 0, interest: 0, age: 0, beat: 0, resting: false, fish };
  }

  /**
   * @param {number} dt seconds
   * @param {{focus:{x:number,z:number}, night:boolean, threats:{x:number,z:number}[], lure?:{x:number,z:number}|null}} world
   *   focus: where the schools are kept (the player); threats: what makes noise in the water; lure: a float on the water
   */
  update(dt, { focus, night, threats, lure = null }) {
    const c = this.cfg;
    const first = this.t === 0;
    this.t += dt;
    this.list = this.list.filter((s) => Math.hypot(s.x - focus.x, s.z - focus.z) <= c.drop && (s.species.when === 'any' || (s.species.when === 'night') === night));
    for (let tries = 0; this.list.length < c.count && tries < (first ? c.count * 6 : 2); tries++) {
      // the first ones may be close; later ones arrive from further out, so none pops up at the feet
      const s = this._spawn(focus, night, first ? c.near : (c.near + c.far) / 2);
      if (s) { if (first) s.age = c.fadeIn; this.list.push(s); }
    }
    for (const s of this.list) {
      const h = this._habit(s.species), F = h.fear;
      s.age += dt;
      // Keep the last escape bearing after the noise stops. A passing boat
      // shouldn't override a closer wader just because it was listed last.
      let danger = null, nearest = F.radius * F.radius;
      for (const q of threats) {
        const d2 = (s.x - q.x) ** 2 + (s.z - q.z) ** 2;
        if (d2 < nearest) { danger = q; nearest = d2; }
      }
      if (danger) {
        s.fear = F.calmAfter;
        s.caution = F.caution;
        s.flee = nearest > 0 ? Math.atan2(s.x - danger.x, s.z - danger.z) : s.heading;
      } else {
        // Only the part of the step after flight counts towards regrouping.
        s.caution = Math.max(0, s.caution - Math.max(0, dt - s.fear));
        s.fear = Math.max(0, s.fear - dt);
      }
      const scared = s.fear / F.calmAfter;
      // swim a while, hang still a while
      if ((s.beat -= dt) <= 0) { s.resting = !s.resting && h.rest[1] > 0; s.beat = this._range(s.resting ? h.rest : h.burst); }
      let speed = s.speed * (s.resting ? 0.08 : 1);
      const L = h.lure;
      const d = lure && !scared && !s.caution ? Math.hypot(lure.x - s.x, lure.z - s.z) : Infinity;
      if (d < L.radius) {
        // Inspect the float, then close in. The lead fish's temperament
        // staggers the approaches without drawing random numbers per frame.
        s.interest = Math.min(1, s.interest + dt / (L.hesitate * s.fish[0].nerve));
        const approach = clamp((s.interest - 0.5) * 2, 0, 1);
        const to = Math.atan2(lure.x - s.x, lure.z - s.z);
        // Tangent at the preferred radius, steering outward if too close.
        const around = clamp(2 - d / L.ring, 0, 1.5) * Math.PI / 2;
        const target = to + around * (s.fish[0].phase > Math.PI ? 1 : -1);
        s.heading += wrap(target - s.heading) * (1 - Math.exp(-dt * L.pull));
        speed = Math.min(speed, 0.15 + Math.abs(d - L.ring) * 0.5) * lerp(0.12, 1, approach);
      } else {
        s.interest = 0;
        if (scared) {
          s.heading += wrap(s.flee - s.heading) * (1 - Math.exp(-dt * 6));
          speed = lerp(s.speed, F.speed, scared);
        } else {
          s.heading += Math.sin(this.t * 0.37 + s.fish[0].phase * 5) * h.turn * 0.4 * dt;
          if (s.caution > 0) speed *= lerp(1, 0.4, s.caution / F.caution);
        }
      }
      // shallows ahead: turn until there is water again
      const ahead = (h) => this.depthAt(s.x + Math.sin(h) * c.lookAhead, s.z + Math.cos(h) * c.lookAhead);
      if (ahead(s.heading) < c.minDepth) {
        const left = ahead(s.heading - 1.2), right = ahead(s.heading + 1.2);
        s.heading += (right >= left ? 1 : -1) * h.turn * 3 * dt;
      }
      const x = s.x + Math.sin(s.heading) * speed * dt, z = s.z + Math.cos(s.heading) * speed * dt;
      if (this.depthAt(x, z) >= c.minDepth) { s.x = x; s.z = z; }
      else s.heading += Math.PI * dt;
    }
  }

  /** @returns {object|null} species of the closest undisturbed school reaching within r of (x,z) */
  at(x, z, r) {
    let best = null, near = Infinity;
    for (const s of this.list) {
      if (s.fear > 0 || s.caution > 0) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d <= r + this._habit(s.species).spread && d < near) { near = d; best = s.species; }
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
      const h = this._habit(s.species), scared = s.fear / h.fear.calmAfter;
      const sin = Math.sin(s.heading), cos = Math.cos(s.heading), grown = Math.min(1, s.age / c.fadeIn);
      for (const q of s.fish) {
        // frightened, each one breaks its own way, the jumpy ones furthest
        const burst = scared * (h.fear.scatter - 1) * q.nerve;
        const side = q.side + Math.sin(this.t * 0.9 * q.nerve + q.phase) * 0.22 + Math.sin(q.away) * burst;
        const along = q.along + Math.sin(this.t * 0.6 * q.nerve + q.phase * 2) * 0.28 + Math.cos(q.away) * burst;
        const x = s.x + cos * side + sin * along, z = s.z - sin * side + cos * along;
        const bed = -this.depthAt(x, z);
        if (bed > -0.12) continue;                    // never out of the water
        const length = Math.max(c.minLength, q.cm / 100) * grown;
        const y = Math.min(-0.1, Math.max(bed + 0.08, -s.depth - q.up * 0.3));
        const own = Math.cos(this.t * 0.9 * q.nerve + q.phase) * 0.3 + wrap(q.away) * Math.min(1, burst) * 0.6;
        f(x, y, z, s.heading + own, length, s.species, q.phase, s.resting && !scared ? -0.4 : scared);
      }
    }
  }
}
