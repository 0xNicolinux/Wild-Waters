// Motion reference numbers for both fishers, with the game's Player and Animator on a fake terrain.
// npx vitest run tools/motion-ref   (not part of npm test: it measures, it does not judge)
// Writes <WW_OUT or production/qa/evidence/motion-ref>/<WW_LABEL or antes>-metrics.{json,md}.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { afterAll, beforeAll, it, vi } from 'vitest';
import { Texture, Vector3, Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Animator } from '../../src/character/animator.js';
import { Fisherman } from '../../src/character/fisherman.js';
import { Player } from '../../src/game/player.js';
import cfg from '../../src/data/animation.json';
import PLAYER from '../../src/data/player.json';

const OUT = process.env.WW_OUT ?? 'production/qa/evidence/motion-ref';
const LABEL = process.env.WW_LABEL ?? 'antes';

beforeAll(() => { vi.stubGlobal('self', globalThis); vi.stubGlobal('ProgressEvent', class {}); });
afterAll(() => vi.unstubAllGlobals());

async function rig(id) {
  const b = readFileSync(new URL(`../../public/assets/fisher3_${id}.glb`, import.meta.url));
  const end = 20 + b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, end));
  json.materials = json.materials.map(({ name }) => ({ name }));
  json.buffers[0].uri = 'data:application/octet-stream;base64,' + b.subarray(end + 8).toString('base64');
  const { scene } = await new GLTFLoader().parseAsync(JSON.stringify(json), '');
  scene.traverse(o => { if (o.isSkinnedMesh) o.material.map = new Texture(); });
  return new Fisherman(scene, id);
}

// what the player holds down over time: [seconds, {x, z} wish in world space (camera yaw 0), run]
// the ground stays well above the lake (y = 0): below it the Player wades and swims
const DRY = 50;
const FLAT = () => DRY;
const SCENES = {
  parado: { steps: [[4, null]], from: 1 },
  partida: { steps: [[1, null], [2, { x: 0, z: 1 }]], from: 0.8 },
  caminhada: { steps: [[5, { x: 0, z: 1 }]], from: 2 },
  parada: { steps: [[2.5, { x: 0, z: 1 }], [2, null]], from: 2.2 },
  corrida: { steps: [[5, { x: 0, z: 1 }, true]], from: 2 },
  'parada da corrida': { steps: [[2.5, { x: 0, z: 1 }, true], [2, null]], from: 2.2 },
  'curva 90°': { steps: [[2, { x: 0, z: 1 }], [2, { x: 1, z: 0 }]], from: 1.8 },
  'curva 180°': { steps: [[2, { x: 0, z: 1 }], [2.5, { x: 0, z: -1 }]], from: 1.8 },
  'curva 90° correndo': { steps: [[2, { x: 0, z: 1 }, true], [2, { x: 1, z: 0 }, true]], from: 1.8 },
  'subida 15°': { steps: [[4, { x: 0, z: 1 }]], from: 1.5, ground: (x, z) => DRY + Math.tan(15 * Math.PI / 180) * z },
  'descida 15°': { steps: [[4, { x: 0, z: 1 }]], from: 1.5, ground: (x, z) => DRY - Math.tan(15 * Math.PI / 180) * z },
  'rampa lateral 15°': { steps: [[4, { x: 0, z: 1 }]], from: 1.5, ground: (x) => DRY + Math.tan(15 * Math.PI / 180) * x },
  'caminhada com vara': { steps: [[4, { x: 0, z: 1 }]], from: 1.5, rod: true },
  'partida e parada com vara': { steps: [[1, null], [2, { x: 0, z: 1 }], [2, null]], from: 0.8, rod: true },
  pesca: { steps: [[8, null]], from: 0, rod: true, cast: true },
};
// the studio's loop: carga, lançamento, espera, fisgada, luta com recolhimento, peixe pego
const castState = t => t < .6 ? 'idle' : t < 1.7 ? 'charging' : t < 2.3 ? 'flying' : t < 4 ? 'waiting' : t < 4.45 ? 'bite' : t < 6.8 ? 'minigame' : 'caught';

const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const range = a => a.length ? Math.max(...a) - Math.min(...a) : 0;
const deg = r => r * 180 / Math.PI;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

function run(body, scene, fps) {
  const dt = 1 / fps, ground = scene.ground ?? FLAT;
  const player = new Player({ heightAt: ground }, PLAYER, 0, 0);
  const a = new Animator(body, cfg), root = body.root;
  root.position.set(0, ground(0, 0), 0); root.rotation.set(0, 0, 0);
  const B = n => body.bone['mixamorig' + n];
  const at = (o, v = new Vector3()) => o.getWorldPosition(v);
  const toRoot = v => v.sub(root.position).applyAxisAngle(new Vector3(0, 1, 0), -root.rotation.y);
  const m = { slide: [[], []], slideDist: [0, 0], contact: [0, 0], sink: 0, hip: [], pelvis: [], chest: [], twist: [], armL: [], armR: [],
    elbow: [], head: [], cross: 0, speed: 0, frames: 0, grip: [], left: [], spineSpeed: [] };
  const prev = [null, null];
  let t = 0, lastChest = null;
  const total = scene.steps.reduce((s, x) => s + x[0], 0);
  for (let f = 0; t < total - 1e-9; f++, t += dt) {
    let acc = 0, step = scene.steps[0];
    for (const s of scene.steps) { if (t < acc + s[0]) { step = s; break; } acc += s[0]; }
    const wish = step[1] ?? { x: 0, z: 0 };
    player.update(dt, wish, !!step[2], 0);
    root.position.copy(player.pos); root.rotation.set(0, player.yaw, 0);
    const state = scene.cast ? castState(t) : 'idle';
    a.update(dt, { speed: player.speed, walkSpeed: PLAYER.walkSpeed, runSpeed: PLAYER.runSpeed, state,
      charge: Math.min(1, Math.max(0, (t - .6) / 1.1)), reeling: t > 5.2, camp: 'free', air: false, vy: 0, impact: 0, swim: false,
      carrying: !!scene.rod, rod: !!scene.rod, fishing: !!scene.rod, yaw: player.yaw, ground });
    body.update(dt, 0);
    root.updateMatrixWorld(true);
    if (t < scene.from) { prev[0] = prev[1] = null; continue; }
    m.frames++;
    m.speed += player.speed;
    // feet: the lower of heel (ankle) and toe is the contact point; it is down when within 1.2 cm of the ground
    ['Left', 'Right'].forEach((side, i) => {
      const heel = at(B(side + 'Foot')), toe = at(B(side + 'ToeBase'));
      const hg = heel.y - a.ankle - ground(heel.x, heel.z), tg = toe.y - .03 - ground(toe.x, toe.z);
      const p = hg < tg ? heel : toe, gap = Math.min(hg, tg);
      m.sink = Math.min(m.sink, gap);
      if (gap < .012) {
        m.contact[i] += dt;
        if (prev[i]) { const d = Math.hypot(p.x - prev[i].x, p.z - prev[i].z); m.slideDist[i] += d; m.slide[i].push(d / dt); }
        prev[i] = p.clone();
      } else prev[i] = null;
    });
    const hips = at(B('Hips'));
    m.hip.push(hips.y - ground(hips.x, hips.z));
    // facing of a pair of joints in the body's frame: 0 when the line between them is square to the walk
    const yawOf = (l, r) => { const v = toRoot(at(B(l))).sub(toRoot(at(B(r)))); return Math.atan2(-v.z, v.x); };
    const pelvis = yawOf('LeftUpLeg', 'RightUpLeg'), chest = yawOf('LeftArm', 'RightArm');
    m.pelvis.push(pelvis); m.chest.push(chest); m.twist.push(wrapA(chest - pelvis));
    if (lastChest !== null) m.spineSpeed.push(Math.abs(wrapA(chest - lastChest)) / dt);
    lastChest = chest;
    for (const [side, list] of [['Left', m.armL], ['Right', m.armR]]) {
      const sh = toRoot(at(B(side + 'Arm'))), el = toRoot(at(B(side + 'ForeArm'))), wr = toRoot(at(B(side + 'Hand')));
      const up = el.clone().sub(sh), fo = wr.clone().sub(el);
      list.push(Math.atan2(up.z, -up.y));                       // swing forward (+) and back in the body's side view
      m.elbow.push(Math.PI - up.angleTo(fo.clone().negate()));
      // a hand past the body's middle plane, beyond 3 cm
      const mid = toRoot(at(B('Spine2'))).x;
      if ((side === 'Left' ? mid - wr.x : wr.x - mid) > .03 && !scene.rod) m.cross++;
    }
    m.head.push(at(B('Head')).y - ground(hips.x, hips.z));
    if (scene.rod && a.pose && state === 'waiting' && t > 2.8) {
      const right = at(body.socket('hand_R')), left = at(body.socket('hand_L'));
      m.grip.push(right.distanceTo(a.spring.grip.clone().applyAxisAngle(new Vector3(0, 1, 0), player.yaw).add(root.position)));
      m.left.push(left.distanceTo(right.addScaledVector(a.rodDir(player.yaw), a.pose.along)));
    }
  }
  const slides = [...m.slide[0], ...m.slide[1]], contact = m.contact[0] + m.contact[1];
  return {
    'deslize p95 (cm/s)': +(100 * pct(slides, .95)).toFixed(1),
    'deslize p50 (cm/s)': +(100 * pct(slides, .5)).toFixed(1),
    'deslize total (cm/s apoiado)': +(100 * (m.slideDist[0] + m.slideDist[1]) / Math.max(contact, 1e-6)).toFixed(1),
    'pé abaixo do chão (cm)': +(-100 * m.sink).toFixed(1),
    'velocidade média (m/s)': +(m.speed / Math.max(1, m.frames)).toFixed(2),
    'quadril: altura média (m)': +(m.hip.reduce((s, x) => s + x, 0) / m.hip.length).toFixed(3),
    'quadril: oscilação (cm)': +(100 * range(m.hip)).toFixed(1),
    'cabeça: oscilação (cm)': +(100 * range(m.head)).toFixed(1),
    'pelve: giro (°)': +deg(range(m.pelvis)).toFixed(1),
    'tórax: giro (°)': +deg(range(m.chest)).toFixed(1),
    'torção tórax-pelve (°)': +deg(range(m.twist)).toFixed(1),
    'braço esq.: balanço (°)': +deg(range(m.armL)).toFixed(1),
    'braço dir.: balanço (°)': +deg(range(m.armR)).toFixed(1),
    'cotovelo: flexão mín–máx (°)': `${deg(Math.min(...m.elbow)).toFixed(0)}–${deg(Math.max(...m.elbow)).toFixed(0)}`,
    'tórax: vel. angular p95 (°/s)': +deg(pct(m.spineSpeed, .95)).toFixed(0),
    'mão cruza o meio (% quadros)': +(100 * m.cross / Math.max(1, 2 * m.frames)).toFixed(1),
    ...(m.grip.length ? { 'mão dir.–cabo máx (cm)': +(100 * Math.max(...m.grip)).toFixed(2), 'mão esq.–vara máx (cm)': +(100 * Math.max(...m.left)).toFixed(2) } : {}),
  };
}

it('measures the reference motion', async () => {
  const result = {};
  for (const id of ['m', 'f']) {
    const body = await rig(id);
    for (const [name, scene] of Object.entries(SCENES))
      for (const fps of ['caminhada', 'pesca', 'curva 180°'].includes(name) ? [30, 60, 120] : [60]) {
        // a fresh body state per run: the animator keeps smoothing state between updates
        const fresh = await rig(id);
        result[`${id} · ${name} · ${fps} fps`] = run(fresh, scene, fps);
      }
    void body;
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${LABEL}-metrics.json`, JSON.stringify(result, null, 1));
  const keys = [...new Set(Object.values(result).flatMap(Object.keys))];
  const md = [`# Medidas da locomoção · ${LABEL}`, '', `Gerado por tools/motion-ref/metrics.test.js. Terreno sintético, Player e Animator do jogo, câmera em yaw 0.`, '',
    '| cena | ' + keys.join(' | ') + ' |', '|' + '---|'.repeat(keys.length + 1),
    ...Object.entries(result).map(([k, v]) => `| ${k} | ` + keys.map(c => v[c] ?? '').join(' | ') + ' |')].join('\n');
  writeFileSync(`${OUT}/${LABEL}-metrics.md`, md + '\n');
}, 300000);
