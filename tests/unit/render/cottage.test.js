import { it, expect } from 'vitest';
import { MeshBasicMaterial, Box3 } from 'three';
import { cottage } from '../../../src/render/cottage.js';
import cfg from '../../../src/data/landmarks.json';

it.each([...cfg.houses, cfg.cabin])('builds one complete cottage at $x on sloped terrain', h => {
  const terrain = { heightAt: (x, z) => 7 + .2*(x-h.x) - .1*(z-h.z) };
  const mesh = cottage(terrain, h, new MeshBasicMaterial());
  const { position, uv, normal, surface } = mesh.geometry.attributes;
  for (const a of [position, uv, normal, surface]) {
    expect(a.count).toBe(position.count);
    expect(a.array.every(Number.isFinite)).toBe(true);
  }
  expect([...new Set(surface.array)]).toEqual(expect.arrayContaining([1,2,3,4]));
  const bounds = new Box3().setFromObject(mesh, true);
  expect(bounds.min.y).toBeLessThan(7);
  expect(bounds.max.y).toBeGreaterThan(mesh.position.y + 2.9 + h.rise);
  expect(mesh.children).toHaveLength(0);
  expect(mesh.userData.shadow).toBeTruthy();
});
