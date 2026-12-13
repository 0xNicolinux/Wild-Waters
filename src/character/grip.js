// Closes a fist round the handle: every finger joint is laid on the surface of the rod, the thumb coming from the
// other side to meet them. Pure; works in the hand bone's own space (the skeleton rests with identity rotations).
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const RADIUS = 0.043;                                   // handle plus half a finger
// degrees round the handle: 0 wrist side, 90 back of the hand, 180 fingers side, 270 palm side
const FINGER_ANGLES = [142, 194, 246];
const THUMB = [{ angle: 12, z: 0.062 }, { angle: -30, z: 0.062 }, { angle: -68, z: 0.052 }];

/**
 * @param {THREE.Object3D} hand bone, with its finger chains as children
 * @param {THREE.Vector3} grip centre of the handle, in the hand's space (the palm socket)
 * @param {number} side -1 right hand, 1 left
 * @returns {Map<THREE.Object3D, THREE.Quaternion>} local rotation of every finger joint
 */
export function fist(hand, grip, side) {
  const out = new Map();
  const at = (angle, z) => {
    const a = THREE.MathUtils.degToRad(angle);
    return V().set(grip.x - side * Math.cos(a) * RADIUS, grip.y + Math.sin(a) * RADIUS, z);
  };
  for (const first of hand.children) {
    const thumb = first.name.includes('Thumb');
    const chain = [first];
    while (chain.length < 4) {
      const next = chain.at(-1).children.find((c) => c.isBone);
      if (!next) break;
      chain.push(next);
    }
    if (chain.length < 2) continue;
    const here = first.position.clone(), turned = new THREE.Quaternion();
    for (let i = 0; i < chain.length - 1; i++) {
      const bone = chain[i], rest = chain[i + 1].position, length = rest.length();
      const target = thumb ? at(THUMB[i].angle, THUMB[i].z) : at(FINGER_ANGLES[i], first.position.z);
      const want = target.sub(here).normalize();
      const now = rest.clone().applyQuaternion(turned).normalize();
      const world = new THREE.Quaternion().setFromUnitVectors(now, want).multiply(turned);
      out.set(bone, turned.clone().invert().multiply(world));
      turned.copy(world);
      here.addScaledVector(want, length);
    }
  }
  return out;
}
