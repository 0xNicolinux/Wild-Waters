// Run with node tools/audit.mjs. No browser or GPU required.
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { Minigame } from '../src/game/minigame.js';
import { fightOf } from '../src/game/fishing.js';

const assets = new URL('../public/assets/', import.meta.url);
const bins = readdirSync(assets).filter(name => name.endsWith('.bin'));
console.log('Raw .bin bytes', bins.reduce((n, name) => n + statSync(new URL(name, assets)).size, 0));
for (const body of ['m', 'f']) {
  const file = readFileSync(new URL('fisher3_' + body + '.glb', assets));
  const glb = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  const primitives = glb.meshes.flatMap(mesh => mesh.primitives);
  const triangles = primitives.reduce((n, p) => {
    if ((p.mode ?? 4) !== 4) throw Error('Expected triangles');
    return n + glb.accessors[p.indices ?? p.attributes.POSITION].count / 3;
  }, 0);
  console.log(body, { triangles, primitives: primitives.length, images: glb.images?.length ?? 0 });
}

const cfg = JSON.parse(readFileSync(new URL('../src/data/fishing.json', import.meta.url)));
function replay(species, seed, fps) {
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
  const fight = fightOf(cfg.fight, species, (species.kg[0] + species.kg[1]) / 2, 0.5);
  const game = new Minigame({ ...cfg.minigame, gain: cfg.minigame.gain / fight.stamina },
    { ...species, difficulty: fight.difficulty }, 0, random);
  // Identical input edges at all frame rates. Hold for 200 ms every 500 ms.
  for (let frame = 0; frame < fps * 300 && !game.result; frame++) {
    game.update(1 / fps, frame % (fps / 2) < fps / 5);
  }
  return game.result ?? 'timeout';
}
const outcomes = cfg.species.flatMap(s => Array.from({ length: 100 }, (_, i) =>
  [30, 60, 120].map(fps => replay(s, i + 1, fps))));
const first = outcomes.findIndex(r => new Set(r).size > 1);
if (first >= 0) console.log(cfg.species[Math.floor(first / 100)].id, first % 100 + 1, outcomes[first]);
console.log('Replays', outcomes.length, 'different outcomes', outcomes.filter(r => new Set(r).size > 1).length,
  'timeouts', outcomes.filter(r => r.includes('timeout')).length);
