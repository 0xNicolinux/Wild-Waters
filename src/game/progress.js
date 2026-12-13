// The saved game: the fish basket, the rods, the bait box and the fishing record, plus what the village stall
// does with them (src/data/shop.json). Coins live in wallet.js; camps and the map keep their own saves. Pure.
import { BaitBox } from './bait.js';

export class Progress {
  /**
   * @param {{getItem:(k:string)=>string|null, setItem:(k:string,v:string)=>void}|null} storage e.g. localStorage
   * @param {object} shop src/data/shop.json
   * @param {object} baits src/data/baits.json
   */
  constructor(storage, shop, baits, key = 'wildwaters.save') {
    this.storage = storage; this.key = key; this.shop = shop;
    let s = {};
    try { s = JSON.parse(storage?.getItem(key) ?? '{}') ?? {}; } catch { /* a broken save starts over */ }
    this.bag = new BaitBox(baits, s.bag);
    this.basket = Array.isArray(s.basket) ? s.basket : [];
    const known = new Set(shop.rods.map((r) => r.id));
    this.rods = new Set([shop.rods[0].id, ...(s.rods ?? []).filter((id) => known.has(id))]);
    this.rodId = this.rods.has(s.rod) ? s.rod : shop.rods[0].id;
    this.fishing = { xp: s.fishing?.xp ?? 0, chests: s.fishing?.chests ?? 0, caught: s.fishing?.caught ?? [] };
  }

  get rod() { return this.shop.rods.find((r) => r.id === this.rodId); }

  save() {
    try {
      this.storage?.setItem(this.key, JSON.stringify({ bag: this.bag, basket: this.basket, rods: [...this.rods], rod: this.rodId, fishing: this.fishing }));
    } catch { /* storage full or blocked: the game goes on unsaved */ }
  }

  /** a catch goes into the basket */
  keep({ species, kg, cm, quality, value }) { this.basket.push({ id: species.id, kg, cm, quality, value }); this.save(); }

  /** coins the whole basket is worth */
  get basketValue() { return this.basket.reduce((a, f) => a + f.value, 0); }

  /** sells one fish (by index) or, with no index, all of them; @returns {number} coins paid */
  sell(wallet, index) {
    const sold = index === undefined ? this.basket.splice(0) : this.basket.splice(index, 1);
    const coins = sold.reduce((a, f) => a + f.value, 0);
    wallet.add(coins); this.save();
    return coins;
  }

  /** @returns {boolean} false if it cannot be bought (no coins, or a one-off already owned) */
  buyBait(wallet, id) {
    const item = this.shop.baits.find((b) => b.id === id);
    if (!item || (item.once && this.bag.has(id)) || !wallet.spend(item.price)) return false;
    this.bag.add(id, item.pack); this.save();
    return true;
  }

  /** buys a rod, or just takes it in hand if already owned; @returns {boolean} */
  takeRod(wallet, id) {
    const rod = this.shop.rods.find((r) => r.id === id);
    if (!rod || (!this.rods.has(id) && !wallet.spend(rod.price))) return false;
    this.rods.add(id); this.rodId = id; this.save();
    return true;
  }
}
