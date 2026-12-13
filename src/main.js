// Wild Waters entry.
//  play (default): walk the fisher around the lake — WASD, Shift to run, mouse to look (click to capture).
//    ?body=f  ?move=x,z (scripted move wish, for screenshots)  ?look=yaw,pitch (initial camera, degrees)
//  ?cam=x,y,z,tx,ty,tz : fixed debug camera.   ?char... : character viewer (see below).   &hour=16.5&pause
//  sky/weather: &weather=clear|cloudy|rain|storm (held)  &aurora=0..1  &meteors=0..1  &moon=phase(rad, PI full)
//    &bolt=dist,azimuthDeg (a frozen lightning bolt, for screenshots)  &splash=x,z (a splash there every 0.7 s)
import * as THREE from 'three';
import { G } from './render/common.js';
import { makePipeline } from './render/pipeline.js';
import { TimeOfDay } from './render/timeOfDay.js';
import WORLD from './data/world.json';
import { loadFisherman, loadMixamoClips } from './character/fisherman.js';
import { Input } from './game/input.js';
import { Player, FollowCamera } from './game/player.js';
import PLAYER from './data/player.json';
import WEATHER from './data/weather.json';
import { AIRU } from './render/air.js';
import { SKYU } from './render/sky.js';
import { Weather } from './game/weather.js';
import { WeatherAudio } from './game/weatherAudio.js';

const qs = new URLSearchParams(location.search);
const loading = document.getElementById('loading');

async function boot() {
  const canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  const P = await makePipeline(canvas, WORLD);
  const tod = new TimeOfDay(Number(qs.get('hour') ?? 16.5));
  tod.paused = qs.has('pause');
  const weather = new Weather(WEATHER);
  weather.hold = qs.has('pause');
  if (qs.get('weather')) { weather.set(qs.get('weather'), true); weather.hold = true; }
  SKYU.uSunR.value = WEATHER.sky.sunRadius; SKYU.uMoonR.value = WEATHER.sky.moonRadius;
  const frozenBolt = qs.get('bolt')?.split(',').map(Number);
  const audio = new WeatherAudio(window);
  const splashAt = qs.get('splash')?.split(',').map(Number);
  let splashT = 0;
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.5, 30000);
  const s = WORLD.spawn;
  const cam = (qs.get('cam') ?? `${s.x},${P.terrain.heightAt(s.x, s.z) + 12},${s.z},0,10,0`).split(',').map(Number);
  camera.position.set(cam[0], cam[1], cam[2]);
  camera.lookAt(cam[3], cam[4], cam[5]);

  // ?char[=yaw]&body=f&hide=hat,beard&show=beard&pose=test&face=smile,jawOpen : the fisherman at the spawn, framed by the camera (debug view)
  let fisher = null;
  if (qs.has('char')) {
    fisher = await loadFisherman(qs.get('body') ?? 'm');
    for (const p of (qs.get('hide') ?? '').split(',').filter(Boolean)) fisher.setPart(p, false);
    for (const p of (qs.get('show') ?? '').split(',').filter(Boolean)) fisher.setPart(p, true);
    const y = P.terrain.heightAt(s.x, s.z);
    fisher.root.position.set(s.x, y, s.z);
    fisher.root.rotation.y = Number(qs.get('char') || 0) * Math.PI / 180;
    P.scene.add(fisher.root);
    for (const f of (qs.get('face') ?? '').split(',').filter(Boolean)) { fisher.face[f] = 1; if (f === 'blink') fisher.autoBlink = false; }
    if (!qs.has('cam')) {
      const d = Number(qs.get('dist') ?? 3.2), a = Number(qs.get('orbit') ?? 0) * Math.PI / 180;
      camera.position.set(s.x + Math.sin(a) * d, y + Number(qs.get('camh') ?? 1.15), s.z + Math.cos(a) * d);
      camera.lookAt(s.x, y + Number(qs.get('lookh') ?? 0.95), s.z);
    }
    window.__fisher = fisher;
    // ?anim=idle plays public/assets/anim/<body>/idle.fbx, or anim/idle.fbx (see docs/mixamo-guide.md)
    if (qs.get('anim')) {
      const n = qs.get('anim');
      // per-body clip (rigged on that body in Mixamo) if there is one, else the shared one
      const own = `/assets/anim/${fisher.body}/${n}.fbx`;
      const url = (await fetch(own, { method: 'HEAD' })).headers.get('content-type')?.includes('html') ? `/assets/anim/${n}.fbx` : own;
      const clips = await loadMixamoClips(fisher, { [n]: url }, { inPlace: true });
      fisher.play(clips[n], 0);
    }
  }
  const pose = qs.get('pose');

  // play mode
  let player = null, follow = null, input = null, move = null;
  if (!qs.has('cam') && !qs.has('char')) {
    fisher = await loadFisherman(qs.get('body') ?? 'm');
    P.scene.add(fisher.root);
    player = new Player(P.terrain, PLAYER, s.x, s.z);
    follow = new FollowCamera(camera, P.terrain, PLAYER.camera);
    const look = (qs.get('look') ?? '').split(',').filter(Boolean).map((v) => Number(v) * Math.PI / 180);
    if (look.length) { follow.yaw = look[0]; if (look.length > 1) follow.pitch = look[1]; }
    player.yaw = follow.yaw;
    input = new Input(canvas);
    move = qs.get('move')?.split(',').map(Number);
    hint();
    window.__player = player;
  }

  const timer = new THREE.Timer(); timer.connect(document);
  let frames = 0;
  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.1);
    G.uT.value += dt;
    weather.update(dt, tod.isNight);
    applyWeather(weather, tod, frozenBolt);
    tod.update(dt);
    for (const th of weather.thunder.splice(0)) audio.thunder(th.delay, th.dist);
    audio.setRain(weather.rain);
    if (player) {
      const k = (a, b) => (input.down(...a) ? 1 : 0) - (input.down(...b) ? 1 : 0);
      const wish = move ? { x: move[0], z: move[1] } : { x: k(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']), z: k(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) };
      if (player.update(dt, wish, input.down('ShiftLeft', 'ShiftRight'), follow.yaw)) P.water.ripple(player.pos.x, player.pos.z, 0.6);
      fisher.root.position.copy(player.pos);
      fisher.root.rotation.y = player.yaw;
      G.uPlayer.value.copy(player.pos);
      follow.update(dt, player, input.takeLook(), input.takeWheel());
    }
    if (fisher) { if (pose === 'test') testPose(fisher, G.uT.value); fisher.update(dt); }
    if (splashAt && (splashT += dt) > 0.7) { splashT = 0; P.water.splash(splashAt[0], splashAt[1], 0.16, 0.35); }
    P.render(camera, { expo: tod.expo * (1 + 0.45 * G.uFlash.value) });
    frames++;
    requestAnimationFrame(frame);
  }
  loading.style.display = 'none';
  window.__ww = { P, camera, tod, weather, get frames() { return frames; }, ready: true,
    info: () => `calls=${P.renderer.info.render.calls} tris=${(P.renderer.info.render.triangles / 1e6).toFixed(2)}M` };
  frame();
}


/** copy the weather onto the sky/air uniforms (URL overrides win, for screenshots) */
function applyWeather(w, tod, frozenBolt) {
  if (qs.has('aurora')) w.aurora = Number(qs.get('aurora') || 1);
  if (qs.has('meteors')) w.meteors = Number(qs.get('meteors') || 1);
  tod.overcast = w.overcast;
  AIRU.uCover.value = w.cover;
  G.uWind.value = 1 + 1.4 * w.storm + 0.5 * w.rain;
  G.uRain.value = w.rain; G.uWet.value = w.wet; G.uFlash.value = w.flash;
  SKYU.uAurora.value = w.aurora; SKYU.uMeteor.value = w.meteors;
  const b = w.bolt;
  SKYU.uBolt.value.set(b.bolt?.az ?? 0, b.bolt?.seed ?? 0, b.brightness, b.bolt?.dist ?? 2000);
  if (frozenBolt) { SKYU.uBolt.value.set((frozenBolt[1] ?? 0) * Math.PI / 180, 7, 1, frozenBolt[0]); G.uFlash.value = 0.5; }
  const sky = WEATHER.sky;
  SKYU.uMoonPhase.value = qs.has('moon') ? Number(qs.get('moon')) : sky.moonPhaseStart + ((tod.day + tod.hour / 24) / sky.lunarCycleDays) * Math.PI * 2;
}

/** a one-line control hint, gone after the first few seconds of play */
function hint() {
  const el = document.createElement('div');
  el.className = 'hint';
  el.textContent = 'Clique para olhar com o mouse · WASD anda · Shift corre · roda aproxima · Esc solta o mouse';
  document.getElementById('ui').appendChild(el);
  setTimeout(() => el.classList.add('gone'), 9000);
}

/** debug: arms down, a knee bent, head turning — to see the skinning without Mixamo clips */
function testPose(f, t) {
  const b = f.bone, r = (n, x, y, z) => b['mixamorig' + n]?.rotation.set(x, y, z);
  r('LeftArm', 0, 0, -1.15 + Math.sin(t) * 0.25); r('RightArm', 0, 0, 1.15);
  r('LeftForeArm', 0, -0.6 - Math.sin(t) * 0.4, 0); r('RightForeArm', 0, 0.3, 0);
  r('RightUpLeg', -0.5, 0, 0); r('RightLeg', 0.8, 0, 0); r('RightFoot', -0.3, 0, 0);
  r('Spine1', 0.08, Math.sin(t * 0.7) * 0.2, 0); r('Head', 0, Math.sin(t * 1.3) * 0.5, 0);
  for (const fi of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 1; i <= 3; i++) r(`RightHand${fi}${i}`, 0, 0, -0.9);
}

boot().catch((e) => { console.error(e); loading.querySelector('p').textContent = 'Erro: ' + e.message; });
