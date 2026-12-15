import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { customerYaw } from '../../../src/character/keeper.js';
import { Fisherman } from '../../../src/character/fisherman.js';

it('keeps the flower and straw in a single coloured mesh at head scale', () => {
  const glb = readFileSync(new URL('../../../public/assets/market_hat.glb', import.meta.url));
  const model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  expect(model.nodes[0].name).toBe('market_hat');
  const [piece] = model.meshes[0].primitives;
  expect(model.meshes[0].primitives).toHaveLength(1);
  const pos = model.accessors[piece.attributes.POSITION];
  expect(model.accessors[piece.attributes.COLOR_0].count).toBe(pos.count);
  expect(pos.max[1]).toBeLessThan(.21);
  expect(pos.min[1]).toBeGreaterThan(.06);
  expect(model.accessors[piece.indices].count / 3).toBeLessThan(3000);
});

it('looks toward nearby customers and relaxes when they leave or go behind the stall', () => {
  const root = { position: { x: 0, z: 0 }, rotation: { y: Math.PI / 2 } };
  expect(customerYaw(root, { x: 2, z: -1 })).toBeCloseTo(Math.atan(.5));
  expect(Math.abs(customerYaw(root, { x: -2, z: 1 }))).toBe(0);
  expect(Math.abs(customerYaw(root, { x: 10, z: -2 }))).toBe(0);
});

it('wets clothing to the waterline and dries it gradually after wading', () => {
  const body = { wetLine: { value: -.1 }, meshes: [], mixer: { update() {} }, _springs() {} };
  for (let i = 0; i < 30; i++) Fisherman.prototype.update.call(body, 1 / 60, .5);
  expect(body.wetLine.value).toBeCloseTo(.535);
  Fisherman.prototype.update.call(body, 1);
  expect(body.wetLine.value).toBeCloseTo(.48);
  Fisherman.prototype.update.call(body, 20);
  expect(body.wetLine.value).toBe(-.1);
});
