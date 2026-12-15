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
import { makeAtmosphere } from './atmosphere.js';
import { makeStars } from './stars.js';
import { makeClouds } from './clouds.js';
import { SKYU } from './sky.js';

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

async function skyTextures(renderer) {
  const loader = new THREE.TextureLoader();
  const load = (url, repeat) => loader.loadAsync(url).then((t) => {
    t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  });
  const [mw, moon, moonN] = await Promise.all([load('/sky/milkyway.jpg', true), load('/sky/moon.jpg', true), load('/sky/moon_normal.png', true)]);
  mw.colorSpace = moon.colorSpace = THREE.SRGBColorSpace;     // sampled as linear light
  SKYU.tMW.value = mw; SKYU.tMoon.value = moon; SKYU.tMoonN.value = moonN;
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
  const baseScale = world.renderScale ?? 1;
  let scale = baseScale, samples = 4, sizeA = 4096, sizeB = 3072, sizeC = 2048;
  renderer.setPixelRatio(1);
  renderer.autoClear = false;
  renderer.info.autoReset = false; // count every pass in one displayed frame
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  let W = Math.round(innerWidth * scale), H = Math.round(innerHeight * scale);
  renderer.setSize(W, H, false);
  canvas.style.width = '100vw'; canvas.style.height = '100vh';

  // Each loader fills independent uniforms. Wait for all of them before drawing.
  const [terrainData, veg, stars] = await Promise.all([
    loadTerrain(), makeVeg(), makeStars(W, H), noiseTextures(), skyTextures(renderer),
  ]);
  const atmosphere = makeAtmosphere();
  const fall = world.waterfall; AIRU.uFall.value.set(fall.x, fall.z);

  const scene = new THREE.Scene();
  const terrain = makeTerrain(terrainData);
  // The root stays at identity. Update children once before the shadow and colour passes.
  scene.matrixWorldAutoUpdate = false;
  scene.add(terrain.solid, veg.solid);

  let rtSolid = rt(W, H, { depthTex: true, depth: true, samples });
  let water = makeWater(W, H);
  let air = makeAir(W, H);
  let post = makePost(W, H);
  let rtComp = rt(W, H);
  let clouds = makeClouds(W, H, AIRU.uCover);

  const SA = shadowMap(sizeA), SB = shadowMap(sizeB);
  G.uShadowA.value = SA.depthTexture; G.uShadowB.value = SB.depthTexture;
  const SC = shadowMap(sizeC), camC = new THREE.OrthographicCamera(-16, 16, 16, -16, 1, 200);
  camC._reversedDepth = true; camC.updateProjectionMatrix();
  G.uShadowC.value = SC.depthTexture;
  const camA = new THREE.OrthographicCamera(-160, 160, 160, -160, 1, 3000), camB = new THREE.OrthographicCamera(-900, 900, 900, -900, 1, 5000);
  camA._reversedDepth = camB._reversedDepth = true;
  camA.updateProjectionMatrix(); camB.updateProjectionMatrix();

  const invVP = new THREE.Matrix4();
  const fwd = new THREE.Vector3(), focus = new THREE.Vector3();
  const sunDir = G.uSun.value;
  const rx = new THREE.Vector3(), ry = new THREE.Vector3();
  function fit(cam, center, size, dist) {
    // keep the map still on the ground: move it only in whole texels
    const texel = (cam.right - cam.left) / size;
    cam.position.copy(center).addScaledVector(sunDir, dist);
    cam.lookAt(center); cam.updateMatrixWorld(true);
    rx.setFromMatrixColumn(cam.matrixWorld, 0); ry.setFromMatrixColumn(cam.matrixWorld, 1);
    const dx = center.dot(rx), dy = center.dot(ry);
    cam.position.addScaledVector(rx, Math.round(dx / texel) * texel - dx).addScaledVector(ry, Math.round(dy / texel) * texel - dy);
    cam.updateMatrixWorld(true);
  }

  const swapped = [], hidden = [];
  function prepareShadow(o) {
    if (!o.isMesh && !o.isLine) return;
    if (o.userData.shadow) {
      if (o.material === o.userData.shadow) return;
      swapped.push(o, o.material);
      o.material = o.userData.shadow;
    } else if (o.visible) {
      hidden.push(o);
      o.visible = false;
    }
  }

  function drawShadow(map, cam, camera) {
    renderer.setRenderTarget(map);
    renderer.clear(true, true, false);
    if (cam === camC) veg.solid.visible = false; // contact shadows exclude plants
    else veg.update(G.uT.value, null, camera, cam);
    renderer.render(scene, cam);
  }

  function shadows(camera) {
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion); fwd.y = 0; fwd.normalize();
    const agl = camera.position.y - terrainData.heightAt(camera.position.x, camera.position.z);
    focus.copy(camera.position).addScaledVector(fwd, 110); focus.y -= Math.max(0, agl);
    fit(camA, focus, sizeA, 1400);
    focus.copy(camera.position).addScaledVector(fwd, 750); focus.y -= Math.max(0, agl);
    fit(camB, focus, sizeB, 2600);
    G.uShadowMA.value.multiplyMatrices(camA.projectionMatrix, camA.matrixWorldInverse);
    G.uShadowMB.value.multiplyMatrices(camB.projectionMatrix, camB.matrixWorldInverse);
    fit(camC, G.uPlayer.value, sizeC, 100);
    G.uShadowMC.value.multiplyMatrices(camC.projectionMatrix, camC.matrixWorldInverse);
    renderer.setClearColor(0, 1);
    if (sunDir.y <= 0.02) {
      for (const map of [SA, SB, SC]) {
        renderer.setRenderTarget(map);
        renderer.clear(true, true, false);
      }
      return;
    }

    // All three passes use the same depth materials. Only plant instances vary by camera.
    const showVeg = veg.solid.visible;
    try {
      scene.traverse(prepareShadow);
      drawShadow(SA, camA, camera);
      drawShadow(SB, camB, camera);
      drawShadow(SC, camC, camera);
    } finally {
      veg.solid.visible = showVeg;
      for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
      for (const o of hidden) o.visible = true;
      swapped.length = hidden.length = 0;
    }
  }

  function resize() {
    const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
    if (w === W && h === H && samples === rtSolid.samples) return;
    W = w; H = h;
    renderer.setSize(W, H, false);
    for (const r of [rtSolid, rtComp]) r.dispose();
    rtSolid = rt(W, H, { depthTex: true, depth: true, samples }); rtComp = rt(W, H);
    water.setSize(W, H); stars.setSize(W, H);
    air.dispose(); post.dispose(); clouds.dispose();
    air = makeAir(W, H); post = makePost(W, H); clouds = makeClouds(W, H, AIRU.uCover);
    P.post = post;
  }

  /** @param {{renderScale:number, msaa:number, shadowNear:number, shadowFar:number, shadowContact:number, reflectionSteps:number, vegDetail:number}} q src/data/quality.json */
  function setQuality(q) {
    scale = baseScale * q.renderScale; samples = q.msaa; sizeA = q.shadowNear; sizeB = q.shadowFar; sizeC = q.shadowContact;
    SA.setSize(sizeA, sizeA); SB.setSize(sizeB, sizeB); SC.setSize(sizeC, sizeC);
    water.setReflectionSteps(q.reflectionSteps);
    veg.setDetail(q.vegDetail);
    resize();
  }

  let frame = 0;
  const P = {
    renderer, scene, terrain: terrainData, water, post, veg,
    get renderedFrames() { return frame; },
    get size() { return { W, H }; },
    resize,
    setQuality,
    /** draw one frame */
    render(camera, look) {
      renderer.info.reset();
      const nextFrame = frame + 1;
      scene.updateMatrixWorld();
      camera._reversedDepth = true;
      camera.aspect = W / H; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      G.uCam.value.copy(camera.position);
      shadows(camera);
      terrain.update(camera);
      veg.update(G.uT.value, null, camera, null);
      renderer.setRenderTarget(rtSolid); renderer.setClearColor(0, 1); renderer.clear(true, true, false);
      renderer.render(scene, camera);
      invVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
      water.render(renderer, rtSolid, camera, invVP, G.uPlayer.value);
      atmosphere.render(renderer);
      stars.render(renderer, camera);
      SKYU.tStars.value = stars.texture;
      const cloudTex = clouds.render(renderer, invVP, nextFrame % 64);
      air.render(renderer, rtSolid, rtComp, invVP, 2 * Math.tan(camera.fov * Math.PI / 360) / H, nextFrame % 64, cloudTex);
      const u = post.uniforms;
      u.uExpo.value = look.expo; u.uBloom.value = look.bloom ?? 0.075; u.uSeed.value = (nextFrame % 997) + 1; u.uTime.value = G.uT.value;
      u.uStreak.value = look.streak ?? 0; u.uCA.value = 0; u.uSat.value = look.sat ?? 1.08; u.uWet.value = look.wet ?? 0;
      const sp = camera.position.clone().addScaledVector(sunDir, 1e5).project(camera);
      const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).dot(sunDir);
      u.uSunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      u.uSunVis.value = (1 - G.uNight.value) * THREE.MathUtils.smoothstep(facing, 0.15, 0.75);
      post.render(renderer, rtComp, { smear: 0 });
      frame = nextFrame;
    },
  };
  addEventListener('resize', resize);
  return P;
}
