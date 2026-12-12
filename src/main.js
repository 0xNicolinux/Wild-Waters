// Wild Waters entry. For now: the world renderer with a debug camera (?cam=x,y,z,tx,ty,tz&hour=16.5&pause).
import * as THREE from 'three';
import { G } from './render/common.js';
import { makePipeline } from './render/pipeline.js';
import { TimeOfDay } from './render/timeOfDay.js';
import WORLD from './data/world.json';

const qs = new URLSearchParams(location.search);
const loading = document.getElementById('loading');

async function boot() {
  const canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  const P = await makePipeline(canvas, WORLD);
  const tod = new TimeOfDay(Number(qs.get('hour') ?? 16.5));
  tod.paused = qs.has('pause');
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.5, 30000);
  const s = WORLD.spawn;
  const cam = (qs.get('cam') ?? `${s.x},${P.terrain.heightAt(s.x, s.z) + 12},${s.z},0,10,0`).split(',').map(Number);
  camera.position.set(cam[0], cam[1], cam[2]);
  camera.lookAt(cam[3], cam[4], cam[5]);

  const timer = new THREE.Timer(); timer.connect(document);
  let frames = 0;
  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.1);
    G.uT.value += dt;
    tod.update(dt);
    P.render(camera, { expo: tod.expo });
    frames++;
    requestAnimationFrame(frame);
  }
  loading.style.display = 'none';
  window.__ww = { P, camera, tod, get frames() { return frames; }, ready: true,
    info: () => `calls=${P.renderer.info.render.calls} tris=${(P.renderer.info.render.triangles / 1e6).toFixed(2)}M` };
  frame();
}

boot().catch((e) => { console.error(e); loading.querySelector('p').textContent = 'Erro: ' + e.message; });
