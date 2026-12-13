// Draws the small plants of src/game/flora.js around the player, one instanced mesh per kind. They sway with
// the wind (weeds with the water), lean away from whoever walks through, and shrink into the distance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import { plantsIn, KINDS, hash } from '../game/flora.js';
import { boulderGeometry } from './rocks.js';
import { sculpt, egg } from './sculpt.js';

const VS = `
uniform float uT, uWind, uReach, uSway, uSlow, uRigid;
uniform vec3 uPlayer;
in float aPart;
out vec3 vW, vN, vCol; out float vH, vPart;
void main(){
  vec4 base=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
  // shrink away before the edge of the drawn ring, so nothing pops into place
  float grow=1.-smoothstep(uReach*.72, uReach, distance(base.xz, uPlayer.xz));
  vec4 w=modelMatrix*instanceMatrix*vec4(position*grow,1.);
  float h=clamp(position.y,0.,1.)*(1.-uRigid), size=length(instanceMatrix[1].xyz);
  float t=uT*uSlow, ph=base.x*.7+base.z*.5;
  vec2 wave=vec2(sin(t*1.7+ph)+.4*sin(t*3.1+ph*2.3), cos(t*1.3+ph*1.4));
  w.xz+=wave*uSway*h*h*size*(.4+.6*uWind);
  vec2 away=base.xz-uPlayer.xz; float d=length(away);
  if(d<.9 && abs(base.y-uPlayer.y)<1.2){ float k=(1.-d/.9)*h*size; w.xz+=away/max(d,.05)*k*.9; w.y-=k*.45; }
  vW=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
  vCol=instanceColor; vH=h; vPart=aPart;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
in vec3 vW, vN, vCol; in float vH, vPart;
uniform vec4 uLeaf;
uniform float uRigid;
layout(location=0) out vec4 O;
void main(){
  // aPart: 0 blade or stem, 1 the coloured head, 2 the heart of a flower, 3 the brown head of a cattail
  // stems and leaves: the plant's own green, or the instance colour for grass
  vec3 alb=vPart<.5 ? mix(vCol, uLeaf.rgb, uLeaf.a)*(.55+.75*vH) : vCol;
  if(vPart>.5 && vPart<1.45) alb=mix(vCol*.62, vCol*1.08, smoothstep(1.,1.3,vPart));   // deeper at the middle
  if(vPart>1.5) alb=vec3(.62,.33,.02)*(.75+.5*vn(vW.xz*90.));
  if(vPart>2.5) alb=vec3(.13,.055,.015);
  // stone and wood: grain and patches of algae on top; lit by their own shape
  if(uRigid>.5){
    alb=vCol*(.7+.6*vn3(vW*5.3))*(.85+.3*vn3(vW*17.));
    alb=mix(alb, vec3(.03,.075,.018), smoothstep(.5,.75,vn3(vW*1.7)+vN.y*.2)*.6);
  }
  // plants are lit mostly like the ground they stand on, so the clumps belong to it
  vec3 N=normalize(mix(vec3(0.,1.,0.), vN*(gl_FrontFacing?1.:-1.), .25+.75*uRigid));
  float wrap=clamp((dot(N,uSun)+.3)/1.3,0.,1.);
  float sh=uSun.y>0. ? sunShadow(vW+vec3(0.,.8,0.), 1.2)*horizonShadow(vW.xz,.035) : 0.;
  float band=smoothstep(.33,.47,wrap)*.6+smoothstep(.63,.75,wrap)*.4;
  vec3 col=alb*(uSunCol*band*sh*.95 + hemi(N)*1.3);
  col+=alb*fireLight(vW,N);
  O=vec4(col,1.);
}`;

/** a tapering ribbon from (x,0,z), `h` tall, leaning by (lx,lz) at the tip */
function blade(x, z, h, w, lx, lz, turn, part = 0, seg = 3, wave = 0) {
  const pos = [], idx = [], s = Math.sin(turn), c = Math.cos(turn);
  for (let k = 0; k <= seg; k++) {
    const t = k / seg, half = (w / 2) * (1 - t * 0.85), sway = Math.sin(t * 7 + turn) * wave;
    const px = x + lx * t * t + sway, pz = z + lz * t * t;
    pos.push(px - c * half, t * h, pz - s * half, px + c * half, t * h, pz + s * half);
  }
  for (let k = 0; k < seg; k++) { const a = k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return tag(g, part);
}
function tag(g, part) {
  g.deleteAttribute('uv');
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
  return g;
}

/** a cupped petal from the middle outwards: widest past halfway, round at the tip; aPart 1..1.4 along it */
function petal(length, width, lift, turn) {
  const pos = [], part = [], idx = [], n = 5;
  for (let k = 0; k <= n; k++) {
    const t = k / n, y = lift * t * t;
    const half = width * Math.max(0.2, Math.sqrt(Math.max(0, 1 - ((t - 0.58) / 0.45) ** 2))) / 2;
    for (const side of [-1, 0, 1]) { pos.push(0.025 + length * t, y + side * side * half * 0.35, side * half); part.push(1 + 0.4 * t); }
  }
  for (let k = 0; k < n; k++) for (let s = 0; s < 2; s++) { const a = k * 3 + s; idx.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(part), 1));
  return g.rotateY(turn);
}

/** stem and leaves, two rings of petals, a domed heart: one unit tall */
function flowerModel() {
  const green = [blade(0, 0, 0.93, 0.05, 0.07, 0.01, 0, 0, 5), blade(0, 0, 0.42, 0.15, 0.3, 0.1, 1.2, 0, 5), blade(0, 0, 0.36, 0.15, -0.28, -0.14, 2.6, 0, 5)];
  const petals = [];
  for (let i = 0; i < 7; i++) petals.push(petal(0.25, 0.16, 0.06, (i / 7) * Math.PI * 2).translate(0.07, 0.93, 0.01));
  for (let i = 0; i < 6; i++) petals.push(petal(0.17, 0.11, 0.09, ((i + 0.5) / 6) * Math.PI * 2).translate(0.07, 0.945, 0.01));
  const heart = [tag(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1).translate(0.07, 0.945, 0.01), 2)];
  return { green, petals, heart };
}

/**
 * The wild flower as separate geometries (position, normal), for the flower beds of the village.
 * @returns {{green:THREE.BufferGeometry, petals:THREE.BufferGeometry, heart:THREE.BufferGeometry}}
 */
export function flowerParts() {
  return Object.fromEntries(Object.entries(flowerModel()).map(([name, list]) => {
    const g = mergeGeometries(list);
    g.deleteAttribute('aPart');
    return [name, g];
  }));
}

/** a tall sunflower: the head looks along +z, a little up */
function sunflowerModel() {
  const list = [blade(0, 0, 0.9, 0.07, 0, 0.05, 0, 0, 5), blade(0, 0, 0.9, 0.07, 0, 0.05, 1.57, 0, 5)];
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, leaf = petal(0.24, 0.17, 0.02, a).rotateZ(0);
    leaf.getAttribute('aPart').array.fill(0);
    list.push(leaf.translate(0, 0.2 + i * 0.1, 0.02 * (i / 6)));
  }
  const head = [];
  for (let i = 0; i < 14; i++) head.push(petal(0.13, 0.065, 0.02, (i / 14) * Math.PI * 2).translate(0, 0.012, 0));
  for (let i = 0; i < 12; i++) head.push(petal(0.11, 0.055, 0.035, ((i + 0.5) / 12) * Math.PI * 2).translate(0, 0.02, 0));
  head.push(tag(new THREE.SphereGeometry(0.072, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).translate(0, 0.02, 0), 3));
  const green = petal(0.12, 0.07, -0.01, 0);
  green.getAttribute('aPart').array.fill(0);
  for (let i = 0; i < 9; i++) head.push(green.clone().rotateY((i / 9) * Math.PI * 2));
  return mergeGeometries([...list, ...head.map((g) => g.rotateX(Math.PI * 0.4).translate(0, 0.92, 0.07))]);
}

/** a bush of thin stems, each ending in a spike of bloom */
function lavenderModel() {
  const list = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, out = 0.12 + 0.28 * hash(i, 12), h = 0.65 + 0.35 * hash(i, 13), lx = Math.cos(a) * out, lz = Math.sin(a) * out;
    list.push(blade(0, 0, h, 0.022, lx, lz, a, 0, 4));
    for (const turn of [a, a + 1.57]) list.push(blade(lx, lz, 0.24, 0.085, Math.cos(a) * 0.05, Math.sin(a) * 0.05, turn, 1, 3).translate(0, h - 0.08, 0));
  }
  return mergeGeometries(list);
}

/** blades fanning from one foot */
function tuft(count, spread, width, lean, seed, seg = 3) {
  return mergeGeometries(Array.from({ length: count }, (_, i) => {
    const a = i * 2.4 + seed, d = spread * (0.3 + 0.7 * hash(i, seed)), l = lean * (0.5 + hash(i, seed + 7));
    return blade(Math.cos(a) * d, Math.sin(a) * d, 0.6 + 0.4 * hash(i, seed + 2), width, Math.cos(a) * l, Math.sin(a) * l, a + 1.57, 0, seg);
  }));
}

/** things that lie on the lake floor, one unit across (size scales them) */
function bedModels() {
  const rock = (detail, seed, sx, sy, sz, x = 0, y = 0, z = 0, turn = 0) => tag(boulderGeometry(detail, seed).scale(sx, sy, sz).rotateY(turn).translate(x, y, z), 0);
  const solid = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
  // slabs stacked and stepped, the way bedded rock breaks
  const ledge = solid([rock(5, 51, 0.62, 0.14, 0.42, 0, 0.08, 0), rock(5, 52, 0.48, 0.12, 0.34, 0.14, 0.24, -0.05, 0.3), rock(5, 53, 0.3, 0.1, 0.24, 0.22, 0.38, -0.02, -0.4)]);
  const limb = (a, b, ra, rb) => {
    const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return tag(new THREE.CylinderGeometry(rb, ra, len, 9, 4).translate(0, len / 2, 0).applyQuaternion(q).translate(...a), 0);
  };
  const log = solid([limb([-0.5, 0.05, 0], [0.5, 0.07, 0.04], 0.07, 0.045), limb([-0.15, 0.07, 0.01], [0.05, 0.24, 0.16], 0.028, 0.008),
    limb([0.18, 0.07, 0.02], [0.36, 0.2, -0.14], 0.022, 0.006), limb([-0.5, 0.05, 0], [-0.58, 0.02, -0.12], 0.04, 0.012)]);
  // lime built up over a spring: crooked, lumpy columns grown into one another
  const column = (x, z, h, seed) => Array.from({ length: 9 }, (_, i) => {
    const t = i / 8, w = 0.17 * (1 - t * 0.55) * (0.7 + 0.6 * hash(seed, i, 1));
    return egg([x + (hash(seed, i, 2) - 0.5) * 0.14, h * t * 0.92, z + (hash(seed, i, 3) - 0.5) * 0.14], [w, h * 0.1, w * (0.8 + 0.4 * hash(seed, i, 4))], '#ffffff');
  });
  const tufa = tag(sculpt([...column(0, 0, 1, 81), ...column(0.24, 0.12, 0.62, 91), ...column(-0.2, -0.16, 0.4, 101)], 0.028, 0.07), 0);
  for (const extra of ['aCol', 'aPivot', 'aWeight']) tufa.deleteAttribute(extra);
  return { pebble: solid([rock(2, 61, 0.5, 0.3, 0.42, 0, 0.1, 0), rock(2, 62, 0.28, 0.18, 0.3, 0.6, 0.05, 0.2), rock(2, 63, 0.2, 0.14, 0.2, -0.3, 0.04, -0.55)]),
    boulder: solid([rock(6, 71, 0.55, 0.42, 0.48, 0, 0.18, 0), rock(4, 72, 0.24, 0.18, 0.22, 0.55, 0.06, 0.24)]),
    ledge, log, tufa };
}

/** every model is about one unit tall */
function models() {
  const r = (n) => hash(n, 5, 3) - 0.5;
  const flower = Object.values(flowerModel()).flat();
  const cattail = [];
  for (let i = 0; i < 6; i++) cattail.push(blade(r(i) * 0.3, r(i + 9) * 0.3, 0.55 + 0.35 * hash(i, 4), 0.045, r(i + 3) * 0.5, r(i + 7) * 0.5, i));
  for (let i = 0; i < 3; i++) {
    const x = r(i + 20) * 0.26, z = r(i + 30) * 0.26, h = 0.78 + 0.22 * hash(i, 8);
    cattail.push(blade(x, z, h, 0.02, 0, 0, i));
    cattail.push(tag(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6).translate(x, h - 0.12, z), 3));
  }
  const weed = Array.from({ length: 5 }, (_, i) => blade(r(i + 40) * 0.4, r(i + 50) * 0.4, 0.6 + 0.4 * hash(i, 9), 0.11, r(i + 60) * 0.3, r(i + 70) * 0.3, i * 1.3, 0, 5, 0.06));
  return { grass: tuft(8, 0.55, 0.16, 0.4, 1, 2), grassMid: tuft(9, 0.3, 0.09, 0.34, 3), grassTall: tuft(14, 0.24, 0.065, 0.32, 5, 4),
    ...bedModels(), sunflower: sunflowerModel(), lavender: lavenderModel(), flower: mergeGeometries(flower), cattail: mergeGeometries(cattail), weed: mergeGeometries(weed) };
}

const MOTION = { grass: [0.13, 1], grassMid: [0.14, 1], grassTall: [0.15, 0.9], flower: [0.1, 1], sunflower: [0.035, 0.7], lavender: [0.09, 0.9], cattail: [0.07, 0.8], weed: [0.12, 0.45], pebble: [0, 1], boulder: [0, 1], ledge: [0, 1], log: [0, 1], tufa: [0, 1] };
const MAX = { grass: 16000, grassMid: 6000, grassTall: 5000, flower: 7000, sunflower: 2200, lavender: 3000, cattail: 1800, weed: 2200, pebble: 4000, boulder: 900, ledge: 450, log: 250, tufa: 200 };
const STONE = { pebble: [0.2, 0.17, 0.12], boulder: [0.14, 0.13, 0.11], ledge: [0.17, 0.13, 0.09], log: [0.11, 0.065, 0.028], tufa: [0.36, 0.31, 0.2] };
const LEAF = { flower: [0.04, 0.13, 0.02], sunflower: [0.035, 0.12, 0.012], lavender: [0.07, 0.13, 0.055] };

/**
 * @param {THREE.Scene} scene
 * @param {object} cfg src/data/flora.json
 * @param {Parameters<typeof plantsIn>[3]} world
 */
export function makeFlora(scene, cfg, world) {
  const geos = models(), meshes = {};
  for (const kind of KINDS) {
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide,
      uniforms: U({ uReach: { value: cfg[kind].reach ?? cfg.radius }, uLeaf: { value: new THREE.Vector4(...(LEAF[kind] ?? [0, 0, 0]), LEAF[kind] ? 1 : 0) }, uSway: { value: MOTION[kind][0] }, uSlow: { value: MOTION[kind][1] }, uRigid: { value: STONE[kind] ? 1 : 0 } }) });
    const mesh = (meshes[kind] = new THREE.InstancedMesh(geos[kind], mat, MAX[kind]));
    mesh.frustumCulled = false;
    mesh.setColorAt(0, new THREE.Color());
    mesh.count = 0;
    scene.add(mesh);
  }
  const cells = new Map();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color();
  let last = '';
  const paint = (kind, plant) => {
    if (kind.startsWith('grass')) {
      const [a, b] = cfg.grass.colors[plant.biome];
      return color.setRGB(a[0] + (b[0] - a[0]) * plant.tone, a[1] + (b[1] - a[1]) * plant.tone, a[2] + (b[2] - a[2]) * plant.tone);
    }
    if (STONE[kind]) return color.setRGB(...STONE[kind]).multiplyScalar(0.7 + 0.6 * plant.tone);
    if (cfg[kind].colors) return color.setRGB(...cfg[kind].colors[plant.color]).multiplyScalar(0.85 + 0.3 * plant.tone);
    if (kind === 'cattail') return color.setRGB(0.07 + 0.06 * plant.tone, 0.16 + 0.06 * plant.tone, 0.025);
    return color.setRGB(0.03, 0.12 + 0.1 * plant.tone, 0.035 + 0.04 * plant.tone);
  };

  return {
    /** fills the meshes again when the player crosses into another cell, or when what is built changes */
    update(focus, built = 0) {
      const ci = Math.floor(focus.x / cfg.cell), cj = Math.floor(focus.z / cfg.cell), key = `${ci},${cj},${built}`;
      if (key === last) return;
      if (!last.endsWith(`,${built}`)) cells.clear();
      last = key;
      const far = Math.max(cfg.radius, ...KINDS.map((k) => cfg[k].reach ?? 0)), reach = Math.ceil(far / cfg.cell) + 1, counts = Object.fromEntries(KINDS.map((k) => [k, 0]));
      for (let j = cj - reach; j <= cj + reach; j++) {
        for (let i = ci - reach; i <= ci + reach; i++) {
          const away = Math.hypot(i - ci, j - cj) * cfg.cell;
          if (away > far + cfg.cell) continue;
          const id = `${i},${j}`;
          let cell = cells.get(id);
          if (!cell) cells.set(id, (cell = plantsIn(cfg, i, j, world)));
          for (const kind of KINDS) {
            if (away > (cfg[kind].reach ?? cfg.radius) + cfg.cell) continue;
            for (const plant of cell[kind]) {
              const n = counts[kind];
              if (n >= MAX[kind]) break;
              // sunflowers all look the same way, give or take
              q.setFromAxisAngle(up, cfg[kind].face === undefined ? plant.yaw : cfg[kind].face + (plant.tone - 0.5) * 0.7);
              meshes[kind].setMatrixAt(n, m.compose(p.set(plant.x, plant.y - 0.03, plant.z), q, s.setScalar(plant.size)));
              meshes[kind].setColorAt(n, paint(kind, plant));
              counts[kind]++;
            }
          }
        }
      }
      if (cells.size > 5000) cells.clear();
      for (const kind of KINDS) {
        const mesh = meshes[kind];
        mesh.count = counts[kind];
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      }
    },
    get counts() { return Object.fromEntries(KINDS.map((k) => [k, meshes[k].count])); },
  };
}
