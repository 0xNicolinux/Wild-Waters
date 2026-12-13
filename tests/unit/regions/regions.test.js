import { describe, it, expect } from 'vitest';
import { regionAt } from '../../../src/game/regions.js';
import { pickSpecies } from '../../../src/game/fishing.js';
import REGIONS from '../../../src/data/regions.json';
import WORLD from '../../../src/data/world.json';
import PLAYER from '../../../src/data/player.json';
import FISHING from '../../../src/data/fishing.json';

const id = (x, z) => regionAt(REGIONS, WORLD.islands, x, z).id;
const caughtIn = (region, night) => new Set(Array.from({ length: 2000 }, (_, i) => pickSpecies(FISHING.species, night, () => (i + 0.5) / 2000, region).id));

describe('regions', () => {
  it('starts the player in the village', () => expect(id(PLAYER.start.x, PLAYER.start.z)).toBe('vila'));
  it('names the other three shores', () => {
    expect([id(-380, 880), id(0, -880), id(880, 0)]).toEqual(['cachoeira', 'mata', 'enseada']);
  });
  it('knows the islands', () => expect(id(WORLD.islands[0].x, WORLD.islands[0].z)).toBe('ilhas'));
});

describe('fish by region', () => {
  it('gives each shore region two fish of its own', () => {
    for (const a of REGIONS.anchors) expect(FISHING.species.filter((s) => s.region === a.id)).toHaveLength(2);
  });
  it('never offers the fish of another region', () => {
    for (const night of [false, true]) {
      for (const sid of caughtIn('vila', night)) expect(['vila', undefined]).toContain(FISHING.species.find((s) => s.id === sid).region);
    }
  });
  it('keeps the lake-wide fish everywhere', () => expect(caughtIn('mata', false)).toContain('lambari'));
});
