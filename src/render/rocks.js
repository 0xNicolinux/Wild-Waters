// A weathered boulder, shared by the rocks of the land, the standing stones and the camp fire ring:
// a finely divided ball pushed by layered noise and worn flat on a few sides, with smooth shading.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash, patchNoise } from '../game/flora.js';

const noise = (x, y, z, salt) => (patchNoise(x + z * 0.73, y - z * 0.41, 1, salt) + patchNoise(y + x * 0.37, z - x * 0.59, 1, salt + 5)) / 2;

/**
 * @param {number} detail subdivisions of each of the 20 faces
 * @param {number} seed which rock
 * @param {number} [rough] 0..1 how far the surface wanders from a ball
 * @returns {THREE.BufferGeometry} indexed, about 1 in radius, with position and normal
 */
export function boulderGeometry(detail, seed, rough = 1) {
  const ico = new THREE.IcosahedronGeometry(1, detail);
  ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
  const g = mergeVertices(ico);
  const cuts = Array.from({ length: 6 }, (_, i) => ({
    n: new THREE.Vector3(hash(seed, i, 1) - 0.5, hash(seed, i, 2) - 0.35, hash(seed, i, 3) - 0.5).normalize(),
    k: 0.68 + 0.28 * hash(seed, i, 4),
  }));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const big = noise(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7, 31) - 0.5, small = noise(v.x * 5 + seed, v.y * 5, v.z * 5, 47) - 0.5;
    const fine = noise(v.x * 13, v.y * 13 + seed, v.z * 13, 59) - 0.5;
    v.multiplyScalar(1 + rough * (big * 0.75 + small * 0.22 + fine * 0.07));
    for (const { n, k } of cuts) { const over = v.dot(n) - k; if (over > 0) v.addScaledVector(n, -over * 0.82); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
