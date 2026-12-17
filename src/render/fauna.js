// The animals of src/game/fauna.js. Each kind is one instanced model made of rounded parts; legs, wings, head
// and tail move in the vertex shader around their joints.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import { sculpt, egg, bone } from './sculpt.js';

import { land } from '../models/land.js';
import { air } from '../models/air.js';
import { fish } from '../models/fish.js';

// part: what moves with what
const BODY = 0, WING_L = 1, WING_R = 2, LEG_A = 3, LEG_B = 4, HEAD = 5, TAIL = 6;

const VS = `
in vec3 aCol, aPivot; in float aPart, aWeight; in vec4 aAnim;
uniform float uDip, uSpark;
out vec3 vW, vN, vCol, vL; out float vGlow;
mat3 rx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 rz(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
void main(){
  // Negative glow reserves this instance for shadows while its articulated model is visible.
  #ifndef FAUNA_DEPTH
  if(aAnim.w<0.) { gl_Position=vec4(2.,2.,2.,1.); return; }
  #endif
  // aAnim: phase, gait, head down, glow
  vec3 p=position, n=normal; float ph=aAnim.x, gait=aAnim.y;
  int part=int(aPart+.5);
  mat3 R=mat3(1.);
  if(part==1) R=rz(sin(ph)*.95*gait+.12);
  else if(part==2) R=rz(-sin(ph)*.95*gait-.12);
  else if(part==3) R=rx(sin(ph)*.75*gait);
  else if(part==4) R=rx(-sin(ph)*.75*gait);
  else if(part==5) R=rx(aAnim.z*uDip);
  p=mix(p, aPivot+R*(p-aPivot), aWeight); n=normalize(mix(n, R*n, aWeight));
  if(part==6) p.x+=sin(ph+p.z*7.)*(aPivot.z-p.z)*.45*gait;
  // a light in the dark: gone when against the lens, a little larger far off so it still reads
  if(uSpark>0.){ float away=distance((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz, cameraPosition); p*=smoothstep(.7,1.8,away)*clamp(away/7.,1.,2.6); }
  vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);
  vW=w.xyz; vL=p; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*n);
  vCol=aCol*instanceColor; vGlow=aAnim.w;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
in vec3 vW, vN, vCol, vL; in float vGlow;
layout(location=0) out vec4 O;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 alb=vCol*(1.+(vn3(vL*26.)-.5)*.28+(vn3(vL*71.)-.5)*.16);    // fur and feather grain
  float wrap=clamp((dot(N,uSun)+.35)/1.35,0.,1.);
  float sh=uSun.y>0. ? sunShadow(vW+uSun*.3, .6)*horizonShadow(vW.xz,.02) : 0.;
  vec3 col=alb*uSunCol*(smoothstep(.3,.45,wrap)*.6+smoothstep(.63,.78,wrap)*.4)*sh*.95 + alb*hemi(N)*1.2;
  col+=alb*fireLight(vW,N);
  col+=vCol*vGlow;
  O=vec4(col,1.);
}`;
const DEPTH = 'layout(location=0) out vec4 O; void main(){ O=vec4(1.); }';

/** gives a geometry its colour, part and joint; two colours blend from belly to back */
function paint(g, color, part = BODY, pivot = [0, 0, 0], belly = null) {
  g.deleteAttribute('uv');
  const flat = g.index ? g.toNonIndexed() : g, pos = flat.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3), a = new THREE.Color(color), b = belly && new THREE.Color(belly), c = new THREE.Color();
  flat.computeBoundingBox();
  const { min, max } = flat.boundingBox;
  for (let i = 0; i < n; i++) {
    c.copy(a);
    if (b) c.lerpColors(b, a, THREE.MathUtils.smoothstep((pos.getY(i) - min.y) / (max.y - min.y || 1), 0.2, 0.6));
    c.toArray(col, i * 3);
  }
  flat.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  flat.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
  flat.setAttribute('aPivot', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => pivot).flat()), 3));
  flat.setAttribute('aWeight', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  return flat;
}

/** an ellipsoid of radii r at c, optionally pitched */
const ball = (r, c, seg = 18, pitch = 0) => new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7)).scale(...r).rotateX(pitch).translate(...c);
/** a rounded limb from a to b, thick ra at a and rb at b */
function limb(a, b, ra, rb, sides = 9) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const tube = new THREE.CylinderGeometry(rb, ra, len, sides, 1, true).translate(0, len / 2, 0).applyQuaternion(q).translate(...a);
  return [tube, ball([ra, ra, ra], a, sides), ball([rb, rb, rb], b, sides)];
}
/** a flat shape drawn from above (x to the side, z forward) */
function flat(points) {
  const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  return new THREE.ShapeGeometry(s, 6).rotateX(Math.PI / 2);
}

/** a model is a list of painted pieces */
function model() {
  const list = [];
  const add = (geos, color, part, pivot, belly) => { for (const g of [geos].flat()) list.push(paint(g, color, part, pivot, belly)); };
  const eyes = (x, y, z, r, part, pivot) => { for (const s of [-1, 1]) add(ball([r, r, r], [s * x, y, z], 8), '#0d0a08', part, pivot); };
  /** melted shapes: one skin (render/sculpt.js) */
  const skin = (shapes, cell, soft) => { const g = sculpt(shapes, cell, soft); list.push(g.toNonIndexed()); g.dispose(); };
  return { add, eyes, skin, done: () => mergeGeometries(list) };
}

const MODELS = {
  rabbit(m) {
    const fur = '#9b7a5a', pale = '#e8dccb', head = { part: HEAD, pivot: [0, 0.25, 0.09], belly: pale };
    const leg = (x, z, part) => bone([x, 0.14, z], [x, 0.022, z + 0.015], 0.036, 0.021, fur, { part, pivot: [x, 0.14, z] });
    m.skin([
      egg([0, 0.17, -0.03], [0.1, 0.11, 0.15], fur, { pitch: 0.25, belly: pale }),
      egg([0.065, 0.13, -0.085], [0.052, 0.085, 0.095], fur), egg([-0.065, 0.13, -0.085], [0.052, 0.085, 0.095], fur),
      egg([0, 0.18, -0.19], [0.045, 0.045, 0.045], pale),
      bone([0, 0.2, 0.07], [0, 0.29, 0.13], 0.07, 0.055, fur, head),
      egg([0, 0.305, 0.155], [0.07, 0.07, 0.085], fur, head), egg([0, 0.285, 0.215], [0.038, 0.032, 0.036], fur, head),
      leg(0.055, 0.075, LEG_A), leg(-0.055, 0.075, LEG_B), leg(0.07, -0.08, LEG_B), leg(-0.07, -0.08, LEG_A),
    ], 0.0075, 0.035);
    for (const s of [-1, 1]) {
      m.skin([bone([s * 0.03, 0.36, 0.13], [s * 0.05, 0.49, 0.085], 0.02, 0.027, fur, { part: HEAD, pivot: [0, 0.25, 0.09] }),
        bone([s * 0.05, 0.49, 0.085], [s * 0.055, 0.56, 0.065], 0.027, 0.008, fur, { part: HEAD, pivot: [0, 0.25, 0.09] })], 0.006, 0.02);
    }
    m.add(ball([0.014, 0.011, 0.01], [0, 0.295, 0.252], 8), '#c77f78', HEAD, [0, 0.25, 0.09]);
    m.eyes(0.052, 0.325, 0.195, 0.013, HEAD, [0, 0.25, 0.09]);
  },
  deer(m) {
    const coat = '#9c6233', pale = '#e6d3b4', dark = '#4a3120', pivot = [0, 0.94, 0.3], neck = { part: HEAD, pivot };
    const leg = (x, z, part, back) => {
      const o = { part, pivot: [x, 0.84, z] }, knee = [x, 0.44, z + (back ? -0.06 : 0.02)];
      return [bone([x * 0.9, 0.82, z], knee, 0.075, 0.032, coat, o), bone(knee, [x, 0.06, z], 0.03, 0.022, coat, o), bone([x, 0.06, z], [x, 0.028, z + 0.025], 0.028, 0.03, dark, o)];
    };
    m.skin([
      egg([0, 0.87, 0.03], [0.19, 0.22, 0.4], coat, { belly: pale }), egg([0, 0.91, -0.27], [0.18, 0.21, 0.21], coat, { belly: pale }),
      egg([0, 0.86, 0.26], [0.16, 0.21, 0.18], coat, { belly: pale }), egg([0, 0.93, -0.47], [0.075, 0.1, 0.055], pale),
      bone([0, 0.93, 0.32], [0, 1.33, 0.53], 0.13, 0.062, coat, neck), egg([0, 1.37, 0.57], [0.082, 0.087, 0.12], coat, { pitch: -0.25, ...neck, belly: pale }),
      bone([0, 1.35, 0.63], [0, 1.3, 0.79], 0.055, 0.03, coat, neck), egg([0, 1.305, 0.8], [0.03, 0.027, 0.022], dark, neck),
      ...leg(0.11, 0.3, LEG_A), ...leg(-0.11, 0.3, LEG_B), ...leg(0.11, -0.32, LEG_B, true), ...leg(-0.11, -0.32, LEG_A, true),
    ], 0.017, 0.085);
    m.eyes(0.072, 1.4, 0.62, 0.016, HEAD, pivot);
    for (const s of [-1, 1]) {
      m.add(ball([0.03, 0.095, 0.014], [0, 0, 0], 12).rotateZ(-s * 0.9).translate(s * 0.13, 1.45, 0.52), coat, HEAD, pivot);
      const root = [s * 0.04, 1.44, 0.54], mid = [s * 0.14, 1.64, 0.5];
      m.add(limb(root, mid, 0.016, 0.012, 7), '#d8c7a0', HEAD, pivot);
      m.add(limb(mid, [s * 0.17, 1.82, 0.56], 0.012, 0.006, 7), '#d8c7a0', HEAD, pivot);
      m.add(limb(mid, [s * 0.12, 1.74, 0.42], 0.01, 0.005, 7), '#d8c7a0', HEAD, pivot);
    }
  },
  capybara(m) {
    const fur = '#8a5f38', dark = '#4d3522', pivot = [0, 0.38, 0.2], neck = { part: HEAD, pivot };
    const leg = (x, z, part) => bone([x, 0.27, z], [x, 0.036, z + 0.025], 0.068, 0.034, dark, { part, pivot: [x, 0.25, z] });
    m.skin([
      egg([0, 0.33, -0.07], [0.19, 0.2, 0.31], fur, { belly: '#a07a50' }), egg([0, 0.34, 0.13], [0.16, 0.17, 0.18], fur),
      bone([0, 0.37, 0.19], [0, 0.46, 0.31], 0.13, 0.105, fur, neck), egg([0, 0.475, 0.36], [0.1, 0.095, 0.14], fur, neck),
      bone([0, 0.475, 0.4], [0, 0.45, 0.5], 0.085, 0.072, fur, neck), egg([0, 0.45, 0.52], [0.068, 0.058, 0.045], dark, neck),
      egg([0.07, 0.565, 0.3], [0.026, 0.034, 0.018], dark, neck), egg([-0.07, 0.565, 0.3], [0.026, 0.034, 0.018], dark, neck),
      leg(0.11, 0.17, LEG_A), leg(-0.11, 0.17, LEG_B), leg(0.12, -0.25, LEG_B), leg(-0.12, -0.25, LEG_A),
    ], 0.012, 0.055);
    m.eyes(0.088, 0.52, 0.39, 0.015, HEAD, pivot);
  },
  duck(m) {
    const back = '#6b4e34', pivot = [0, 0.11, 0.13], neck = { part: HEAD, pivot };
    m.skin([
      egg([0, 0.05, -0.03], [0.12, 0.095, 0.19], back, { belly: '#cdb99a' }), egg([0, 0.06, 0.08], [0.095, 0.09, 0.1], '#7c5236', { belly: '#cdb99a' }),
      bone([0, 0.08, -0.16], [0, 0.14, -0.27], 0.055, 0.012, back),
      egg([0.085, 0.085, -0.05], [0.035, 0.055, 0.14], '#543a27'), egg([-0.085, 0.085, -0.05], [0.035, 0.055, 0.14], '#543a27'),
      bone([0, 0.1, 0.13], [0, 0.23, 0.175], 0.05, 0.034, '#8a6b4a', neck), egg([0, 0.262, 0.19], [0.055, 0.052, 0.067], '#1f5b46', neck),
      bone([0, 0.252, 0.24], [0, 0.245, 0.31], 0.022, 0.012, '#e0a32a', neck),
    ], 0.008, 0.028);
    m.eyes(0.047, 0.276, 0.215, 0.009, HEAD, pivot);
  },
  duckling(m) {
    const down = '#e8c44a', pivot = [0, 0.065, 0.04], neck = { part: HEAD, pivot };
    m.skin([
      egg([0, 0.028, -0.008], [0.055, 0.05, 0.078], down, { belly: '#f4dd86' }), egg([0, 0.098, 0.052], [0.042, 0.041, 0.043], down, neck),
      bone([0, 0.092, 0.085], [0, 0.087, 0.118], 0.012, 0.006, '#d98a2a', neck),
    ], 0.0055, 0.022);
    m.eyes(0.033, 0.11, 0.075, 0.007, HEAD, pivot);
  },
  turtle(m) {
    const skin = '#5d6b34', pivot = [0, 0.02, 0.13], neck = { part: HEAD, pivot };
    const flipper = (x, z, part) => bone([x * 0.7, 0.015, z], [x * 1.45, 0.0, z - 0.02], 0.028, 0.017, skin, { part, pivot: [x * 0.7, 0.015, z] });
    // one dome; the plates are only patches of colour sunk into it
    const plates = [[0, 0], [0, 0.085], [0, -0.085], [0.072, 0.045], [-0.072, 0.045], [0.072, -0.045], [-0.072, -0.045]]
      .map(([x, z]) => egg([x, 0.094 - (x * x * 3.2 + z * z * 1.9), z], [0.026, 0.016, 0.03], '#7a7a2e'));
    m.skin([egg([0, 0.035, 0], [0.135, 0.075, 0.165], '#3d4a26', { belly: '#c2ac5c' }), egg([0, 0.008, 0], [0.145, 0.028, 0.175], '#8a8440'), ...plates], 0.0065, 0.008);
    m.skin([
      bone([0, 0.025, 0.12], [0, 0.042, 0.19], 0.03, 0.028, skin, neck), egg([0, 0.045, 0.21], [0.04, 0.034, 0.05], skin, { ...neck, belly: '#b9a95a' }),
      flipper(0.11, 0.09, LEG_A), flipper(-0.11, 0.09, LEG_B), flipper(0.11, -0.1, LEG_B), flipper(-0.11, -0.1, LEG_A),
    ], 0.0065, 0.022);
    m.eyes(0.033, 0.058, 0.23, 0.008, HEAD, pivot);
  },
  frog(m) {
    const skin = '#4f8a24', pale = '#d8d08a', pivot = [0, 0.05, -0.03];
    const hind = (s) => {
      const o = { part: LEG_A, pivot: [s * 0.035, 0.045, -0.035] };
      return [bone([s * 0.035, 0.045, -0.035], [s * 0.078, 0.04, 0.0], 0.022, 0.014, skin, o), bone([s * 0.078, 0.04, 0.0], [s * 0.062, 0.012, -0.055], 0.013, 0.009, skin, o),
        bone([s * 0.062, 0.01, -0.055], [s * 0.095, 0.006, -0.02], 0.008, 0.006, '#7fae3a', o)];
    };
    const fore = (s) => [bone([s * 0.032, 0.045, 0.035], [s * 0.055, 0.008, 0.055], 0.013, 0.007, skin), bone([s * 0.055, 0.006, 0.055], [s * 0.062, 0.006, 0.08], 0.007, 0.005, '#7fae3a')];
    m.skin([
      egg([0, 0.052, -0.01], [0.05, 0.04, 0.07], skin, { pitch: -0.35, belly: pale }), egg([0, 0.072, 0.048], [0.046, 0.03, 0.042], skin, { belly: pale }),
      egg([0.028, 0.096, 0.052], [0.019, 0.019, 0.019], skin), egg([-0.028, 0.096, 0.052], [0.019, 0.019, 0.019], skin),
      ...hind(1), ...hind(-1), ...fore(1), ...fore(-1),
    ], 0.0045, 0.014);
    for (const s of [-1, 1]) {
      m.add(ball([0.012, 0.012, 0.01], [s * 0.035, 0.103, 0.064], 10), '#c9b23a', BODY, pivot);
      m.add(ball([0.006, 0.006, 0.005], [s * 0.039, 0.105, 0.073], 8), '#0d0a08', BODY, pivot);
    }
  },
  heron(m) {
    const white = '#eef0ec', pivot = [0, 0.62, 0.1], neck = { part: HEAD, pivot };
    const leg = (x, part) => bone([x, 0.46, -0.01], [x, 0.0, 0.02], 0.016, 0.012, '#c9a03a', { part, pivot: [x, 0.48, -0.01] });
    m.skin([
      egg([0, 0.55, -0.02], [0.09, 0.1, 0.2], white, { pitch: 0.35 }), bone([0, 0.52, -0.16], [0, 0.45, -0.32], 0.045, 0.008, white),
      bone([0, 0.6, 0.11], [0, 0.73, 0.2], 0.04, 0.026, white, neck), bone([0, 0.73, 0.2], [0, 0.86, 0.14], 0.026, 0.024, white, neck),
      bone([0, 0.86, 0.14], [0, 0.93, 0.19], 0.025, 0.028, white, neck), egg([0, 0.935, 0.21], [0.032, 0.033, 0.05], white, neck),
      bone([0, 0.93, 0.245], [0, 0.9, 0.37], 0.014, 0.003, '#e0a32a', neck),
      leg(0.042, LEG_A), leg(-0.042, LEG_B),
    ], 0.0085, 0.026);
    m.eyes(0.029, 0.945, 0.228, 0.006, HEAD, pivot);
  },
  swan(m) {
    const white = '#f4f3ee', pivot = [0, 0.16, 0.2], neck = { part: HEAD, pivot };
    m.skin([
      egg([0, 0.08, -0.05], [0.18, 0.14, 0.3], white), bone([0, 0.13, -0.27], [0, 0.23, -0.42], 0.075, 0.012, white),
      egg([0.12, 0.15, -0.09], [0.055, 0.09, 0.21], white, { pitch: 0.15 }), egg([-0.12, 0.15, -0.09], [0.055, 0.09, 0.21], white, { pitch: 0.15 }),
      bone([0, 0.13, 0.2], [0, 0.3, 0.3], 0.07, 0.042, white, neck), bone([0, 0.3, 0.3], [0, 0.45, 0.22], 0.042, 0.033, white, neck),
      bone([0, 0.45, 0.22], [0, 0.53, 0.28], 0.033, 0.038, white, neck), egg([0, 0.53, 0.3], [0.042, 0.04, 0.062], white, neck),
      bone([0, 0.525, 0.35], [0, 0.49, 0.43], 0.022, 0.011, '#e0641a', neck),
    ], 0.012, 0.038);
    m.add(ball([0.017, 0.015, 0.018], [0, 0.535, 0.358], 10), '#15110e', HEAD, pivot);
    m.eyes(0.037, 0.545, 0.33, 0.007, HEAD, pivot);
  },
  otter(m) {
    const fur = '#5a3c28', pale = '#c3a684', pivot = [0, 0.05, 0.18];
    m.skin([
      egg([0, -0.01, -0.03], [0.085, 0.075, 0.23], fur, { belly: pale }), bone([0, -0.01, -0.2], [0, -0.005, -0.52], 0.048, 0.012, fur),
      bone([0, 0.0, 0.15], [0, 0.065, 0.24], 0.066, 0.055, fur, { belly: pale }), egg([0, 0.082, 0.275], [0.062, 0.052, 0.072], fur, { belly: pale }),
      egg([0, 0.066, 0.335], [0.035, 0.028, 0.03], pale), egg([0.045, 0.126, 0.25], [0.015, 0.018, 0.012], fur), egg([-0.045, 0.126, 0.25], [0.015, 0.018, 0.012], fur),
    ], 0.008, 0.035);
    m.add(ball([0.016, 0.011, 0.01], [0, 0.078, 0.366], 8), '#1a120c', BODY, pivot);
    m.eyes(0.036, 0.104, 0.32, 0.009, BODY, pivot);
  },
  kingfisher(m) {
    const blue = '#0f79b5', deep = '#0a4a86';
    m.skin([
      egg([0, 0, -0.01], [0.038, 0.042, 0.075], blue, { belly: '#e0742a' }), egg([0, 0.026, 0.065], [0.032, 0.031, 0.034], deep, { belly: '#e8e0d0' }),
      bone([0, 0.022, 0.09], [0, 0.016, 0.16], 0.01, 0.002, '#22201e'), bone([0, 0, -0.07], [0, 0.004, -0.13], 0.018, 0.012, deep),
    ], 0.0045, 0.012);
    for (const [s, part] of [[1, WING_L], [-1, WING_R]]) {
      m.add(flat([[0.018, 0.035], [0.09, 0.035], [0.15, -0.012], [0.08, -0.022], [0.02, -0.045]].map(([x, z]) => [x * s, z])), deep, part, [s * 0.025, 0, 0]);
    }
    m.eyes(0.027, 0.035, 0.078, 0.006, BODY, [0, 0, 0]);
  },
  leaper(m) {
    const at = [0, 0, 0.05];
    m.add(ball([0.042, 0.075, 0.19], [0, 0, 0.02], 18), '#5d7d80', TAIL, at, '#e9efe8');
    m.add(flat([[0, 0], [0.085, -0.09], [0, -0.055], [-0.085, -0.09]]).rotateZ(Math.PI / 2).translate(0, 0, -0.15), '#c58a3a', TAIL, at);
    m.add(flat([[0, 0.05], [0.055, -0.05], [0, -0.04]]).rotateZ(Math.PI / 2).translate(0, 0.07, 0), '#c58a3a', TAIL, at);
    m.eyes(0.034, 0.018, 0.14, 0.012, BODY, at);
  },
  minnow(m) {
    const at = [0, 0, 0.02];
    m.add(ball([0.014, 0.022, 0.06], [0, 0, 0.005], 10), '#2f4038', TAIL, at, '#aab8a8');
    m.add(flat([[0, 0], [0.026, -0.03], [-0.026, -0.03]]).rotateZ(Math.PI / 2).translate(0, 0, -0.045), '#5c6a48', TAIL, at);
  },
  butterfly(m) {
    m.add(ball([0.008, 0.008, 0.036], [0, 0, 0], 8), '#181310');
    for (const [s, part] of [[1, WING_L], [-1, WING_R]]) {
      const wing = (points) => flat(points.map(([x, z]) => [x * s, z]));
      m.add(wing([[0, 0.025], [0.045, 0.07], [0.09, 0.055], [0.075, 0.005], [0, -0.002]]), '#ffffff', part);
      m.add(wing([[0, 0], [0.065, -0.012], [0.062, -0.052], [0.022, -0.062], [0, -0.022]]), '#d9d9d9', part);
      m.add(wing([[0.066, 0.064], [0.092, 0.056], [0.083, 0.03]]).translate(0, 0.0015, 0), '#14100c', part);
    }
  },
  dragonfly(m) {
    m.add(limb([0, 0, 0.02], [0, 0.004, -0.11], 0.009, 0.004, 7), '#ffffff');
    m.add(ball([0.015, 0.015, 0.028], [0, 0, 0.03], 10), '#ffffff');
    m.add(ball([0.014, 0.012, 0.012], [0, 0, 0.062], 8), '#223322');
    for (const [s, part] of [[1, WING_L], [-1, WING_R]]) {
      for (const z of [0.028, -0.004]) m.add(flat([[0, z + 0.006], [0.085 * s, z + 0.014], [0.092 * s, z - 0.002], [0.02 * s, z - 0.012]]), '#dceff2', part);
    }
  },
  firefly(m) { m.add(ball([0.009, 0.009, 0.012], [0, 0, 0], 8), '#ffffff'); },
  bird(m) {
    const dark = '#3a3d46';
    m.add(ball([0.09, 0.085, 0.24], [0, 0, 0], 16), dark, BODY, [0, 0, 0], '#cfd0cc');
    m.add(ball([0.06, 0.055, 0.07], [0, 0.04, 0.24], 12), dark);
    m.add(limb([0, 0.035, 0.29], [0, 0.03, 0.36], 0.02, 0.004, 6), '#d9a441');
    m.add(flat([[0, -0.18], [0.11, -0.42], [-0.11, -0.42]]), dark);
    for (const [s, part] of [[1, WING_L], [-1, WING_R]]) {
      m.add(flat([[0.04, 0.12], [0.33, 0.1], [0.68, -0.08], [0.34, -0.06], [0.05, -0.12]].map(([x, z]) => [x * s, z])), dark, part, [s * 0.05, 0, 0]);
    }
  },
};

// how far the head bends when grazing, and which kinds are big enough to cast a shadow
const DIP = { deer: 1.5, capybara: 0.55, rabbit: 0.45, heron: 1.7, swan: 0.7 };
const CASTS = ['rabbit', 'deer', 'capybara', 'duck', 'bird', 'heron', 'swan', 'otter'];

// Match the scale and waterline of the existing instanced silhouettes. The
// studio meshes face +X, while a zero heading in the world points along +Z.
// [factory, metres/unit, local waterline, detail radius, phase -> clip seconds]
const DETAIL = {
  rabbit: [land, .32, 0, 14], deer: [land, .66, 0, 32, 1.28 / (2 * Math.PI)],
  capybara: [land, .44, 0, 18, 1.34 / (2 * Math.PI)], frog: [land, .119, 0, 5],
  heron: [air, .45, 0, 19, 2.45 / (2 * Math.PI)],
  duck: [air, .39, .23, 14, 1 / 4.82], duckling: [air, .155, .23, 8, 1 / 6.4],
  swan: [air, .539, .22, 19, 1 / 3.44], turtle: [land, .217, .39, 10, .23],
  otter: [land, .333, .5, 17, .14],
  kingfisher: [air, .165, 0, 11, 1 / 13], bird: [air, .53, 0, 36, 1 / 8.4],
  butterfly: [air, .109, 0, 5, 1 / 8], dragonfly: [air, .11, 0, 5, 1 / 32],
  firefly: [air, .036, 0, 3, 1 / 4.32],
  minnow: [fish, .134, 0, 5, 1 / 10.25], leaper: [fish, .44, 0, 16, 1 / 8.2],
};

function makeDetail(type) {
  const [factory, scale, waterline, , rate] = DETAIL[type];
  const rig = factory(type), group = new THREE.Group(), body = rig.root.children[0];
  group.name = 'fauna:' + type;
  rig.root.rotation.y = -Math.PI / 2;
  rig.root.position.y = -waterline;
  group.add(rig.root);
  let grazer;
  rig.root.traverse(o => {
    if (o.userData.part === (type === 'deer' || type === 'heron' ? 'Pescoço' : 'Cabeça')) grazer = o;
  });
  return {
    group,
    pose(a, height) {
      group.position.set(a.x, height, a.z);
      group.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
      group.scale.setScalar(a.size * scale);
      // The simulation already provides the ballistic trajectory. Sample
      // only the tucked/extended part of the clip and remove its root motion.
      if (type === 'rabbit' || type === 'frog') {
        const rabbit = type === 'rabbit', period = rabbit ? 3.5 : 3.21;
        const u = rabbit ? (a.phase / Math.PI) % 1 : a.jump;
        rig.update(u == null || !a.gait ? 0 : .53 * period + u * (rabbit ? .54 : .66));
        body.position.y = 0;
        if (rabbit) body.rotation.z *= a.gait;
        else body.rotation.z = 0;
      } else {
        rig.update(a.phase * rate);
        if (type === 'leaper') {
          body.position.set(0, 0, 0);
          body.rotation.z = 0;
        }
      }
      if (grazer) grazer.rotation.z -= a.head * (DIP[type] ?? 0) * .63;
    },
  };
}

/**
 * @param {THREE.Scene} scene
 * @param {object} cfg src/data/fauna.json
 */
export function makeFauna(scene, cfg) {
  const meshes = {}, candidates = [], active = new Set();
  for (const type of Object.keys(cfg).filter((k) => !k.startsWith('_'))) {
    const c = cfg[type], m = model();
    MODELS[type](m);
    const geo = m.done();
    const max = c.young === undefined && c.groups ? c.groups * c.group[1] : type === 'leaper' ? 12 : 24;
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    anim.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAnim', anim);
    const uniforms = U({ uDip: { value: DIP[type] ?? 0 }, uSpark: { value: c.glow ? 1 : 0 } });
    const make = (fragmentShader) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, defines: fragmentShader === DEPTH ? { FAUNA_DEPTH: 1 } : {}, vertexShader: VS, fragmentShader, side: THREE.DoubleSide, uniforms });
    const mesh = new THREE.InstancedMesh(geo, make(FS), max);
    mesh.frustumCulled = false;
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    mesh.count = 0;
    if (CASTS.includes(type)) mesh.userData.shadow = make(DEPTH);
    scene.add(mesh);
    meshes[type] = { mesh, anim, max, pool: [], used: 0 };
  }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();

  return {
    /**
     * @param {import('../game/fauna.js').Fauna} fauna
     * @param {(x:number,z:number)=>number} waterAt surface height, so floating things ride the waves
     * @param {THREE.Vector3} camera world-space camera position
     */
    update(fauna, waterAt, camera = G.uCam.value) {
      candidates.length = 0;
      for (const k of Object.values(meshes)) {
        k.mesh.count = 0;
        k.used = 0;
      }
      fauna.each((a, type) => {
        const { mesh, anim, max } = meshes[type], c = cfg[type], n = mesh.count;
        if (n >= max) return;
        const afloat = a.afloat || c.afloat || c.overWater || c.kind === 'swimmer' || c.kind === 'leaper' || c.kind === 'minnow';
        e.set(a.pitch, a.yaw, 0, 'YXZ');
        mesh.setMatrixAt(n, M.compose(p.set(a.x, a.y + (afloat ? waterAt(a.x, a.z) : 0), a.z), q.setFromEuler(e), s.setScalar(a.size)));
        mesh.setColorAt(n, c.colors ? color.setRGB(...c.colors[a.color]) : color.setRGB(1, 1, 1));
        anim.array.set([a.phase, a.gait, a.head, a.glow], n * 4);
        mesh.count = n + 1;
        const range = DETAIL[type][3] * a.size;
        const priority = p.distanceToSquared(camera) / (range * range);
        if (priority < 1 && (type !== 'firefly' || p.distanceToSquared(camera) > .49)) {
          candidates.push({ a, type, n, height: p.y, priority });
        }
      });
      // Limit close-ups independently of flock size. Keep the cheap instance
      // for all three shadow passes, even when the colour pass uses the rig.
      const next = new Set();
      candidates.sort((a, b) => a.priority - b.priority);
      for (const { type, n, a, height } of candidates) {
        if (next.size === 4) break;
        const k = meshes[type];
        if (k.used >= 2) continue;
        const detail = k.pool[k.used++] ??= makeDetail(type);
        detail.pose(a, height);
        if (!active.has(detail)) scene.add(detail.group);
        next.add(detail);
        k.anim.array[4 * n + 3] = -1;
      }
      for (const detail of active) if (!next.has(detail)) scene.remove(detail.group);
      active.clear();
      for (const detail of next) active.add(detail);
      for (const { mesh, anim } of Object.values(meshes)) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = anim.needsUpdate = true;
      }
    },
    get counts() { return Object.fromEntries(Object.entries(meshes).map(([k, m]) => [k, m.mesh.count])); },
  };
}
