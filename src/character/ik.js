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

/** puts the wrist at `target`, the elbow bent toward `pole` */
function reach(arm, fore, hand, target, pole) {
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
 * @param {{arm:THREE.Bone, fore:THREE.Bone, hand:THREE.Bone, socket:THREE.Object3D}} limb
 * @param {THREE.Vector3} at where the palm should be (world)
 * @param {THREE.Vector3} rod direction the fist wraps round (world)
 * @param {THREE.Vector3} pole where the elbow points (world)
 * @param {number} side -1 right, 1 left
 */
export function holdAt(limb, at, rod, pole, side) {
  const { arm, fore, hand, socket } = limb;
  const target = new THREE.Vector3(), offset = new THREE.Vector3();
  for (let pass = 0; pass < 3; pass++) {
    socket.getWorldPosition(offset).sub(hand.getWorldPosition(W));
    reach(arm, fore, hand, target.copy(at).sub(offset), pole);
    // knuckle line (hand z) along the rod, fingers carrying on from the forearm
    Z.copy(rod).normalize();
    hand.getWorldPosition(C); fore.getWorldPosition(B);
    X.subVectors(C, B).addScaledVector(Z, -W.subVectors(C, B).dot(Z)).normalize().multiplyScalar(side);
    Y.crossVectors(Z, X);
    Q.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    hand.quaternion.copy(hand.parent.getWorldQuaternion(R).invert().multiply(Q));
    hand.updateWorldMatrix(false, true);
  }
}
