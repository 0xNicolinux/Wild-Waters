// The fisherman at runtime: loads the generated GLB, paints it, and drives the face, the secondary motion
// (beard, beanie tip) and Mixamo clips retargeted onto our skeleton.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { makePaintedMaterial, makeTexturedPaint } from './painted.js';

/** Tuning (spring stiffness / damping / response to head acceleration, blink timing). */
export const FISHERMAN_TUNING = {
  springs: { beard1: [60, 7, 0.020], beard2: [45, 6, 0.028], beanieTip: [70, 8, 0.025], pony1: [40, 5, 0.03], pony2: [30, 4, 0.04] },
  blink: { min: 1.8, max: 5.5, dur: 0.14 },
};

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Euler();

/**
 * Loads a fisher character.
 * @param {'m'|'f'} body body type (same skeleton names, same clips, every outfit piece fits both)
 * @returns {Promise<Fisherman>}
 */
export async function loadFisherman(body = 'm') {
  const gltf = await new GLTFLoader().loadAsync(FISHER_MODELS[body] ?? FISHER_MODELS.m);
  return new Fisherman(gltf.scene, body, gltf.userData?.hidden ?? gltf.parser.json.extras?.hidden ?? []);
}

/** The model of each body: fisher3_* are the textured Blender + MPFB2 builds (tools/character/blender). */
export const FISHER_MODELS = { m: '/assets/fisher3_m.glb', f: '/assets/fisher3_f.glb' };

/**
 * Textured pieces are recognised by their material name (set in tools/character/blender/fisher_mpfb.py):
 * how each is painted and which modular part it belongs to.
 */
const PIECES = [
  [/^skin/, 'skin', 'body'], [/eyebrow|eyelash/, 'card', 'face'], [/high-poly|low-poly|eye/, 'eye', 'face'],
  [/teeth|tongue/, 'mouth', 'face'], [/short|ponytail|bob|braid|long|hair/, 'hair', 'hair'],
  [/shoes|boot/, 'rubber', 'feet'], [/hat|fedora|cap/, 'cloth', 'hat'], [/vest/, 'cloth', 'torso'],
  [/suit|shirt|pants/, 'cloth', 'torso'],
];

/**
 * Give every bone an identity rest rotation (keeping where it is), as the clips and hand-made poses expect:
 * they were written for a skeleton whose bones are not turned at rest. The bind inverses are rebuilt so the
 * mesh does not move.
 * @param {THREE.Skeleton} skeleton
 */
export function zeroRestRotations(skeleton) {
  const root = skeleton.bones[0].parent;
  root?.updateWorldMatrix(true, true);
  const world = new Map(skeleton.bones.map((b) => [b, new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)]));
  const all = [];
  skeleton.bones[0].traverse((o) => { if (o.isBone) all.push(o); });
  for (const b of all) if (!world.has(b)) world.set(b, new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
  const rootInv = root ? new THREE.Matrix4().copy(root.matrixWorld).invert() : new THREE.Matrix4();
  for (const b of all) {
    const p = world.get(b).clone().applyMatrix4(rootInv);
    const pp = b.parent?.isBone ? world.get(b.parent).clone().applyMatrix4(rootInv) : new THREE.Vector3();
    b.quaternion.identity(); b.scale.set(1, 1, 1);
    b.position.copy(p.sub(pp));
  }
  root?.updateWorldMatrix(true, true);
  skeleton.calculateInverses();
}

export class Fisherman {
  /**
   * @param {THREE.Object3D} root the GLB scene
   * @param {'m'|'f'} body
   * @param {string[]} hidden parts hidden by default
   */
  constructor(root, body = 'm', hidden = []) {
    this.body = body;
    this.root = new THREE.Group();
    this.root.name = 'fisherman';
    this.root.add(root);
    this.paint = makePaintedMaterial(body);
    this.meshes = [];
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      if (!o.geometry.attributes._aux && o.material?.map) {            // textured build
        const name = o.material.name ?? '';
        const [, kind, part] = PIECES.find(([re]) => re.test(name)) ?? [null, 'cloth', 'torso'];
        const tp = makeTexturedPaint(o.material.map, kind);
        o.material = tp.material;
        o.userData.shadow = tp.depth;
        o.userData.part = part;
        o.userData.textured = true;
        o.name = name;
      } else {
        o.material = this.paint.material;
        o.userData.shadow = this.paint.depth;
      }
      o.frustumCulled = false;
      this.meshes.push(o);
    });
    this.skeleton = this.meshes[0].skeleton;
    this.textured = this.meshes.some((m) => m.userData.textured);
    if (this.textured) {
      zeroRestRotations(this.skeleton);
      // each mesh may hold its own Skeleton over the same bones: all of them need the new inverses
      for (const m of this.meshes) if (m.skeleton !== this.skeleton) m.skeleton.calculateInverses();
    }
    this.bone = Object.fromEntries(this.skeleton.bones.map((b) => [b.name, b]));
    for (const p of hidden) this.setPart(p, false);
    this.mixer = new THREE.AnimationMixer(root);
    this.face = { blink: 0, browUp: 0, browAngry: 0, smile: 0, jawOpen: 0 };
    /** blink on its own; turn off to drive face.blink yourself */
    this.autoBlink = true;
    this._blinkT = 2; this._blinkPhase = -1;
    this._head = new THREE.Vector3(); this._headV = new THREE.Vector3(); this._first = true;
    this._spring = {};
    for (const n of Object.keys(FISHERMAN_TUNING.springs)) this._spring[n] = { x: 0, z: 0, vx: 0, vz: 0 };
  }

  /** a socket (hand_R, hand_L, back, belt) to attach props to */
  socket(name) { return this.bone['socket_' + name]; }

  /** Show or hide a modular part: hat, hair, beard, torso, legs, feet (body and face are always on). */
  setPart(part, visible) {
    for (const m of this.meshes) if (m.userData.part === part) m.visible = visible;
    this.paint.setCover(part, visible);
  }

  /**
   * Debug view: draw only these pieces (mesh names from tools/character/fisherman.py, e.g. 'head', 'vest').
   * A covering part counts as shown only if one of its pieces is, so what lies under a hidden one is drawn.
   * @param {string[]} names
   */
  isolate(names) {
    for (const m of this.meshes) m.visible = names.includes(m.name);
    for (const part of ['hat', 'hair', 'beard', 'torso', 'legs', 'feet']) {
      this.paint.setCover(part, this.meshes.some((m) => m.visible && m.userData.part === part));
    }
  }

  /** Re-tint a palette slot (see painted.js SLOTS) or 'lining'/'stripe', any CSS colour. */
  setColor(slot, color) { this.paint.setSlot(slot, color); }

  /** Play a clip already retargeted to this skeleton (see retargetMixamo). */
  play(clip, fade = 0.25) {
    const a = this.mixer.clipAction(clip);
    if (this._action && this._action !== a) this._action.fadeOut(fade);
    a.reset().fadeIn(fade).play();
    this._action = a;
    return a;
  }

  /** per frame */
  update(dt) {
    this.mixer.update(dt);
    if (this.autoBlink) this._blink(dt);
    for (const m of this.meshes) {
      const d = m.morphTargetDictionary;
      if (!d) continue;
      for (const k in d) m.morphTargetInfluences[d[k]] = this.face[k] ?? 0;
    }
    this._springs(dt);
  }

  _blink(dt) {
    const B = FISHERMAN_TUNING.blink;
    if (this._blinkPhase < 0) {
      this._blinkT -= dt;
      if (this._blinkT <= 0) this._blinkPhase = 0;
      this.face.blink = 0;
    } else {
      this._blinkPhase += dt / B.dur;
      this.face.blink = Math.sin(Math.min(this._blinkPhase, 1) * Math.PI);
      if (this._blinkPhase >= 1) { this._blinkPhase = -1; this._blinkT = B.min + Math.random() * (B.max - B.min); }
    }
  }

  // Damped springs on the beard and beanie tip, pushed by the head's acceleration (in head space).
  _springs(dt) {
    const head = this.bone['mixamorigHead'];
    if (!head || dt <= 0) return;
    head.updateWorldMatrix(true, false);
    const p = _v.setFromMatrixPosition(head.matrixWorld);
    if (this._first) { this._head.copy(p); this._first = false; }
    const vel = p.clone().sub(this._head).divideScalar(dt);
    const acc = vel.clone().sub(this._headV).divideScalar(dt);
    this._head.copy(p); this._headV.copy(vel);
    head.getWorldQuaternion(_q).invert();
    acc.applyQuaternion(_q).clampLength(0, 30);
    const h = Math.min(dt, 1 / 30);
    for (const [n, [k, c, gain]] of Object.entries(FISHERMAN_TUNING.springs)) {
      const b = this.bone[n], s = this._spring[n];
      if (!b) continue;
      // forward/back acceleration swings about x, sideways about z (inertia lags behind the head)
      s.vx += (-k * s.x - c * s.vx + acc.z * gain * k * 0.1) * h;
      s.vz += (-k * s.z - c * s.vz - acc.x * gain * k * 0.1) * h;
      s.x = THREE.MathUtils.clamp(s.x + s.vx * h, -0.6, 0.6);
      s.z = THREE.MathUtils.clamp(s.z + s.vz * h, -0.6, 0.6);
      b.quaternion.setFromEuler(_e.set(s.x, 0, s.z));
    }
  }
}

/**
 * Retarget a Mixamo clip (FBX "Without Skin") onto the fisherman. World-space delta method:
 * target_world(t) = source_world(t) * inverse(source_world_rest); our rest rotations are identity.
 * @param {THREE.Object3D} source the loaded FBX (its bones in their rest pose)
 * @param {THREE.AnimationClip} clip the FBX's clip
 * @param {Fisherman} target
 * @param {{fps?:number, inPlace?:boolean}} [opt]
 * @returns {THREE.AnimationClip}
 */
export function retargetMixamo(source, clip, target, opt = {}) {
  const fps = opt.fps ?? 30;
  const src = {};
  source.traverse((o) => { if (o.isBone) src[o.name.replace(/^mixamorig\d*:?/, 'mixamorig')] = o; });
  const names = Object.keys(target.bone).filter((n) => src[n]);
  source.updateMatrixWorld(true);
  const rootInv = new THREE.Quaternion();
  source.getWorldQuaternion(rootInv).invert();
  const rest = {};
  for (const n of names) rest[n] = src[n].getWorldQuaternion(new THREE.Quaternion()).premultiply(rootInv).invert();
  const hipsS = src['mixamorigHips'];
  const toRoot = new THREE.Matrix4().copy(source.matrixWorld).invert();
  const hipsRest = new THREE.Vector3().setFromMatrixPosition(hipsS.matrixWorld).applyMatrix4(toRoot);
  const hipsT = target.bone['mixamorigHips'].position.clone();
  const scale = hipsT.y / hipsRest.y;

  const mixer = new THREE.AnimationMixer(source);
  mixer.clipAction(clip).play();
  const n = Math.max(2, Math.round(clip.duration * fps) + 1);
  const times = new Float32Array(n);
  const qs = Object.fromEntries(names.map((k) => [k, new Float32Array(n * 4)]));
  const pos = new Float32Array(n * 3);
  const world = {};
  for (let i = 0; i < n; i++) {
    const t = Math.min(clip.duration, i / fps);
    times[i] = t;
    mixer.setTime(t);
    source.updateMatrixWorld(true);
    for (const k of names) world[k] = src[k].getWorldQuaternion(new THREE.Quaternion()).premultiply(rootInv).multiply(rest[k]);
    for (const k of names) {
      const parent = target.bone[k].parent;
      const pw = parent && world[parent.name] ? _q2.copy(world[parent.name]).invert() : _q2.identity();
      _q.copy(pw).multiply(world[k]);
      _q.toArray(qs[k], i * 4);
    }
    const hp = new THREE.Vector3().setFromMatrixPosition(hipsS.matrixWorld).applyMatrix4(toRoot).sub(hipsRest).multiplyScalar(scale);
    if (opt.inPlace) { hp.x = 0; hp.z = 0; }
    hp.add(hipsT).toArray(pos, i * 3);
  }
  mixer.stopAllAction();
  const tracks = names.map((k) => new THREE.QuaternionKeyframeTrack(`${k}.quaternion`, times, qs[k]));
  tracks.push(new THREE.VectorKeyframeTrack('mixamorigHips.position', times, pos));
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/**
 * Load Mixamo FBX files ("FBX Binary", "Without Skin") and retarget them onto the fisherman.
 * @param {Fisherman} fisher
 * @param {Record<string,string>} files clip name -> url, e.g. { idle: '/assets/anim/idle.fbx' }
 * @param {{inPlace?:boolean}} [opt]
 * @returns {Promise<Record<string,THREE.AnimationClip>>}
 */
export async function loadMixamoClips(fisher, files, opt = {}) {
  const loader = new FBXLoader();
  const out = {};
  await Promise.all(Object.entries(files).map(async ([name, url]) => {
    const fbx = await loader.loadAsync(url);
    const clip = retargetMixamo(fbx, fbx.animations[0], fisher, opt);
    clip.name = name;
    out[name] = clip;
  }));
  return out;
}
