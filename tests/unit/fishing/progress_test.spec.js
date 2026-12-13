import { describe, it, expect } from 'vitest';
import { Progress } from '../../../src/game/progress.js';
import { Wallet } from '../../../src/game/wallet.js';
import SHOP from '../../../src/data/shop.json';
import BAITS from '../../../src/data/baits.json';
import ITEMS from '../../../src/data/inventory.json';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const FISH = { species: { id: 'truta' }, kg: 1, cm: 30, quality: 1, value: 75 };
const price = (id) => SHOP.baits.find((b) => b.id === id).price;

describe('saved game and village stall', () => {
  it('sells the basket into the wallet', () => {
    const p = new Progress(memory(), SHOP, BAITS, ITEMS), w = new Wallet(memory());
    p.keep(FISH); p.keep({ ...FISH, value: 25 }); p.keep(FISH);
    expect(p.sell(w, 1)).toBe(25);
    expect(p.sell(w)).toBe(150);
    expect(w.coins).toBe(175);
    expect(p.basket).toEqual([]);
  });
  it('refuses what cannot be paid for and sells the spoon once', () => {
    const p = new Progress(memory(), SHOP, BAITS, ITEMS), w = new Wallet(memory());
    expect(p.buyBait(w, 'minhoca')).toBe(false);
    w.add(price('colher') * 2);
    expect(p.buyBait(w, 'colher')).toBe(true);
    expect(p.buyBait(w, 'colher')).toBe(false);
    expect(w.coins).toBe(price('colher'));
  });
  it('buys a rod once and then only swaps it', () => {
    const p = new Progress(memory(), SHOP, BAITS, ITEMS), w = new Wallet(memory()), fibra = SHOP.rods[1];
    w.add(fibra.price);
    expect(p.takeRod(w, 'fibra')).toBe(true);
    expect(p.takeRod(w, 'bambu')).toBe(true);
    expect(p.takeRod(w, 'fibra')).toBe(true);
    expect(w.coins).toBe(0);
    expect(p.rod.id).toBe('fibra');
  });
  it('comes back the same after a reload, and survives a broken save', () => {
    const store = memory(), a = new Progress(store, SHOP, BAITS, ITEMS);
    a.keep(FISH); a.bag.next(); a.fishing.xp = 120; a.save();
    const b = new Progress(store, SHOP, BAITS, ITEMS);
    expect([b.basket.length, b.bag.selected, b.fishing.xp]).toEqual([1, 'minhoca', 120]);
    store.setItem('wildwaters.save', '{nope');
    expect(new Progress(store, SHOP, BAITS, ITEMS).basket).toEqual([]);
  });
});

describe('inventory room', () => {
  it('keeps fish while there is room and lets go of the rest', () => {
    const p = new Progress(memory(), SHOP, BAITS, ITEMS);
    let kept = 0;
    while (p.keep(FISH) && kept < 100) kept++;
    expect(kept).toBe(6 + ITEMS.bucketSize - 3);      // six empty squares, and the bucket already has three baits
    expect(p.basket.length).toBe(kept);
  });
  it('moves an old basket and bait box into the bucket', () => {
    const store = memory();
    store.setItem('wildwaters.save', JSON.stringify({ basket: [{ id: 'truta', value: 75 }], bag: { counts: { minhoca: 4, grilo: 0 }, selected: 'minhoca' } }));
    const p = new Progress(store, SHOP, BAITS, ITEMS);
    expect(p.basket.length).toBe(1);
    expect([p.bag.count('minhoca'), p.bag.count('grilo'), p.bag.selected]).toEqual([4, 0, 'minhoca']);
  });
  it('cannot use what is in a bucket left far away', () => {
    const p = new Progress(memory(), SHOP, BAITS, ITEMS);
    p.inv.select(2);
    expect(p.inv.drop(0, 0)).toBe(true);
    p.inv.see(50, 50);
    expect(p.bag.count('minhoca')).toBe(0);
    p.inv.see(0.5, 0);
    expect(p.bag.count('minhoca')).toBe(15);
  });
});

describe('the boat at the stall', () => {
  it('is bought once and stays bought', () => {
    const store = memory(), p = new Progress(store, SHOP, BAITS, ITEMS), w = new Wallet(memory());
    expect(p.buyBoat(w)).toBe(false);
    w.add(SHOP.boat.price * 2);
    expect(p.buyBoat(w)).toBe(true);
    expect(p.buyBoat(w)).toBe(false);
    expect(w.coins).toBe(SHOP.boat.price);
    expect(new Progress(store, SHOP, BAITS, ITEMS).boat).toBe(true);
  });
});
