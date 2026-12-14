// The saved game: the inventory (fish and bait), the rods and the fishing record, plus what the village stall
// does with them (src/data/shop.json). Coins live in wallet.js; camps and the map keep their own saves. Pure.
import { BaitBox } from './bait.js';
import { Inventory } from './inventory.js';

export class Progress {
  /**
   * @param {{getItem:(k:string)=>string|null, setItem:(k:string,v:string)=>void}|null} storage e.g. localStorage
   * @param {object} shop src/data/shop.json
   * @param {object} baits src/data/baits.json
   * @param {object} items src/data/inventory.json
   */
  constructor(storage, shop, baits, items, key = 'wildwaters.save') {
    this.storage = storage; this.key = key; this.shop = shop;
    let s = {};
    try { s = JSON.parse(storage?.getItem(key) ?? '{}') ?? {}; } catch { /* a broken save starts over */ }
    this.inv = new Inventory(items, s.inv);
    if (!s.inv) {
      // a new game, or one saved before there was an inventory: bait and basket go into the bucket
      for (const b of baits.list) {
        const n = s.bag?.counts?.[b.id] ?? b.start;
        if (n > 0) this.inv.bucket.push({ type: 'bait', id: b.id, n });
      }
      for (const fish of s.basket ?? []) this.inv.bucket.push({ type: 'fish', fish });
    }
    this.bag = new BaitBox(baits, this.inv, s.bag?.selected);
    const known = new Set(shop.rods.map((r) => r.id));
    this.rods = new Set([shop.rods[0].id, ...(s.rods ?? []).filter((id) => known.has(id))]);
    this.rodId = this.rods.has(s.rod) ? s.rod : shop.rods[0].id;
    this.boat = s.boat === true;            // the rowing boat is bought once
    this.vehicles = new Set(s.vehicles ?? []); // ids of the land vehicles owned (vehicles.json)
    this.campUpgrades = new Set(s.camp ?? []);  // ids of the camp upgrades owned (camp.json)
    this.fishing = { xp: s.fishing?.xp ?? 0, chests: s.fishing?.chests ?? 0, caught: s.fishing?.caught ?? [] };
    this.records = { ...s.records };         // per species id: {n, kg, cm}, the biggest by weight
  }

  get rod() { return this.shop.rods.find((r) => r.id === this.rodId); }

  save() {
    try {
      this.storage?.setItem(this.key, JSON.stringify({ inv: this.inv, bag: { selected: this.bag.selected }, rods: [...this.rods], rod: this.rodId, boat: this.boat, vehicles: [...this.vehicles], camp: [...this.campUpgrades], fishing: this.fishing, records: this.records }));
    } catch { /* storage full or blocked: the game goes on unsaved */ }
  }

  /** counts a catch for the diary and keeps the heaviest of its kind; saved with the next save() */
  record({ species, kg, cm }) {
    const r = this.records[species.id] ?? { n: 0, kg: 0, cm: 0 };
    this.records[species.id] = kg > r.kg ? { n: r.n + 1, kg, cm } : { ...r, n: r.n + 1 };
  }

  /** a catch goes into a free square (or the bucket); @returns {boolean} false with no room: it swims away */
  keep({ species, kg, cm, quality, value }) {
    const kept = this.inv.add({ type: 'fish', fish: { id: species.id, kg, cm, quality, value } });
    this.save();
    return kept;
  }

  /** the fish at hand */
  get basket() { return this.inv.fishItems().map((s) => s.fish); }

  /** coins they are all worth */
  get basketValue() { return this.basket.reduce((a, f) => a + f.value, 0); }

  /** sells one fish (by index in `basket`) or, with no index, all of them; @returns {number} coins paid */
  sell(wallet, index) {
    const items = this.inv.fishItems(), sold = index === undefined ? items : items.slice(index, index + 1);
    for (const item of sold) this.inv.removeFish(item);
    const coins = sold.reduce((a, s) => a + s.fish.value, 0);
    wallet.add(coins); this.save();
    return coins;
  }

  /** @returns {boolean} false if already owned or too dear */
  buyBoat(wallet) {
    if (this.boat || !wallet.spend(this.shop.boat.price)) return false;
    this.boat = true; this.save();
    return true;
  }

  /** @param {{id:string, price:number}} def vehicles.json entry; @returns {boolean} false if owned or too dear */
  buyVehicle(wallet, def) {
    if (this.vehicles.has(def.id) || !wallet.spend(def.price)) return false;
    this.vehicles.add(def.id); this.save();
    return true;
  }

  /** @param {{id:string, price:number}} def camp.json upgrade; @returns {boolean} false if owned or too dear */
  buyCampUpgrade(wallet, def) {
    if (this.campUpgrades.has(def.id) || !wallet.spend(def.price)) return false;
    this.campUpgrades.add(def.id); this.save();
    return true;
  }

  /** @returns {boolean} false if it cannot be bought (no coins, no room, or a one-off already owned) */
  buyBait(wallet, id) {
    const item = this.shop.baits.find((b) => b.id === id);
    if (!item || (item.once && this.bag.has(id)) || !this.inv.roomFor(id) || !wallet.spend(item.price)) return false;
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
