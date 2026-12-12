// The frame: shadows -> opaque scene -> water -> air & sky -> lens.
// Structure ported from crossps/world-turtle-3js web/main.js (MIT License, Copyright (c) 2026 crossps), used with the
// author's permission. Changes: a real-time game loop (one sample per frame, no sub-frame accumulation), resizable targets.
import * as THREE from 'three';
import { rt, loadRaw } from './lib.js';
import { G } from './common.js';
import { loadTerrain, makeTerrain } from './terrain.js';
import { makeVeg } from './veg.js';
import { makeWater } from './water.js';
import { makeAir, AIRU } from './air.js';
import { makePost } from './post.js';

async function noiseTextures() {
  const [a, b] = await Promise.all([loadRaw('/assets/n3.bin'), loadRaw('/assets/n2.bin')]);
  const n3 = new THREE.Data3DTexture(new Uint8Array(a), 128, 128, 128);
  n3.format = THREE.RGBAFormat; n3.type = THREE.UnsignedByteType;
  n3.wrapS = n3.wrapT = n3.wrapR = THREE.RepeatWrapping;
  n3.minFilter = THREE.LinearMipmapLinearFilter; n3.magFilter = THREE.LinearFilter; n3.generateMipmaps = true; n3.unpackAlignment = 1; n3.needsUpdate = true;
  const n2 = new THREE.DataTexture(new Uint8Array(b), 1024, 1024, THREE.RGBAFormat, THREE.UnsignedByteType);
  n2.wrapS = n2.wrapT = THREE.RepeatWrapping; n2.minFilter = THREE.LinearMipmapLinearFilter; n2.magFilter = THREE.LinearFilter;
  n2.generateMipmaps = true; n2.anisotropy = 8; n2.needsUpdate = true;
  G.uN3.value = n3; G.uN2.value = n2;
}

function shadowMap(size) {
  const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true });
  t.depthTexture = new THREE.DepthTexture(size, size, THREE.FloatType);
  t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
  return t;
}

/**
 * Builds the world renderer. Game objects go in `scene` (opaque, custom-shaded) and may set
 * userData.shadow to a depth material to cast shadows.
 * @example const P = await makePipeline(canvas, world); P.render(camera, dt);
 */
export async function makePipeline(canvas, world) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, reversedDepthBuffer: true });
  const scale = world.renderScale ?? 1;
  renderer.setPixelRatio(1);
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  let W = Math.round(innerWidth * scale), H = Math.round(innerHeight * scale);
  renderer.setSize(W, H, false);
  canvas.style.width = '100vw'; canvas.style.height = '100vh';

  await noiseTextures();
  const terrainData = await loadTerrain();
  const fall = world.waterfall; AIRU.uFall.value.set(fall.x, fall.z);

  const scene = new THREE.Scene();
  const terrain = makeTerrain(terrainData);
  const veg = await makeVeg();
  scene.add(terrain.solid, veg.solid);

  let rtSolid = rt(W, H, { depthTex: true, depth: true });
  let water = makeWater(W, H);
  let air = makeAir(W, H);
  let post = makePost(W, H);
  let rtComp = rt(W, H);

  const SA = shadowMap(4096), SB = shadowMap(3072);
  G.uShadowA.value = SA.depthTexture; G.uShadowB.value = SB.depthTexture;
  const camA = new THREE.OrthographicCamera(-160, 160, 160, -160, 1, 3000), camB = new THREE.OrthographicCamera(-900, 900, 900, -900, 1, 5000);
  camA._reversedDepth = camB._reversedDepth = true;
  camA.updateProjectionMatrix(); camB.updateProjectionMatrix();

  const invVP = new THREE.Matrix4();
  const fwd = new THREE.Vector3(), focus = new THREE.Vector3();
  const sunDir = G.uSun.value;
  function fit(cam, center, size, dist) {
    // keep the map still on the ground: move it only in whole texels
    const texel = (cam.right - cam.left) / size;
    cam.position.copy(center).addScaledVector(sunDir, dist);
    cam.lookAt(center); cam.updateMatrixWorld(true);
    const e = cam.matrixWorld.elements;
    const rx = new THREE.Vector3(e[0], e[1], e[2]), ry = new THREE.Vector3(e[4], e[5], e[6]);
    const dx = center.dot(rx), dy = center.dot(ry);
    cam.position.addScaledVector(rx, Math.round(dx / texel) * texel - dx).addScaledVector(ry, Math.round(dy / texel) * texel - dy);
    cam.updateMatrixWorld(true);
  }

  const swapped = [];
  function shadows(camera) {
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion); fwd.y = 0; fwd.normalize();
    const agl = camera.position.y - terrainData.heightAt(camera.position.x, camera.position.z);
    focus.copy(camera.position).addScaledVector(fwd, 110); focus.y -= Math.max(0, agl);
    fit(camA, focus, 4096, 1400);
    focus.copy(camera.position).addScaledVector(fwd, 750); focus.y -= Math.max(0, agl);
    fit(camB, focus, 3072, 2600);
    G.uShadowMA.value.multiplyMatrices(camA.projectionMatrix, camA.matrixWorldInverse);
    G.uShadowMB.value.multiplyMatrices(camB.projectionMatrix, camB.matrixWorldInverse);
    const on = sunDir.y > 0.02;
    for (const [cam, map] of [[camA, SA], [camB, SB]]) {
      renderer.setRenderTarget(map); renderer.setClearColor(0, 1); renderer.clear(true, true, false);
      if (!on) continue;
      veg.update(G.uT.value, null, camera, cam);
      swapped.length = 0;
      scene.traverse((o) => {
        if (!o.isMesh && !o.isSkinnedMesh) return;
        if (o.userData.shadow) { swapped.push([o, o.material]); o.material = o.userData.shadow; }
        else if (o.visible) { swapped.push([o, null]); o.visible = false; }
      });
      renderer.render(scene, cam);
      for (const [o, mm] of swapped) { if (mm) o.material = mm; else o.visible = true; }
    }
  }

  function resize() {
    W = Math.round(innerWidth * scale); H = Math.round(innerHeight * scale);
    renderer.setSize(W, H, false);
    for (const r of [rtSolid, rtComp]) r.dispose();
    rtSolid = rt(W, H, { depthTex: true, depth: true }); rtComp = rt(W, H);
    water = makeWater(W, H); air = makeAir(W, H); post = makePost(W, H);
    P.water = water; P.post = post;
  }

  let frame = 0;
  const P = {
    renderer, scene, terrain: terrainData, water, post, veg,
    get size() { return { W, H }; },
    resize,
    /** draw one frame */
    render(camera, look) {
      frame++;
      camera._reversedDepth = true;
      camera.aspect = W / H; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      G.uCam.value.copy(camera.position);
      shadows(camera);
      terrain.update(camera);
      veg.update(G.uT.value, null, camera, null);
      renderer.setRenderTarget(rtSolid); renderer.setClearColor(0, 1); renderer.clear(true, true, false);
      renderer.render(scene, camera);
      invVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
      water.render(renderer, rtSolid, camera, invVP);
      air.render(renderer, rtSolid, rtComp, invVP, 2 * Math.tan(camera.fov * Math.PI / 360) / H, frame % 64);
      const u = post.uniforms;
      u.uExpo.value = look.expo; u.uBloom.value = look.bloom ?? 0.075; u.uSeed.value = (frame % 997) + 1; u.uTime.value = G.uT.value;
      u.uStreak.value = look.streak ?? 0.05; u.uCA.value = 0.004; u.uSat.value = look.sat ?? 1.08; u.uWet.value = look.wet ?? 0;
      const sp = camera.position.clone().addScaledVector(sunDir, 1e5).project(camera);
      const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).dot(sunDir);
      u.uSunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      u.uSunVis.value = (1 - G.uNight.value) * THREE.MathUtils.smoothstep(facing, 0.15, 0.75);
      post.render(renderer, rtComp, { smear: 0 });
    },
  };
  addEventListener('resize', resize);
  return P;
}
