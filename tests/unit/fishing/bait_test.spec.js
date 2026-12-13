import { describe, it, expect } from 'vitest';
import { BaitBox } from '../../../src/game/bait.js';
import { Inventory } from '../../../src/game/inventory.js';
import { pickSpecies, speciesWeight } from '../../../src/game/fishing.js';
import BAITS from '../../../src/data/baits.json';
import FISHING from '../../../src/data/fishing.json';
import ITEMS from '../../../src/data/inventory.json';

const byId = (id) => BAITS.list.find((b) => b.id === id);
const box = (baits, selected) => {
  const inv = new Inventory(ITEMS);
  for (const [id, n] of Object.entries(baits)) inv.put(id, n);
  return new BaitBox(BAITS, inv, selected);
};

describe('bait box', () => {
  it('cycles only through baits in stock', () => {
    const b = box({ grilo: 1, peixinho: 2 });
    expect(b.next().id).toBe('grilo');
    expect(b.next().id).toBe('peixinho');
    expect(b.next().id).toBe('massa');       // no worms, and the spoon is not owned
  });
  it('uses one per bite and falls back to the first when empty', () => {
    const b = box({ grilo: 1 }, 'grilo');
    b.use();
    expect(b.count('grilo')).toBe(0);
    expect(b.current.id).toBe('massa');
    b.use();
    expect(b.left).toBe(-1);
  });
});

describe('bait and species', () => {
  it('only lists species that exist', () => {
    const ids = new Set(FISHING.species.map((s) => s.id));
    for (const b of BAITS.list) for (const id of Object.keys(b.likes)) expect(ids.has(id)).toBe(true);
  });
  it('never brings a species the bait is set to zero for', () => {
    const lambari = FISHING.species.find((s) => s.id === 'lambari');
    expect(speciesWeight(lambari, byId('peixinho'))).toBe(0);
    for (let i = 0; i < 50; i++) expect(pickSpecies(FISHING.species, false, () => i / 50, 'vila', byId('peixinho')).id).not.toBe('lambari');
  });
});
