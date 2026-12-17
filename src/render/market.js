// The village market: a tiled timber house open to the lake side, its name in big letters on the roof front,
// a pennant mast that shows from far off, wares on the counter and a cobbled forecourt. Position and facing
// come from src/data/shop.json "stall".
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material, depth } from './camp.js';
import { cluster, frame, V } from './cluster.js';
import { rng } from './lib.js';
import { flowerParts } from './flora.js';

const W = 7.4, D = 4.2, H = 2.75, RISE = 1.35, OVER = 0.55;
const WOOD = '#925530', DARK = '#4b2b29', PALE = '#e1a759', CREAM = '#fff0bd', RED = '#d84c36', SEA = '#13695f', NAVY = '#123c46', GOLD = '#ffbd48';
const LETTERS = {
  M: [[0, 0, 0, 1, 0.5, 0.45, 1, 1, 1, 0]],
  E: [[1, 1, 0, 1, 0, 0, 1, 0], [0, 0.5, 0.75, 0.5]],
  R: [[0, 0, 0, 1, 0.8, 1, 1, 0.75, 0.8, 0.5, 0, 0.5], [0.4, 0.5, 1, 0]],
  C: [[1, 0.82, 0.72, 1, 0.28, 1, 0, 0.72, 0, 0.28, 0.28, 0, 0.72, 0, 1, 0.18]],
  A: [[0, 0, 0.5, 1, 1, 0], [0.2, 0.38, 0.8, 0.38]],
  D: [[0, 0, 0, 1, 0.6, 1, 1, 0.7, 1, 0.3, 0.6, 0, 0, 0]],
  O: [[0.28, 0, 0.72, 0, 1, 0.28, 1, 0.72, 0.72, 1, 0.28, 1, 0, 0.72, 0, 0.28, 0.28, 0]],
};

const lathe = (profile, sides = 14) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);

/** the level of the plank floor: over the highest ground under it */
export function marketFloor(T, s) {
  const at = frame(s.x, 0, s.z, s.yaw * Math.PI / 180);
  return Math.max(...[[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([i, j]) => { const p = at(i * W / 2, 0, j * D / 2); return T.heightAt(p.x, p.z); })) + 0.1;
}

/** Only the lake-facing side serves customers. */
export function atCounter(pos, stall) {
  const yaw = stall.yaw * Math.PI / 180, x = pos.x-stall.x, z = pos.z-stall.z;
  return x*Math.sin(yaw) + z*Math.cos(yaw) >= D/2 && x*x+z*z <= stall.reach**2;
}

/** what the walker and the camera cannot go through */
export function marketShapes(T, s) {
  const yaw = s.yaw * Math.PI / 180, y = marketFloor(T, s), mast = frame(s.x, y, s.z, yaw)(W / 2 + 0.9, 0, D / 2);
  return [
    { x: s.x, z: s.z, hw: W / 2 + 0.1, hd: D / 2 + 0.05, yaw, y1: y + H + RISE },
    { x: mast.x, z: mast.z, r: 0.2, noCam: true },
    ...[[-W / 2 - 0.9, D / 2 + 2.6], [W / 2 + 0.9, D / 2 + 2.6]].map(([side, front]) => ({ ...frame(s.x, 0, s.z, yaw)(side, 0, front), r: 0.15, noCam: true })),
    ...[-1, 1].map((k) => ({ ...frame(s.x, 0, s.z, yaw)(k * (W / 2 + 0.55), 0, 0), hw: 0.3, hd: 0.85, yaw, noCam: true })),
  ];
}

/** @param {ReturnType<import('./cluster.js').cluster>} c @param {{heightAt:(x:number,z:number)=>number}} T */
export function marketHouse(c, T, s) {
  const yaw = s.yaw * Math.PI / 180, y = marketFloor(T, s), at = frame(s.x, y, s.z, yaw), R = rng(77);
  const put = (geo, side, up, front, color, grain = 0.3, glow = 0) => { const p = at(side, up, front); c.add(geo.rotateY(yaw).translate(p.x, p.y, p.z), color, grain, glow); };
  const box = (side, up, front, w, h, d, color, grain, glow) => put(new THREE.BoxGeometry(w, h, d), side, up, front, color, grain, glow);
  const rod = (a, b, r, color, sides) => c.rod(at(...a), at(...b), r, color, sides);
  const tri = (a, b, d, color, grain = 0.2) => { const g = new THREE.BufferGeometry().setFromPoints([at(...a), at(...b), at(...d)]); g.computeVertexNormals(); c.add(g, color, grain); };

  // stone footing and plank floor
  box(0, -0.5, 0, W + 0.3, 0.9, D + 0.3, '#77726a', 0.6);
  for (let k = 0; k < 16; k++) box(-W / 2 + (k + 0.5) * (W / 16), -0.02, 0, W / 16 - 0.02, 0.08, D + 0.2, k % 3 ? '#a98458' : '#94714a', 0.5);
  // posts, beams and braces
  for (const side of [-W / 2 + 0.15, W / 2 - 0.15]) for (const front of [-D / 2 + 0.15, D / 2 - 0.15]) {
    rod([side, 0, front], [side, H, front], 0.11, DARK, 8);
    rod([side, H - 0.55, front], [side - Math.sign(side) * 0.5, H, front], 0.05, DARK);
  }
  for (const front of [-D / 2 + 0.15, D / 2 - 0.15]) rod([-W / 2, H, front], [W / 2, H, front], 0.09, DARK);
  for (const side of [-W / 2 + 0.15, W / 2 - 0.15]) rod([side, H, -D / 2], [side, H, D / 2], 0.09, DARK);
  // back wall of boards, with shelves of jars
  for (let k = 0; k < 20; k++) box(-W / 2 + (k + 0.5) * (W / 20), H / 2, -D / 2 + 0.06, W / 20 - 0.015, H, 0.08, k % 2 ? '#b08a5c' : '#a07c50', 0.45);
  for (const up of [1.25, 1.85]) {
    box(0, up, -D / 2 + 0.28, W - 0.7, 0.07, 0.36, DARK);
    for (let side = -2.6; side < 2.7; side += 0.34 + R() * 0.2) {
      put(lathe([[0, 0], [0.11, 0], [0.12, 0.2], [0.07, 0.26], [0.08, 0.32], [0, 0.32]], 10), side, up + 0.035, -D / 2 + 0.28,
        ['#6c7040', '#b4493a', '#d99a1e', '#54798a', CREAM][Math.floor(R() * 5)], 0.2);
    }
  }

  // the roof: plank deck, rows of clay tiles, gables and ridge
  const half = D / 2 + OVER, slope = Math.atan2(RISE, half), run = Math.hypot(RISE, half);
  for (const j of [-1, 1]) {
    put(new THREE.BoxGeometry(W + 0.9, 0.08, run).rotateX(j * slope), 0, H + RISE / 2, j * half / 2, DARK, 0.4);
    for (let k = 0; k < 30; k++) {
      const side = -(W + 0.8) / 2 + (k + 0.5) * ((W + 0.8) / 30);
      for (let row = 0; row < 5; row++) {
        const t = (row + 0.5) / 5, tile = new THREE.CylinderGeometry(0.105, 0.125, run / 5 + 0.06, 8).rotateX(j * (slope - Math.PI / 2));
        put(tile, side, H + RISE * (1 - t) + 0.08, j * half * t, ['#a84a32', '#95402c', '#b65a3a'][Math.floor(R() * 3)], 0.35);
      }
    }
  }
  rod([-(W + 0.9) / 2, H + RISE + 0.14, 0], [(W + 0.9) / 2, H + RISE + 0.14, 0], 0.14, '#7d3424', 10);
  for (const i of [-W / 2, W / 2]) tri([i, H, -D / 2], [i, H, D / 2], [i, H + RISE - 0.08, 0], '#a07c50', 0.45);
  // Project the canopy over the counter, leaving a clear view of Sol.
  const canopy = half+.56;
  for (const side of [-3.63,3.63]) {
    rod([side,H+.06,half-.2],[side,H-.23,canopy],.053,DARK);
    rod([side,H-.62,D/2-.14],[side,H-.23,canopy],.049,WOOD);
  }
  rod([-4,H-.21,canopy],[4,H-.21,canopy],.054,GOLD);
  for (let k=0;k<20;k++) {
    const x=-3.8+k*.4, color=k%2 ? CREAM : SEA;
    put(new THREE.BoxGeometry(.402,.048,.98).rotateX(.33),x,H-.051,canopy-.45,color);
    put(new THREE.CircleGeometry(.2,12,Math.PI,Math.PI),x,H-.27,canopy+.035,color);
    box(x,H-.24,canopy+.035,.4,.094,.035,color);
  }

  // the sign: a board standing on the front of the roof, name in cream on lake blue
  const front = half - 0.08, up = H + 0.58;
  box(0, up, front, 4.96, 1.04, .18, DARK, .4);
  box(0, up, front+.097, 4.84, .94, .035, GOLD);
  // A carved golden fish crowns the enamel sign.
  const crest = up+.80;
  put(new THREE.SphereGeometry(1,16,10).scale(.62,.265,.11),.05,crest,front,GOLD);
  tri([-.42,crest,front+.034],[-.82,crest+.28,front+.034],[-.82,crest-.28,front+.034],GOLD);
  tri([-.29,crest+.2,front],[.18,crest+.2,front],[-.1,crest+.39,front],RED);
  put(new THREE.SphereGeometry(.059,10,6),.413,crest+.045,front+.093,NAVY);
  for (const side of [-1,1]) {
    const x=side*2.132;
    put(new THREE.TorusGeometry(.199,.055,6,24),x,up,front+.155,CREAM);
    for (let i=0;i<4;i++) put(new THREE.TorusGeometry(.199,.058,6,5,.5).rotateZ(i*Math.PI/2-.25),x,up,front+.16,RED);
  }
  box(0, up, front+.123, 4.72,.82,.035,NAVY,.12);
  for (const side of [-1.7, 1.7]) rod([side, H - 0.05, front - 0.1], [side, up, front - 0.1], 0.06, DARK);
  const lw = 0.34, lh = 0.48, gap = 0.16, name = 'MERCADO', total = name.length * (lw + gap) - gap;
  [...name].forEach((letter, n) => {
    const left = -total / 2 + n * (lw + gap);
    for (const line of LETTERS[letter]) {
      for (let k = 0; k + 3 < line.length; k += 2) {
        rod([left + line[k] * lw, up - lh / 2 + line[k + 1] * lh, front + 0.18], [left + line[k + 2] * lw, up - lh / 2 + line[k + 3] * lh, front + 0.18], 0.036, CREAM, 6);
      }
      for (let k = 0; k < line.length; k += 2) put(new THREE.SphereGeometry(0.037, 6, 5), left + line[k] * lw, up - lh / 2 + line[k + 1] * lh, front + 0.09, CREAM, 0);
    }
  });

  // counter along the front, open at one end
  const cf = D / 2 - 0.35;
  for (let k = 0; k < 18; k++) box(-2.55 + (k + 0.5) * (4.4 / 18), 0.48, cf, 4.4 / 18 - 0.02, 0.96, 0.62, k % 2 ? SEA : NAVY, 0.45);
  box(-0.35, 1.0, cf, 4.7, 0.1, 0.82, PALE, 0.45);
  // Recessed counter, brass rails and the stair for the shopkeeper.
  box(-.41,.17,1.03,1.46,.34,.79,DARK);
  for (const y of [.135,.875]) box(-.35,y,cf+.336,4.54,.107,.08,PALE);
  for (const x of [-2.54,-1.14,.40,1.84]) box(x,.5,cf+.35,.1,.84,.09,DARK);
  for (const y of [.21,.79]) for (const x of [-2.54,-1.14,.40,1.84])
    put(new THREE.SphereGeometry(.026,6,4),x,y,cf+.40,GOLD);
  // Brass balance and a dial facing the customer.
  const scaleX=.46;
  box(scaleX,1.097,cf,.432,.094,.32,NAVY);
  rod([scaleX,1.1,cf],[scaleX,1.49,cf],.055,GOLD,10);
  put(new THREE.CylinderGeometry(.146,.146,.087,16).rotateX(Math.PI/2),scaleX,1.279,cf+.07,GOLD);
  put(new THREE.CircleGeometry(.12,16),scaleX,1.279,cf+.116,CREAM);
  rod([scaleX,1.279,cf+.128],[scaleX-.065,1.351,cf+.128],.012,RED,6);
  put(lathe([[0,0],[.147,0],[.246,.082],[.23,.096],[.125,.026],[0,.026]]),scaleX,1.45,cf,GOLD);
  // fish on a bed of ice
  box(-1.7, 1.08, cf, 1.5, 0.07, 0.62, '#dbe8ee', 0.25);
  for (let k = 0; k < 5; k++) {
    const side = -2.3 + k * 0.3, color = k % 2 ? '#9fb4bd' : '#8a9a6a';
    put(new THREE.SphereGeometry(0.1, 10, 8).scale(0.6, 0.45, 2), side, 1.17, cf - 0.03, color, 0.2);
    put(new THREE.ConeGeometry(0.085, 0.16, 6).scale(1, 1, 0.3).rotateX(Math.PI / 2), side, 1.17, cf + 0.23, color, 0.2);
  }
  // baskets and bait jars
  for (const [side, color] of [[1.3, '#b4493a'], [1.8, '#d99a1e']]) {
    put(lathe([[0, 0], [0.2, 0], [0.27, 0.19], [0.24, 0.19]]), side, 1.05, cf, '#9c7443', 0.6);
    for (let k = 0; k < 14; k++) put(new THREE.SphereGeometry(0.065, 8, 6), side + (R() - 0.5) * 0.3, 1.2 + R() * 0.07, cf + (R() - 0.5) * 0.3, color, 0.25);
  }
  for (let k = 0; k < 4; k++) put(lathe([[0, 0], [0.09, 0], [0.1, 0.17], [0.06, 0.22], [0.07, 0.26], [0, 0.26]], 10), 1.04 + k * 0.26, 1.05, cf - .29, k % 2 ? '#6c7040' : '#7a4a2f', 0.3);
  // a rail of hung fish and two lanterns
  rod([-2.9, H - 0.35, D / 2 - 0.2], [-0.9, H - 0.35, D / 2 - 0.2], 0.035, DARK);
  for (let k = 0; k < 4; k++) {
    const side = -2.65 + k * 0.5;
    rod([side, H - 0.35, D / 2 - 0.2], [side, H - 0.62, D / 2 - 0.2], 0.008, DARK, 4);
    put(new THREE.SphereGeometry(0.09, 10, 8).scale(0.7, 2.2, 0.45), side, H - 0.82, D / 2 - 0.2, k % 2 ? '#9fb4bd' : '#a9906a', 0.25);
    put(new THREE.ConeGeometry(0.08, 0.15, 6).scale(1, 1, 0.3).rotateZ(Math.PI), side, H - 1.07, D / 2 - 0.2, '#7d8d93', 0.2);
  }
  for (const side of [-W / 2 + 0.45, W / 2 - 0.45]) {
    rod([side, H - 0.05, D / 2 + 0.1], [side, H - 0.42, D / 2 + 0.1], 0.012, '#2c2a28', 4);
    put(new THREE.CylinderGeometry(0.1, 0.08, 0.22, 8), side, H - 0.56, D / 2 + 0.1, '#e8b45a', 0.1, 0.9);
    put(new THREE.ConeGeometry(0.15, 0.1, 8), side, H - 0.4, D / 2 + 0.1, '#2c2a28', 0.1);
    put(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 8), side, H - 0.69, D / 2 + 0.1, '#2c2a28', 0.1);
  }
  // barrels, crates, sacks, rope and rods by the open end
  const barrel = (side, front_, k = 1) => {
    put(lathe([[0, 0], [0.26, 0], [0.33, 0.25], [0.33, 0.55], [0.26, 0.8], [0, 0.8]], 16).scale(k, k, k), side, 0, front_, '#8c5a34', 0.5);
    for (const h of [0.14, 0.66]) put(new THREE.TorusGeometry(0.305 * k, 0.018, 6, 20).rotateX(Math.PI / 2), side, h * k, front_, '#3b332c', 0.2);
  };
  barrel(2.55, D / 2 - 0.45); barrel(2.75, 0.1, 0.85);
  for (const [side, up_, front_, size] of [[1.95, 0.25, -0.9, 0.5], [2.5, 0.25, -0.95, 0.5], [2.2, 0.72, -0.92, 0.44]]) {
    box(side, up_, front_, size, size, size, PALE, 0.55);
    for (const k of [-1, 1]) box(side, up_ + k * size * 0.3, front_ + size / 2, size + 0.02, 0.07, 0.03, DARK);
  }
  for (const [side, front_] of [[-2.7, -0.2], [-2.35, -0.55], [-2.8, -0.9]]) {
    put(new THREE.SphereGeometry(0.27, 12, 10).scale(1, 1.2, 1), side, 0.28, front_, '#cbb58a', 0.6);
    put(new THREE.SphereGeometry(0.09, 8, 6), side, 0.64, front_, '#a98f66', 0.6);
  }
  for (const h of [0.05, 0.12, 0.19]) put(new THREE.TorusGeometry(0.22, 0.045, 8, 20).rotateX(Math.PI / 2), 1.5, h, -0.3, '#b59a6a', 0.6);
  for (let k = 0; k < 3; k++) rod([W / 2 - 0.45 - k * 0.14, 0, -D / 2 + 0.55], [W / 2 - 0.2 - k * 0.1, 2.3, -D / 2 + 0.2], 0.018, ['#3a2618', '#2f6f5e', '#23304a'][k], 5);

  // the mast, seen from across the lake shore
  const mx = W / 2 + 0.9, mf = D / 2;
  rod([mx, -0.6, mf], [mx, 7.2, mf], 0.1, DARK, 10);
  put(new THREE.SphereGeometry(0.16, 10, 8), mx, 7.3, mf, '#e9b52c', 0.1);
  tri([mx, 7.05, mf], [mx, 5.55, mf], [mx + 2.1, 6.3, mf], RED);
  tri([mx, 6.65, mf + 0.01], [mx, 5.95, mf + 0.01], [mx + 1.0, 6.3, mf + 0.01], '#e9b52c');
  tri([mx, 6.65, mf - 0.01], [mx, 5.95, mf - 0.01], [mx + 1.0, 6.3, mf - 0.01], '#e9b52c');

  // cobbles in front
  for (let i = 0; i < 144; i++) {
    const p = at((R() - 0.5) * (W + 0.4), 0, D / 2 + 0.2 + R() * 2.6), size = 0.13 + R() * 0.12;
    c.add(new THREE.SphereGeometry(size, 8, 5).scale(1, 0.22, 0.85).rotateY(R() * 6.283).translate(p.x, T.heightAt(p.x, p.z) + 0.01, p.z), ['#8d877c', '#77726a', '#9d968a'][i % 3], 0.5);
  }

  // two lamp posts at the corners of the forecourt, with little flags strung from the roof to them
  const flags = [RED, '#e9b52c', '#2f6f5e', CREAM, '#3d6890'];
  const string = (a, b, sag) => {
    const line = (k) => { const p = a.map((v, i) => v + (b[i] - v) * k); p[1] -= Math.sin(k * Math.PI) * sag; return p; };
    for (let i = 0; i < 14; i++) rod(line(i / 14), line((i + 1) / 14), 0.008, '#3b332c', 3);
    for (let i = 1; i < 14; i++) {
      const [x, h, z] = line(i / 14), [x2, h2, z2] = line((i + 0.55) / 14);
      tri([x, h, z], [x2, h2, z2], [(x + x2) / 2, h - 0.24, (z + z2) / 2], flags[i % flags.length], 0.1);
    }
  };
  const posts = [[-W / 2 - 0.9, D / 2 + 2.6], [W / 2 + 0.9, D / 2 + 2.6]];
  for (const [side, front] of posts) {
    const g = T.heightAt(at(side, 0, front).x, at(side, 0, front).z) - y;
    rod([side, g - 0.3, front], [side, 2.75, front], 0.08, DARK, 8);
    put(new THREE.CylinderGeometry(0.13, 0.1, 0.26, 8), side, 2.9, front, '#e8b45a', 0.1, 0.9);
    put(new THREE.ConeGeometry(0.19, 0.14, 8), side, 3.1, front, '#2c2a28', 0.1);
    string([Math.sign(side) * (W / 2 + 0.3), H, D / 2 + OVER], [side, 2.65, front], 0.28);
  }
  string([posts[0][0], 2.7, posts[0][1]], [posts[1][0], 2.7, posts[1][1]], 0.45);
  // a bench and a flower planter at each end
  for (const k of [-1, 1]) {
    const side = k * (W / 2 + 0.55), g = T.heightAt(at(side, 0, 0).x, at(side, 0, 0).z) - y;
    box(side, g + 0.42, -0.2, 0.42, 0.08, 1.2, PALE, 0.45);
    box(side - k * 0.18, g + 0.72, -0.2, 0.06, 0.3, 1.2, PALE, 0.45);
    for (const front of [-0.7, 0.3]) box(side, g + 0.2, front, 0.36, 0.4, 0.09, DARK);
    box(side, g + 0.18, 0.72, 0.46, 0.36, 0.46, '#7d5e3c', 0.45);
    for (let i = 0; i < 9; i++) {
      const parts = flowerParts(), size = 0.3 + R() * 0.14, turn = R() * 6.283;
      const p = at(side + (R() - 0.5) * 0.3, g + 0.34, 0.72 + (R() - 0.5) * 0.3);
      for (const [geo, color] of [[parts.green, '#3f7a35'], [parts.petals, k < 0 ? '#d8364f' : '#8f57b4'], [parts.heart, '#d99a1e']]) c.add(geo.scale(size, size, size).rotateY(turn).translate(p.x, p.y, p.z), color, 0.25);
    }
  }
}

/** Keep the market in separate daylight and lantern batches, regardless of palette size. */
export function marketBuilding(terrain, stall) {
  const c = cluster(), group = new THREE.Group(), bins = new Map();
  marketHouse(c, terrain, stall);
  group.name = 'Mercado da Vila';
  c.build({ add({ geometry, material: mat }) {
    const { uColor, uGlow } = mat.uniforms;
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i=0; i<colors.length; i+=3) uColor.value.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors,3));
    if (!bins.has(uGlow.value)) bins.set(uGlow.value, []);
    bins.get(uGlow.value).push(geometry);
    mat.dispose();
  } });
  for (const [glow, pieces] of bins) {
    const paint = material(0xffffff,glow ? .06 : .31,glow);
    paint.vertexColors = true;
    const mesh = new THREE.Mesh(mergeGeometries(pieces),paint);
    mesh.userData.shadow = depth;
    group.add(mesh);
  }
  return group;
}
