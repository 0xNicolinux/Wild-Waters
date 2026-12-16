// Planted feet stay put in the world: in turns, on slopes and as the heel rolls off (animator.js _hold, _legs).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Animator } from '../../../src/character/animator.js';
import { Fisherman } from '../../../src/character/fisherman.js';
import { Player } from '../../../src/game/player.js';
import cfg from '../../../src/data/animation.json';
import PLAYER from '../../../src/data/player.json';

beforeAll(() => { vi.stubGlobal('self', globalThis); vi.stubGlobal('ProgressEvent', class {}); });
afterAll(() => vi.unstubAllGlobals());

async function rig(id) {
  const b = readFileSync(new URL(`../../../public/assets/fisher3_${id}.glb`, import.meta.url));
  const end = 20 + b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, end));
  json.materials = json.materials.map(({ name }) => ({ name }));
  json.buffers[0].uri = 'data:application/octet-stream;base64,' + b.subarray(end + 8).toString('base64');
  const { scene } = await new GLTFLoader().parseAsync(JSON.stringify(json), '');
  scene.traverse(o => { if (o.isSkinnedMesh) o.material.map = new Texture(); });
  return new Fisherman(scene, id);
}

const DRY = 50;                                       // above the lake: below y = 0 the Player wades
const SLOPE = Math.tan(15 * Math.PI / 180);

/**
 * Walks or runs the game's Player over a ground, the wish changing at `turnAt` seconds, and returns how far the
 * ball of a foot (ToeBase) moves while it stays within `near` (m) of the ground, at most, and how deep any sole goes.
 */
async function walk(id, { ground = () => DRY, run = false, wish = [0, 1], turn = null, turnAt = 1.5, seconds = 3.5, near = 0.002 }) {
  const body = await rig(id), a = new Animator(body, cfg), root = body.root;
  const player = new Player({ heightAt: ground }, PLAYER, 0, 0);
  const toe = ['Left', 'Right'].map(side => body.bone[`mixamorig${side}ToeBase`]);
  const heel = ['Left', 'Right'].map(side => body.bone[`mixamorig${side}Foot`]);
  root.updateMatrixWorld(true);
  const rest = toe[0].getWorldPosition(new Vector3()).y - root.position.y;   // the ball's height over a flat sole
  const start = [null, null];
  let drift = 0, sink = 0;
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    const w = turn && t >= turnAt ? turn : wish;
    player.update(dt, { x: w[0], z: w[1] }, run, 0);
    root.position.copy(player.pos);
    root.rotation.set(0, player.yaw, 0);
    a.update(dt, { speed: player.speed, walkSpeed: PLAYER.walkSpeed, runSpeed: PLAYER.runSpeed, state: 'idle', camp: 'free',
      air: false, swim: false, yaw: player.yaw, ground });
    root.updateMatrixWorld(true);
    if (t < 1) continue;
    for (const i of [0, 1]) {
      const p = toe[i].getWorldPosition(new Vector3()), h = heel[i].getWorldPosition(new Vector3());
      sink = Math.max(sink, ground(h.x, h.z) - (h.y - a.ankle));
      if (p.y - ground(p.x, p.z) < rest + near) {
        start[i] ??= p;
        drift = Math.max(drift, Math.hypot(p.x - start[i].x, p.z - start[i].z));
      } else start[i] = null;
    }
  }
  return { drift, sink };
}

it.each(['m', 'f'])('keeps the ball of a planted foot still walking and running straight, body %s', async id => {
  expect((await walk(id, {})).drift).toBeLessThan(0.005);
  expect((await walk(id, { run: true })).drift).toBeLessThan(0.005);
});

it.each(['m', 'f'])('keeps a planted foot nearly still through 90° turns walking and running, body %s', async id => {
  expect((await walk(id, { turn: [1, 0] })).drift).toBeLessThan(0.06);
  expect((await walk(id, { run: true, turn: [1, 0] })).drift).toBeLessThan(0.06);
});

// Reversing on the spot pulls the planted foot past footIK.lockReach and it drags until it lifts: the motion has
// no turning step yet. This bounds the drag.
it.each(['m', 'f'])('drags a planted foot less than 15 cm when turning back 180°, body %s', async id => {
  expect((await walk(id, { turn: [0, -1] })).drift).toBeLessThan(0.15);
});

it.each(['m', 'f'])('neither skates nor sinks a planted foot walking up or down a 15° slope, body %s', async id => {
  // On a slope the sole lies tilted, so the ball sits a little higher over the ground than on the flat. The pivots
  // of the rolling sole are worked out for flat ground, so a few centimetres of slip remain there.
  for (const ground of [(x, z) => DRY + SLOPE * z, (x, z) => DRY - SLOPE * z]) {
    const { drift, sink } = await walk(id, { ground, near: 0.006 });
    expect(drift).toBeLessThan(0.065);
    expect(sink).toBeLessThan(0.02);
  }
});
