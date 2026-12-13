// The bait box (src/data/baits.json): what is on the hook, how many are left, what it attracts. Pure.

export class BaitBox {
  /**
   * @param {object} cfg src/data/baits.json
   * @param {{counts?:Record<string,number>, selected?:string}} [saved]
   */
  constructor(cfg, saved = {}) {
    this.list = cfg.list;
    this.counts = Object.fromEntries(cfg.list.map((b) => [b.id, saved.counts?.[b.id] ?? b.start]));
    this.selected = this.has(saved.selected) ? saved.selected : cfg.list[0].id;
  }

  /** true if there is at least one of this bait to put on the hook */
  has(id) { return !!id && this.counts[id] !== undefined && this.counts[id] !== 0; }

  /** the bait on the hook */
  get current() { return this.list.find((b) => b.id === this.selected); }

  /** how many of the current one are left; -1 when it never runs out */
  get left() { return this.current.reusable ? -1 : this.counts[this.selected]; }

  /** switches to the next bait in stock */
  next() {
    const i = this.list.indexOf(this.current);
    for (let k = 1; k <= this.list.length; k++) {
      const b = this.list[(i + k) % this.list.length];
      if (this.has(b.id)) { this.selected = b.id; return b; }
    }
    return this.current;
  }

  /** a fish took it: one less, and back to the first bait when it runs out */
  use() {
    if (this.current.reusable || this.counts[this.selected] < 0) return;
    this.counts[this.selected] = Math.max(0, this.counts[this.selected] - 1);
    if (!this.counts[this.selected]) this.selected = this.list[0].id;
  }

  /** @param {string} id @param {number} n bought */
  add(id, n) { if (this.counts[id] !== undefined && this.counts[id] >= 0) this.counts[id] += n; }

  toJSON() { return { counts: this.counts, selected: this.selected }; }
}
