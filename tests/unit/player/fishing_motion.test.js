import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Animator } from '../../../src/character/animator.js';
import { Fisherman } from '../../../src/character/fisherman.js';
import cfg from '../../../src/data/animation.json';

beforeAll(() => {
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('ProgressEvent', class {});
});
afterAll(() => vi.unstubAllGlobals());

// Read the production skeleton and skin bindings without decoding browser textures.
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

it.each(['m','f'])('plants both boots and keeps both palms on the handle for body %s', async id => {
  const body = await rig(id);
  const a = new Animator(body, cfg);
  const at = bone => bone.getWorldPosition(new Vector3());
  const tick = (state, charge = 0) => a.update(1/60, { state, charge, fishing: true, rod: true,
    yaw: 0, speed: 0, walkSpeed: 2.1, runSpeed: 4.4, camp: 'free', ground: () => 0 });
  for (let i = 0; i < 60; i++) tick('charging', i / 60);
  const feet = ['Left', 'Right'].map(side => body.bone['mixamorig' + side + 'Foot']);
  const planted = feet.map(at);
  expect(planted[0].z - planted[1].z).toBeGreaterThan(.22);
  for (let i = 0; i < 36; i++) tick('flying');
  for (let i = 0; i < 90; i++) {
    tick('waiting');
    if (i < 30) continue;
    const right = at(body.socket('hand_R')), left = at(body.socket('hand_L'));
    expect(right.distanceTo(a.spring.grip)).toBeLessThan(.01);
    expect(left.distanceTo(right.addScaledVector(a.rodDir(0), a.pose.along))).toBeLessThan(.01);
    feet.forEach((foot, j) => expect(at(foot).distanceTo(planted[j])).toBeLessThan(.005));
  }
});
