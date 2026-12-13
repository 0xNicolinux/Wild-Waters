// Rules of the fisher's camps (design/game-brief.md "Acampamentos"): where one may be built, the list that
// survives reloads, and roasting a marshmallow. No rendering.

const SAMPLES = 8;

/**
 * @param {{heightAt:(x:number,z:number)=>number, blocked?:(x:number,z:number,r:number)=>boolean}} world
 * @param {object} cfg src/data/camp.json
 * @param {{x:number,z:number,region:string}[]} camps already built
 * @param {{x:number,z:number,region:string}} at where the fire would go
 * @returns {null|'water'|'steep'|'trees'|'region'|'near'} why not, or null when it can be built
 */
export function siteProblem(world, cfg, camps, at) {
  if (camps.some((c) => c.region === at.region)) return 'region';
  if (camps.some((c) => Math.hypot(c.x - at.x, c.z - at.z) < cfg.minSpacing)) return 'near';
  let low = Infinity, high = -Infinity;
  for (const r of [0, cfg.radius / 2, cfg.radius]) {
    for (let i = 0; i < SAMPLES; i++) {
      const a = (i / SAMPLES) * Math.PI * 2, h = world.heightAt(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r);
      low = Math.min(low, h); high = Math.max(high, h);
    }
  }
  if (low < cfg.minHeight) return 'water';
  if (high - low > cfg.maxStep) return 'steep';
  if (world.blocked?.(at.x, at.z, cfg.treeGap)) return 'trees';
  return null;
}

/** The camps that exist, saved in the browser. Each is {x, z, yaw, region}; yaw points from the seat to the tent. */
export class Camps {
  constructor(storage, key = 'wildwaters.camps') {
    this.storage = storage; this.key = key;
    let saved = [];
    try { saved = JSON.parse(storage?.getItem(key) ?? '[]'); } catch { /* a broken save only loses the camps */ }
    this.list = (Array.isArray(saved) ? saved : []).filter((c) => c && [c.x, c.z, c.yaw].every(Number.isFinite));
  }

  save() { this.storage?.setItem(this.key, JSON.stringify(this.list)); }
  add(camp) { this.list.push(camp); this.save(); }
  remove(camp) { this.list = this.list.filter((c) => c !== camp); this.save(); }

  /** @returns {object|null} the closest camp within `reach` */
  near(x, z, reach) {
    let best = null, d = reach;
    for (const c of this.list) { const k = Math.hypot(c.x - x, c.z - z); if (k <= d) { best = c; d = k; } }
    return best;
  }
}

/** A marshmallow on a stick: hold to bring it to the fire, let go to take it out. */
export class Roast {
  constructor(cfg) { this.cfg = cfg; this.reset(); }

  reset() { this.heat = 0; this.closeness = 0; this.holding = false; }

  get stage() { return this.heat >= this.cfg.burnt ? 'burnt' : this.heat >= this.cfg.golden ? 'golden' : 'raw'; }

  /** @returns {null|'raw'|'golden'|'burnt'} set on the frame the player takes it out (or it catches fire) */
  update(dt, held) {
    this.closeness += ((held ? 1 : 0) - this.closeness) * (1 - Math.exp(-6 * dt));
    if (held) {
      this.holding = true;
      this.heat = Math.min(1, this.heat + this.cfg.perSecond * dt * this.closeness);
      if (this.heat < 1) return null;
    } else if (!this.holding) return null;
    this.holding = false;
    return this.stage;
  }
}
