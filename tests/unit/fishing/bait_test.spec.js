import { describe, it, expect } from 'vitest';
import { BaitBox } from '../../../src/game/bait.js';
import { pickSpecies, speciesWeight } from '../../../src/game/fishing.js';
import BAITS from '../../../src/data/baits.json';
import FISHING from '../../../src/data/fishing.json';

const byId = (id) => BAITS.list.find((b) => b.id === id);

describe('bait box', () => {
  it('cycles only through baits in stock', () => {
    const box = new BaitBox(BAITS, { counts: { minhoca: 0, grilo: 1 } });
    expect(box.next().id).toBe('grilo');
    expect(box.next().id).toBe('peixinho');
    expect(box.next().id).toBe('massa');       // the spoon is not owned
  });
  it('uses one per bite and falls back to the first when empty', () => {
    const box = new BaitBox(BAITS, { counts: { grilo: 1 }, selected: 'grilo' });
    box.use();
    expect(box.counts.grilo).toBe(0);
    expect(box.selected).toBe('massa');
    box.use();
    expect(box.left).toBe(-1);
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
