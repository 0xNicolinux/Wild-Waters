// Moves the fisher every frame: hand-written motion (character/motion.js) for standing, walking, running, jumping,
// swimming and building, with the legs reaching for the ground by IK; a written pose (character/poses.js) for sitting; and for fishing, a body and rod pose
// (character/rodPose.js) with both arms reaching for the handle (character/ik.js).
import * as THREE from 'three';
import { pose, JOINTS } from './poses.js';
import { BODY, idlePose, gaitPose, airPose, kneelPose, swimPose, mixPose, cadence, measure } from './motion.js';
import { rodPose } from './rodPose.js';
import { holdAt, reach, wrap, plant } from './ik.js';
import { fist } from './grip.js';
import ROD from '../data/rodPose.json';

const CARRY_ARM = ['RightShoulder', 'RightArm', 'RightForeArm'];
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _z = new THREE.Vector3(0, 0, 1);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const V = () => new THREE.Vector3();
const SIDES = [['Right', -1], ['Left', 1]];

export class Animator {
  /** @param {import('./fisherman.js').Fisherman} fisher  @param {object} cfg src/data/animation.json */
  constructor(fisher, cfg) {
    this.fisher = fisher; this.cfg = cfg;
    this.t = 0; this.phase = 0; this.state = 'idle'; this.since = 0;
    this.airTime = 0; this.landLeft = 0; this.landTime = 0; this.hard = 0;
    const hips = fisher.bone.mixamorigHips;
    // how high the ankle stands over the sole, from the skeleton at rest
    fisher.root.updateMatrixWorld(true);
    this.ankle = fisher.bone.mixamorigRightFoot.getWorldPosition(V()).y - fisher.root.getWorldPosition(V()).y;
    this.rest = hips.position.clone(); this.offset = [0, 0];
    // the motion is fitted to this body's legs
    const base = fisher.root.getWorldPosition(V());
    this.body = measure((n) => fisher.bone['mixamorig' + n].getWorldPosition(V()).sub(base));
    // the sole's two pivots, from the ankle at rest (body space): the ball of the foot, and the heel under the ankle
    const ankleAt = fisher.bone.mixamorigLeftFoot.getWorldPosition(V()), ballAt = fisher.bone.mixamorigLeftToeBase.getWorldPosition(V());
    this.sole = { ball: [ballAt.z - ankleAt.z, ballAt.y - ankleAt.y], heel: [-0.45 * (ballAt.z - ankleAt.z), -this.ankle] };
    this.gs = 0; this.swimPhase = 0; this.ikW = 0; this.lastFeet = null;
    this.now = {};
    this.drop = 0; this.lifts = [0, 0];                  // feet on uneven ground (_plant)
    this.locks = [null, null]; this.slips = [V(), V()];   // a foot held where it landed (world), and its offset from the motion
    this.twists = [0, 0];                                 // how far a held foot faces away from the body (rad)
    this.yaw = null; this.turn = 0; this.speed = 0; this.push = 0;
    // Fit the grip to the two MPFB bodies in their actual rest poses.
    const shoulder = fisher.bone.mixamorigRightArm.getWorldPosition(V()).y - base.y;
    this.gripLift = ROD.fit.baseLift + (shoulder - ROD.fit.shoulderHeight) * ROD.fit.lift;
    this.gripReach = THREE.MathUtils.lerp(ROD.fit.shortReach, ROD.fit.reach, clamp01((shoulder - ROD.fit.shoulderHeight) / .2));
    this.brace = 0;
    this.cast = 9;                                        // seconds since the rod was swung forward
    this.hold = 0; this.free = 0;                          // 0..1: how much the arms are on the rod; left hand on it
    const carry = [0, Math.sin(ROD.carryElevation), Math.cos(ROD.carryElevation)];
    this.spring = { grip: V().set(...ROD.ready.grip), dir: V().set(...carry), left: V().set(...ROD.ready.grip), vg: V(), vd: V(), vl: V() };
    this.carry = V().set(...carry);
    this.fists = SIDES.map(([name, side]) => fist(fisher.bone[`mixamorig${name}Hand`], fisher.socket(side < 0 ? 'hand_R' : 'hand_L').position, side));
  }

  /** where the rod points, world space */
  rodDir(yaw) {
    const d = V().copy(this.carry).lerp(this.spring.dir, this.hold).normalize();
    return d.applyAxisAngle(V().set(0, 1, 0), yaw);
  }

  /**
   * @param {number} dt
   * @param {{speed:number, walkSpeed:number, runSpeed:number, state:string, charge:number, reeling:boolean, camp:string, air:boolean, vy:number, impact:number, swim:boolean, rod:boolean, carrying?:boolean, fishing:boolean, yaw:number, lookYaw?:number, row?:object}} s
   *   rod: something is carried in the right hand; fishing: that something is the rod;
   *   row: sitting at the oars or on a vehicle {sit:0..1, phase, effort, hips, handles (render/boat.js), cfg (boat.json row)};
   *   treadmill: the body moves on the spot, so planted feet are not held in the world
   */
  update(dt, s) {
    this.gripping = s.fishing;
    this.t += dt;
    this.cast = s.state === 'flying' && this.state !== 'flying' ? 0 : this.cast + dt;
    this.since = s.state === this.state ? this.since + dt : 0;
    this.state = s.state;
    const walking = s.camp === 'free' || s.camp === 'placing';
    const written = s.camp === 'sitting' || s.camp === 'choosing';
    const fishing = s.fishing && s.state !== 'idle';
    // leaning into starts, stops and turns, so the body does not move like a post
    const turned = this.yaw === null ? 0 : Math.atan2(Math.sin(s.yaw - this.yaw), Math.cos(s.yaw - this.yaw));
    this.yaw = s.yaw;
    const ease = 1 - Math.exp(-6 * dt);
    this.turn += (THREE.MathUtils.clamp(turned / Math.max(dt, 1e-3), -6, 6) - this.turn) * ease;
    this.push += (THREE.MathUtils.clamp((s.speed - this.speed) / Math.max(dt, 1e-3), -8, 8) - this.push) * ease;
    this.speed = s.speed;
    const plant = fishing && !s.row && !s.air && !s.swim && s.speed < this.cfg.motion.startSpeed;
    this.brace = clamp01(this.brace + (plant ? dt : -dt) / ROD.plant.duration);
    if (fishing) {
      this.pose = rodPose(ROD, { ...s, t: this.t, since: this.since, cast: this.cast });
      const { grip, left } = this.pose;
      const dz = grip[2] * (this.gripReach - 1);
      grip[1] += this.gripLift;
      grip[2] += dz;
      if (left) { left[1] += this.gripLift; left[2] += dz; }
    }
    const want = written ? this._written(s) : this._captured(dt, s, walking);
    if (this.brace && want.feet && !s.row) {
      // Set the lead foot down first. Keep both soles anchored throughout the fight.
      const c = ROD.plant, scale = this.body.leg / this.cfg.motion.refLeg;
      want.feet.forEach((foot, i) => {
        const side = i ? -1 : 1;
        const u = THREE.MathUtils.smoothstep(this.brace, i ? .46 : 0, i ? 1 : .54);
        foot[0] += (side * this.body.hipW * c.width - foot[0]) * u;
        foot[1] += 4 * u * (1 - u) * c.lift * scale;
        foot[2] += (side * c.stride * scale - foot[2]) * u;
      });
    }
    if (s.row) this._sit(want, s.row);
    if (s.lookYaw) {
      want.rot.Head?.multiply(_q.setFromAxisAngle(_upLook, s.lookYaw * 0.8));
      want.rot.Spine1?.multiply(_q.setFromAxisAngle(_upLook, s.lookYaw * 0.2));
    }

    const k = 1 - Math.exp(-this.cfg.blend * dt);
    for (const [n, q] of Object.entries(want.rot)) {
      const bone = this.fisher.bone['mixamorig' + n];
      if (!bone) continue;
      const now = (this.now[n] ??= q.clone());
      bone.quaternion.copy(now.slerp(q, k));
    }
    for (let c = 0; c < 2; c++) this.offset[c] += (want.hips[c] - this.offset[c]) * k;
    this.fisher.bone.mixamorigHips.position.set(this.rest.x + this.offset[0], this.rest.y + this.offset[1], this.rest.z);
    this._legs(dt, s, want.feet, written);
    this._rod(dt, s, fishing);
    this._grip(s, fishing);
    if (s.row) this._oars(s.row);
    if (s.row?.feet) this._feet(s.row.feet);
  }

  /**
   * The legs reach for where the motion puts the feet (body space), on the ground under each foot: on a slope
   * the hips drop for the lower foot and the soles lie along it; the toes bend as the heel rises. Blended out
   * when sitting, swimming, in the air or on a ride.
   */
  _legs(dt, s, feet, written) {
    const c = this.cfg.footIK, on = !!feet && !s.air && !s.swim && !s.row && !written;
    this.ikW += ((on ? 1 : 0) - this.ikW) * (1 - Math.exp(-c.ikBlend * dt));
    if (on) this.lastFeet = feet;
    if (this.ikW < 0.01 || !this.lastFeet) return;
    const root = this.fisher.root, bone = this.fisher.bone, b = this.body;
    root.updateMatrixWorld(true);
    const base = root.getWorldPosition(V()).y, spin = root.getWorldQuaternion(new THREE.Quaternion()), up = V().set(0, 1, 0);
    const targets = this.lastFeet.map((f) => root.localToWorld(V().set(f[0], b.ankle + f[1], f[2])));
    this._hold(dt, targets, on && !s.treadmill, s.yaw ?? 0);   // on the spot (?gait=) there is no ground to hold
    const ground = s.ground && on ? (x, z) => s.ground(x, z) : () => base;
    const want = plant(base, targets.map((t) => ground(t.x, t.z)), c.limit);
    // The hips drop only for a foot that bears weight: a swinging foot just bends its knee. Standing, both do.
    const still = 1 - clamp01(this.gs / this.cfg.motion.startSpeed);
    const drop = Math.min(0, ...want.lifts.map((l, i) => l * Math.max(this.lastFeet[i][4] ?? 0, still)));
    // quick to go down for a lower foot, slow to come back up: on a slope the hips keep low instead of bobbing
    const k = 1 - Math.exp(-(drop < this.drop ? c.blend : c.rise) * dt);
    this.drop += (drop - this.drop) * k;
    // Each foot follows the ground under its target without lag (a lag drives the swinging foot into an
    // uphill slope); only a jump in height, a step or an edge, is spread out at liftRate m/s.
    const most = c.liftRate * dt;
    want.lifts.forEach((l, i) => { this.lifts[i] += THREE.MathUtils.clamp(l - this.lifts[i], -most, most); });
    bone.mixamorigHips.position.y += this.drop * this.ikW;
    root.updateMatrixWorld(true);
    SIDES.forEach(([, side], i) => {
      const name = side > 0 ? 'Left' : 'Right', f = this.lastFeet[side > 0 ? 0 : 1], at = targets[side > 0 ? 0 : 1];
      const thigh = bone[`mixamorig${name}UpLeg`], shin = bone[`mixamorig${name}Leg`], foot = bone[`mixamorig${name}Foot`], toe = bone[`mixamorig${name}ToeBase`];
      const before = [thigh, shin, foot, toe].map((x) => x?.quaternion.clone());
      at.y += this.lifts[side > 0 ? 0 : 1];
      reach(thigh, shin, foot, at, V().set(side * 0.12, 0, 1).applyQuaternion(spin));
      let n = up;
      if (s.ground && on) {
        const e = 0.15, gx = (ground(at.x + e, at.z) - ground(at.x - e, at.z)) / (2 * e), gz = (ground(at.x, at.z + e) - ground(at.x, at.z - e)) / (2 * e);
        n = V().set(-gx, 1, -gz).normalize().lerp(up, 1 - c.tilt).normalize();
      }
      const facing = _q2.setFromAxisAngle(up, this.twists[side > 0 ? 0 : 1]).premultiply(spin);
      const sole = new THREE.Quaternion().setFromUnitVectors(up, n).multiply(facing).multiply(_q.setFromAxisAngle(V().set(1, 0, 0), -f[3]));
      foot.quaternion.copy(shin.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(sole));
      if (toe) toe.quaternion.setFromAxisAngle(V().set(1, 0, 0), Math.min(0, f[3]) * 0.9);
      [thigh, shin, foot, toe].forEach((x, j) => x && x.quaternion.slerpQuaternions(before[j], x.quaternion.clone(), this.ikW));
      thigh.updateWorldMatrix(false, true);
    });
  }

  /**
   * A foot the motion holds to the ground stays where it landed in the world, facing the way it landed, so it does
   * not swing round with the body in a turn; past lockReach (m) or lockTwist (rad) it drags along. The sole rolls
   * over the heel, then over the ball of the foot, so the ankle moves over that pivot instead of the boot sliding.
   * Once lifted, the foot eases back onto the motion's path at lockRelease (1/s).
   */
  _hold(dt, targets, on, yaw) {
    const c = this.cfg.footIK;
    // how far the ankle moves (along, up) from where it stands with the sole flat, when the sole rolls by pitch
    // on its heel (pitch > 0, toes up) or on the ball of the foot (pitch < 0, heel up)
    const roll = (pitch) => {
      const [z, y] = pitch < 0 ? this.sole.ball : this.sole.heel, cos = 1 - Math.cos(pitch), sin = Math.sin(pitch);
      return [z * cos + y * sin, y * cos - z * sin];
    };
    targets.forEach((t, i) => {
      const f = this.lastFeet[i], slip = this.slips[i], held = on && (f[4] ?? 0) > 0.5;
      if (held) {
        const lock = (this.locks[i] ??= { at: t.clone().add(slip), yaw: yaw + this.twists[i], pitch: f[3] });
        this.twists[i] = THREE.MathUtils.clamp(Math.atan2(Math.sin(lock.yaw - yaw), Math.cos(lock.yaw - yaw)), -c.lockTwist, c.lockTwist);
        // turned past lockTwist, the foot pivots on its ball, as a person turns on the spot
        const ball = this.sole.ball[0], was = lock.yaw;
        lock.yaw = yaw + this.twists[i];
        lock.at.x += (Math.sin(was) - Math.sin(lock.yaw)) * ball;
        lock.at.z += (Math.cos(was) - Math.cos(lock.yaw)) * ball;
        const toe = roll(f[3])[0] - roll(lock.pitch)[0];
        t.y += roll(f[3])[1] - f[1];                     // a held foot is not lifted: f[1] is only the motion's roll
        slip.set(lock.at.x + Math.sin(lock.yaw) * toe - t.x, 0, lock.at.z + Math.cos(lock.yaw) * toe - t.z);
        if (slip.length() > c.lockReach) {
          slip.setLength(c.lockReach);
          lock.at.set(t.x + slip.x - Math.sin(lock.yaw) * toe, 0, t.z + slip.z - Math.cos(lock.yaw) * toe);
        }
      } else {
        this.locks[i] = null;
        const k = on ? Math.exp(-c.lockRelease * dt) : 0;
        slip.multiplyScalar(k);
        this.twists[i] *= k;
      }
      t.x += slip.x; t.z += slip.z;
    });
  }

  /** on the thwart: knees up, feet braced, the back swinging with the stroke */
  _sit(out, r) {
    const c = r.cfg, effort = Math.max(-1, Math.min(1, (r.effort.right + r.effort.left) / 2));
    // +1 reaching for the catch (leaning forward), -1 at the end of the pull (leaning back)
    const reach = Math.cos((r.phase % 1) * Math.PI * 2) * Math.abs(effort);
    const lean = c.lean + c.leanSwing * reach, push = c.legSwing * reach;
    const sit = (n, x, y = 0, z = 0) => {
      const q = new THREE.Quaternion().setFromEuler(_e.set(x, y, z));
      (out.rot[n] ??= new THREE.Quaternion()).slerp(q, r.sit);
    };
    const twist = -(r.steer ?? 0) * (c.twist ?? 0);        // right shoulder back on a turn to the right
    sit('Spine', lean * 0.45, twist * 0.3); sit('Spine1', lean * 0.35, twist * 0.4); sit('Spine2', lean * 0.2, twist * 0.3);
    // the standing clip leaves the hips and shoulders turned a little: squared, or one arm comes up short
    sit('Hips', 0); sit('LeftShoulder', 0); sit('RightShoulder', 0);
    sit('Neck', 0, -twist * 0.4); sit('Head', -lean * 0.6, -twist * 0.4);
    for (const [side, out_] of [['Left', 1], ['Right', -1]]) {
      // on a bicycle the legs go round, one up while the other is down
      const pedal = (c.pedal ?? 0) * Math.sin(r.phase * Math.PI * 2) * out_;
      sit(`${side}UpLeg`, c.thigh - push - pedal, 0, out_ * 0.14); sit(`${side}Leg`, c.knee + push + pedal * 1.2); sit(`${side}Foot`, -c.thigh - c.knee - pedal * 0.2);
    }
    out.hips[0] *= 1 - r.sit;
    out.hips[1] += (r.hips - this.rest.y - out.hips[1]) * r.sit;
  }

  /** both hands on the oar handles */
  _oars(r) {
    const root = this.fisher.root;
    root.updateMatrixWorld(true);
    const spin = root.getWorldQuaternion(new THREE.Quaternion());
    SIDES.forEach(([name, side], i) => {
      const h = side < 0 ? r.handles.right : r.handles.left, limb = this._limb(name, side);
      const before = [limb.arm, limb.fore, limb.hand].map((b) => b.quaternion.clone());
      for (const [bone, q] of this.fists[i]) bone.quaternion.slerp(q, r.sit);
      holdAt(limb, h.at, h.dir, V().set(side * 0.9, -0.5, -0.15).applyQuaternion(spin), V().set(-side, 0, 0).applyQuaternion(spin), side);
      [limb.arm, limb.fore, limb.hand].forEach((b, j) => b.quaternion.slerpQuaternions(before[j], b.quaternion.clone(), r.sit));
      limb.arm.updateWorldMatrix(false, true);
    });
  }

  /** soles on the pedals or pegs: knees forward, feet flat */
  _feet(feet) {
    const root = this.fisher.root, bone = this.fisher.bone;
    root.updateMatrixWorld(true);
    const spin = root.getWorldQuaternion(new THREE.Quaternion());
    SIDES.forEach(([name, side], i) => {
      const thigh = bone[`mixamorig${name}UpLeg`], shin = bone[`mixamorig${name}Leg`], foot = bone[`mixamorig${name}Foot`];
      const at = V().copy(feet[i]).add(V().set(0, this.ankle, -0.04).applyQuaternion(spin));
      reach(thigh, shin, foot, at, V().set(side * 0.12, 0.2, 1).applyQuaternion(spin));
      foot.quaternion.copy(shin.getWorldQuaternion(_q).invert().multiply(spin));
    });
  }

  _limb(name, side) {
    const bone = this.fisher.bone;
    return { arm: bone[`mixamorig${name}Arm`], fore: bone[`mixamorig${name}ForeArm`], hand: bone[`mixamorig${name}Hand`], socket: this.fisher.socket(side < 0 ? 'hand_R' : 'hand_L') };
  }

  /** while the rod is in hand: the fists close on the handle, and a carried rod turns the hand along with it */
  _grip(s, fishing) {
    if (!s.fishing || s.camp === 'sitting' || s.camp === 'building') return;
    SIDES.forEach(([name, side], i) => {
      const w = side < 0 ? 1 : this.hold * this.free;
      if (w < 0.5) return;
      for (const [bone, q] of this.fists[i]) bone.quaternion.copy(q);
    });
    if (fishing || this.hold > 0.01) return;               // _rod turns the wrists while the arms reach
    const root = this.fisher.root;
    root.updateMatrixWorld(true);
    const spin = root.getWorldQuaternion(new THREE.Quaternion());
    wrap(this._limb('Right', -1), this.rodDir(s.yaw), V().set(1, 0, 0).applyQuaternion(spin), -1);
  }

  /** the rod follows its pose on a spring and both arms reach for it */
  _rod(dt, s, fishing) {
    const k = 1 - Math.exp(-9 * dt);
    this.hold += ((fishing ? 1 : 0) - this.hold) * k;
    const sp = this.spring;
    if (this.hold < 0.01 && !fishing) return;
    const p = this.pose;
    if (!p) return;
    const follow = (x, v, to, stiff) => {
      for (let step = dt; step > 0; step -= 1 / 120) {
        const h = Math.min(step, 1 / 120);
        v.addScaledVector(V().set(...to).sub(x), stiff * h).multiplyScalar(Math.exp(-2 * ROD.damping * Math.sqrt(stiff) * h));
        x.addScaledVector(v, h);
      }
    };
    follow(sp.grip, sp.vg, p.grip, p.stiff);
    follow(sp.dir, sp.vd, p.dir, p.stiff);
    this.free += ((p.left ? 1 : 0) - this.free) * k;
    if (p.left) {
      // Follow the moving handle itself during the throw. Only the crank
      // moves independently of the shaft.
      if (p.along < 0) {
        sp.left.copy(sp.dir).normalize().multiplyScalar(p.along).add(sp.grip);
        sp.vl.set(0, 0, 0);
      } else follow(sp.left, sp.vl, p.left, p.stiff * 2.5);
    }

    const root = this.fisher.root;
    root.updateMatrixWorld(true);
    const spin = root.getWorldQuaternion(new THREE.Quaternion()), dir = V().copy(sp.dir).normalize().applyQuaternion(spin);
    for (const [name, side] of SIDES) {
      const limb = this._limb(name, side);
      const w = this.hold * (side < 0 ? 1 : this.free);
      const before = [limb.arm, limb.fore, limb.hand].map((b) => b.quaternion.clone());
      const at = root.localToWorld(V().copy(side < 0 ? sp.grip : sp.left));
      holdAt(limb, at, dir, V().set(side * 0.75, -0.6, -0.25).applyQuaternion(spin), V().set(-side, 0, 0).applyQuaternion(spin), side);
      [limb.arm, limb.fore, limb.hand].forEach((b, i) => b.quaternion.slerpQuaternions(before[i], b.quaternion.clone(), w));
      limb.arm.updateWorldMatrix(false, true);
    }
  }

  /** a long drop: arms up and waving, legs pedalling */
  _fall(out, k) {
    if (k <= 0) return;
    const w = Math.sin(this.t * 13), v = Math.cos(this.t * 13);
    const toward = (n, x, y, z) => out.rot[n]?.slerp(_q.setFromEuler(_e.set(x, y, z)), k);
    toward('LeftArm', 0.5 * w, 0, 0.55 + 0.3 * v); toward('RightArm', -0.5 * w, 0, -0.55 - 0.3 * v);
    toward('LeftForeArm', 0, -0.5, 0); toward('RightForeArm', 0, 0.5, 0);
    toward('LeftUpLeg', -0.45 + 0.45 * w, 0, 0.1); toward('RightUpLeg', -0.45 - 0.45 * w, 0, -0.1);
    toward('LeftLeg', 0.8 + 0.4 * v, 0, 0); toward('RightLeg', 0.8 - 0.4 * v, 0, 0);
    toward('Spine', 0.1, 0, 0);
  }

  /** the chest, legs and hips of the fishing pose */
  _stance(out) {
    const p = this.pose;
    const set = (n, x, y = 0, z = 0) => { out.rot[n] = new THREE.Quaternion().setFromEuler(_e.set(x, y, z)); };
    // the hips lead the turn (the thighs turn back, so the feet stay planted); the spine does the rest
    const hip = p.twist * (ROD.hipTurn ?? 0), rest = 1 - (ROD.hipTurn ?? 0) * 0.5;
    set('Hips', 0, hip);
    set('Spine', p.lean * 0.4, p.twist * 0.3 * rest);
    set('Spine1', p.lean * 0.4, p.twist * 0.45 * rest);
    set('Spine2', p.lean * 0.2, p.twist * 0.25 * rest);
    set('Neck', 0, -p.twist * 0.4);
    set('Head', -p.lean * 0.5, -p.twist * 0.35);                       // the eyes stay on the water
    // left foot ahead, right foot back; knees soft, soles flat
    const c = p.crouch;
    for (const [side, ahead] of [['Left', 1], ['Right', -1]]) {
      const thigh = -p.stance * ahead - c / 2, knee = c + (ahead > 0 ? p.stance * 0.5 : 0);
      set(`${side}UpLeg`, thigh, -hip, ahead * 0.04); set(`${side}Leg`, knee); set(`${side}Foot`, -thigh - knee);
    }
    const transfer = THREE.MathUtils.clamp(p.lean * 3.5, -1, 1);
    const breath = Math.sin(this.t * 1.7);
    const weight = ROD.plant.transfer * transfer * this.brace;
    out.hips = [weight, -c * c * .16 - p.stance * p.stance * .18 - .016 * this.brace];
    // Shoulders rise with the backswing and follow through as the arm extends.
    set('RightShoulder', 0, p.twist * .22, -.13 * Math.max(0, -p.twist) - .012 * breath);
    set('LeftShoulder', 0, -.12, .02 + .012 * breath);
    out.rot.Spine2.multiply(_q.setFromEuler(_e.set(.015 * breath, 0, weight * 1.4)));
  }

  /** a pose from poses.js as quaternions */
  _written(s) {
    const out = pose(this.cfg, { ...s, t: this.t, since: this.since });
    const rot = {};
    for (const n of JOINTS) rot[n] = new THREE.Quaternion().setFromEuler(_e.set(...out.joints[n]));
    // bones the captured motion turns and the pose says nothing about go back to rest
    for (const n of BODY) if (!rot[n] && !n.endsWith('Hand')) rot[n] = new THREE.Quaternion();
    return { rot, hips: [0, out.hips] };
  }

  _captured(dt, s, walking) {
    const c = this.cfg.motion, b = this.body;
    this.gs += ((walking ? s.speed : 0) - this.gs) * (1 - Math.exp(-c.speedFollow * dt));
    const run = clamp01((this.gs - s.walkSpeed) / (s.runSpeed - s.walkSpeed));
    let p;
    if (s.swim) {
      const go = clamp01(s.speed / this.cfg.swimSpeed);
      this.swimPhase += dt * c.swim.strokes * (0.6 + 0.4 * go);
      p = swimPose(c, this.t, this.swimPhase, go);
      this.airTime = 0; this.landLeft = 0;
    } else if (s.camp === 'building') p = kneelPose(c, this.t, b);
    else {
      if (this.gs > 0.01) this.phase += dt * cadence(c, this.gs, run, b.leg);
      const g = gaitPose(c, { phase: this.phase, speed: this.gs, run, lean: THREE.MathUtils.clamp(this.push * 0.014, -0.1, 0.15) }, b);
      p = mixPose(idlePose(c, this.t, b), g, clamp01(this.gs / c.startSpeed));
    }
    if (s.air) {
      this.airTime += dt;
      p = mixPose(p, airPose(c, this.airTime), clamp01(this.airTime / 0.08));
      p = { ...p, feet: null };
    } else if (!s.swim) {
      if (this.airTime > 0) {
        // the harder the fall, the deeper and longer the knees give
        this.hard = clamp01((s.impact - this.cfg.fallSpeed) / 4);
        this.landTime = this.landLeft = this.cfg.landTime * (1 + this.hard);
      }
      this.airTime = 0;
      this.landLeft = Math.max(0, this.landLeft - dt);
      const k = this.landLeft ? Math.sin(Math.PI * Math.min(1, (1 - this.landLeft / this.landTime) * 1.6)) : 0;
      if (k > 0) {
        p = { ...p, hips: [p.hips[0], p.hips[1] - c.land * b.leg * k * (0.5 + this.hard)] };
        p.rot.Spine = [p.rot.Spine[0] + 0.18 * k, p.rot.Spine[1], p.rot.Spine[2]];
      }
    }
    const out = { rot: {}, hips: [...p.hips], feet: p.feet };
    for (const n of BODY) out.rot[n] = new THREE.Quaternion().setFromEuler(_e.set(...p.rot[n]));
    if (s.air) this._fall(out, clamp01((-s.vy - this.cfg.fallSpeed) / 3));
    const move = clamp01(this.gs / s.walkSpeed);
    if (s.fishing && s.state !== 'idle') this._stance(out);
    else if (move > 0 && !s.air) {
      const roll = -this.turn * 0.022 * move, pitch = this.push * 0.014;
      out.rot.Spine?.multiply(_q.setFromEuler(_e.set(pitch, 0, roll)));
      const look = THREE.MathUtils.clamp(this.turn * .065, -.36, .36);
      out.rot.Neck.multiply(_q.setFromEuler(_e.set(-pitch * .2, look * .35, -roll * .35)));
      out.rot.Head.multiply(_q.setFromEuler(_e.set(-pitch * .3, look * .65, -roll * .65)));
    }
    // Equipment and oar IK own the wrists only while in use.
    if (s.row || s.rod || s.carrying || s.fishing) delete out.rot.RightHand;
    if (s.row || (s.fishing && s.state !== 'idle')) delete out.rot.LeftHand;
    if (s.rod && s.camp !== 'building') {
      // the rod arm stays where it can hold the rod, swaying only a little with the step
      const carry = pose(this.cfg, { ...s, state: 'idle', camp: 'free', t: this.t, since: 0 }).joints;
      for (const n of CARRY_ARM) {
        if (s.fishing && s.state !== 'idle' && n === 'RightShoulder') continue;
        const [x, y, z] = carry[n] ?? [0, 0, 0];
        const sway = n === 'RightArm' ? -Math.sin(this.phase * Math.PI * 2) * this.cfg.rodSway * move : 0;
        out.rot[n] = new THREE.Quaternion().setFromEuler(_e.set(x + sway, y, z));
      }
    }
    return out;
  }
}

const _upLook = new THREE.Vector3(0, 1, 0);
