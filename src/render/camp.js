// A camp built out of code, piece by piece: tent, fire ring, log seat and a few things around. Every piece is
// shaped on the real ground, so nothing floats. Building it, loose pieces shake on the grass and hop into place.
import { boulderGeometry } from './rocks.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import { fishPieces } from './tackle.js';
import { makeFire } from './fire.js';

const VS = `
#ifdef COTTAGE
in float surface;
out vec3 vSurface;
#endif
#ifdef USE_COLOR
out vec3 vDye;
#endif
out vec3 vW, vN;
void main(){
  #ifdef USE_COLOR
    vDye=color.rgb;
  #endif
  #ifdef COTTAGE
    vSurface=vec3(uv,surface);
  #endif
  vec4 w=modelMatrix*vec4(position,1.);
  vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
#ifdef USE_COLOR
in vec3 vDye;
#endif
#ifdef COTTAGE
uniform sampler2D uCottage;
in vec3 vSurface;
#endif
uniform vec3 uColor; uniform float uGrain, uGlow;
in vec3 vW, vN;
layout(location=0) out vec4 O;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 alb=uColor*(1.+(vn3(vW*9.)-.5)*uGrain+(vn3(vW*37.)-.5)*uGrain*.5);
  #ifdef USE_COLOR
    alb*=vDye;
  #endif
  float glow=uGlow;
  #ifdef COTTAGE
    vec3 grain=texture(uCottage,vSurface.xy).rgb;
    int layer=int(vSurface.z+.5);
    if(layer==1) alb*=.38+grain.r*1.36;
    if(layer==2) alb*=.52+grain.g;
    if(layer==3) alb*=.62+grain.b*.78;
    if(layer==4) glow=.8;
  #endif
  float wrap=clamp((dot(N,uSun)+.35)/1.35,0.,1.);
  float sh=uSun.y>0. ? sunShadow(vW+uSun*.3, .6)*horizonShadow(vW.xz,.02)*contactShadow(vW+N*.05+uSun*.03) : 0.;
  vec3 col=alb*uSunCol*(smoothstep(.3,.42,wrap)*.6+smoothstep(.66,.78,wrap)*.4)*sh*.95 + alb*hemi(N)*1.2;
  col+=alb*fireLight(vW,N);
  col+=alb*glow*(.3+1.6*uNight);                 // lantern glass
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

/** a box with its edges rounded off */
const soft = (w, h, d) => new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22);

/**
 * A fish of a species, its middle at `at`: nose toward `nose`, back toward `back`.
 * @param {{id:string}} species src/data/fishing.json
 */
function fish(add, species, at, nose, back, len) {
  const x = nose.clone().normalize(), z = new THREE.Vector3().crossVectors(x, back).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  const place = new THREE.Matrix4().makeBasis(x, y, z).setPosition(at);
  for (const [geometry, mat] of fishPieces(species.id)) add(geometry.clone().scale(len, len, len).applyMatrix4(place), mat);
}

/** places a flat shape or a geometry drawn round the origin: +x toward `x`, +y toward `up` */
function placed(g, at, x, up) {
  const ax = x.clone().normalize(), az = new THREE.Vector3().crossVectors(ax, up).normalize(), ay = new THREE.Vector3().crossVectors(az, ax);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(ax, ay, az).setPosition(at));
}

/** an outline [[x, y], ...] given a little thickness */
function slab(points, thick) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.3, bevelSize: thick * 0.25, bevelSegments: 1 });
  return g.translate(0, 0, -thick / 2);
}

/** a rope or strap through several points */
function cord(points, r, sides = 5) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 6, r, sides);
}

/** the catch on show: a drying rack, two fish roasting by the fire and more in the bucket */
function larder({ at }, add, { bark, wood, rope, dark, metal }, catches) {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const one = (i) => catches[i % catches.length];
  const size = (f) => THREE.MathUtils.clamp(f.cm / 100, 0.32, 0.72);
  add.part('varal');
  // the rack: two crossed pairs of poles and a bar between them, facing the fire
  const side = -3.0, near = 2.1, far = 3.55, high = Math.max(at(side, near).y, at(side, far).y) + 1.5;
  for (const f of [near, far]) {
    for (const k of [-1, 1]) {
      const top = at(side - k * 0.12, f, 0); top.y = high + 0.14;
      add(rod(at(side + k * 0.34, f, -0.08), top, 0.035, 7), bark);
    }
  }
  const bar = (k) => { const p = at(side, THREE.MathUtils.lerp(near - 0.12, far + 0.12, k)); p.y = high; return p; };
  add(rod(bar(0), bar(1), 0.032, 8), wood);
  const along = bar(1).sub(bar(0)).normalize(), across = new THREE.Vector3().crossVectors(UP, along);
  for (let i = 0; i < 5; i++) {
    const f = one(i), len = size(f) * 0.9, hang = bar(0.1 + i * 0.2), mid = hang.clone().add(v(0, -0.14 - len * 0.62, 0));
    add(rod(hang, mid.clone().add(v(0, len * 0.6, 0)), 0.006, 3), rope);
    fish(add, f.species, mid, UP, i % 2 ? along : along.clone().addScaledVector(across, 0.4), len);
  }
  add.part('espetos');
  // two on sticks leaning over the fire
  [-1, 1].forEach((k, i) => {
    const foot = at(k * 0.92, -0.05, -0.05), tip = at(k * 0.3, 0.02, 0.86);
    const dir = tip.clone().sub(foot).normalize();
    add(rod(foot, tip, 0.016, 6, 0.01), wood);
    fish(add, one(i + 5).species, foot.clone().lerp(tip, 0.72), dir, new THREE.Vector3().crossVectors(dir, at(0, 1).sub(at(0, 0)).setY(0)), 0.36);
  });
  add.part('peixes-balde');
  // the bucket, with tails and heads over the rim
  const b = at(2.15, 1.15, 0);
  [[0.08, 0.02, 0.5], [-0.07, 0.07, -0.45], [0, -0.09, 0.15]].forEach(([dx, dz, lean], i) => {
    fish(add, one(i + 1).species, b.clone().add(v(dx, 0.34, dz)), v(lean * 0.5, -1, dz), v(dx, 0, dz + 0.01), 0.34);
  });
  add.part('peixe-no-toco');
  // one on a board over the other stump, the knife beside it
  const board = at(1.7, -0.75, 0.415), lx = at(1, 0).sub(at(0, 0)).setY(0).normalize(), lz = at(0, 1).sub(at(0, 0)).setY(0).normalize();
  add(placed(soft(0.52, 0.03, 0.34), board, lx, UP), wood);
  fish(add, one(2).species, board.clone().add(v(0, 0.047, 0)).addScaledVector(lz, -0.04), lx, lz, 0.38);
  const knife = board.clone().add(v(0, 0.024, 0)).addScaledVector(lz, 0.12);
  add(placed(slab([[-0.02, -0.02], [0.14, -0.02], [0.2, 0.012], [0.12, 0.022], [-0.02, 0.022]], 0.006).rotateX(Math.PI / 2), knife, lx, UP), metal);
  add(placed(soft(0.13, 0.028, 0.038), knife.clone().addScaledVector(lx, -0.085), lx, UP), dark);
}

/** beaten earth under the camp, with a ragged edge and a few stepping stones */
function ground({ at }, add, stone) {
  const earth = material('#7d6844', 0.9), worn = material('#977f55', 0.8);
  const disc = (rs, rf, fwd, up, mat) => add(sheet((u, k) => {
    const a = u * Math.PI * 2, wob = 1 + 0.07 * Math.sin(a * 5 + 1) + 0.05 * Math.sin(a * 11);
    return at(Math.cos(a) * rs * k * wob, fwd + Math.sin(a) * rf * k * wob, up);
  }, 48, 12), mat);
  disc(3.2, 3.7, 0.8, 0.025, earth);
  disc(1.45, 1.35, -0.35, 0.04, worn);
  [[0.15, -2.7, 0.3], [-0.2, -3.25, 0.24], [0.1, -3.8, 0.27]].forEach(([s, f, r], i) => {
    const p = at(s, f, 0.02);
    add(new THREE.CylinderGeometry(r, r * 1.1, 0.06, 9).rotateY(i).translate(p.x, p.y, p.z), stone);
  });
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
function pieces(layout, has, catches) {
  const { at } = layout;
  const stone = material('#8b8880', 0.6), stoneD = material('#6f6b63', 0.6), bark = material('#5e3f28', 0.7), wood = material('#c29459', 0.4);
  const canvas = material('#3f7a5a', 0.14), canvasIn = material('#2c5340', 0.14), trim = material('#e2c36a', 0.15), floor = material('#8a6a45', 0.3);
  const stripe = material('#d8c794', 0.14), rope = material('#e8dcc0', 0.2), blanket = material('#b4493a', 0.2), metal = material('#56636b', 0.3);
  const list = [];
  let part = '';
  const add = (geo, mat) => list.push([geo, mat, part]);
  add.part = (name) => { part = name; };              // names the pieces that follow, to view one thing alone
  add.part('chao');
  ground(layout, add, stone);

  add.part('fogueira');
  // the fire ring and its wood
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, r = 0.5 + hash(i) * 0.05, p = at(Math.cos(a) * r, Math.sin(a) * r, 0.04);
    add(boulderGeometry(3, i + 2).scale(0.11 + hash(i + 3) * 0.05, 0.11 + hash(i + 3) * 0.05, 0.11 + hash(i + 3) * 0.05).scale(1.15, 0.75, 1).rotateY(a).translate(p.x, p.y, p.z), i % 3 ? stone : stoneD);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    add(rod(at(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.04), at(Math.cos(a + 3.14) * 0.04, Math.sin(a + 3.14) * 0.04, 0.34), 0.055, 7, 0.04), bark);
  }

  add.part('tronco');
  // the seat: a fallen trunk lying on the ground, with pale cut ends
  const l = at(-1.05, -1.55, 0.2), r = at(1.05, -1.55, 0.2);
  add(rod(l, r, 0.21, 12, 0.19), bark);
  const axis = new THREE.Vector3().subVectors(r, l).normalize();
  for (const [end, dir] of [[l, -1], [r, 1]]) {
    const p = end.clone().addScaledVector(axis, dir * 0.004);
    add(rod(p, p.clone().addScaledVector(axis, dir * 0.015), dir < 0 ? 0.175 : 0.155, 12), wood);
  }

  add.part('barraca');
  // the tent, opening toward the fire
  const big = has.has('cabin');
  const W = big ? 1.75 : 1.15, F = 2.0, B = big ? 4.4 : 3.9, H = big ? 2.15 : 1.55;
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
    for (let k = 0; k < 7; k++) add(sheet((u, v) => roof(u, (k + v) / 7), 8, 2), k % 2 ? stripe : canvas);
    add(sheet((u, v) => roof(u * 0.1, v).add(new THREE.Vector3(0, 0.012, 0)), 1, 8), trim);
    // the door flap, tied open
    const flap = (u, v) => at(side * W * (1 - v) * (1 - u * 0.28), F - u * 0.05 * (1 - v), 0).lerp(ridge(0), v);
    add(sheet(flap, 6, 8), canvas);
    add(sheet((u, v) => flap(0.88 + u * 0.12, v).add(new THREE.Vector3(0, 0, 0)).lerp(flap(1, v), 0), 1, 8), stripe);
    for (const [f, out] of [[F - 0.45, W + 0.6], [B + 0.45, W + 0.6]]) {
      const stake = at(side * out, f, 0);
      add(rod(stake.clone().add(new THREE.Vector3(0, -0.08, 0)), stake.clone().add(new THREE.Vector3(0, 0.16, 0)), 0.026, 6), wood);
      add(rod(stake.clone().add(new THREE.Vector3(0, 0.13, 0)), ridge(f < F ? 0 : 1), 0.008, 4), rope);
    }
  }
  add.part('rolo');
  // the spare blanket, rolled and tied, along the tent wall
  const rollAt = (k) => at(-0.6, THREE.MathUtils.lerp(2.55, 3.5, k), 0.19);
  add(rod(rollAt(0), rollAt(1), 0.13, 16), blanket);
  const lie = rollAt(1).sub(rollAt(0)).normalize(), across = new THREE.Vector3().crossVectors(UP, lie);
  const hoop = (p, r, tube, mat) => add(placed(new THREE.TorusGeometry(r, tube, 6, 20), p, across, UP), mat);
  for (const [k, out] of [[0, -0.005], [1, 0.005]]) for (const r of [0.095, 0.058, 0.022]) hoop(rollAt(k).addScaledVector(lie, out), r, 0.008, trim);
  for (const k of [0.22, 0.78]) hoop(rollAt(k), 0.135, 0.016, bark);
  add.part('caixote');
  // a slatted crate: corner posts, boards with gaps between them
  const turn = layout.yaw + 0.5, mid = at(1.75, 0.4, 0);
  const plank = (x, y, z, w, h, d, mat) => add(soft(w, h, d).translate(x, y, z).rotateY(turn).translate(mid.x, mid.y, mid.z), mat);
  for (const x of [-0.27, 0.27]) for (const z of [-0.2, 0.2]) plank(x, 0.22, z, 0.06, 0.44, 0.06, bark);
  for (const y of [0.07, 0.21, 0.35]) {
    for (const z of [-0.225, 0.225]) plank(0, y, z, 0.58, 0.11, 0.025, wood);
    for (const x of [-0.295, 0.295]) plank(x, y, 0, 0.025, 0.11, 0.42, wood);
  }
  for (const z of [-0.15, 0, 0.15]) plank(0, 0.44, z, 0.62, 0.03, 0.14, wood);
  add.part('chaleira');
  // a kettle with its spout, lid and bail
  const pot = at(1.75, 0.4, 0.565), side = at(1, 0).sub(at(0, 0)).setY(0).normalize();
  add(new THREE.LatheGeometry([[0, -0.11], [0.12, -0.11], [0.145, -0.05], [0.12, 0.04], [0.065, 0.085], [0, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)), 18).translate(pot.x, pot.y, pot.z), metal);
  add(new THREE.SphereGeometry(0.028, 8, 6).translate(pot.x, pot.y + 0.11, pot.z), bark);
  const off = (k, up) => pot.clone().addScaledVector(side, k).add(new THREE.Vector3(0, up, 0));
  add(cord([off(0.11, -0.05), off(0.19, -0.01), off(0.22, 0.07)], 0.022, 7), metal);
  add(cord([off(-0.09, 0.05), off(-0.07, 0.17), off(0, 0.2), off(0.07, 0.17), off(0.09, 0.05)], 0.011), bark);
  add.part('lenha');
  // spare firewood
  for (const [dy, off] of [[0.075, -0.16], [0.075, 0], [0.075, 0.16], [0.21, -0.08], [0.21, 0.08], [0.345, 0]]) {
    const a = at(-1.75 + off, 0.15, dy), b = at(-1.75 + off, 0.8, dy), cut = b.clone().sub(a).normalize().multiplyScalar(0.006);
    add(rod(a, b, 0.078, 9), bark);
    add(rod(a.clone().sub(cut), a, 0.064, 9), wood);
    add(rod(b, b.clone().add(cut), 0.064, 9), wood);
  }
  if (big) {
    add.part('toldo');
    // a plank deck under it, and an awning out over the door on two poles
    for (let k = 0; k < 11; k++) add(sheet((u, v) => at((u - 0.5) * (W * 2 + 0.2), F - 0.2 + (k + u * 0 + v * 0.9) * ((B - F + 0.3) / 11), 0.06), 8, 1), k % 2 ? wood : floor);
    const lip = (u) => { const p = at((u * 2 - 1) * 1.5, 0.95, 0); p.y = top - 0.62; return p; };
    add(sheet((u, v) => ridge(0).lerp(lip(u), v).add(new THREE.Vector3((u - 0.5) * 0.05, -Math.sin(v * Math.PI) * 0.05, 0)), 6, 6), canvas);
    add(sheet((u, v) => lip(u).add(new THREE.Vector3(0, -v * 0.16, 0)), 12, 1), trim);
    for (const side of [-1, 1]) add(rod(at(side * 1.5, 0.95, -0.05), lip((side + 1) / 2).add(new THREE.Vector3(0, 0.06, 0)), 0.035, 8), wood);
  }
  details(layout, add, { stone, bark, wood, canvas, trim, rope, blanket, metal }, W - 1.15);
  upgrades(layout, has, add, { stone, bark, wood, canvas, trim, rope, blanket, metal });
  if (catches.length) larder(layout, add, { bark, wood, rope, metal, dark: material('#2f2a26', 0.3) }, catches);
  return list;
}

/** the fisher's things around the camp; (side, fwd) as in campLayout, all resting on the ground there */
function details({ at, yaw }, add, { stone, bark, wood, canvas, trim, rope, blanket, metal }, wide = 0) {
  const red = material('#c8362c', 0.15), white = material('#eee8da', 0.15), dark = material('#2f2a26', 0.3);
  const glass = material('#ffb24a', 0.1, 1), water = material('#4f9fb0', 0.15);
  const leather = material('#8c5a34', 0.35), olive = material('#6c7040', 0.25), sleeping = material('#3d6890', 0.2), cap = material('#d8523a', 0.3);
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const post = (p, h, r, mat, sides = 10, rTop = r) => add(rod(p.clone(), p.clone().add(v(0, h, 0)), r, sides, rTop), mat);
  /** a box standing at (side, fwd), its bottom `up` above the ground */
  const box = (side, fwd, up, w, h, d, mat, turn = 0) => {
    const p = at(side, fwd, up + h / 2);
    add(soft(w, h, d).rotateY(yaw + turn).translate(p.x, p.y, p.z), mat);
  };
  const ball = (p, r, mat, sx = 1, sy = 1, sz = 1) => add(new THREE.SphereGeometry(r, 10, 7).scale(sx, sy, sz).translate(p.x, p.y, p.z), mat);
  const ring = (p, r, tube, mat, tiltX = Math.PI / 2) => add(new THREE.TorusGeometry(r, tube, 6, 20).rotateX(tiltX).rotateY(yaw).translate(p.x, p.y, p.z), mat);

  add.part('tocos');
  // a stump to sit on, and the chopping block with the axe bitten into it
  for (const [side, fwd, h, r] of [[1.7, -0.75, 0.38, 0.24], [-2.15, -0.45, 0.3, 0.27]]) {
    post(at(side, fwd, -0.06), h + 0.06, r * 1.08, bark, 14, r);
    post(at(side, fwd, h), 0.02, r * 0.94, wood, 14);
    for (const k of [0.62, 0.3]) ring(at(side, fwd, h + 0.021), r * k, 0.006, bark);
  }
  add.part('machado');
  const bite = at(-2.15, -0.45, 0.31), out = at(-1, 0).sub(at(0, 0)).setY(0).normalize();
  const helve = out.clone().multiplyScalar(0.8).add(v(0, 0.6, 0)).normalize();
  const cut = new THREE.Vector3().crossVectors(helve, new THREE.Vector3().crossVectors(v(0, -1, 0), helve)).normalize();   // square to the handle, downward
  // head: the flared blade reaching down into the wood, the square poll above the handle
  const eyeAt = bite.clone().addScaledVector(cut, -0.17);
  const head = (pts, mat) => add(placed(slab(pts, 0.05), eyeAt, helve, cut.clone().negate()), mat);
  head([[-0.045, 0.06], [0.045, 0.06], [0.035, -0.06], [0.1, -0.17], [0.06, -0.2], [-0.04, -0.205], [-0.1, -0.17], [-0.035, -0.06]], dark);
  head([[0.096, -0.165], [0.06, -0.205], [-0.04, -0.21], [-0.1, -0.165], [-0.04, -0.175], [0.04, -0.172]], metal);          // the ground edge
  const along = (k, up = 0) => eyeAt.clone().addScaledVector(helve, k).addScaledVector(cut, -up);
  add(cord([along(-0.06), along(0.14, 0.012), along(0.32, -0.012), along(0.5, 0.02)], 0.026, 8), wood);
  add(new THREE.SphereGeometry(0.036, 8, 6).translate(along(0.5, 0.02).x, along(0.5, 0.02).y, along(0.5, 0.02).z), wood);
  add.part('lanterna');
  // lantern on its post by the tent door
  post(at(-1.55 - wide, 1.75, -0.1), 1.45, 0.045, wood, 8);
  const top = at(-1.55 - wide, 1.75, 1.32), hook = at(-1.2 - wide, 1.75, 0); hook.y = top.y;
  add(rod(top, hook, 0.025, 6), wood);
  const lamp = hook.clone().add(v(0, -0.3, 0));
  add(rod(hook, lamp.clone().add(v(0, 0.16, 0)), 0.006, 4), dark);
  add(new THREE.ConeGeometry(0.11, 0.08, 8).translate(lamp.x, lamp.y + 0.13, lamp.z), dark);
  add(new THREE.CylinderGeometry(0.065, 0.075, 0.16, 8).translate(lamp.x, lamp.y + 0.01, lamp.z), glass);
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8).translate(lamp.x, lamp.y - 0.085, lamp.z), dark);

  add.part('balde');
  // the bucket with the day's fish
  const b = at(2.15, 1.15, 0);
  add(new THREE.CylinderGeometry(0.22, 0.17, 0.32, 18, 1, true).translate(b.x, b.y + 0.16, b.z), metal);
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 18).translate(b.x, b.y + 0.01, b.z), metal);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 18).translate(b.x, b.y + 0.24, b.z), water);
  for (const [up, r] of [[0.32, 0.22], [0.09, 0.182]]) ring(b.clone().add(v(0, up, 0)), r, 0.013, dark);
  // the handle, fallen to one side, with its wooden grip
  const hang = (a) => b.clone().add(v(Math.cos(a) * 0.23, 0.31 + Math.sin(a) * 0.06, Math.sin(a) * 0.23));
  add(cord([0, 0.5, 1, 1.5, 2, 2.5, 3, Math.PI / 0.9999].map((a) => hang(Math.min(a, Math.PI))), 0.008), dark);
  add(rod(hang(1.35), hang(1.8), 0.018, 8), wood);
  add.part('iscas');
  // tackle box and a jar of bait
  box(1.6, 1.55, 0, 0.5, 0.2, 0.28, olive, 0.3);
  box(1.6, 1.55, 0.2, 0.52, 0.07, 0.3, dark, 0.3);
  // carry handle, latch and corner plates
  const grip = (x, up) => at(1.6, 1.55, up).add(v(Math.cos(yaw + 0.3) * x, 0, -Math.sin(yaw + 0.3) * x));
  add(cord([grip(-0.12, 0.27), grip(-0.09, 0.34), grip(0.09, 0.34), grip(0.12, 0.27)], 0.014, 6), dark);
  const front = v(Math.sin(yaw + 0.3), 0, Math.cos(yaw + 0.3));
  for (const k of [-0.145, 0.145]) { const q = at(1.6, 1.55, 0.2).addScaledVector(front, k); add(soft(0.07, 0.09, 0.02).rotateY(yaw + 0.3).translate(q.x, q.y, q.z), metal); }
  post(at(1.2, 1.3, 0), 0.17, 0.07, water, 10);
  post(at(1.2, 1.3, 0.17), 0.035, 0.075, leather, 10);

  add.part('vara');
  // the rod resting on a forked stick, its float hanging
  const fork = at(2.45, -0.1, 0);
  post(fork.clone().add(v(0, -0.08, 0)), 0.6, 0.03, bark, 6);
  for (const k of [-1, 1]) add(rod(fork.clone().add(v(0, 0.5, 0)), fork.clone().add(v(k * 0.09, 0.66, 0)), 0.018, 5), bark);
  const butt = at(2.45, -0.9, 0.06), tip = at(2.45, 1.0, 0); tip.y = fork.y + 1.15;
  add(rod(butt, tip, 0.022, 7, 0.007), dark);
  add(rod(butt, butt.clone().lerp(tip, 0.14), 0.03, 8), leather);
  const reel = butt.clone().lerp(tip, 0.19).add(v(0, -0.07, 0)), right = at(1, 0).sub(at(0, 0)).setY(0).normalize();
  add(rod(reel, reel.clone().add(v(0, 0.07, 0)), 0.012, 6), metal);
  add(rod(reel.clone().addScaledVector(right, -0.035), reel.clone().addScaledVector(right, 0.035), 0.055, 14), metal);
  add(rod(reel.clone().addScaledVector(right, 0.035), reel.clone().addScaledVector(right, 0.075).add(v(0, -0.04, 0)), 0.008, 5), dark);
  for (const k of [0.34, 0.56, 0.78, 0.98]) add(placed(new THREE.TorusGeometry(0.018, 0.004, 4, 10), butt.clone().lerp(tip, k).add(v(0, -0.018, 0)), right, v(0, 1, 0)), metal);
  const bob = tip.clone().add(v(0, -0.55, 0));
  add(rod(tip, bob, 0.004, 4), rope);
  ball(bob, 0.05, red);
  ball(bob.clone().add(v(0, -0.035, 0)), 0.042, white);

  add.part('pucá');
  // the landing net lying by the bucket: oval hoop, a bag of knotted cord, wooden handle
  const hoopAt = (a, k = 1) => at(2.85 + Math.cos(a) * 0.25 * k, 0.75 + Math.sin(a) * 0.31 * k, 0.045 + 0.075 * k * k);
  const turns = Array.from({ length: 25 }, (_, i) => (i / 24) * Math.PI * 2);
  add(cord(turns.map((a) => hoopAt(a)), 0.02, 7), wood);
  for (const k of [0.78, 0.55, 0.3]) add(cord(turns.map((a) => hoopAt(a, k)), 0.004, 3), rope);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    add(cord([1, 0.78, 0.55, 0.3].map((k) => hoopAt(a, k)).concat(hoopAt(0, 0)), 0.004, 3), rope);
  }
  const neck = hoopAt(-Math.PI / 2), end = at(2.85, -0.35, 0.05);
  add(rod(neck, end, 0.022, 8), wood);
  add(rod(end.clone().lerp(neck, 0.02), end.clone().lerp(neck, 0.32), 0.031, 8), leather);
  add.part('mochila');
  // a backpack: rounded body, flap, front pocket, straps and the bedroll tied on top
  const turn = yaw - 0.4, mid = at(-1.55 - wide, 2.45, 0);
  const local = (x, y, z) => v(x, y, z).applyAxisAngle(UP, turn).add(mid);
  const pad = (x, y, z, w, h, d, mat, r = 0.4) => add(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * r).rotateY(turn).translate(...local(x, y, z).toArray()), mat);
  pad(0, 0.27, 0, 0.42, 0.52, 0.27, leather);
  pad(0, 0.5, -0.015, 0.45, 0.15, 0.31, olive);
  pad(0, 0.17, -0.155, 0.3, 0.24, 0.09, olive);
  for (const x of [-0.24, 0.24]) pad(x, 0.2, 0, 0.09, 0.26, 0.18, leather);
  for (const x of [-0.11, 0.11]) {
    add(cord([local(x, 0.53, -0.17), local(x, 0.4, -0.18), local(x, 0.3, -0.16)], 0.016, 5), dark);
    pad(x, 0.37, -0.185, 0.05, 0.05, 0.02, metal, 0.2);
    add(cord([local(x, 0.5, 0.13), local(x * 1.5, 0.36, 0.22), local(x * 1.3, 0.1, 0.16)], 0.028, 6), dark);
  }
  add(rod(local(-0.27, 0.65, 0), local(0.27, 0.65, 0), 0.095, 14), blanket);
  for (const x of [-0.14, 0.14]) add(cord([local(x, 0.56, -0.11), local(x, 0.66, -0.105), local(x, 0.75, 0), local(x, 0.66, 0.105), local(x, 0.56, 0.11)], 0.013, 5), dark);
  // and a coil of rope
  for (let i = 0; i < 3; i++) ring(at(-1.35, 0.85, 0.035 + i * 0.04), 0.17 - i * 0.012, 0.024, rope);
  add.part('saco');
  // the bed: a mattress level on the tent floor, a quilt over it with its top turned down, a pillow at the head
  const floorTop = Math.max(...[[-0.2, 2.25], [0.6, 2.25], [-0.2, 3.65], [0.6, 3.65], [0.2, 2.95]].map(([x, f]) => at(x, f).y)) + 0.07;
  const lay = (fwd, up, w, h, d, mat) => {
    const p = at(0.2, fwd);
    add(new RoundedBoxGeometry(w, h, d, 4, Math.min(h * 0.48, 0.07)).rotateY(yaw).translate(p.x, floorTop + up + h / 2, p.z), mat);
  };
  lay(2.95, 0, 0.78, 0.11, 1.44, white);
  lay(2.72, 0.07, 0.84, 0.11, 0.98, sleeping);
  lay(3.22, 0.11, 0.86, 0.09, 0.17, trim);
  for (const fwd of [2.48, 2.72, 2.96]) lay(fwd, 0.165, 0.8, 0.025, 0.035, trim);
  lay(3.5, 0.11, 0.54, 0.2, 0.32, white);
  // a striped mat at the door
  for (let i = 0; i < 5; i++) add(sheet((u, k) => at((u - 0.5) * 1.1, 1.35 + (i + k) * 0.11, 0.05), 6, 1), i % 2 ? trim : blanket);
  add.part('canecas');
  // enamel mugs on the crate, with their handles
  for (const [side, fwd, mat] of [[1.62, 0.22, red], [1.95, 0.56, white]]) {
    const foot = at(side, fwd, 0.455), h = at(1, 0).sub(at(0, 0)).setY(0).normalize();
    add(new THREE.CylinderGeometry(0.052, 0.045, 0.11, 16, 1, true).translate(foot.x, foot.y + 0.055, foot.z), mat);
    add(new THREE.CylinderGeometry(0.046, 0.046, 0.008, 16).translate(foot.x, foot.y + 0.095, foot.z), leather);
    ring(foot.clone().add(v(0, 0.11, 0)), 0.052, 0.006, dark);
    add(placed(new THREE.TorusGeometry(0.032, 0.009, 6, 14), foot.clone().add(v(0, 0.055, 0)).addScaledVector(h, 0.068), h, v(0, 1, 0)), mat);
  }
  // a skillet by the fire
  const pan = at(0.95, -0.35, 0.045);
  add(new THREE.CylinderGeometry(0.19, 0.16, 0.012, 20).translate(pan.x, pan.y + 0.01, pan.z), dark);
  add(new THREE.TorusGeometry(0.19, 0.018, 8, 24).rotateX(Math.PI / 2).translate(pan.x, pan.y + 0.04, pan.z), dark);
  add(rod(at(1.13, -0.36, 0.08), at(1.45, -0.42, 0.1), 0.02, 8), dark);
  add(rod(at(1.28, -0.39, 0.09), at(1.47, -0.425, 0.103), 0.027, 8), leather);
  add.part('bandeirolas');
  // little flags from the tent's front to a second post
  post(at(1.75 + wide, 1.75, -0.1), 1.45, 0.035, wood, 8);
  const a = at(0, 2, 0); a.y = Math.max(at(0, 2).y, at(0, 3.9).y) + 1.66;
  const z = at(1.75 + wide, 1.75, 1.33);
  const line = (k) => a.clone().lerp(z, k).add(v(0, -Math.sin(k * Math.PI) * 0.16, 0));
  for (let i = 0; i < 7; i++) add(rod(line(i / 7), line((i + 1) / 7), 0.006, 3), rope);
  [trim, red, canvas, white, trim, red].forEach((mat, i) => {
    const p = line((i + 0.8) / 7.6);
    add(new THREE.ConeGeometry(0.075, 0.17, 3).scale(1, 1, 0.12).rotateX(Math.PI).rotateY(yaw + 0.3).translate(p.x, p.y - 0.09, p.z), mat);
  });

  add.part('pedras');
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

/** the things bought at the market (camp.json upgrades), each in its own patch round the camp */
function upgrades({ at, yaw }, has, add, { bark, wood, canvas, trim, rope, blanket, metal }) {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const pole = (side, fwd, h, r = 0.045, mat = wood) => { add(rod(at(side, fwd, -0.1), at(side, fwd, h), r, 8), mat); return at(side, fwd, h); };
  const box = (side, fwd, up, w, h, d, mat, turn = 0) => { const p = at(side, fwd, up + h / 2); add(soft(w, h, d).rotateY(yaw + turn).translate(p.x, p.y, p.z), mat); };
  const hang = (a, b, sag, n, mat, r = 0.007) => {
    const line = (k) => a.clone().lerp(b, k).add(v(0, -Math.sin(k * Math.PI) * sag, 0));
    for (let i = 0; i < n; i++) add(rod(line(i / n), line((i + 1) / n), r, 3), mat);
    return line;
  };
  if (has.has('lights')) {
    add.part('luzes');
    const glow = material('#ffd27a', 0.05, 1);
    const tops = [[-3.7, -1.6], [-3.7, 3.6], [3.7, 3.6], [3.7, -1.6]].map(([s, f]) => pole(s, f, 2.3));
    for (let i = 0; i < 3; i++) {
      const line = hang(tops[i], tops[i + 1], 0.35, 12, rope);
      for (let k = 1; k < 10; k++) { const p = line(k / 10); add(new THREE.SphereGeometry(0.055, 8, 6).translate(p.x, p.y - 0.08, p.z), glow); }
    }
  }
  if (has.has('furniture')) {
    add.part('mesa');
    const red = material('#b4493a', 0.2);
    box(-3.0, 0.6, 0.5, 0.95, 0.06, 0.65, wood);
    for (const [s, f] of [[-3.4, 0.35], [-2.6, 0.35], [-3.4, 0.85], [-2.6, 0.85]]) pole(s, f, 0.52, 0.03, bark);
    for (const [s, f, m] of [[-3.15, 0.55, trim], [-2.8, 0.7, red]]) add(rod(at(s, f, 0.56), at(s, f, 0.68), 0.055, 10), m);
    for (const f of [-0.35, 1.55]) {
      const back = f < 0 ? -0.24 : 0.24;                          // each chair looks at the table
      for (const [ds, df] of [[-0.24, -0.2], [0.24, -0.2], [-0.24, 0.2], [0.24, 0.2]]) pole(-3.0 + ds, f + df, 0.4, 0.025, bark);
      box(-3.0, f, 0.38, 0.55, 0.05, 0.46, canvas);
      for (const ds of [-0.24, 0.24]) add(rod(at(-3.0 + ds, f + back * 0.85, 0.4), at(-3.0 + ds, f + back * 1.3, 0.95), 0.025, 6), bark);
      add(sheet((u, k) => at(-3.0 + (u - 0.5) * 0.5, f + back * (1.0 + k * 0.25), 0.62 + k * 0.3), 4, 2), canvas);
    }
  }
  if (has.has('kitchen')) {
    add.part('cozinha');
    const iron = material('#2f2a26', 0.3), white = material('#e8e4da', 0.15), blue = material('#3d6890', 0.2);
    const apex = at(0, 0, 1.35);
    for (const a of [0.5, 2.6, 4.7]) add(rod(at(Math.cos(a) * 0.75, Math.sin(a) * 0.75, -0.05), apex.clone().add(v(0, 0.08, 0)), 0.022, 6), iron);
    add(rod(apex, at(0, 0, 0.82), 0.006, 4), iron);
    const pot = at(0, 0, 0.68);
    add(new THREE.CylinderGeometry(0.2, 0.15, 0.24, 14).translate(pot.x, pot.y, pot.z), iron);
    add(new THREE.TorusGeometry(0.2, 0.018, 6, 20).rotateX(Math.PI / 2).translate(pot.x, pot.y + 0.12, pot.z), metal);
    box(2.0, -1.55, 0, 0.62, 0.36, 0.42, blue, 0.35);
    box(2.0, -1.55, 0.36, 0.66, 0.09, 0.46, white, 0.35);
    const ex = new THREE.Vector3(Math.cos(yaw + 0.35), 0, -Math.sin(yaw + 0.35)), c = at(2.0, -1.55, 0.3);
    for (const k of [-1, 1]) {
      const p = c.clone().addScaledVector(ex, k * 0.325);
      add(cord([-0.1, 0, 0.1].map((z, i) => p.clone().addScaledVector(ex, i === 1 ? k * 0.045 : 0).add(new THREE.Vector3(Math.sin(yaw + 0.35) * z, 0, Math.cos(yaw + 0.35) * z))), 0.012), metal);
    }
  }
  if (has.has('hammock')) {
    add.part('rede');
    const a = pole(3.3, 0.5, 1.25, 0.07, bark), b = pole(3.3, 3.0, 1.25, 0.07, bark);
    const low = (k, u) => {
      const p = a.clone().lerp(b, k), belly = Math.sin(k * Math.PI);
      p.y -= belly * 0.62 - (u - 0.5) ** 2 * belly * 0.7;
      const out = at(3.3 + (u - 0.5) * 0.85 * belly, 0.5 + 2.5 * k, 0);
      return v(out.x, p.y - 0.12, out.z);
    };
    add(sheet((u, k) => low(0.12 + k * 0.76, u), 8, 12), blanket);
    for (const u of [0, 0.25, 0.5, 0.75, 1]) { add(rod(a.clone().add(v(0, -0.05, 0)), low(0.12, u), 0.007, 4), rope); add(rod(b.clone().add(v(0, -0.05, 0)), low(0.88, u), 0.007, 4), rope); }
    add(new RoundedBoxGeometry(0.4, 0.13, 0.26, 4, 0.06).rotateY(yaw).translate(low(0.22, 0.5).x, low(0.22, 0.5).y + 0.08, low(0.22, 0.5).z), trim);
  }
}

/**
 * A standing camp no longer moves: its pieces become one mesh per look, which is what keeps hundreds of them
 * cheap to draw (each mesh is drawn again in every shadow pass).
 * @param {THREE.Group} group @param {THREE.Mesh[]} meshes the pieces, all in their final places
 */
function settle(group, meshes) {
  const looks = new Map();
  for (const mesh of meshes) {
    // the fish keep their own materials, and the painted ones their uv
    const u = mesh.material.uniforms, key = u.uGrain ? `${u.uColor.value.getHexString()}|${u.uGrain.value}|${u.uGlow.value}` : mesh.material.uuid;
    if (!looks.has(key)) looks.set(key, { material: mesh.material, list: [] });
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && !(name === 'uv' && u.uPainted?.value)) g.deleteAttribute(name);
    g.clearGroups();
    looks.get(key).list.push(g.translate(mesh.position.x, mesh.position.y, mesh.position.z));
    group.remove(mesh);
    mesh.geometry.dispose();
  }
  for (const { material: mat, list } of looks.values()) {
    const merged = new THREE.Mesh(mergeGeometries(list), mat);
    merged.userData.shadow = depth;
    group.add(merged);
    list.forEach((g) => g.dispose());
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
export function makeCamp(scene, heightAt, camp, cfg, build, has = new Set(), catches = []) {
  const layout = campLayout(heightAt, camp);
  const group = new THREE.Group();
  const all = pieces(layout, has, catches), stagger = cfg.buildSeconds / all.length;
  const parts = all.map(([geo, mat, part], i) => {
    geo.computeBoundingBox();
    const home = geo.boundingBox.getCenter(new THREE.Vector3()), low = geo.boundingBox.min.y - home.y;
    geo.translate(-home.x, -home.y, -home.z);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.shadow = depth;
    mesh.name = part;
    mesh.frustumCulled = false;
    group.add(mesh);
    // where the loose piece waits: scattered on the ground around the camp, lying over
    const a = hash(i + 11) * Math.PI * 2, r = 1.2 + hash(i + 23) * 2.4;
    const loose = layout.at(Math.cos(a) * r, Math.sin(a) * r);
    loose.y -= low * 0.4 - 0.05;
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(i + 5) - 0.5) * 1.6, hash(i + 7) * 6, (hash(i + 9) - 0.5) * 1.6));
    if (part === 'chao') return { mesh, home, loose: home, tilt: new THREE.Quaternion(), start: 0 };     // the earth does not fly in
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
  let loose = true;
  const rest = () => { if (loose && t > total) { loose = false; settle(group, parts.map((p) => p.mesh)); } };
  rest();

  return {
    layout,
    group,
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
        rest();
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
