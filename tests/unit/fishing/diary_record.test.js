import { describe, it, expect } from 'vitest';
import { Progress } from '../../../src/game/progress.js';
import SHOP from '../../../src/data/shop.json';
import BAITS from '../../../src/data/baits.json';
import ITEMS from '../../../src/data/inventory.json';

const storage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const catchOf = (kg, cm) => ({ species: { id: 'truta' }, kg, cm });

describe('fishing diary', () => {
  it('counts every catch and keeps the heaviest of a species across reloads', () => {
    const store = storage(), p = new Progress(store, SHOP, BAITS, ITEMS);
    p.record(catchOf(1.2, 40));
    p.record(catchOf(2.5, 55));
    p.record(catchOf(0.8, 30));
    p.save();
    expect(new Progress(store, SHOP, BAITS, ITEMS).records.truta).toEqual({ n: 3, kg: 2.5, cm: 55 });
  });
});
