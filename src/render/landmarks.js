// The places that give each region its own face: the village and its pier, the falls, one landmark per island.
// All built in code with the same painted material as the camps; positions in src/data/landmarks.json.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, COMMON } from './common.js';
import { material, depth } from './camp.js';
import { rng } from './lib.js';

const UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** a set of shapes sharing one spot: merged into one mesh per colour */
function cluster() {
  const bins = new Map();
  const add = (geo, color, grain = 0.35, glow = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const key = `${color}|${grain}|${glow}`;
    if (!bins.has(key)) bins.set(key, { color, grain, glow, list: [] });
    bins.get(key).list.push(g);
  };
  const rod = (a, b, r, color, sides = 7, rEnd = r) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const g = new THREE.CylinderGeometry(rEnd, r, d.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
    add(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color);
  };
  const box = (x, y, z, w, h, d, color, yaw = 0, grain, glow) => add(new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z), color, grain, glow);
  const build = (group) => {
    for (const { color, grain, glow, list } of bins.values()) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material(color, grain, glow));
      mesh.userData.shadow = depth;
      group.add(mesh);
    }
  };
  return { add, rod, box, build };
}

/** local (side, up, front) around a spot turned by yaw */
const frame = (x, y, z, yaw) => (side, up, front) =>
  V(x + Math.cos(yaw) * side + Math.sin(yaw) * front, y + up, z - Math.sin(yaw) * side + Math.cos(yaw) * front);

function house(c, T, h) {
  const yaw = h.yaw * Math.PI / 180, { w, d } = h;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => frame(h.x, 0, h.z, yaw)(i * w / 2, 0, j * d / 2));
  const low = Math.min(...corners.map((p) => T.heightAt(p.x, p.z)));
  const floor = Math.max(...corners.map((p) => T.heightAt(p.x, p.z))) + 0.25;
  const at = frame(h.x, floor, h.z, yaw);
  const put = (side, up, front, sw, sh, sd, color, grain, glow) => { const p = at(side, up, front); c.box(p.x, p.y, p.z, sw, sh, sd, color, yaw, grain, glow); };
  const H = 2.9, R = 2.0, over = 0.45;
  put(0, (low - floor) / 2 - 0.1, 0, w + 0.25, floor - low + 0.2, d + 0.25, '#77726a', 0.6);   // stone footing
  put(0, H / 2, 0, w, H, d, h.wall, 0.22);
  // beams on the corners and under the eaves
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(i * w / 2, H / 2, j * d / 2, 0.2, H, 0.2, '#5a3f2a', 0.5);
  for (const j of [-1, 1]) put(0, H - 0.08, j * d / 2, w + 0.1, 0.18, 0.14, '#5a3f2a', 0.5);
  // the roof: two slopes and two gables
  const tri = (pts) => { const g = new THREE.BufferGeometry().setFromPoints(pts); g.computeVertexNormals(); return g; };
  for (const j of [-1, 1]) {
    const a = at(-w / 2 - over, H - 0.1, j * (d / 2 + over)), b = at(w / 2 + over, H - 0.1, j * (d / 2 + over));
    const r0 = at(-w / 2 - over, H + R, 0), r1 = at(w / 2 + over, H + R, 0);
    c.add(tri([a, b, r1, a, r1, r0]), h.roof, 0.35);
    c.rod(a, r0, 0.07, '#5a3f2a'); c.rod(b, r1, 0.07, '#5a3f2a');
  }
  for (const i of [-1, 1]) c.add(tri([at(i * w / 2, H, -d / 2), at(i * w / 2, H, d / 2), at(i * w / 2, H + R - 0.2, 0)]), h.wall, 0.22);
  c.rod(at(-w / 2 - over, H + R + 0.03, 0), at(w / 2 + over, H + R + 0.03, 0), 0.11, '#5a3f2a');
  // door, step and windows that light up at night
  put(-w * 0.18, 1.0, d / 2 + 0.02, 1.0, 2.0, 0.08, '#6b4226', 0.5);
  // the step is a solid block from the ground up to the sill
  const foot = at(-w * 0.18, 0, d / 2 + 0.4), tall = Math.max(0.18, floor - T.heightAt(foot.x, foot.z) + 0.2);
  put(-w * 0.18, 0.01 - tall / 2, d / 2 + 0.4, 1.4, tall, 0.7, '#8a857c', 0.6);
  for (const [side, front, faces] of [[w * 0.24, d / 2 + 0.02, 'front'], [w / 2 + 0.02, 0, 'side'], [-w / 2 - 0.02, 0, 'side']]) {
    const win = (width, height, deep, color, grain, glow) => faces === 'front'
      ? put(side, 1.55, front, width, height, deep, color, grain, glow) : put(side, 1.55, front, deep, height, width, color, grain, glow);
    win(1.16, 1.06, 0.09, '#f1ead8', 0.1);
    win(1.0, 0.9, 0.115, '#e8b45a', 0.1, 0.55);
    win(0.07, 0.9, 0.135, '#f1ead8', 0.1);
  }
  const chim = at(w * 0.28, H + R * 0.75, -d * 0.18);
  c.box(chim.x, chim.y, chim.z, 0.6, 1.5, 0.6, '#77726a', yaw, 0.6);
}

function pier(c, T, p) {
  const len = p.x1 - p.x0, cx = (p.x0 + p.x1) / 2;
  for (let x = p.x0 + 0.25, i = 0; x < p.x1; x += 0.5, i++) c.box(x, p.y - 0.07, p.z, 0.44, 0.12, p.width, i % 3 ? '#a98458' : '#94714a', 0, 0.5);
  for (const s of [-1, 1]) c.box(cx, p.y - 0.2, p.z + s * (p.width / 2 - 0.15), len, 0.16, 0.2, '#6a4a2f', 0, 0.5);
  for (let x = p.x0 + 1; x <= p.x1; x += 4.5) {
    for (const s of [-1, 1]) {
      const z = p.z + s * (p.width / 2 + 0.06);
      c.rod(V(x, T.heightAt(x, z) - 0.4, z), V(x, p.y + 0.35, z), 0.15, '#5b3e27', 8, 0.13);
    }
  }
  // things left at the end
  c.rod(V(p.x1 - 1, p.y, p.z + 1), V(p.x1 - 1, p.y + 0.6, p.z + 1), 0.28, '#8c5a34', 10);
  c.box(p.x1 - 2, p.y + 0.22, p.z + 1, 0.6, 0.44, 0.5, '#c29459', 0.3, 0.4);
}

function fence(c, T, pts) {
  const posts = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.2);
    for (let k = i ? 1 : 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      posts.push(V(x, T.heightAt(x, z), z));
    }
  }
  posts.forEach((q, i) => {
    c.rod(q.clone().setY(q.y - 0.2), q.clone().setY(q.y + 1.05), 0.09, '#8a6a45', 6);
    if (i) for (const h of [0.45, 0.85]) c.rod(posts[i - 1].clone().setY(posts[i - 1].y + h), q.clone().setY(q.y + h), 0.05, '#a98458', 5);
  });
}

function flowerBed(c, T, x, z, R) {
  const colors = ['#d8364f', '#f2c33c', '#eee8da', '#9a5fc0', '#ef7f3a'];
  const main = colors[Math.floor(R() * colors.length)];
  for (let i = 0; i < 26; i++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * 1.6, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = T.heightAt(px, pz), h = 0.25 + R() * 0.25;
    c.rod(V(px, y - 0.05, pz), V(px, y + h, pz), 0.018, '#3f7a35', 3);
    c.add(new THREE.IcosahedronGeometry(0.09 + R() * 0.05, 0).scale(1, 0.6, 1).translate(px, y + h, pz), R() < 0.75 ? main : '#eee8da', 0.2);
    c.add(new THREE.IcosahedronGeometry(0.14, 0).scale(1, 0.55, 1).translate(px + 0.1, y + 0.08, pz), '#4d8c3a', 0.4);
  }
}

function lighthouse(c, T, at) {
  const y = T.heightAt(at.x, at.z) - 0.6;
  const ring = (h0, h1, r0, r1, color, grain = 0.25, glow = 0) => c.add(new THREE.CylinderGeometry(r1, r0, h1 - h0, 14).translate(at.x, y + (h0 + h1) / 2, at.z), color, grain, glow);
  ring(0, 1.4, 4.4, 4.0, '#77726a', 0.6);
  for (let i = 0; i < 6; i++) ring(1.4 + i * 2.6, 4 + i * 2.6, 3.0 - i * 0.25, 2.75 - i * 0.25, i % 2 ? '#c2453a' : '#ebe4d4');
  ring(17, 17.4, 2.3, 2.3, '#3a3a40');
  ring(17.4, 19.6, 1.35, 1.35, '#ffd27a', 0.05, 1);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, p = V(at.x + Math.cos(a) * 1.45, y + 17.4, at.z + Math.sin(a) * 1.45);
    c.rod(p, p.clone().setY(y + 19.6), 0.08, '#3a3a40', 4);
  }
  ring(19.6, 21.4, 1.9, 0.1, '#8e3b2e');
  c.box(at.x, y + 2.3, at.z + 3.55, 1.1, 2.0, 0.3, '#6b4226', 0, 0.5);
}

function willow(c, T, at, R) {
  const y = T.heightAt(at.x, at.z), top = V(at.x + 0.6, y + 7.5, at.z);
  c.rod(V(at.x, y - 0.6, at.z), top, 1.1, '#5a4330', 10, 0.55);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + R() * 0.3, r = 3.2 + R() * 2.6;
    const tip = V(at.x + Math.cos(a) * r, y + 9.5 + R() * 2.2, at.z + Math.sin(a) * r);
    c.rod(top.clone().setY(y + 6 + R() * 1.5), tip, 0.28, '#5a4330', 5, 0.08);
  }
  // a soft crown and long hanging shoots
  const green = ['#7f9e3c', '#97ad45', '#698a35'];
  for (let i = 0; i < 260; i++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * 6.8;
    const p = V(at.x + Math.cos(a) * r, y + 11.6 - (r * r) / 13 + (R() - 0.5) * 1.6, at.z + Math.sin(a) * r);
    c.add(new THREE.IcosahedronGeometry(0.55 + R() * 0.45, 0).scale(1, 0.55, 1).translate(p.x, p.y, p.z), green[i % 3], 0.7);
    if (i % 2) {
      const drop = 1.5 + (r / 6.8) * 3.5 + R();
      c.add(new THREE.ConeGeometry(0.2, drop, 3, 1, true).rotateX(Math.PI).translate(p.x, p.y - drop / 2, p.z), green[(i + 1) % 3], 0.7);
    }
  }
}

function stones(c, T, at, R) {
  for (const [dx, dz, h] of [[-3.2, 0, 9.5], [3.0, 1.2, 8.2]]) {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i));
      const k = 1 + 0.16 * Math.sin(v.x * 5.1 + v.y * 3.3) * Math.cos(v.z * 4.7 + v.y * 6.1);
      p.setXYZ(i, v.x * k * 1.7, v.y * k * h * 0.55 * (1 - 0.12 * v.y), v.z * k * 1.4);
    }
    g.computeVertexNormals();
    c.add(g.rotateY(R() * 3).rotateZ(dx * 0.02).translate(at.x + dx, T.heightAt(at.x + dx, at.z + dz) + h * 0.45, at.z + dz), '#8b867d', 0.7);
  }
}

function heron(c, T, at) {
  let { x, z } = at;
  const yaw = at.yaw * Math.PI / 180;
  // wade it out until its feet are wet
  for (let i = 0; i < 80 && T.heightAt(x, z) > -0.2; i++) { x += Math.sin(yaw) * 0.5; z += Math.cos(yaw) * 0.5; }
  const at_ = frame(x, 0, z, yaw), s = 1.5;
  const v = (side, up, front) => at_(side * s, up * s, front * s);
  for (const side of [-0.09, 0.09]) c.rod(v(side, -0.3, 0), v(side, 0.6, 0), 0.03, '#d9a441', 5);
  const body = v(0, 0.78, -0.05);
  c.add(new THREE.SphereGeometry(0.26 * s, 10, 8).scale(0.8, 0.85, 1.5).rotateY(yaw).translate(body.x, body.y, body.z), '#8fa3b5', 0.3);
  c.rod(v(0, 0.85, 0.25), v(0, 1.2, 0.4), 0.09, '#dfe4e8', 7, 0.06);
  c.rod(v(0, 1.2, 0.4), v(0, 1.42, 0.3), 0.06, '#dfe4e8', 7);
  const head = v(0, 1.46, 0.34);
  c.add(new THREE.SphereGeometry(0.09 * s, 8, 6).translate(head.x, head.y, head.z), '#dfe4e8', 0.2);
  c.rod(v(0, 1.46, 0.4), v(0, 1.4, 0.72), 0.04, '#d9a441', 5, 0.004);
  c.rod(v(0, 1.52, 0.3), v(0, 1.5, 0.02), 0.02, '#2f2a26', 4, 0.004);
}

/** the village stall: a counter under a striped awning, with a fish sign */
function stall(c, T, s) {
  const yaw = s.yaw * Math.PI / 180, y = T.heightAt(s.x, s.z), at = frame(s.x, y, s.z, yaw);
  const put = (side, up, front, w, h, d, color, grain = 0.4) => { const p = at(side, up, front); c.box(p.x, p.y, p.z, w, h, d, color, yaw, grain); };
  put(0, 0.5, 0, 3, 1.0, 0.8, '#8a6a45');
  put(0, 1.05, 0, 3.3, 0.12, 1.1, '#c29459');
  for (const i of [-1.55, 1.55]) for (const j of [-0.7, 0.55]) c.rod(at(i, -0.3, j), at(i, j > 0 ? 2.5 : 2.9, j), 0.08, '#5a3f2a');
  for (let k = 0; k < 8; k++) {
    const side = -1.53 + k * 0.437, color = k % 2 ? '#eee8da' : '#c2453a';
    const tri = (a, b, d) => { const g = new THREE.BufferGeometry().setFromPoints([a, b, d]); g.computeVertexNormals(); c.add(g, color, 0.15); };
    const a = at(side - 0.22, 2.95, -0.85), b = at(side + 0.22, 2.95, -0.85), d = at(side + 0.22, 2.45, 0.95), e = at(side - 0.22, 2.45, 0.95);
    tri(a, b, d); tri(a, d, e);
  }
  put(0, 2.28, 0.85, 1.2, 0.34, 0.08, '#c29459');
  put(-0.1, 2.28, 0.9, 0.55, 0.16, 0.03, '#4f7f95', 0.2);
  put(0.28, 2.28, 0.9, 0.14, 0.22, 0.03, '#4f7f95', 0.2);
  // wares on the counter
  for (let k = 0; k < 4; k++) {
    const p = at(-1.1 + k * 0.33, 1.2, 0.05);
    c.add(new THREE.SphereGeometry(0.13, 8, 6).scale(0.55, 0.4, 1.5).rotateY(yaw).translate(p.x, p.y, p.z), k % 2 ? '#9fb4bd' : '#8a9a6a', 0.25);
  }
  for (const [side, color] of [[0.6, '#6c7040'], [1.1, '#b4493a']]) {
    const p = at(side, 1.26, 0);
    c.add(new THREE.CylinderGeometry(0.16, 0.14, 0.3, 10).translate(p.x, p.y, p.z), color, 0.3);
  }
}

// ---------------------------------------------------------------- the falls
const FALL_VS = `
out vec3 vW; out vec2 vUv;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  vW=w.xyz; vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FALL_FS = `
${COMMON}
in vec3 vW; in vec2 vUv;
layout(location=0) out vec4 O;
void main(){
  // streaks running down the sheet; vUv.x across, vUv.y metres from the lip
  float run=vUv.y-uT*11.;
  float s=vn(vec2(vUv.x*42., run*.14))*.65+vn(vec2(vUv.x*97., run*.33))*.35;
  float edge=smoothstep(0.,.16,vUv.x)*smoothstep(1.,.84,vUv.x);
  if(edge<vn(vec2(vUv.x*60., run*.5))*.75) discard;
  vec3 alb=mix(vec3(.10,.30,.36), vec3(.86,.92,.95), smoothstep(.38,.78,s));
  vec3 col=alb*(uSunCol*.16*max(uSun.y,0.)+hemi(vec3(0.,.6,-.8))*1.5);
  O=vec4(col,1.);
}`;
const FOAM_FS = `
${COMMON}
in vec3 vW; in vec2 vUv;
layout(location=0) out vec4 O;
void main(){
  float r=length(vUv-.5)*2.;
  float n=vn(vW.xz*.9+vec2(0.,uT*2.4))*.6+vn(vW.xz*2.6-vec2(uT*1.7,0.))*.4;
  if(n<r*1.05-.05) discard;
  O=vec4(vec3(.80,.87,.90)*(uSunCol*.14*max(uSun.y,0.)+uSkyCol*1.6)*(.75+.5*n),1.);
}`;

function waterfall(group, T, world, cfg) {
  const F = world.waterfall, riverX = (z) => world.river.x + 90 * Math.sin((z - F.z) / 330);   // as tools/world/terrain.py
  const N = 48, pos = [], uv = [], idx = [];
  let y = Infinity, run = 0, prev = null;
  for (let j = 0; j <= N; j++) {
    const k = j / N, z = cfg.zTop + (cfg.zBase - cfg.zTop) * k, x = riverX(z);
    y = j === N ? -0.3 : Math.max(0.2, Math.min(y, T.heightAt(x, z) + 1.0));
    const out = z - Math.sin(k * Math.PI) * 4;                         // it leaps clear of the rock
    if (prev) run += Math.hypot(out - prev[1], y - prev[0]);
    prev = [y, out];
    const half = cfg.width * (0.38 + 0.12 * k);
    for (const [i, u] of [[0, 0], [1, 0.5], [2, 1]]) { pos.push(x + (i - 1) * half, y, out + (i === 1 ? -1.4 : 0)); uv.push(u, run); }
    if (j) for (let i = 0; i < 2; i++) { const a = (j - 1) * 3 + i, b = a + 3; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  sheet.setIndex(idx);
  const mk = (frag) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FALL_VS, fragmentShader: frag, side: THREE.DoubleSide, uniforms: U() });
  group.add(new THREE.Mesh(sheet, mk(FALL_FS)));
  const base = { x: riverX(cfg.zBase), z: cfg.zBase };
  const foam = new THREE.PlaneGeometry(cfg.width * 2, cfg.width * 1.6).rotateX(-Math.PI / 2).translate(base.x, 0.12, base.z - 3);
  group.add(new THREE.Mesh(foam, mk(FOAM_FS)));
  return base;
}

/**
 * @param {{heightAt:(x:number,z:number)=>number}} T terrain
 * @param {object} world src/data/world.json  @param {object} cfg src/data/landmarks.json
 */
export function makeLandmarks(T, world, cfg, stallAt) {
  const group = new THREE.Group(), R = rng(31);
  const spot = (fn) => { const c = cluster(); fn(c); c.build(group); };
  spot((c) => {
    for (const h of cfg.houses) house(c, T, h);
    for (const f of cfg.fences) fence(c, T, f);
    for (const [x, z] of cfg.flowerBeds) flowerBed(c, T, x, z, R);
  });
  spot((c) => pier(c, T, cfg.pier));
  spot((c) => stall(c, T, stallAt));
  spot((c) => lighthouse(c, T, cfg.lighthouse));
  {
    // grown larger about its own foot, to stand out over the pines
    const c = cluster(), g = new THREE.Group(), w = cfg.willow;
    willow(c, T, w, R); c.build(g);
    g.scale.setScalar(w.scale);
    g.position.set(w.x, T.heightAt(w.x, w.z), w.z).multiplyScalar(1 - w.scale);
    group.add(g);
  }
  spot((c) => house(c, T, { ...cfg.cabin, w: 5.2, d: 4.2, wall: '#8a6a48', roof: '#4d5a3c' }));
  spot((c) => stones(c, T, cfg.stones, R));
  spot((c) => heron(c, T, cfg.heron));
  const base = waterfall(group, T, world, cfg.waterfall);

  // what the walker and the camera cannot go through (game/collision.js shapes)
  const rad = Math.PI / 180, y = (x, z) => T.heightAt(x, z);
  const building = (h, w, d) => ({ x: h.x, z: h.z, hw: w / 2 + 0.15, hd: d / 2 + 0.15, yaw: h.yaw * rad, y1: y(h.x, h.z) + 6 });
  const shapes = [
    ...cfg.houses.map((h) => building(h, h.w, h.d)),
    building(cfg.cabin, 5.2, 4.2),
    ...[...cfg.houses, { ...cfg.cabin, w: 5.2, d: 4.2 }].map((h) => {
      const p = frame(h.x, 0, h.z, h.yaw * rad)(-h.w * 0.18, 0, h.d / 2 + 0.4);
      return { x: p.x, z: p.z, hw: 0.7, hd: 0.35, yaw: h.yaw * rad, y1: y(h.x, h.z) + 2, noCam: true };
    }),
    { x: stallAt.x, z: stallAt.z, hw: 1.65, hd: 0.7, yaw: stallAt.yaw * rad, y1: y(stallAt.x, stallAt.z) + 3 },
    { ...cfg.lighthouse, r: 4.3, y1: y(cfg.lighthouse.x, cfg.lighthouse.z) + 21 },
    { x: cfg.willow.x, z: cfg.willow.z, r: 1.1 * cfg.willow.scale, y1: y(cfg.willow.x, cfg.willow.z) + 12 },
    ...[[-3.2, 0, 9.5], [3.0, 1.2, 8.2]].map(([dx, dz, h]) => ({ x: cfg.stones.x + dx, z: cfg.stones.z + dz, r: 1.6, y1: y(cfg.stones.x + dx, cfg.stones.z + dz) + h })),
    ...cfg.fences.flatMap((f) => f.slice(1).map(([x1, z1], i) => ({ x: f[i][0], z: f[i][1], x1, z1, r: 0.1, noCam: true }))),
    ...[1, 2].map((k) => ({ x: cfg.pier.x1 - k, z: cfg.pier.z + 1, r: 0.3, noCam: true })),
  ];
  const solids = [
    { x: stallAt.x, z: stallAt.z, r: 1.8 },
    ...cfg.houses.map((h) => ({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.7 })),
    { ...cfg.cabin, r: 4 }, { ...cfg.lighthouse, r: 4.5 }, { ...cfg.willow, r: 2 }, { ...cfg.stones, r: 6 },
  ];
  let since = 0, n = 0;
  return {
    group,
    shapes,
    /** true if a building stands within r metres */
    blocked: (x, z, r) => solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + r),
    /** splashes at the foot of the falls while the player is near enough to see them */
    update(dt, camera, splash) {
      if ((since += dt) < 0.22 || Math.hypot(camera.position.x - base.x, camera.position.z - base.z) > 260) return;
      since = 0; n++;
      splash(base.x + Math.sin(n * 2.4) * cfg.waterfall.width * 0.45, base.z - 2 - (n % 3), 0.14, 0.5);
    },
  };
}
