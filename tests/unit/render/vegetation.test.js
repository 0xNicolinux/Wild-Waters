import { afterEach, expect, it, vi } from 'vitest';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { makeVeg } from '../../../src/render/veg.js';

afterEach(() => vi.unstubAllGlobals());

it('switches plant shadows between cascades without dropping or duplicating trees', async () => {
  const pixels = new Proxy({}, { get: () => () => ({ data: [] }) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pixels }) });
  vi.stubGlobal('fetch', async () => ({
    json: () => ({ pine: { off: 0, n: 2 } }),
    arrayBuffer: () => new Float32Array([0, 0, -20, 1, 0, 0, 0, 0, 0, 0, -700, 1, 0, 0, 0, 0]).buffer,
  }));
  const veg = await makeVeg();
  const camera = new PerspectiveCamera(70, 1, 1, 2000);
  const shadows = veg.solid.children.filter(o => o.userData.shadow);
  function cascade(size) {
    const light = new OrthographicCamera(-size, size, size, -size, 1, 2000);
    light._reversedDepth = true;
    light.updateProjectionMatrix();
    veg.update(0, null, camera, light);
    return shadows.map(o => o.visible ? o.geometry.instanceCount : 0);
  }
  for (const detail of [1, 0.45, 0.7, 1]) {
    veg.setDetail(detail);
    expect(cascade(160)).toEqual([1, 1, 0]);
    expect(cascade(900)).toEqual(detail === 1 ? [0, 2, 0] : [0, 1, 1]);
    veg.update(0, null, camera, null);
    expect(shadows.every(o => !o.visible)).toBe(true);
  }
});
