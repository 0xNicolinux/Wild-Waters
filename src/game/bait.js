// The bait box (src/data/baits.json): what is on the hook, how many are left, what it attracts. Pure.

export class BaitBox {
  /**
   * @param {object} cfg src/data/baits.json
   * @param {{count:(id:string)=>number, take:(id:string)=>boolean, put:(id:string,n:number)=>boolean}} stock where the bait is kept (game/inventory.js)
   * @param {string} [selected]
   */
  constructor(cfg, stock, selected) {
    this.list = cfg.list; this.stock = stock;
    this.selected = this.list.some((b) => b.id === selected) ? selected : this.list[0].id;
  }

  _def(id) { return this.list.find((b) => b.id === id); }

  /** how many there are; -1 when it never runs out */
  count(id) { return this._def(id).start < 0 ? -1 : this.stock.count(id); }

  /** true if there is at least one of this bait to put on the hook */
  has(id) { return !!this._def(id) && this.count(id) !== 0; }

  /** the bait on the hook; the first one while the chosen one is not at hand */
  get current() { return this.has(this.selected) ? this._def(this.selected) : this.list[0]; }

  /** how many of the current one are left; -1 when it is not used up */
  get left() { return this.current.reusable ? -1 : this.count(this.current.id); }

  /** switches to the next bait in stock */
  next() {
    const i = this.list.indexOf(this.current);
    for (let k = 1; k <= this.list.length; k++) {
      const b = this.list[(i + k) % this.list.length];
      if (this.has(b.id)) { this.selected = b.id; return b; }
    }
    return this.current;
  }

  /** a fish took it: one less */
  use() {
    const b = this.current;
    if (!b.reusable && b.start >= 0) this.stock.take(b.id);
  }

  /** @param {string} id @param {number} n bought; @returns {boolean} false with no room */
  add(id, n) { return this.stock.put(id, n); }
}
