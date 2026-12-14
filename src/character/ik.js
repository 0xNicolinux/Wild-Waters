// Two-bone reach: turns an arm so the hand holds a point, and turns the hand round the rod.
import * as THREE from 'three';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), W = new THREE.Vector3();
const Q = new THREE.Quaternion(), R = new THREE.Quaternion(), M = new THREE.Matrix4();

/** turns a bone so that the direction `from` (world) becomes `to` (world) */
function aim(bone, from, to) {
  Q.setFromUnitVectors(from.normalize(), to.normalize()).multiply(bone.getWorldQuaternion(R));
  bone.quaternion.copy(bone.parent.getWorldQuaternion(R).invert().multiply(Q));
  bone.updateWorldMatrix(false, true);
}

/** puts the wrist (or ankle) at `target`, the elbow (or knee) bent toward `pole`; the bones of one limb */
export function reach(arm, fore, hand, target, pole) {
  arm.getWorldPosition(A); fore.getWorldPosition(B); hand.getWorldPosition(C);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  D.subVectors(target, A);
  const d = THREE.MathUtils.clamp(D.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  D.normalize();
  const cos = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
  E.copy(A).addScaledVector(D, l1 * cos).addScaledVector(P, l1 * Math.sqrt(1 - cos * cos));
  aim(arm, B.sub(A), C.subVectors(E, A));
  fore.getWorldPosition(B); hand.getWorldPosition(C);
  E.copy(A).addScaledVector(D, d);
  aim(fore, C.sub(B), E.sub(B));
}

/**
 * Turns the hand round the handle: knuckle line along the rod, fingers pointing the way of the forearm and in
 * toward the body; half of the wrist's twist is passed up to the forearm so the skin does not pinch.
 * @param {{fore:THREE.Bone, hand:THREE.Bone}} limb
 * @param {THREE.Vector3} rod direction of the rod (world)
 * @param {THREE.Vector3} inward from this hand toward the middle of the body (world)
 * @param {number} side -1 right, 1 left
 */
export function wrap({ fore, hand }, rod, inward, side) {
  Z.copy(rod).normalize();
  hand.getWorldPosition(C); fore.getWorldPosition(B);
  X.subVectors(C, B).normalize().addScaledVector(inward, 0.9);
  X.addScaledVector(Z, -X.dot(Z)).normalize().multiplyScalar(side);
  Y.crossVectors(Z, X);
  Q.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  hand.quaternion.copy(fore.getWorldQuaternion(R).invert().multiply(Q));
  // swing-twist: the part of the turn that goes round the forearm
  const axis = D.copy(hand.position).normalize(), q = hand.quaternion;
  const k = axis.x * q.x + axis.y * q.y + axis.z * q.z;
  Q.set(axis.x * k, axis.y * k, axis.z * k, q.w).normalize();
  if (Q.w < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
  R.identity().slerp(Q, 0.5);
  fore.quaternion.multiply(R);
  hand.quaternion.premultiply(R.invert());
  fore.updateWorldMatrix(false, true);
}

/**
 * @param {{arm:THREE.Bone, fore:THREE.Bone, hand:THREE.Bone, socket:THREE.Object3D}} limb
 * @param {THREE.Vector3} at where the middle of the handle should sit in the palm (world)
 * @param {THREE.Vector3} rod direction the fist wraps round (world)
 * @param {THREE.Vector3} pole where the elbow points (world)
 * @param {THREE.Vector3} inward toward the middle of the body (world)
 * @param {number} side -1 right, 1 left
 */
export function holdAt(limb, at, rod, pole, inward, side) {
  const { arm, fore, hand, socket } = limb;
  const target = new THREE.Vector3(), offset = new THREE.Vector3();
  for (let pass = 0; pass < 4; pass++) {
    socket.getWorldPosition(offset).sub(hand.getWorldPosition(W));
    reach(arm, fore, hand, target.copy(at).sub(offset), pole);
    wrap(limb, rod, inward, side);
  }
}

/**
 * Feet on uneven ground: how far each foot's ground is above (+) or below (-) the ground under the body, and how
 * far the hips must drop so the lower foot can still reach. Pure: the animator turns these into leg IK.
 * @param {number} base ground height under the body (the root)
 * @param {number[]} grounds ground height under each foot
 * @param {number} limit largest step up or down the legs absorb, metres
 * @returns {{lifts:number[], drop:number}} drop <= 0
 */
export function plant(base, grounds, limit) {
  const lifts = grounds.map((g) => THREE.MathUtils.clamp(g - base, -limit, limit));
  return { lifts, drop: Math.min(0, ...lifts) };
}
