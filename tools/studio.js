// Development-only Vite entry. Reuse the game's rigs and motions under neutral light.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadFisherman } from '../src/character/fisherman.js';
import { loadKeeper } from '../src/character/keeper.js';
import { Animator } from '../src/character/animator.js';
import { FishStroke } from '../src/render/fishMesh.js';
import { fishModel } from '../src/render/tackle.js';
import animation from '../src/data/animation.json';
import player from '../src/data/player.json';
import fishing from '../src/data/fishing.json';

const $ = s => document.querySelector(s);
const canvas = $('canvas'), model = $('#model'), action = $('#action'), info = $('#info');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new T.Scene(), camera = new T.PerspectiveCamera(33, 1, .01, 50);
const orbit = new OrbitControls(camera, canvas);
orbit.minDistance = .18;
orbit.maxDistance = 8;
const sun = new T.DirectionalLight(0xffebce, 2.15), rim = new T.DirectionalLight(0xb4efff, 2);
sun.position.set(3, 5, 4);
rim.position.set(-3, 3, -3);
const grid = new T.GridHelper(6, 30, 0xa0c4be, 0x7aa9aa);
grid.material.transparent = true;
grid.material.opacity = .32;
scene.add(sun, rim, grid, new T.HemisphereLight(0xe6f7ff, 0xffd9b8, 1.55));
new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}).observe(canvas.parentNode);

const cache = new Map();
const swim = { uWag: { value: .2 }, uPhase: { value: 0 } };
const fish = fishModel(swim);
const motions = { idle: 'Repouso', walk: 'Caminhar', run: 'Correr', swim: 'Nadar', kneel: 'Ajoelhar', cast: 'Arremesso e pesca' };
const swimming = { idle: 'Repouso', swim: 'Nadar', dash: 'Fugir' };
for (const s of fishing.species) model.add(new Option(s.name, s.id));
let current, helper, running = true, version = 0;

async function create(id) {
  if (id === 'rig') {
    const gltf = await new GLTFLoader().loadAsync('/assets/truta_preview.glb');
    const mixer = new T.AnimationMixer(gltf.scene);
    mixer.clipAction(gltf.animations[0]).play();
    return { root: gltf.scene, update: dt => mixer.update(dt) };
  }
  if (['keeper', 'm', 'f'].includes(id)) {
    const body = await (id === 'keeper' ? loadKeeper() : loadFisherman(id));
    const animator = new Animator(body, animation);
    body.root.traverse(m => {
      if (!m.isMesh) return;
      const u = m.material.uniforms;
      m.material = new T.MeshStandardMaterial({ map: u.uMap?.value ?? null, vertexColors: !!m.geometry.attributes.color,
        side: m.material.side, alphaTest: u.uCut?.value ?? 0, roughness: .8 });
    });
    // A neutral guide for checking contact with the handle without the lake renderer.
    const guide = new T.Group();
    for (const [radius, length, y, color] of [[.022,.34,.03,0xc38b54],[.009,1.7,1.05,0x283c46]]) {
      const part = new T.Mesh(new T.CylinderGeometry(radius, radius, length, 12), new T.MeshStandardMaterial({ color }));
      part.position.y = y;
      guide.add(part);
    }
    const up = new T.Vector3(0,1,0);
    body.root.add(guide);
    let elapsed = 0;
    return { root: body.root, human: true, update(dt) {
      const speed = { walk: player.walkSpeed, run: player.runSpeed, swim: player.swimSpeed }[action.value] ?? 0;
      // The body really travels along +z (planted feet are held in the world); camera and grid travel with it,
      // the grid in whole cells, so it reads as fixed ground passing under the boots.
      const d = speed * dt;
      body.root.position.z += d;
      camera.position.z += d;
      orbit.target.z += d;
      grid.position.z = Math.round(body.root.position.z / .2) * .2;
      const rod = action.value === 'cast';
      elapsed = rod ? (elapsed + dt) % 8 : 0;
      const state = elapsed < .6 ? 'idle' : elapsed < 1.7 ? 'charging' : elapsed < 2.3 ? 'flying'
        : elapsed < 4 ? 'waiting' : elapsed < 4.45 ? 'bite' : elapsed < 6.8 ? 'minigame' : 'caught';
      animator.update(dt, { speed, walkSpeed: player.walkSpeed, runSpeed: player.runSpeed, state, yaw: 0,
        fishing: rod, rod, charge: T.MathUtils.clamp((elapsed-.6)/1.1, 0, 1), reeling: elapsed > 5.2,
        swim: action.value === 'swim', camp: action.value === 'kneel' ? 'building' : 'free', ground: () => 0 });
      body.update(dt);
      guide.visible = rod;
      if (rod) {
        body.socket('hand_R').getWorldPosition(guide.position);
        guide.quaternion.setFromUnitVectors(up, animator.rodDir(0));
      }
    } };
  }
  // Keep the game's vertex shader (including fins) and replace only the lake lighting.
  const stroke = new FishStroke();
  return { root: fish.group, procedural: true, update(dt) {
    const index = ['idle', 'swim', 'dash'].indexOf(action.value);
    stroke.update(dt, 1, [-.4, 0, 1][index], 0);
    swim.uPhase.value = stroke.phase;
    swim.uWag.value = stroke.wag;
  } };
}

function view(mode) {
  const human = current?.human, close = mode === 'focus';
  const z = human ? current.root.position.z : 0;
  _view(mode, human, close);
  orbit.target.z += z;
  camera.position.z += z;
  orbit.update();
}
function _view(mode, human, close) {
  if (human && action.value === 'cast' && mode === 'default') {
    const d = Math.max(6, 7.4 / camera.aspect);
    orbit.target.set(0, 1.48, .22);
    camera.position.set(.95*d, 1.8, .31*d);
    orbit.update();
    return;
  }
  const dist = (human ? close ? 1.18 : 3.6 : close ? .86 : 1.45) * Math.max(1, (human ? .55 : 1.46) / camera.aspect);
  orbit.target.set(0, human ? close ? 1.39 : .85 : 0, 0);
  const a = mode === 'side' ? Math.PI / 2 : mode === 'front' ? 0 : mode === 'three' ? Math.PI / 4 : .38;
  camera.position.copy(orbit.target).add(new T.Vector3(Math.sin(a)*dist, (close ? .025 : .095)*dist, Math.cos(a)*dist));
  orbit.update();
}
function updateGrid() {
  grid.visible = !!current?.human && action.value !== 'swim';
  history.replaceState(null, '', '#' + model.value + '/' + action.value);
}
async function select(id, move) {
  const request = ++version;
  info.textContent = 'Carregando modelo…';
  if (current) scene.remove(current.root);
  if (helper) { scene.remove(helper); helper.dispose(); helper = null; }
  current = null;
  try {
    if (!cache.has(id)) cache.set(id, create(id));
    const entry = await cache.get(id);
    if (request !== version) return;
    current = entry;
    if (entry.procedural) {
      fish.paint({ id }, 100);
      fish.group.traverse(m => {
        if (!m.isMesh) return;
        m.material.fragmentShader = `uniform sampler2D uMap; uniform float uPainted;
          in vec3 vN,vCol; in vec2 vUv; layout(location=0) out vec4 result;
          void main(){
            vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);
            vec3 base=uPainted>.5?texture(uMap,vUv).rgb:vCol;
            result=linearToOutputTexel(vec4(base*(.63+.64*max(dot(n,normalize(vec3(.3,.8,.7))),0.)),1.));
          }`;
      });
    }
    scene.add(entry.root);
    const options = entry.human ? motions : entry.procedural ? swimming : { swim: 'Nadar' };
    action.replaceChildren(...Object.entries(options).map(([key, name]) => new Option(name, key)));
    action.value = Object.hasOwn(options, move) ? move : entry.human ? 'idle' : 'swim';
    entry.update(1/60);
    helper = new T.SkeletonHelper(entry.root);
    scene.add(helper);
    $('#bones').disabled = !!entry.procedural;
    updateGrid();
    view('default');
    info.textContent = 'Arraste para girar · Use a roda para aproximar';
  } catch (error) {
    cache.delete(id);
    if (request === version) info.textContent = 'Falha ao abrir o modelo. ' + error.message;
    console.error(error);
  }
}
function play(on) { running = on; $('#play').textContent = on ? 'Pausar' : 'Reproduzir'; }
$('#play').onclick = () => play(!running);
$('#step').onclick = () => { play(false); current?.update(1/60); };
$('#rate').oninput = e => { $('output').value = e.target.value + '×'; };
for (const name of ['front', 'side', 'focus']) $('#' + name).onclick = () => view(name);
model.onchange = () => select(model.value, action.value);
action.onchange = () => { updateGrid(); if (current?.human) view('default'); };
// Hooks for tools/motion-ref/capture.mjs: deterministic steps and frame grabs.
window.__studio = {
  ready: () => !!current && info.textContent.startsWith('Arraste'),
  pause: () => play(false),
  step(n = 1, dt = 1/60) { for (let i = 0; i < n; i++) current?.update(dt); },
  view,
  snap(type = 'image/jpeg') { renderer.render(scene, camera); return canvas.toDataURL(type, .88); },
};
const [initial, move] = location.hash.slice(1).split('/');
model.value = initial || 'keeper';
select(model.value || (model.value = 'keeper'), move);
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(.05, Math.max(0, now - last)/1000);
  last = now;
  if (running) current?.update(dt * Number($('#rate').value));
  if (helper) helper.visible = $('#bones').checked && !current.procedural;
  renderer.render(scene, camera);
});
