import { describe, it, expect } from 'vitest';
import { Progress } from '../../../src/game/progress.js';
import { Wallet } from '../../../src/game/wallet.js';
import SHOP from '../../../src/data/shop.json';
import BAITS from '../../../src/data/baits.json';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const FISH = { species: { id: 'truta' }, kg: 1, cm: 30, quality: 1, value: 75 };
const price = (id) => SHOP.baits.find((b) => b.id === id).price;

describe('saved game and village stall', () => {
  it('sells the basket into the wallet', () => {
    const p = new Progress(memory(), SHOP, BAITS), w = new Wallet(memory());
    p.keep(FISH); p.keep({ ...FISH, value: 25 }); p.keep(FISH);
    expect(p.sell(w, 1)).toBe(25);
    expect(p.sell(w)).toBe(150);
    expect(w.coins).toBe(175);
    expect(p.basket).toEqual([]);
  });
  it('refuses what cannot be paid for and sells the spoon once', () => {
    const p = new Progress(memory(), SHOP, BAITS), w = new Wallet(memory());
    expect(p.buyBait(w, 'minhoca')).toBe(false);
    w.add(price('colher') * 2);
    expect(p.buyBait(w, 'colher')).toBe(true);
    expect(p.buyBait(w, 'colher')).toBe(false);
    expect(w.coins).toBe(price('colher'));
  });
  it('buys a rod once and then only swaps it', () => {
    const p = new Progress(memory(), SHOP, BAITS), w = new Wallet(memory()), fibra = SHOP.rods[1];
    w.add(fibra.price);
    expect(p.takeRod(w, 'fibra')).toBe(true);
    expect(p.takeRod(w, 'bambu')).toBe(true);
    expect(p.takeRod(w, 'fibra')).toBe(true);
    expect(w.coins).toBe(0);
    expect(p.rod.id).toBe('fibra');
  });
  it('comes back the same after a reload, and survives a broken save', () => {
    const store = memory(), a = new Progress(store, SHOP, BAITS);
    a.keep(FISH); a.bag.next(); a.fishing.xp = 120; a.save();
    const b = new Progress(store, SHOP, BAITS);
    expect([b.basket.length, b.bag.selected, b.fishing.xp]).toEqual([1, 'minhoca', 120]);
    store.setItem('wildwaters.save', '{nope');
    expect(new Progress(store, SHOP, BAITS).basket).toEqual([]);
  });
});
