// A camp built out of code, piece by piece: tent, fire ring, log seat and a few things around. Every piece is
// shaped on the real ground, so nothing floats. Building it, loose pieces shake on the grass and hop into place.
import { boulderGeometry } from './rocks.js';
import * as THREE from 'three';
import { U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import { makeFire } from './fire.js';

const VS = `
out vec3 vW, vN;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
uniform vec3 uColor; uniform float uGrain, uGlow;
in vec3 vW, vN;
layout(location=0) out vec4 O;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 alb=uColor*(1.+(vn3(vW*9.)-.5)*uGrain+(vn3(vW*37.)-.5)*uGrain*.5);
  float wrap=clamp((dot(N,uSun)+.35)/1.35,0.,1.);
  float sh=uSun.y>0. ? sunShadow(vW+uSun*.3, .6)*horizonShadow(vW.xz,.02)*contactShadow(vW+N*.05+uSun*.03) : 0.;
  vec3 col=alb*uSunCol*(smoothstep(.3,.42,wrap)*.6+smoothstep(.66,.78,wrap)*.4)*sh*.95 + alb*hemi(N)*1.2;
  col+=alb*fireLight(vW,N);
  col+=alb*uGlow*(.3+1.6*uNight);                 // lantern glass
  O=vec4(col,1.);
}`;
export const depth = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: 'layout(location=0) out vec4 O; void main(){ O=vec4(1.); }', side: THREE.DoubleSide });

export const material = (color, grain = 0.35, glow = 0) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide,
  uniforms: U({ uColor: { value: new THREE.Color(color) }, uGrain: { value: grain }, uGlow: { value: glow } }),
});

const UP = new THREE.Vector3(0, 1, 0);
const hash = (n) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };

/** a cylinder from a to b */
function rod(a, b, r, sides = 8, rEnd = r) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(rEnd, r, d.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** a cloth sheet between point functions; at(u, v) for u, v in 0..1 */
function sheet(at, nu = 10, nv = 6) {
  const pos = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...at(i / nu, j / nv).toArray());
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + nu + 1;
      idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Where things are in a camp, in world space.
 * @param {(x:number,z:number)=>number} heightAt
 * @param {{x:number,z:number,yaw:number}} camp
 * @returns {{at:(side:number,fwd:number,up?:number)=>THREE.Vector3, ground:number, seat:THREE.Vector3, stand:THREE.Vector3}}
 */
export function campLayout(heightAt, camp) {
  const s = Math.sin(camp.yaw), c = Math.cos(camp.yaw);
  /** side = to the right of someone on the seat, fwd = from the fire toward the tent, up = above the ground there */
  const at = (side, fwd, up = 0) => {
    const x = camp.x + s * fwd - c * side, z = camp.z + c * fwd + s * side;
    return new THREE.Vector3(x, heightAt(x, z) + up, z);
  };
  const seat = at(0, -1.55);
  seat.y = Math.max(at(-0.85, -1.55).y, at(0.85, -1.55).y, seat.y) + 0.4;
  return { at, yaw: camp.yaw, ground: at(0, 0).y, seat, stand: at(0, -2.4) };
}

/** the pieces in building order: [geometry in world space, material] */
function pieces(layout) {
  const { at } = layout;
  const stone = material('#8b8880', 0.6), stoneD = material('#6f6b63', 0.6), bark = material('#5e3f28', 0.7), wood = material('#c29459', 0.4);
  const canvas = material('#3f7a5a', 0.14), canvasIn = material('#2c5340', 0.14), trim = material('#e2c36a', 0.15), floor = material('#8a6a45', 0.3);
  const rope = material('#e8dcc0', 0.2), blanket = material('#b4493a', 0.2), metal = material('#56636b', 0.3);
  const list = [];
  const add = (geo, mat) => list.push([geo, mat]);

  // the fire ring and its wood
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, r = 0.5 + hash(i) * 0.05, p = at(Math.cos(a) * r, Math.sin(a) * r, 0.04);
    add(boulderGeometry(3, i + 2).scale(0.11 + hash(i + 3) * 0.05, 0.11 + hash(i + 3) * 0.05, 0.11 + hash(i + 3) * 0.05).scale(1.15, 0.75, 1).rotateY(a).translate(p.x, p.y, p.z), i % 3 ? stone : stoneD);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    add(rod(at(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.04), at(Math.cos(a + 3.14) * 0.04, Math.sin(a + 3.14) * 0.04, 0.34), 0.055, 7, 0.04), bark);
  }

  // the seat: a fallen trunk lying on the ground, with pale cut ends
  const l = at(-1.05, -1.55, 0.2), r = at(1.05, -1.55, 0.2);
  add(rod(l, r, 0.21, 12, 0.19), bark);
  const axis = new THREE.Vector3().subVectors(r, l).normalize();
  for (const [end, dir] of [[l, -1], [r, 1]]) {
    const p = end.clone().addScaledVector(axis, dir * 0.004);
    add(rod(p, p.clone().addScaledVector(axis, dir * 0.015), dir < 0 ? 0.175 : 0.155, 12), wood);
  }

  // the tent, opening toward the fire
  const W = 1.15, F = 2.0, B = 3.9, H = 1.55;
  const top = Math.max(at(0, F).y, at(0, B).y) + H;
  const ridge = (v) => { const p = at(0, THREE.MathUtils.lerp(F, B, v)); p.y = top; return p; };
  add(sheet((u, v) => at((u * 2 - 1) * W, THREE.MathUtils.lerp(F, B, v), 0.035)), floor);
  for (const f of [F, B]) {
    for (const side of [-1, 1]) {
      const head = ridge(f === F ? 0 : 1).add(new THREE.Vector3(0, 0.14, 0));
      add(rod(at(side * W, f, -0.05), head, 0.032), wood);
    }
  }
  add(rod(ridge(-0.06), ridge(1.06), 0.035), wood);
  // back wall first, then the two sides of the roof
  const back = (u, v) => at((u * 2 - 1) * W * (1 - v), B, 0).lerp(ridge(1), v);
  add(sheet(back, 10, 8), canvasIn);
  for (const side of [-1, 1]) {
    const roof = (u, v) => {
      const foot = at(side * W, THREE.MathUtils.lerp(F, B, v), 0.02), p = foot.lerp(ridge(v), u);
      p.y -= Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.07;           // the cloth sags a little
      return p;
    };
    add(sheet(roof, 8, 8), canvas);
    add(sheet((u, v) => roof(u * 0.1, v).add(new THREE.Vector3(0, 0.012, 0)), 1, 8), trim);
    // the door flap, tied open
    add(sheet((u, v) => at(side * W * (1 - v) * (1 - u * 0.45), F - u * 0.05 * (1 - v), 0).lerp(ridge(0), v), 6, 8), trim);
    for (const [f, out] of [[F - 0.45, 1.75], [B + 0.45, 1.75]]) {
      const stake = at(side * out, f, 0);
      add(rod(stake.clone().add(new THREE.Vector3(0, -0.08, 0)), stake.clone().add(new THREE.Vector3(0, 0.16, 0)), 0.026, 6), wood);
      add(rod(stake.clone().add(new THREE.Vector3(0, 0.13, 0)), ridge(f < F ? 0 : 1), 0.008, 4), rope);
    }
  }
  // inside and around: a rolled blanket, a crate, a kettle
  add(rod(at(-0.55, 3.35, 0.18), at(0.55, 3.35, 0.18), 0.15, 12), blanket);
  const crate = at(1.75, 0.4, 0.2);
  add(new THREE.BoxGeometry(0.55, 0.42, 0.42).rotateY(0.5).translate(crate.x, crate.y, crate.z), wood);
  add(new THREE.BoxGeometry(0.58, 0.06, 0.45).rotateY(0.5).translate(crate.x, crate.y + 0.23, crate.z), bark);
  const kettle = at(1.75, 0.4, 0.55);
  add(new THREE.SphereGeometry(0.13, 12, 8).scale(1, 0.85, 1).translate(kettle.x, kettle.y, kettle.z), metal);
  // spare firewood
  for (const [dy, off] of [[0.07, -0.09], [0.07, 0.09], [0.2, 0]]) add(rod(at(-1.75, 0.15 + off, dy), at(-1.75, 0.85 + off, dy), 0.075, 8), bark);
  details(layout, add, { stone, bark, wood, canvas, trim, rope, blanket, metal });
  return list;
}

/** the fisher's things around the camp; (side, fwd) as in campLayout, all resting on the ground there */
function details({ at, yaw }, add, { stone, bark, wood, canvas, trim, rope, blanket, metal }) {
  const red = material('#c8362c', 0.15), white = material('#eee8da', 0.15), dark = material('#2f2a26', 0.3);
  const glass = material('#ffb24a', 0.1, 1), water = material('#4f9fb0', 0.15), fishSkin = material('#9fb4bd', 0.25);
  const leather = material('#8c5a34', 0.35), olive = material('#6c7040', 0.25), sleeping = material('#3d6890', 0.2), cap = material('#d8523a', 0.3);
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const post = (p, h, r, mat, sides = 10, rTop = r) => add(rod(p.clone(), p.clone().add(v(0, h, 0)), r, sides, rTop), mat);
  /** a box standing at (side, fwd), its bottom `up` above the ground */
  const box = (side, fwd, up, w, h, d, mat, turn = 0) => {
    const p = at(side, fwd, up + h / 2);
    add(new THREE.BoxGeometry(w, h, d).rotateY(yaw + turn).translate(p.x, p.y, p.z), mat);
  };
  const ball = (p, r, mat, sx = 1, sy = 1, sz = 1) => add(new THREE.SphereGeometry(r, 10, 7).scale(sx, sy, sz).translate(p.x, p.y, p.z), mat);
  const ring = (p, r, tube, mat, tiltX = Math.PI / 2) => add(new THREE.TorusGeometry(r, tube, 6, 20).rotateX(tiltX).rotateY(yaw).translate(p.x, p.y, p.z), mat);

  // a stump to sit on, and the chopping block with the axe
  for (const [side, fwd, h, r] of [[1.7, -0.75, 0.38, 0.24], [-2.15, -0.45, 0.3, 0.27]]) {
    post(at(side, fwd, -0.06), h + 0.06, r * 1.08, bark, 12, r);
    post(at(side, fwd, h), 0.02, r * 0.94, wood, 12);
  }
  add(rod(at(-2.15, -0.45, 0.34), at(-2.5, -0.55, 0.8), 0.024, 6), wood);
  box(-2.17, -0.46, 0.3, 0.07, 0.16, 0.2, metal, 0.5);

  // lantern on its post by the tent door
  post(at(-1.55, 1.75, -0.1), 1.45, 0.045, wood, 8);
  const top = at(-1.55, 1.75, 1.32), hook = at(-1.2, 1.75, 0); hook.y = top.y;
  add(rod(top, hook, 0.025, 6), wood);
  const lamp = hook.clone().add(v(0, -0.3, 0));
  add(rod(hook, lamp.clone().add(v(0, 0.16, 0)), 0.006, 4), dark);
  add(new THREE.ConeGeometry(0.11, 0.08, 8).translate(lamp.x, lamp.y + 0.13, lamp.z), dark);
  add(new THREE.CylinderGeometry(0.065, 0.075, 0.16, 8).translate(lamp.x, lamp.y + 0.01, lamp.z), glass);
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8).translate(lamp.x, lamp.y - 0.085, lamp.z), dark);

  // the bucket with the day's fish
  const b = at(2.15, 1.15, 0);
  add(new THREE.CylinderGeometry(0.22, 0.17, 0.32, 14, 1, true).translate(b.x, b.y + 0.16, b.z), metal);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 14).translate(b.x, b.y + 0.24, b.z), water);
  ring(b.clone().add(v(0, 0.32, 0)), 0.22, 0.016, dark);
  ring(b.clone().add(v(0, 0.36, 0)), 0.21, 0.008, dark, 0.5);
  for (const [dx, dz, lean] of [[0.07, 0.02, 0.35], [-0.06, 0.06, -0.3], [0, -0.08, 0.1]]) {
    add(new THREE.ConeGeometry(0.06, 0.2, 4).scale(1, 1, 0.3).rotateZ(Math.PI + lean).translate(b.x + dx, b.y + 0.38, b.z + dz), fishSkin);
  }

  // tackle box and a jar of bait
  box(1.6, 1.55, 0, 0.5, 0.2, 0.28, olive, 0.3);
  box(1.6, 1.55, 0.2, 0.52, 0.07, 0.3, dark, 0.3);
  box(1.6, 1.55, 0.27, 0.16, 0.035, 0.05, metal, 0.3);
  post(at(1.2, 1.3, 0), 0.17, 0.07, water, 10);
  post(at(1.2, 1.3, 0.17), 0.035, 0.075, leather, 10);

  // the rod resting on a forked stick, its float hanging
  const fork = at(2.45, -0.1, 0);
  post(fork.clone().add(v(0, -0.08, 0)), 0.6, 0.03, bark, 6);
  for (const k of [-1, 1]) add(rod(fork.clone().add(v(0, 0.5, 0)), fork.clone().add(v(k * 0.09, 0.66, 0)), 0.018, 5), bark);
  const butt = at(2.45, -0.9, 0.06), tip = at(2.45, 1.0, 0); tip.y = fork.y + 1.15;
  add(rod(butt, tip, 0.022, 7, 0.007), dark);
  add(rod(butt, butt.clone().lerp(tip, 0.14), 0.03, 8), leather);
  ball(butt.clone().lerp(tip, 0.18), 0.05, metal, 1, 1, 0.6);
  const bob = tip.clone().add(v(0, -0.55, 0));
  add(rod(tip, bob, 0.004, 4), rope);
  ball(bob, 0.05, red);
  ball(bob.clone().add(v(0, -0.035, 0)), 0.042, white);

  // landing net leaning by the tent
  const foot = at(1.55, 2.55, 0.03), head = at(1.2, 2.75, 0.95);
  add(rod(foot, head, 0.02, 6), wood);
  const hoop = head.clone().add(v(0, 0.2, 0));
  ring(hoop, 0.2, 0.016, wood, 0);
  for (let i = -2; i <= 2; i++) {
    const k = i * 0.075, h = Math.sqrt(0.04 - k * k) * 0.95;
    add(rod(hoop.clone().add(v(k, -h, 0)), hoop.clone().add(v(k, h, 0)), 0.004, 3), rope);
    add(rod(hoop.clone().add(v(-h, k, 0)), hoop.clone().add(v(h, k, 0)), 0.004, 3), rope);
  }

  // backpack with a bedroll, and a coil of rope
  box(-1.55, 2.45, 0, 0.44, 0.52, 0.28, leather, -0.4);
  box(-1.55, 2.3, 0.06, 0.32, 0.22, 0.08, olive, -0.4);
  box(-1.55, 2.44, 0.52, 0.47, 0.08, 0.31, olive, -0.4);
  add(rod(at(-1.8, 2.42, 0.7), at(-1.3, 2.5, 0.7), 0.1, 10), blanket);
  for (let i = 0; i < 3; i++) ring(at(-1.35, 0.85, 0.035 + i * 0.04), 0.17 - i * 0.012, 0.024, rope);

  // sleeping bag and pillow inside, a mat at the door
  add(sheet((u, k) => {
    const p = at((u - 0.5) * 0.75 + 0.3, THREE.MathUtils.lerp(2.3, 3.6, k), 0.06);
    p.y += Math.sin(u * Math.PI) * 0.11;
    return p;
  }, 6, 8), sleeping);
  ball(at(0.3, 3.55, 0.17), 0.17, white, 1.5, 0.5, 0.9);
  add(sheet((u, k) => at((u - 0.5) * 1.1, 1.35 + k * 0.55, 0.03), 6, 4), blanket);

  // mugs on the crate, a pan by the fire
  for (const [side, fwd] of [[1.62, 0.3], [1.9, 0.52]]) {
    post(at(side, fwd, 0.47), 0.11, 0.05, side < 1.7 ? red : white, 10);
  }
  post(at(0.95, -0.35, 0.02), 0.045, 0.17, dark, 14, 0.2);
  add(rod(at(1.1, -0.35, 0.06), at(1.45, -0.42, 0.06), 0.018, 6), dark);

  // little flags from the tent's front to a second post
  post(at(1.75, 1.75, -0.1), 1.45, 0.035, wood, 8);
  const a = at(0, 2, 0); a.y = Math.max(at(0, 2).y, at(0, 3.9).y) + 1.66;
  const z = at(1.75, 1.75, 1.33);
  const line = (k) => a.clone().lerp(z, k).add(v(0, -Math.sin(k * Math.PI) * 0.16, 0));
  for (let i = 0; i < 7; i++) add(rod(line(i / 7), line((i + 1) / 7), 0.006, 3), rope);
  [trim, red, canvas, white, trim, red].forEach((mat, i) => {
    const p = line((i + 0.8) / 7.6);
    add(new THREE.ConeGeometry(0.075, 0.17, 3).scale(1, 1, 0.12).rotateX(Math.PI).rotateY(yaw + 0.3).translate(p.x, p.y - 0.09, p.z), mat);
  });

  // stones, flowers and mushrooms where nobody steps
  [[-2.6, 1.3, 0.2], [2.7, 2.2, 0.16], [-2.3, 2.9, 0.26], [2.5, -1.4, 0.13]].forEach(([s, f, r]) => ball(at(s, f, r * 0.25), r, stone, 1.2, 0.65, 1));
  [[-2.5, 0.6], [-2.7, 0.9], [2.6, 1.7], [2.85, 1.5], [-1.9, -1.6], [-2.1, -1.8], [2.2, 2.9]].forEach(([s, f], i) => {
    post(at(s, f, 0), 0.16, 0.008, olive, 4);
    ball(at(s, f, 0.18), 0.045, i % 3 === 0 ? trim : i % 3 === 1 ? white : red, 1, 0.55, 1);
  });
  for (const [s, f, k] of [[-2.55, -0.9, 1], [-2.72, -0.72, 0.65], [2.4, 2.55, 0.8]]) {
    post(at(s, f, 0), 0.11 * k, 0.03 * k, white, 7);
    ball(at(s, f, 0.11 * k), 0.085 * k, cap, 1, 0.6, 1);
  }
}

const outBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/**
 * @param {THREE.Scene} scene
 * @param {(x:number,z:number)=>number} heightAt
 * @param {{x:number,z:number,yaw:number}} camp
 * @param {{buildSeconds:number, buildHop:number}} cfg
 * @param {boolean} build true plays the assembly, false shows it already standing
 */
export function makeCamp(scene, heightAt, camp, cfg, build) {
  const layout = campLayout(heightAt, camp);
  const group = new THREE.Group();
  const all = pieces(layout), stagger = cfg.buildSeconds / all.length;
  const parts = all.map(([geo, mat], i) => {
    geo.computeBoundingBox();
    const home = geo.boundingBox.getCenter(new THREE.Vector3()), low = geo.boundingBox.min.y - home.y;
    geo.translate(-home.x, -home.y, -home.z);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.shadow = depth;
    mesh.frustumCulled = false;
    group.add(mesh);
    // where the loose piece waits: scattered on the ground around the camp, lying over
    const a = hash(i + 11) * Math.PI * 2, r = 1.2 + hash(i + 23) * 2.4;
    const loose = layout.at(Math.cos(a) * r, Math.sin(a) * r);
    loose.y -= low * 0.4 - 0.05;
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(i + 5) - 0.5) * 1.6, hash(i + 7) * 6, (hash(i + 9) - 0.5) * 1.6));
    return { mesh, home, loose, tilt, start: 0.3 + i * stagger };
  });
  const fire = makeFire();
  fire.group.position.copy(layout.at(0, 0));
  group.add(fire.group);
  scene.add(group);

  const total = 0.3 + cfg.buildSeconds + cfg.buildHop;
  let t = build ? 0 : total + 1, power = build ? 0 : 1;
  const none = new THREE.Quaternion();
  function pose() {
    for (const p of parts) {
      const k = THREE.MathUtils.clamp((t - p.start) / cfg.buildHop, 0, 1), m = p.mesh;
      if (k >= 1) { m.position.copy(p.home); m.quaternion.identity(); m.scale.setScalar(1); continue; }
      const e = k * k * (3 - 2 * k);
      m.position.lerpVectors(p.loose, p.home, e);
      m.position.y += Math.sin(e * Math.PI) * 1.4;
      m.quaternion.slerpQuaternions(p.tilt, none, e);
      // loose pieces rattle before they go; the landing overshoots and snaps
      const wait = p.start - t;
      if (k === 0 && wait < 0.4) m.position.y += Math.abs(Math.sin(t * 26 + p.start * 7)) * 0.07;
      m.scale.setScalar(k < 0.8 ? Math.min(1, t * 5) : outBack((k - 0.8) / 0.2) * 0.12 + 0.88);
    }
  }
  pose();

  return {
    layout,
    fire,
    get built() { return t >= total; },
    /** @returns {number} pieces that snapped into place during this step */
    update(dt, clock) {
      let snapped = 0;
      if (t <= total) {
        const before = t;
        t += dt;
        snapped = parts.filter((p) => before < p.start + cfg.buildHop && t >= p.start + cfg.buildHop).length;
        pose();
      }
      power = t >= total ? Math.min(1, power + dt * 1.5) : power;
      fire.update(clock, power);
      return snapped;
    },
    get power() { return power; },
    dispose() {
      scene.remove(group);
      group.traverse((o) => { o.geometry?.dispose(); });
    },
  };
}

/** The ghost shown while choosing the spot: a ring of pegs on the ground and the tent's outline. */
export function makeGhost(scene, heightAt, radius) {
  const flat = (color) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VS, uniforms: { uColor: { value: new THREE.Color(color) } },
    fragmentShader: 'uniform vec3 uColor; in vec3 vW, vN; layout(location=0) out vec4 O; void main(){ O=vec4(uColor,1.); }',
  });
  const good = flat('#7dff8a'), bad = flat('#ff5a4a');
  const group = new THREE.Group();
  const peg = new THREE.BoxGeometry(0.22, 0.07, 0.22);
  const pegs = Array.from({ length: 24 }, () => new THREE.Mesh(peg, good));
  const lines = Array.from({ length: 7 }, () => new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 5).translate(0, 0.5, 0), good));
  for (const m of [...pegs, ...lines]) { m.frustumCulled = false; group.add(m); }
  group.visible = false;
  scene.add(group);
  const span = (m, a, b) => {
    const d = new THREE.Vector3().subVectors(b, a);
    m.position.copy(a);
    m.scale.set(1, d.length(), 1);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
  };
  return {
    hide() { group.visible = false; },
    show(camp, ok) {
      const { at } = campLayout(heightAt, camp);
      group.visible = true;
      for (const m of [...pegs, ...lines]) m.material = ok ? good : bad;
      pegs.forEach((m, i) => { const a = (i / pegs.length) * Math.PI * 2; m.position.copy(at(Math.cos(a) * radius, Math.sin(a) * radius, 0.06)); });
      const h = (f) => at(0, f, 1.55);
      [[at(-1.15, 2), h(2)], [at(1.15, 2), h(2)], [at(-1.15, 3.9), h(3.9)], [at(1.15, 3.9), h(3.9)], [h(2), h(3.9)],
        [at(-1.05, -1.55, 0.2), at(1.05, -1.55, 0.2)], [at(0, 0), at(0, 0, 0.6)]].forEach(([a, b], i) => span(lines[i], a, b));
    },
  };
}

/** The stick and marshmallow held over the fire. */
export function makeStick(scene) {
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 1, 6).translate(0, 0.5, 0), material('#8a6238', 0.4));
  const skin = material('#f6efe2', 0.12);
  const sweet = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 12), skin);
  for (const m of [stick, sweet]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  const COLORS = [[0, '#f6efe2'], [0.4, '#f0d9a8'], [0.65, '#c98a3c'], [0.85, '#5a3418'], [1, '#17100b']].map(([h, c]) => [h, new THREE.Color(c)]);
  const d = new THREE.Vector3(), flame = new THREE.Color('#ff7a18').multiplyScalar(2.5);
  return {
    hide() { stick.visible = sweet.visible = false; },
    /** @param {number} heat 0..1 colours it; a fully burnt one glows with flame */
    show(from, to, heat, eaten) {
      stick.visible = true; sweet.visible = !eaten;
      d.subVectors(to, from);
      stick.position.copy(from);
      stick.scale.set(1, d.length(), 1);
      stick.quaternion.setFromUnitVectors(UP, d.normalize());
      sweet.position.copy(to);
      sweet.quaternion.copy(stick.quaternion);
      let i = 1;
      while (i < COLORS.length - 1 && heat > COLORS[i][0]) i++;
      const [h0, a] = COLORS[i - 1], [h1, b] = COLORS[i];
      skin.uniforms.uColor.value.copy(a).lerp(b, THREE.MathUtils.clamp((heat - h0) / (h1 - h0), 0, 1));
      if (heat >= 0.97) skin.uniforms.uColor.value.copy(flame);
    },
  };
}
