// Which regions the player has already walked into. Survives reloads, like the coins.

export class Discovery {
  /**
   * @param {{getItem:(k:string)=>string|null, setItem:(k:string,v:string)=>void}|null} storage e.g. localStorage
   * @param {{start:string[], locked:string[]}} cfg regions known from the start / that cannot be discovered yet
   */
  constructor(storage, cfg, key = 'wildwaters.regions') {
    this.storage = storage; this.key = key; this.locked = new Set(cfg.locked);
    let saved = [];
    try { saved = JSON.parse(storage?.getItem(key) ?? '[]'); } catch { /* a broken save only forgets the map */ }
    this.known = new Set([...cfg.start, ...(Array.isArray(saved) ? saved : [])]);
  }

  has(id) { return this.known.has(id); }

  /** @returns {boolean} true the first time the player enters a region */
  enter(id) {
    if (this.known.has(id) || this.locked.has(id)) return false;
    this.known.add(id);
    this.storage?.setItem(this.key, JSON.stringify([...this.known]));
    return true;
  }
}
