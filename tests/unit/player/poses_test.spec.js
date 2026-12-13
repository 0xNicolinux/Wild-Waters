import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { pose, JOINTS } from '../../../src/character/poses.js';
import { rodPose } from '../../../src/character/rodPose.js';
import { holdAt } from '../../../src/character/ik.js';
import { sample } from '../../../src/character/mocap.js';
import CFG from '../../../src/data/animation.json';
import ROD from '../../../src/data/rodPose.json';
import MOCAP from '../../../src/data/mocap.json';

const clip = (name, phase) => sample(MOCAP, name, phase, 1, { rot: {}, hips: [0, 0] });
const forward = (q) => new THREE.Vector3(0, -1, 0).applyQuaternion(q).z;   // how far a hanging thigh points ahead
const fish = (s) => rodPose(ROD, { t: 0, state: 'waiting', charge: 0, since: 1, cast: 9, reeling: false, ...s });

describe('fisher poses', () => {
  it('gives finite angles to every joint standing and sitting', () => {
    for (const camp of ['free', 'sitting']) {
      const out = pose(CFG, { t: 3.7, camp });
      for (const n of JOINTS) expect(out.joints[n].every(Number.isFinite)).toBe(true);
    }
  });
});

describe('fishing motion', () => {
  it('takes the rod behind to charge and throws it forward', () => {
    expect(fish({ state: 'charging', charge: 1 }).dir[2]).toBeLessThan(0);
    expect(fish({ state: 'flying', cast: 0.05 }).dir[2]).toBeGreaterThan(0.8);
  });
  it('holds with both hands while waiting and lets go with the left to show the catch', () => {
    expect(fish({}).left).not.toBeNull();
    expect(fish({ state: 'caught' }).left).toBeNull();
  });
  it('puts the palm on the point asked for', () => {
    const root = new THREE.Group(), arm = new THREE.Bone(), fore = new THREE.Bone(), hand = new THREE.Bone(), socket = new THREE.Object3D();
    root.add(arm); arm.add(fore); fore.add(hand); hand.add(socket);
    arm.position.set(-0.21, 1.18, 0); fore.position.set(-0.25, 0, 0); hand.position.set(-0.23, 0, 0); socket.position.set(-0.1, -0.046, 0);
    root.updateMatrixWorld(true);
    const at = new THREE.Vector3(-0.1, 0.95, 0.36);
    holdAt({ arm, fore, hand, socket }, at, new THREE.Vector3(0, 0.6, 0.8), new THREE.Vector3(-0.75, -0.6, -0.25), -1);
    expect(socket.getWorldPosition(new THREE.Vector3()).distanceTo(at)).toBeLessThan(0.03);
  });
});

describe('captured motion', () => {
  it('has whole frames of unit rotations in every clip', () => {
    for (const name of Object.keys(MOCAP.clips)) {
      expect(MOCAP.clips[name].rot.length % (MOCAP.bones.length * 4)).toBe(0);
      for (const q of Object.values(clip(name, 0.37).rot)) expect(q.length()).toBeCloseTo(1, 2);
    }
  });
  it('walks with the legs going opposite ways', () => {
    let apart = 0;
    for (let p = 0; p < 1; p += 0.05) {
      const { rot } = clip('walk', p);
      apart = Math.max(apart, Math.abs(forward(rot.LeftUpLeg) - forward(rot.RightUpLeg)));
    }
    expect(apart).toBeGreaterThan(0.5);
  });
  it('covers more ground per stride running than walking', () => {
    expect(MOCAP.clips.run.stride).toBeGreaterThan(MOCAP.clips.walk.stride);
  });
});
