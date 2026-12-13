// What the fisher carries (user request of 2026-12-13): nine squares chosen with 1-9 and a bucket that keeps fish
// and bait. Also what has been set down on the ground. Pure.
//   item: {type:'hands'} | {type:'rod'} | {type:'bucket'} | {type:'bait', id, n} | {type:'fish', fish}

export class Inventory {
  /** @param {object} cfg src/data/inventory.json  @param {object} [saved] */
  constructor(cfg, saved) {
    this.cfg = cfg;
    this.slots = Array.from({ length: cfg.slots }, (_, i) => (saved ? saved.slots?.[i] ?? null : cfg.start[i] ? { type: cfg.start[i] } : null));
    this.bucket = saved?.bucket ?? [];
    this.ground = saved?.ground ?? [];                    // {item, x, z}
    this.selected = saved?.selected ?? 0;
    this.near = false;                                    // is the fisher next to the bucket on the ground?
    // the tools can never be lost, whatever the save says
    for (const type of cfg.start) {
      const there = this.slots.some((s) => s?.type === type) || this.ground.some((g) => g.item.type === type);
      const free = this.slots.indexOf(null);
      if (!there && free >= 0) this.slots[free] = { type };
    }
  }

  get held() { return this.slots[this.selected]; }
  /** what the hands are doing: an empty square or a pouch of bait leaves them free */
  get holding() { const t = this.held?.type; return t === 'rod' || t === 'bucket' || t === 'fish' ? t : 'hands'; }
  get carriesBucket() { return this.slots.some((s) => s?.type === 'bucket'); }
  get bucketUsable() { return this.carriesBucket || this.near; }

  select(i) { if (i >= 0 && i < this.slots.length) this.selected = i; }

  /** metres-based: call once a frame so a bucket on the ground counts while the fisher is beside it */
  see(x, z) { this.near = this.ground.some((g) => g.item.type === 'bucket' && Math.hypot(g.x - x, g.z - z) <= this.cfg.reach * 1.5); }

  /** into a square: bait joins its own pouch; @returns {boolean} false if there is no room */
  add(item) {
    if (item.type === 'bait') {
      const pouch = this.slots.find((s) => s?.type === 'bait' && s.id === item.id)
        ?? (this.bucketUsable ? this.bucket.find((s) => s.type === 'bait' && s.id === item.id) : null);
      if (pouch) { pouch.n += item.n; return true; }
    }
    const free = this.slots.indexOf(null);
    if (free >= 0) { this.slots[free] = item; return true; }
    return this.bucketUsable && this.putInBucket(item);
  }

  /** @returns {boolean} */
  putInBucket(item) {
    if (item.type !== 'bait' && item.type !== 'fish') return false;
    const pouch = item.type === 'bait' && this.bucket.find((s) => s.type === 'bait' && s.id === item.id);
    if (pouch) { pouch.n += item.n; return true; }
    if (this.bucket.length >= this.cfg.bucketSize) return false;
    this.bucket.push(item);
    return true;
  }

  /** a square's content into the bucket; @returns {boolean} */
  toBucket(i) {
    const item = this.slots[i];
    if (!item || !this.putInBucket(item)) return false;
    this.slots[i] = null;
    return true;
  }

  /** out of the bucket into a free square; @returns {boolean} */
  fromBucket(k) {
    const item = this.bucket[k];
    if (!item) return false;
    const pouch = item.type === 'bait' && this.slots.find((s) => s?.type === 'bait' && s.id === item.id);
    const free = this.slots.indexOf(null);
    if (pouch) pouch.n += item.n;
    else if (free >= 0) this.slots[free] = item;
    else return false;
    this.bucket.splice(k, 1);
    return true;
  }

  /** room for one more of this bait */
  roomFor(id) {
    const has = (list) => list.some((s) => s?.type === 'bait' && s.id === id);
    return has(this.slots) || this.slots.includes(null) || (this.bucketUsable && (has(this.bucket) || this.bucket.length < this.cfg.bucketSize));
  }

  /** squares first, then the bucket if it is at hand */
  _all() { return this.bucketUsable ? [...this.slots, ...this.bucket] : this.slots; }

  _remove(item) {
    const i = this.slots.indexOf(item);
    if (i >= 0) this.slots[i] = null;
    else this.bucket.splice(this.bucket.indexOf(item), 1);
  }

  /** bait stock, for game/bait.js */
  count(id) { return this._all().reduce((a, s) => a + (s?.type === 'bait' && s.id === id ? s.n : 0), 0); }
  take(id) {
    const s = this._all().find((x) => x?.type === 'bait' && x.id === id);
    if (!s) return false;
    if (--s.n <= 0) this._remove(s);
    return true;
  }
  put(id, n) { return this.add({ type: 'bait', id, n }); }

  /** fish within reach: in the squares and in the bucket */
  fishItems() { return this._all().filter((s) => s?.type === 'fish'); }
  removeFish(item) { this._remove(item); }

  /** sets the held fish or bucket down at (x,z); @returns {boolean} */
  drop(x, z) {
    const item = this.held;
    if (item?.type !== 'fish' && item?.type !== 'bucket') return false;
    this.ground.push({ item, x, z });
    this.slots[this.selected] = null;
    return true;
  }

  /** the thing on the ground within reach of (x,z), or null */
  groundAt(x, z) {
    let best = null, d = this.cfg.reach;
    for (const g of this.ground) { const k = Math.hypot(g.x - x, g.z - z); if (k <= d) { best = g; d = k; } }
    return best;
  }

  /** picks it up into a free square; @returns {boolean} */
  pick(g) {
    const free = this.slots.indexOf(null);
    if (free < 0 || !this.ground.includes(g)) return false;
    this.slots[free] = g.item;
    this.ground.splice(this.ground.indexOf(g), 1);
    return true;
  }

  toJSON() { return { slots: this.slots, bucket: this.bucket, ground: this.ground, selected: this.selected }; }
}
