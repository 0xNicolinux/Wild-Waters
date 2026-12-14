// The car, the motorcycle and the bicycle, built from rounded shapes with the painted material. Each is a group
// in vehicle space (+z forward, +x the rider's left) with spinning wheels and a steered front.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cluster, V } from './cluster.js';

const BLACK = '#22201e', TIRE = '#2b2826', STEEL = '#a9adb0', LEATHER = '#5b3a26', LAMP = '#f4e2b0', TAIL = '#b33428';
const P = 0.04;                                                   // grain: paint, not wood (it moves)

/** a little kit over cluster(): shapes placed in the group's own space */
function kit() {
  const c = cluster();
  const put = (geo, color, x = 0, y = 0, z = 0, glow = 0) => c.add(geo.translate(x, y, z), color, P, glow);
  return {
    put,
    rod: (a, b, r, color, sides = 8) => c.rod(V(...a), V(...b), r, color, sides),
    round: (w, h, d, radius, color, x, y, z) => put(new RoundedBoxGeometry(w, h, d, 3, radius), color, x, y, z),
    ball: (r, sx, sy, sz, color, x, y, z, glow) => put(new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz), color, x, y, z, glow),
    /** an arch over a wheel, in the y-z plane */
    arch: (r, tube, width, color, x, y, z, from = 0.12, to = 0.88) =>
      put(new THREE.TorusGeometry(r, tube, 8, 24, Math.PI * (to - from)).rotateZ(Math.PI * from).scale(1, 1, width / (tube * 2)).rotateY(Math.PI / 2), color, x, y, z),
    build: (parent) => { const g = new THREE.Group(); c.build(g); parent.add(g); return g; },
  };
}

/** a wheel about its own axle (x): tyre, rim, hub and spokes */
function wheel(parent, x, y, z, { r, tire, rim = STEEL, spokes = 0, disc = null }) {
  const k = kit(), spin = new THREE.Group();
  k.put(new THREE.TorusGeometry(r - tire, tire, 12, 32).rotateY(Math.PI / 2), TIRE);
  k.put(new THREE.TorusGeometry(r - tire * 2.1, Math.max(0.012, tire * 0.25), 8, 32).rotateY(Math.PI / 2), rim);
  k.put(new THREE.CylinderGeometry(r * 0.14, r * 0.14, tire * 2, 14).rotateZ(Math.PI / 2), rim);
  if (disc) k.put(new THREE.CylinderGeometry(r - tire * 2.1, r - tire * 2.1, tire * 1.1, 24).rotateZ(Math.PI / 2), disc);
  for (let i = 0; i < spokes; i++) {
    const a = i / spokes * Math.PI * 2;
    k.rod([0, 0, 0], [0, Math.cos(a) * (r - tire * 2), Math.sin(a) * (r - tire * 2)], 0.007, rim, 5);
  }
  if (disc) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.ball(r * 0.07, 1, 1, 1, rim, Math.sign(x) * tire * 0.62, Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3); }
  k.build(spin);
  spin.position.set(x, y, z);
  spin.userData.wheel = r;                                   // its radius: a tyre, for the ground
  parent.add(spin);
  return { spin, r };
}

function bicycle(root) {
  const k = kit(), R = 0.36, paint = '#2d6f8e';
  const wheels = [wheel(root, 0, R, -0.58, { r: R, tire: 0.028, spokes: 18 })];
  // diamond frame
  const bb = [0, 0.33, -0.08], seat = [0, 0.82, -0.2], head = [0, 0.86, 0.33], rear = [0, R, -0.58], neck = [0, 0.7, 0.38];
  for (const [a, b] of [[bb, seat], [seat, head], [bb, neck], [neck, head]]) k.rod(a, b, 0.024, paint);
  for (const s of [-0.05, 0.05]) { k.rod([s, R, -0.58], bb, 0.016, paint); k.rod([s, R, -0.58], seat, 0.016, paint); }
  k.rod(seat, [0, 0.9, -0.22], 0.016, STEEL);
  k.round(0.14, 0.06, 0.26, 0.028, LEATHER, 0, 0.92, -0.2);
  k.arch(R + 0.035, 0.012, 0.07, paint, 0, rear[1], rear[2], 0.05, 0.75);
  // a wicker basket and a rear rack
  k.put(new THREE.CylinderGeometry(0.15, 0.12, 0.18, 14, 1, true), '#a9804a', 0, 0.92, 0.66);
  k.put(new THREE.TorusGeometry(0.15, 0.014, 8, 20).rotateX(Math.PI / 2), '#8a6438', 0, 1.01, 0.66);
  k.rod([0, 0.74, -0.45], [0, 0.74, -0.82], 0.05, STEEL, 4);
  k.build(root);
  const front = new THREE.Group(), f = kit();
  front.position.set(0, 0, 0.36);
  for (const s of [-0.05, 0.05]) f.rod([s, R, 0.22], [s * 0.6, 0.86, -0.01], 0.016, paint);
  f.rod([0, 0.86, -0.02], [0, 1.08, -0.03], 0.018, STEEL);
  f.rod([-0.3, 1.1, 0.06], [0.3, 1.1, 0.06], 0.014, STEEL);
  f.rod([0, 1.08, -0.03], [0, 1.1, 0.06], 0.014, STEEL);
  for (const s of [-1, 1]) f.rod([s * 0.2, 1.1, 0.06], [s * 0.31, 1.1, 0.06], 0.022, LEATHER);
  f.arch(R + 0.035, 0.012, 0.07, paint, 0, R, 0.22, 0.2, 0.8);
  f.ball(0.045, 1, 1, 1.1, LAMP, 0, 0.94, 0.08, 0.7);
  f.build(front);
  root.add(front);
  wheels.push(wheel(front, 0, R, 0.22, { r: R, tire: 0.028, spokes: 18 }));
  // cranks and pedals going round
  const crank = new THREE.Group(), p = kit();
  p.put(new THREE.TorusGeometry(0.09, 0.012, 8, 24).rotateY(Math.PI / 2), STEEL, 0.05, 0, 0);
  for (const s of [-1, 1]) { p.rod([s * 0.07, 0, 0], [s * 0.07, s * 0.16, 0], 0.014, STEEL); p.round(0.1, 0.025, 0.07, 0.01, BLACK, s * 0.13, s * 0.16, 0); }
  p.build(crank); crank.position.set(0, 0.33, -0.08); root.add(crank);
  return { wheels, steered: [front], bar: front, crank };
}

function motorcycle(root) {
  const k = kit(), R = 0.34, paint = '#a8342a';
  const wheels = [wheel(root, 0, R, -0.72, { r: R, tire: 0.075, spokes: 12 })];
  k.ball(0.2, 0.95, 0.82, 1.6, paint, 0, 0.8, 0.14);                                       // tank
  k.ball(0.05, 1, 0.6, 1, STEEL, 0, 0.965, 0.16);
  k.round(0.27, 0.11, 0.66, 0.05, BLACK, 0, 0.75, -0.34);                                  // seat
  k.ball(0.16, 0.9, 0.55, 1.5, paint, 0, 0.72, -0.72);                                      // tail
  k.ball(0.045, 1, 0.8, 0.6, TAIL, 0, 0.73, -0.96, 0.6);
  k.round(0.24, 0.28, 0.4, 0.07, '#55585b', 0, 0.42, 0.02);                                 // engine
  for (let i = 0; i < 5; i++) k.round(0.3, 0.018, 0.3, 0.008, STEEL, 0, 0.47 + i * 0.045, 0.08);
  for (const s of [-1, 1]) {
    k.rod([s * 0.12, 0.35, 0.0], [s * 0.1, R, -0.72], 0.028, BLACK);                        // swing arm
    k.rod([s * 0.1, R, -0.72], [s * 0.11, 0.68, -0.46], 0.022, STEEL);                      // shocks
    k.rod([s * 0.05, 0.62, 0.42], [s * 0.05, 0.56, 0.0], 0.03, BLACK);
    k.rod([s * 0.16, 0.3, 0.08], [s * 0.26, 0.3, 0.08], 0.02, BLACK);                        // foot pegs
  }
  k.rod([-0.16, 0.34, 0.14], [-0.19, 0.3, -0.45], 0.035, STEEL);                            // exhaust
  k.rod([-0.19, 0.3, -0.45], [-0.19, 0.4, -0.95], 0.06, STEEL, 14);
  k.arch(R + 0.06, 0.025, 0.2, paint, 0, R, -0.72, 0.15, 0.7);
  k.build(root);
  const front = new THREE.Group(), f = kit();
  front.position.set(0, 0, 0.45);
  for (const s of [-1, 1]) { f.rod([s * 0.1, R, 0.28], [s * 0.1, 0.62, 0.14], 0.028, STEEL); f.rod([s * 0.1, 0.62, 0.14], [s * 0.1, 1.0, -0.04], 0.04, BLACK); }
  f.ball(0.13, 1, 1, 0.9, paint, 0, 0.92, 0.1);
  f.ball(0.095, 1, 1, 0.55, LAMP, 0, 0.92, 0.2, 0.9);
  f.rod([-0.34, 1.07, -0.07], [0.34, 1.07, -0.07], 0.016, STEEL);
  for (const s of [-1, 1]) {
    f.rod([s * 0.1, 1.0, -0.04], [s * 0.1, 1.07, -0.07], 0.016, STEEL);
    f.rod([s * 0.24, 1.07, -0.07], [s * 0.37, 1.07, -0.07], 0.024, BLACK);
    f.rod([s * 0.2, 1.07, -0.07], [s * 0.27, 1.22, -0.05], 0.007, STEEL, 5);
    f.ball(0.045, 1.3, 0.9, 0.35, STEEL, s * 0.28, 1.23, -0.05);
  }
  f.arch(R + 0.05, 0.02, 0.16, paint, 0, R, 0.28, 0.2, 0.75);
  f.build(front);
  root.add(front);
  wheels.push(wheel(front, 0, R, 0.28, { r: R, tire: 0.065, spokes: 12 }));
  return { wheels, steered: [front], bar: front };
}

function car(root) {
  const k = kit(), R = 0.4, paint = '#2f6f5e', trim = '#e6dfc8';
  k.round(1.5, 0.14, 2.9, 0.06, BLACK, 0, 0.46, 0);                                          // chassis
  k.round(1.34, 0.4, 0.92, 0.17, paint, 0, 0.82, 1.0);                                       // hood
  k.round(1.5, 0.5, 0.16, 0.05, paint, 0, 0.8, 0.52);                                        // firewall
  for (const s of [-1, 1]) {
    k.round(0.14, 0.42, 1.2, 0.06, paint, s * 0.72, 0.76, -0.1);                             // doors, cut low
    k.round(0.17, 0.06, 1.22, 0.028, trim, s * 0.72, 0.99, -0.1);
    k.round(0.2, 0.52, 0.8, 0.09, paint, s * 0.69, 0.82, -1.08);                             // rear quarters
    for (const z of [1.1, -1.05]) { k.arch(R + 0.09, 0.05, 0.36, BLACK, s * 0.82, R, z, 0.08, 0.92); }
    k.round(0.2, 0.06, 1.1, 0.025, BLACK, s * 0.84, 0.42, 0);                                // running boards
    k.rod([s * 0.68, 1.0, 0.54], [s * 0.64, 1.62, 0.36], 0.033, paint);                      // windscreen posts
    k.rod([s * 0.66, 1.0, -0.72], [s * 0.6, 1.65, -0.76], 0.045, BLACK);                     // roll bar
    k.ball(0.11, 1, 1, 0.55, LAMP, s * 0.46, 0.86, 1.47, 0.9);
    k.put(new THREE.TorusGeometry(0.11, 0.02, 8, 20), STEEL, s * 0.46, 0.86, 1.48);
    k.ball(0.06, 0.8, 1.2, 0.5, TAIL, s * 0.66, 0.9, -1.5, 0.6);
    k.ball(0.07, 1.2, 0.8, 0.5, STEEL, s * 0.86, 1.18, 0.5);                                  // mirrors
    k.rod([s * 0.7, 1.1, 0.5], [s * 0.86, 1.18, 0.5], 0.012, BLACK, 5);
    // seats
    k.round(0.5, 0.16, 0.5, 0.07, LEATHER, s * 0.36, 0.6, -0.22);
    k.round(0.5, 0.62, 0.14, 0.065, LEATHER, s * 0.36, 0.95, -0.52);
  }
  k.rod([-0.64, 1.62, 0.36], [0.64, 1.62, 0.36], 0.033, paint);
  k.rod([-0.6, 1.65, -0.76], [0.6, 1.65, -0.76], 0.045, BLACK);
  k.round(1.5, 0.52, 0.14, 0.06, paint, 0, 0.82, -1.44);                                      // tailgate
  k.round(1.3, 0.08, 0.7, 0.03, BLACK, 0, 0.62, -1.08);
  for (let i = -3; i <= 3; i++) k.round(0.06, 0.26, 0.05, 0.022, trim, i * 0.11, 0.8, 1.465);  // grille
  k.rod([-0.82, 0.52, 1.56], [0.82, 0.52, 1.56], 0.065, STEEL, 12);                           // bumpers
  k.rod([-0.82, 0.52, -1.58], [0.82, 0.52, -1.58], 0.06, STEEL, 12);
  k.round(1.36, 0.22, 0.26, 0.08, '#3b332c', 0, 0.98, 0.45);                                  // dash
  k.rod([0.36, 0.95, 0.45], [0.36, 1.12, 0.3], 0.022, BLACK);
  k.build(root);
  // the steering wheel, turning about its own leaning column
  const helm = new THREE.Group(), h = kit();
  h.put(new THREE.TorusGeometry(0.18, 0.022, 10, 28), BLACK);
  h.rod([-0.18, 0, 0], [0.18, 0, 0], 0.012, STEEL, 5);
  h.rod([0, 0, 0], [0, -0.18, 0], 0.012, STEEL, 5);
  h.build(helm);
  helm.position.set(0.36, 1.13, 0.3); helm.rotation.x = -0.3;
  root.add(helm);
  const wheels = [], steered = [];
  for (const s of [-1, 1]) {
    wheels.push(wheel(root, s * 0.82, R, -1.05, { r: R, tire: 0.12, disc: trim }));
    const hub = new THREE.Group();
    hub.position.set(s * 0.82, 0, 1.1);
    root.add(hub); steered.push(hub);
    wheels.push(wheel(hub, 0, R, 0, { r: R, tire: 0.12, disc: trim }));
  }
  const spare = wheel(root, 0, 0.95, -1.66, { r: 0.34, tire: 0.1, disc: trim });
  spare.spin.rotation.y = Math.PI / 2;
  delete spare.spin.userData.wheel;                           // it rides on the back, not on the ground
  return { wheels, steered, bar: helm, helm };
}

const BUILD = { bicycle, motorcycle, car };

/**
 * @param {THREE.Scene} scene @param {import('../game/vehicle.js').Vehicle} v
 * @param {(x:number,z:number)=>number} heightAt the ground, for each wheel to reach
 */
export function makeVehicleView(scene, v, heightAt) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const size = v.def.scale ?? 1;
  root.scale.setScalar(size);
  const { wheels, steered, bar, helm, crank } = BUILD[v.id](root);
  // the grips are given as they are with the bar straight; kept in the bar's own space, they turn with it
  bar.updateMatrix();
  const rest = bar.matrix.clone().invert(), restTurn = bar.quaternion.clone().invert();
  const grips = v.def.grips.map((g) => ({ at: V(...g.at).applyMatrix4(rest), dir: V(...g.dir).normalize().applyQuaternion(restTurn) }));
  scene.add(root);
  for (const w of wheels) w.rest = w.spin.position.y;
  const hub = V(0, 0, 0);
  const view = {
    root,
    /** where the pedals are in their turn, 0..1 */
    phase: 0,
    update() {
      root.position.set(v.x, v.y, v.z);
      root.rotation.set(-v.pitch, v.yaw, v.roll + v.tilt);
      for (const w of wheels) w.spin.rotation.x = v.rolled / (w.r * size);
      for (const s of steered) s.rotation.y = -v.steer * v.def.steerAngle;
      if (helm) helm.rotation.z = v.steer * v.def.wheelTurn;
      view.phase = v.pedalled / 4.2;
      if (crank) crank.rotation.x = view.phase * Math.PI * 2;
      root.updateMatrixWorld(true);
      // suspension: what the body's lie cannot follow (a hump, a hollow), each wheel takes up on its own
      const travel = v.def.travel ?? 0;
      const upright = Math.cos(v.pitch) * Math.cos(v.tilt);
      for (const w of wheels) {
        w.spin.position.y = w.rest;
        w.spin.updateWorldMatrix(true, false);
        w.spin.getWorldPosition(hub);
        const lift = (heightAt(hub.x, hub.z) + (w.r * size) / upright - hub.y) / size;
        w.spin.position.y = w.rest + Math.max(-travel, Math.min(travel, lift));
        w.spin.updateWorldMatrix(false, true);
      }
    },
    /** the rider's feet point and hands, in the world (character/animator.js) */
    rider() {
      const d = v.def, q = root.quaternion;
      const world = (p) => root.localToWorld(V(...p));
      const turn = bar.getWorldQuaternion(q.clone());
      const [right, left] = grips.map((g) => ({ at: bar.localToWorld(g.at.clone()), dir: g.dir.clone().applyQuaternion(turn) }));
      // where each sole goes, right then left: on the turning pedals, or on the pegs
      const c = d.crank, a = view.phase * Math.PI * 2;
      const feet = c ? [-1, 1].map((s) => world([s * c.x, c.y + s * c.radius * Math.cos(a), c.z + s * c.radius * Math.sin(a)])) : d.feet?.map(world);
      return { at: world([d.seat.x, 0, d.seat.z]), handles: { right, left }, feet, hips: d.seat.y * size + d.rider.hipsAboveSeat };
    },
  };
  return view;
}
