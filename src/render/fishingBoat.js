// The net fishing boat built out of code: planked hull with bulwarks, deck, an open-backed wheelhouse with its
// wheel, mast and boom carrying the net, the fish hold, and the gear on deck. Values: src/data/netBoat.json.
import * as THREE from 'three';
import { material } from './camp.js';
import { strip, mesh, bar } from './boat.js';
import { hullHalf } from '../game/boat.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * @param {THREE.Scene} scene
 * @param {object} cfg src/data/netBoat.json
 */
export function makeFishingBoat(scene, cfg) {
  const h = cfg.hull, L = h.length / 2, W = h.beam / 2;
  const paint = material('#2f6b6a', 0.25), bottom = material('#7c3b2e', 0.3), trim = material('#d8c49a', 0.2),
    wood = material('#8a6238', 0.45), deck = material('#a57b4a', 0.5), iron = material('#3b3f42', 0.2),
    white = material('#e6dcc4', 0.18), roof = material('#8e3b2e', 0.35), rope = material('#b59a6a', 0.5),
    net = material('#3f4a3c', 0.3), cork = material('#d8702c', 0.2), rubber = material('#26282a', 0.25),
    fishSkin = material('#aebbc4', 0.3), lamp = material('#ffc56a', 0.05, 1);
  const root = new THREE.Group();
  scene.add(root);
  const box = (w, ht, d, x, y, z, m, ry = 0) => mesh(root, new THREE.BoxGeometry(w, ht, d).rotateY(ry).translate(x, y, z), m);
  const rod = (a, b, r, m, sides = 8, end = r) => mesh(root, bar(a, b, r, sides, end), m);
  const ring = (r, t, x, y, z, m, ry = 0, rx = 0) => mesh(root, new THREE.TorusGeometry(r, t, 8, 20).rotateX(rx).rotateY(ry).translate(x, y, z), m);
  const ball = (r, x, y, z, m, sy = 1) => mesh(root, new THREE.SphereGeometry(r, 12, 9).scale(1, sy, 1).translate(x, y, z), m);

  // ---- hull
  const sheer = (u) => h.rail + h.bowRise * (u > 0 ? u * u * u : 0) + 0.08 * u * u * u * u;
  // from the keel up: [fraction of the half beam, height]
  const rows = (u) => [[0, -h.draft], [0.68, -h.draft * 0.85], [0.92, -0.03], [0.96, 0.1], [1, h.deck], [1.02, sheer(u)]];
  const at = (side, row, shrink = 0, lift = 0) => (u) => {
    const [w, y] = rows(u)[row];
    return V(side * Math.max(0, hullHalf(u) * W * w - shrink), y + lift, u * (L - shrink));
  };
  const skins = [bottom, bottom, trim, paint, paint];
  for (const side of [-1, 1]) {
    skins.forEach((m, r) => mesh(root, strip(at(side, r), at(side, r + 1), 36), m));
    mesh(root, strip(at(side, 4, 0.08), at(side, 5, 0.08), 36), white);             // inside of the bulwark
    mesh(root, strip(at(side, 5, -0.05, 0.02), at(side, 5, 0.12, 0.02), 36), trim); // rail cap
    mesh(root, strip(at(side, 4, -0.025, -0.01), at(side, 4, -0.03, 0.07), 36), trim); // rubbing strake
  }
  // the deck and its plank seams
  const half = (u) => hullHalf(u) * W * 0.98;
  mesh(root, strip((u) => V(-half(u), h.deck, u * L * 0.99), (u) => V(half(u), h.deck, u * L * 0.99), 36), deck);
  for (let x = -W + 0.25; x < W - 0.2; x += 0.22) {
    let from = -0.98, to = 0.98;
    while (to > 0 && half(to) < Math.abs(x) + 0.1) to -= 0.02;
    while (from < 0 && half(from) < Math.abs(x) + 0.1) from += 0.02;
    box(0.012, 0.008, (to - from) * L, x, h.deck + 0.004, ((to + from) / 2) * L, wood);
  }
  // flat stern, rudder and stem post
  const k = hullHalf(-1) * W, s = rows(-1);
  const right = s.map(([w, y]) => new THREE.Vector2(w * k, y));
  const stern = new THREE.Shape([...right, ...right.slice(1).reverse().map((p) => new THREE.Vector2(-p.x, p.y))]);
  mesh(root, new THREE.ShapeGeometry(stern).translate(0, 0, -L), paint);
  box(k * 2.08, 0.07, 0.14, 0, s[5][1] + 0.02, -L + 0.04, trim);
  box(0.07, 0.75, 0.42, 0, -0.22, -L - 0.2, wood);
  rod(V(0, -h.draft, L * 0.82), V(0, sheer(1) + 0.16, L + 0.05), 0.07, trim);

  // ---- wheelhouse, open at the back so whoever steers stays in sight
  const c = cfg.cabin, cw = c.width / 2, front = c.z + c.depth / 2, back = c.z - c.depth / 2, top = h.deck + c.height;
  box(c.width, 0.95, 0.07, 0, h.deck + 0.475, front, white);
  for (const x of [-cw, cw]) {
    box(0.07, 0.95, c.depth * 0.55, x, h.deck + 0.475, front - c.depth * 0.275, white);
    for (const z of [front, back]) box(0.08, c.height, 0.08, x, h.deck + c.height / 2, z, trim);
    box(0.09, 0.06, c.depth, x, h.deck + 0.97, c.z, trim);
  }
  box(c.width + 0.08, 0.07, 0.11, 0, h.deck + 0.97, front, trim);
  box(0.05, c.height - 0.95, 0.05, 0, h.deck + 0.95 + (c.height - 0.95) / 2, front, trim);      // windscreen bar
  box(c.width + 0.35, 0.1, c.depth + 0.4, 0, top + 0.05, c.z + 0.04, roof);
  box(c.width + 0.05, 0.07, c.depth + 0.08, 0, top + 0.13, c.z + 0.04, roof);
  ball(0.09, 0, top + 0.24, front - 0.15, lamp);
  // wheel on its console
  const wz = front - 0.2, wy = h.deck + 0.98;
  box(0.5, 0.14, 0.16, 0, wy - 0.06, front - 0.1, wood);
  ring(0.2, 0.022, 0, wy + 0.04, wz - 0.06, wood);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, d = V(Math.cos(a) * 0.26, Math.sin(a) * 0.26);
    rod(V(0, wy + 0.04, wz - 0.06), V(d.x, wy + 0.04 + d.y, wz - 0.06), 0.012, wood, 6);
  }
  rod(V(cw - 0.14, h.deck, front + 0.13), V(cw - 0.14, top + 0.5, front + 0.13), 0.06, iron);      // exhaust
  ring(0.066, 0.015, cw - 0.14, top + 0.5, front + 0.13, iron, 0, Math.PI / 2);

  // ---- mast, boom and the net hung up to dry
  const m = cfg.mast, peak = h.deck + m.height;
  rod(V(0, h.deck, m.z), V(0, peak, m.z), 0.07, wood, 10, 0.045);
  const foot = V(0, h.deck + 1.45, m.z + 0.05), tip = V(0, h.deck + 2.25, m.z + m.boom);
  rod(foot, tip, 0.045, wood);
  rod(V(0, peak - 0.05, m.z), tip, 0.008, rope, 5);
  for (const x of [-W * 0.86, W * 0.86]) rod(V(0, peak - 0.15, m.z), V(x, h.rail, m.z - 0.25), 0.008, rope, 5);
  rod(V(0, peak - 0.1, m.z), V(0, sheer(0.96) + 0.05, L * 0.96), 0.008, rope, 5);
  ball(0.075, 0, peak + 0.06, m.z, lamp);
  // the net: a diamond mesh falling from the boom, gathered at the bottom
  const hang = (u, v) => {
    const top_ = V().lerpVectors(foot, tip, 0.2 + 0.8 * u), w = Math.sin(v * Math.PI * 0.85);
    return V(Math.sin(u * 11) * 0.07 * w + 0.16 * w * Math.sin(u * Math.PI), THREE.MathUtils.lerp(top_.y, h.deck + 0.2, v),
      top_.z + (m.z + m.boom * 0.65 - top_.z) * v * v * 0.6);
  };
  const NU = 9, NV = 9;
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < NV; j++) {
      rod(hang(i / NU, j / NV), hang((i + 1) / NU, (j + 1) / NV), 0.007, net, 3);
      rod(hang((i + 1) / NU, j / NV), hang(i / NU, (j + 1) / NV), 0.007, net, 3);
    }
  }
  for (let i = 0; i <= NU; i++) ball(0.05, ...hang(i / NU, 0.99).toArray(), cork);
  // a heap of spare net on the port side
  for (let i = 0; i < 9; i++) ring(0.2 + (i % 3) * 0.05, 0.025, 0.72 + Math.sin(i * 2.1) * 0.08, h.deck + 0.04 + i * 0.022, 0.95 + Math.cos(i * 1.7) * 0.1, net, i, Math.PI / 2 + Math.sin(i) * 0.2);
  for (let i = 0; i < 5; i++) ball(0.055, 0.6 + Math.sin(i * 2.4) * 0.25, h.deck + 0.2, 0.95 + Math.cos(i * 2.4) * 0.22, cork);

  // ---- the fish hold: a raised hatch with its lid leaning open
  const q = cfg.hatch;
  for (const x of [-q.width / 2, q.width / 2]) box(0.07, 0.24, q.length, x, h.deck + 0.12, q.z, trim);
  for (const z of [q.z - q.length / 2, q.z + q.length / 2]) box(q.width + 0.07, 0.24, 0.07, 0, h.deck + 0.12, z, trim);
  box(q.width, 0.02, q.length, 0, h.deck + 0.06, q.z, iron);
  for (let i = 0; i < 11; i++) {
    const g = new THREE.SphereGeometry(0.09, 8, 6).scale(2.1, 0.45, 0.7).rotateY(i * 1.9);
    mesh(root, g.translate(Math.sin(i * 4.3) * 0.3, h.deck + 0.11 + (i % 3) * 0.03, q.z + Math.cos(i * 3.1) * 0.24), fishSkin);
  }
  mesh(root, new THREE.BoxGeometry(0.06, q.width * 0.9, q.length).rotateZ(-0.35).translate(-q.width / 2 - 0.22, h.deck + 0.46, q.z), wood);

  // ---- gear: crate, barrel, anchor, bollards, life ring, buoys and tyre fenders
  box(0.5, 0.32, 0.4, -0.7, h.deck + 0.16, 1.55, wood, 0.3);
  box(0.54, 0.05, 0.44, -0.7, h.deck + 0.33, 1.55, trim, 0.3);
  mesh(root, new THREE.CylinderGeometry(0.2, 0.18, 0.5, 14).translate(0.85, h.deck + 0.25, -0.55), wood);
  for (const y of [0.12, 0.38]) ring(0.2, 0.015, 0.85, h.deck + y, -0.55, iron, 0, Math.PI / 2);
  rod(V(0.22, h.deck + 0.05, L * 0.72), V(0.22, h.deck + 0.55, L * 0.72), 0.025, iron);
  mesh(root, new THREE.TorusGeometry(0.17, 0.025, 6, 16, Math.PI).rotateZ(Math.PI).translate(0.22, h.deck + 0.22, L * 0.72), iron);
  for (const [x, z] of [[-0.3, L * 0.7], [-k * 0.8, -L * 0.93], [k * 0.8, -L * 0.93]]) {
    mesh(root, new THREE.CylinderGeometry(0.06, 0.07, 0.2, 10).translate(x, h.deck + 0.1, z), iron);
    ball(0.08, x, h.deck + 0.22, z, iron, 0.6);
  }
  ring(0.19, 0.055, -cw - 0.06, h.deck + 0.62, front - 0.35, cork, Math.PI / 2);
  for (const [i, z] of [-L * 0.45, L * 0.05, L * 0.48].entries()) {
    for (const side of [-1, 1]) {
      const x = side * (hullHalf(z / L) * W * 1.03 + 0.07);
      ring(0.17, 0.065, x, h.deck - 0.02, z, rubber, Math.PI / 2 - side * (z > L * 0.3 ? 0.28 : 0));
      rod(V(x, h.deck + 0.14, z), V(x - side * 0.07, h.rail + (i === 2 ? 0.06 : 0.02), z), 0.012, rope, 5);
    }
  }
  return { root };
}
