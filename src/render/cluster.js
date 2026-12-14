// Shapes built in code with the camp's painted material, merged into one mesh per colour.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material, depth } from './camp.js';

const UP = new THREE.Vector3(0, 1, 0);
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** a set of shapes sharing one spot: merged into one mesh per colour */
export function cluster() {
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
export const frame = (x, y, z, yaw) => (side, up, front) =>
  V(x + Math.cos(yaw) * side + Math.sin(yaw) * front, y + up, z - Math.sin(yaw) * side + Math.cos(yaw) * front);
