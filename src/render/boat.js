// The rowing boat built out of code: planked hull, gunwale, two thwarts and a pair of oars on their rowlocks.
// It rides the drawn waves and the oars follow the stroke (src/game/boat.js). Values: src/data/boat.json.
import * as THREE from 'three';
import { material, depth } from './camp.js';
import { hullHalf, oarPose } from '../game/boat.js';

const UP = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** a strip between two point functions of u (-1 stern .. 1 bow) */
export function strip(a, b, n = 24) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    pos.push(...a(u).toArray(), ...b(u).toArray());
  }
  for (let i = 0; i < n; i++) {
    const k = i * 2;
    idx.push(k, k + 2, k + 3, k, k + 3, k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function mesh(parent, geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.userData.shadow = depth;
  m.frustumCulled = false;
  parent.add(m);
  return m;
}

/** a cylinder from a to b */
export function bar(a, b, r, sides = 8, rEnd = r) {
  const d = V().subVectors(b, a);
  const g = new THREE.CylinderGeometry(rEnd, r, d.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/**
 * @param {THREE.Scene} scene
 * @param {object} cfg src/data/boat.json
 */
export function makeBoat(scene, cfg) {
  const h = cfg.hull, L = h.length / 2, W = h.beam / 2;
  const paint = material('#2f6b6a', 0.25), trim = material('#d8c49a', 0.2), wood = material('#8a6238', 0.45), inside = material('#a57b4a', 0.5), iron = material('#3b3f42', 0.2);
  const root = new THREE.Group();
  scene.add(root);

  // the bow and stern sweep up a little
  const sheer = (u) => h.freeboard + 0.14 * u * u * u * u + (u > 0 ? 0.06 * u * u : 0);
  // rows of the hull from keel to gunwale: [fraction of the half beam, height]
  const rows = (u) => [[0, -h.draft], [0.66, -h.draft * 0.9], [0.9, -0.01], [1, sheer(u)]];
  const at = (side, row, shrink = 0) => (u) => {
    const [w, y] = rows(u)[row];
    return V(side * Math.max(0, hullHalf(u) * W * w - shrink), y + shrink * 0.8, u * (L - shrink));
  };
  for (const side of [-1, 1]) {
    for (let r = 0; r < 3; r++) mesh(root, strip(at(side, r), at(side, r + 1)), r === 2 ? paint : wood);
    mesh(root, strip(at(side, 2, 0.05), at(side, 3, 0.05)), inside);          // inner face of the planking
    mesh(root, strip(at(side, 3, -0.025), at(side, 3, 0.06)), trim);          // gunwale
    mesh(root, strip((u) => at(side, 2)(u).add(V(side * 0.012, 0.06, 0)), (u) => at(side, 2)(u).add(V(side * 0.02, 0.11, 0))), trim);
  }
  // the floor boards, just above the waterline, and the flat stern
  const floorHalf = (u) => hullHalf(u) * W * 0.86;
  mesh(root, strip((u) => V(-floorHalf(u), h.floor, u * L * 0.95), (u) => V(floorHalf(u), h.floor, u * L * 0.95)), wood);
  for (let i = -2; i <= 2; i++) mesh(root, new THREE.BoxGeometry(0.012, 0.012, h.length * 0.7).translate(i * 0.2, h.floor + 0.006, -0.1), iron);
  const stern = rows(-1), k = hullHalf(-1) * W;
  const shape = new THREE.Shape([[0, stern[0][1]], [stern[1][0] * k, stern[1][1]], [stern[2][0] * k, stern[2][1]], [k, stern[3][1]],
    [-k, stern[3][1]], [-stern[2][0] * k, stern[2][1]], [-stern[1][0] * k, stern[1][1]]].map(([x, y]) => new THREE.Vector2(x, y)));
  mesh(root, new THREE.ShapeGeometry(shape).translate(0, 0, -L), paint);
  mesh(root, new THREE.BoxGeometry(k * 2 + 0.06, 0.05, 0.09).translate(0, stern[3][1], -L + 0.02), trim);
  mesh(root, bar(V(0, -h.draft, L * 0.86), V(0, sheer(1) + 0.08, L + 0.02), 0.035), trim);      // stem post

  // thwarts: the rower's and one in the stern
  for (const z of [h.seatZ, -L * 0.72]) {
    const half = hullHalf(z / L) * W * 0.95;
    mesh(root, new THREE.BoxGeometry(half * 2, 0.045, 0.24).translate(0, h.seatY, z), trim);
    for (const x of [-half * 0.6, half * 0.6]) mesh(root, new THREE.BoxGeometry(0.06, h.seatY - h.floor, 0.06).translate(x, (h.seatY + h.floor) / 2, z), wood);
  }

  // oars: each pivots on its rowlock; the handle end is -inboard along the oar, the blade +outboard
  const oars = [1, -1].map((side) => {
    mesh(root, bar(V(side * h.lockX, h.freeboard - 0.03, h.lockZ), V(side * h.lockX, h.lockY, h.lockZ), 0.025), iron);
    const ring = mesh(root, new THREE.TorusGeometry(0.05, 0.012, 6, 14).rotateY(Math.PI / 2), iron);
    ring.position.set(side * h.lockX, h.lockY + 0.02, h.lockZ);
    const oar = new THREE.Group();
    oar.position.copy(ring.position);
    root.add(oar);
    mesh(oar, bar(V(-h.inboard, 0, 0), V(h.outboard - 0.34, 0, 0), 0.032, 8, 0.026), trim);
    mesh(oar, bar(V(-h.inboard - 0.02, 0, 0), V(-h.inboard + 0.22, 0, 0), 0.036), wood);       // grip
    mesh(oar, new THREE.BoxGeometry(0.4, 0.15, 0.022).translate(h.outboard - 0.2, 0, 0), wood);
    return { side, group: oar };
  });

  /** @param {number} sweep blade toward the bow (+)  @param {number} dip blade down (+) */
  const setOar = (o, sweep, dip) => {
    const dir = V(o.side * Math.cos(sweep) * Math.cos(dip), -Math.sin(dip), Math.sin(sweep) * Math.cos(dip)).normalize();
    o.group.quaternion.setFromUnitVectors(V(1, 0, 0), dir);
  };

  let bob = 0;
  return {
    root,
    /**
     * @param {number} dt
     * @param {import('../game/boat.js').Boat} boat
     * @param {(x:number,z:number)=>number} waterAt surface height
     * @param {boolean} rowing hands on the oars; otherwise they rest in the rowlocks, blades trailing
     */
    update(dt, boat, waterAt, rowing) {
      const bow = boat.point(0, L * 0.7), aft = boat.point(0, -L * 0.7), port = boat.point(W, 0), starboard = boat.point(-W, 0);
      const hb = waterAt(bow.x, bow.z), ha = waterAt(aft.x, aft.z), hp = waterAt(port.x, port.z), hs = waterAt(starboard.x, starboard.z);
      const k = 1 - Math.exp(-8 * dt);
      bob += ((hb + ha + hp + hs) / 4 - bob) * k;
      root.position.set(boat.x, bob, boat.z);
      const pitch = -Math.atan2(hb - ha, h.length * 0.7), roll = Math.atan2(hp - hs, h.beam);
      root.rotation.set(root.rotation.x + (pitch - root.rotation.x) * k, boat.yaw, root.rotation.z + (roll - root.rotation.z) * k, 'YXZ');
      for (const o of oars) {
        const pose = rowing ? oarPose(cfg.stroke, boat.phase, o.side > 0 ? boat.effort.right : boat.effort.left) : { sweep: -1.15, dip: 0.12 };
        setOar(o, pose.sweep, pose.dip);
      }
      root.updateMatrixWorld(true);
    },
    /** world position of a point in boat space */
    world: (x, y, z, out = V()) => root.localToWorld(out.set(x, y, z)),
    /**
     * Where each hand takes its oar, world space. `right` is the rower's right hand (the +x oar).
     * @returns {{right:{at:THREE.Vector3, dir:THREE.Vector3, blade:THREE.Vector3}, left:{at:THREE.Vector3, dir:THREE.Vector3, blade:THREE.Vector3}}}
     */
    handles() {
      const [right, left] = oars.map((o) => ({
        at: o.group.localToWorld(V(-h.inboard + 0.09, 0, 0)),
        blade: o.group.localToWorld(V(h.outboard - 0.2, 0, 0)),
        dir: V(-1, 0, 0).applyQuaternion(o.group.getWorldQuaternion(new THREE.Quaternion())),     // thumb toward the end of the handle
      }));
      return { right, left };
    },
  };
}
