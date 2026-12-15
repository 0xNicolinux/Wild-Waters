import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { makePipeline } from '../../../src/render/pipeline.js';
import { G } from '../../../src/render/common.js';
import QUALITY from '../../../src/data/quality.json';

// Keep real Three.js cameras, scene graph and render targets. Record draw calls without a GPU.
vi.mock('three', async (original) => ({
  ...await original(),
  TextureLoader: class { async loadAsync() { return {}; } },
  WebGLRenderer: class {
    capabilities = { getMaxAnisotropy: () => 1 };
    info = { reset: vi.fn() };
    setPixelRatio() {}
    setSize() {}
    setClearColor() {}
    clear() {}
    setRenderTarget(map) { this.target = map; }
    render = vi.fn();
  },
}));
vi.mock('../../../src/render/lib.js', async original => ({ ...await original(), loadRaw: async () => new ArrayBuffer(0) }));
vi.mock('../../../src/render/terrain.js', () => ({
  loadTerrain: async () => ({ heightAt: () => 0 }),
  makeTerrain: () => ({ solid: new THREE.Group(), update() {} }),
}));
vi.mock('../../../src/render/veg.js', () => ({ makeVeg: () => ({ solid: new THREE.Group(), update() {}, setDetail() {} }) }));
vi.mock('../../../src/render/water.js', () => ({ makeWater: () => ({ render() {}, setSize() {}, setReflectionSteps: vi.fn() }) }));
vi.mock('../../../src/render/air.js', () => ({
  AIRU: { uFall: { value: { set() {} } } },
  makeAir: () => ({ render() {}, dispose() {} }),
}));
vi.mock('../../../src/render/stars.js', () => ({ makeStars: () => ({ render() {}, setSize() {} }) }));
vi.mock('../../../src/render/atmosphere.js', () => ({ makeAtmosphere: () => ({ render() {} }) }));
vi.mock('../../../src/render/clouds.js', () => ({ makeClouds: () => ({ render() {}, dispose() {} }) }));
vi.mock('../../../src/render/post.js', () => ({
  makePost: () => ({ render() {}, dispose() {}, uniforms: new Proxy({}, { get: () => ({ value: new THREE.Vector2() }) }) }),
}));

afterEach(() => vi.unstubAllGlobals());

it('shares depth materials across cascades and restores the scene even if a pass fails', async () => {
  vi.stubGlobal('innerWidth', 800).stubGlobal('innerHeight', 600).stubGlobal('addEventListener', vi.fn());
  const P = await makePipeline({ style: {} }, { waterfall: { x: 0, z: 0 } });
  const camera = new THREE.PerspectiveCamera();
  const caster = new THREE.Mesh(), line = new THREE.Line(), color = caster.material;
  caster.userData.shadow = new THREE.MeshDepthMaterial();
  caster.position.x = 7;
  P.scene.add(caster, line);
  G.uSun.value.set(0, 1, 0);
  const traverse = vi.spyOn(P.scene, 'traverse');
  const widths = [];
  P.renderer.render.mockImplementation((scene, cam) => {
    const shadow = cam !== camera;
    expect(caster.matrixWorld.elements[12]).toBe(7);
    expect(caster.material).toBe(shadow ? caster.userData.shadow : color);
    expect(line.visible).toBe(!shadow);
    expect(P.veg.solid.visible).toBe(cam.right !== 16);
    if (shadow) widths.push(P.renderer.target.width);
  });
  for (const preset of Object.values(QUALITY.levels)) {
    P.setQuality(preset);
    expect(P.water.setReflectionSteps).toHaveBeenLastCalledWith(preset.reflectionSteps);
    P.render(camera, { expo: 1 });
    expect(widths.splice(0)).toEqual([preset.shadowNear, preset.shadowFar, preset.shadowContact]);
  }
  expect(traverse).toHaveBeenCalledTimes(3);
  expect(P.renderer.info.autoReset).toBe(false);
  expect(P.renderer.info.reset).toHaveBeenCalledTimes(3);
  expect(P.renderedFrames).toBe(3);

  P.renderer.render.mockImplementation(() => { throw new Error('interrupted'); });
  expect(() => P.render(camera, { expo: 1 })).toThrow('interrupted');
  expect(caster.material).toBe(color);
  expect(line.visible).toBe(true);
  expect(P.renderedFrames).toBe(3);
});
