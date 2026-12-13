// Bare hands: pick things up, set them down and search the ground for bait. Pure.

export class Hands {
  /**
   * @param {object} cfg src/data/inventory.json
   * @param {{inv:import('./inventory.js').Inventory, trees:number[][], rand?:()=>number}} o trees: [x,z] of trunks and logs
   */
  constructor(cfg, { inv, trees, rand = Math.random }) {
    this.cfg = cfg; this.inv = inv; this.rand = rand;
    this.cells = new Map();
    for (const [x, z] of trees) {
      const k = this._cell(x, z);
      if (!this.cells.has(k)) this.cells.set(k, []);
      this.cells.get(k).push([x, z]);
    }
    this.spent = [];                        // places searched lately: {x,z,until}
    this.search = null; this.t = 0;
  }

  _cell(x, z, di = 0, dj = 0) { return (Math.floor(x / 8) + di) * 100000 + Math.floor(z / 8) + dj; }

  nearTree(x, z) {
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        if ((this.cells.get(this._cell(x, z, i, j)) ?? []).some(([tx, tz]) => Math.hypot(tx - x, tz - z) <= this.cfg.forage.treeReach)) return true;
      }
    }
    return false;
  }

  /** what a click would do now: 'put' | 'pickBucket' | 'pickFish' | 'worm' | 'cricket' | 'openBucket' | null */
  action(at, ground) {
    const holding = this.inv.holding;
    if (holding === 'rod') return null;
    if (holding === 'bucket') return 'openBucket';
    if (holding === 'fish') return 'put';
    const g = this.inv.groundAt(at.x, at.z);
    if (g) return g.item.type === 'bucket' ? 'pickBucket' : 'pickFish';
    const f = this.cfg.forage;
    if (!ground.soil || ground.height < f.grassHeight) return null;
    if (this.spent.some((s) => s.until > this.t && Math.hypot(s.x - at.x, s.z - at.z) < f.radius)) return null;
    return this.nearTree(at.x, at.z) ? 'worm' : 'cricket';
  }

  /**
   * @param {number} dt
   * @param {{pressed:boolean, moving:boolean, x:number, z:number, yaw:number, ground:{height:number, soil:boolean}}} s
   *   ground: under the fisher; soil is false on wooden decks
   * @returns {{action:string|null, searching:number|null, event:null|{type:string, id?:string, n?:number}}}
   */
  update(dt, s) {
    this.t += dt;
    if (this.search) {
      const q = this.search;
      if (s.moving || this.inv.holding !== 'hands') this.search = null;
      else if ((q.done += dt) >= this.cfg.forage.seconds) {
        this.search = null;
        return { action: null, searching: null, event: this._found(q) };
      } else return { action: q.kind, searching: q.done / this.cfg.forage.seconds, event: null };
    }
    const action = this.action(s, s.ground);
    let event = null;
    if (s.pressed && action) {
      if (action === 'put') {
        const x = s.x + Math.sin(s.yaw) * this.cfg.put, z = s.z + Math.cos(s.yaw) * this.cfg.put;
        event = this.inv.drop(x, z) ? { type: 'put' } : null;
      } else if (action === 'pickBucket' || action === 'pickFish') {
        event = { type: this.inv.pick(this.inv.groundAt(s.x, s.z)) ? 'picked' : 'full' };
      } else if (action === 'openBucket') event = { type: 'open' };
      else this.search = { kind: action, done: 0, x: s.x, z: s.z };
    }
    return { action, searching: this.search ? 0 : null, event };
  }

  _found(q) {
    const f = this.cfg.forage, what = f[q.kind];
    this.spent = this.spent.filter((s) => s.until > this.t);
    this.spent.push({ x: q.x, z: q.z, until: this.t + f.cooldown });
    if (this.rand() >= what.chance) return { type: 'nothing' };
    const n = what.min + Math.floor(this.rand() * (what.max - what.min + 1));
    return this.inv.put(what.id, n) ? { type: 'found', id: what.id, n } : { type: 'full' };
  }
}
