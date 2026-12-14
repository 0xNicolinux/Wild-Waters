// The player's coins: what a catch is worth (src/data/economy.json) and a balance that survives reloads.

/** @returns {number} coins paid for a fish {species:{id}, kg, quality, difficulty?, perfect?}: a hard fight pays more */
export function fishValue(cfg, fish) {
  const raw = (cfg.pricePerKg[fish.species.id] ?? 0) * fish.kg * (cfg.qualityMultiplier[fish.quality] ?? 1)
    * (1 + (cfg.fightBonus ?? 0) * ((fish.difficulty ?? 0) / 100) ** 2) * (fish.perfect ? cfg.perfectMultiplier ?? 1 : 1);
  return Math.max(cfg.minimum, Math.round(raw));
}

export class Wallet {
  /** @param {{getItem:(k:string)=>string|null, setItem:(k:string,v:string)=>void}|null} storage e.g. localStorage */
  constructor(storage, key = 'wildwaters.coins') {
    this.storage = storage; this.key = key;
    const saved = Number(storage?.getItem(key));
    this.coins = Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
  }

  /** @param {number} amount coins earned (negative or invalid amounts are ignored) */
  add(amount) {
    if (!(amount > 0)) return;
    this.coins += Math.floor(amount);
    this.storage?.setItem(this.key, String(this.coins));
  }

  /** @returns {boolean} true if there was enough and it was paid */
  spend(amount) {
    if (!(amount >= 0) || amount > this.coins) return false;
    this.coins -= Math.floor(amount);
    this.storage?.setItem(this.key, String(this.coins));
    return true;
  }
}
