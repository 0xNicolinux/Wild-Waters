// The opening on the village pier: the fisher sits on the end with the legs over the water while the title menu
// is up; on play they swing the legs back onto the deck, get up through one knee, and the camera comes round to
// its place behind them. Sitting is written here; the kneel and the standing come from character/motion.js.
import * as THREE from 'three';
import { idlePose, kneelPose, measure } from './motion.js';
import { reach } from './ik.js';

const V = () => new THREE.Vector3();
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
/** a motion.js pose with its euler angles as quaternions */
const quats = (p) => ({ rot: Object.fromEntries(Object.entries(p.rot).map(([n, r]) => [n, new THREE.Quaternion().setFromEuler(new THREE.Euler(...r))])), hips: [...p.hips] });
const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export class PierIntro {
  /**
   * @param {import('./fisherman.js').Fisherman} fisher
   * @param {{pier:{x1:number,y:number,z:number}, cfg:object, motion:object}} opts cfg: menu.json "title";
   *   motion: animation.json "motion"
   */
  constructor(fisher, { pier, cfg, motion }) {
    this.fisher = fisher; this.cfg = cfg; this.motion = motion; this.deck = pier.y;
    fisher.root.updateMatrixWorld(true);
    const base = fisher.root.getWorldPosition(V());
    this.body = measure((n) => fisher.bone['mixamorig' + n].getWorldPosition(V()).sub(base));
    this.seat = V().set(pier.x1 - cfg.seatBack, pier.y, pier.z);
    this.stood = V().set(pier.x1 - cfg.standBack, pier.y, pier.z);
    this.rest = fisher.bone.mixamorigHips.position.clone();
    /** 'sit' behind the menu, 'rise' after play, null once the game has the fisher */
    this.state = 'sit';
    this.t = 0; this.u = 0; this.done = null; this.end = null;
    fisher.root.position.copy(this.seat);
    fisher.root.rotation.set(0, Math.PI / 2, 0);                // facing the lake (+x)
  }

  get active() { return this.state !== null; }

  /**
   * Gets up. @param {{position:THREE.Vector3, look:THREE.Vector3, yaw:number}} end where the camera and the
   * fisher finish @param {() => void} done
   */
  rise(end, done) {
    this.state = 'rise'; this.u = 0; this.done = done; this.end = end;
    this.from = this._titlePose();
  }

  /** call every frame while active, after the fingers are set */
  update(dt, camera) {
    this.t += dt;
    const c = this.cfg.rise, total = c.swing + c.kneel + c.stand;
    if (this.state === 'rise') this.u += dt;
    const u = this.u, root = this.fisher.root;
    // turning round on the seat of the trousers while the legs come up onto the planks
    const swing = smooth(0, c.swing, u), up = smooth(c.swing + c.kneel * 0.6, total, u);
    root.position.lerpVectors(this.seat, this.stood, smooth(c.swing * 0.3, c.swing + c.kneel, u));
    const yaw = this.state === 'rise' ? Math.PI / 2 + Math.PI * swing : Math.PI / 2;
    root.rotation.y = yaw;
    this._pose(u, swing, up);
    if (this.state === 'sit' || u < c.swing * 0.75) this._hands(1 - smooth(c.swing * 0.35, c.swing * 0.75, u));
    this._camera(camera, total);
    if (this.state === 'rise' && u >= total) {
      this.state = null;
      this.done?.();
    }
  }

  _pose(u, swing, up) {
    const c = this.cfg.rise, sit = quats(idlePose(this.motion, this.t, this.body));
    sit.hips = [0, this.cfg.hipsAboveDeck - this.rest.y];         // on the planks, not at standing height
    const set = (n, x, y = 0, z = 0) => { sit.rot[n] = new THREE.Quaternion().setFromEuler(_e.set(x, y, z)); };
    const breath = Math.sin(this.t * 1.5) * 0.015;
    set('Hips', -0.06); set('Spine', 0.05 + breath); set('Spine1', 0.06 + breath); set('Spine2', 0.02);
    // now and then a look along the shore
    set('Neck', 0, Math.sin(this.t * 0.23) * 0.22); set('Head', -0.08 + Math.sin(this.t * 0.31) * 0.05, Math.sin(this.t * 0.23) * 0.3);
    // the shins swing idly over the edge, one after the other; turning round they fold up under the body
    const tuck = smooth(0, c.swing * 0.7, u);
    for (const [side, s, when] of [['Left', 1, 0], ['Right', -1, 2.4]]) {
      const kick = Math.sin(this.t * 1.1 + when) * 0.13 * (1 - tuck);
      const thigh = -1.5 - 0.45 * tuck, knee = 1.4 + kick + 0.85 * tuck;
      set(`${side}UpLeg`, thigh, 0, s * 0.07); set(`${side}Leg`, knee); set(`${side}Foot`, 0.15);
    }
    // swinging round onto one knee, then up
    const kneel = quats(kneelPose(this.motion, this.t, this.body, 0)), stand = quats(idlePose(this.motion, this.t, this.body));
    const low = smooth(c.swing * 0.55, c.swing + c.kneel * 0.4, u);
    for (const [n, q] of Object.entries(sit.rot)) {
      if (n.endsWith('Hand') || !this.fisher.bone['mixamorig' + n]) continue;
      const bone = this.fisher.bone['mixamorig' + n];
      bone.quaternion.copy(q);
      if (kneel.rot[n]) bone.quaternion.slerp(kneel.rot[n], low);
      if (stand.rot[n]) bone.quaternion.slerp(stand.rot[n], up);
    }
    const mix = (i) => {
      const a = sit.hips[i] + (kneel.hips[i] - sit.hips[i]) * low;
      return a + (stand.hips[i] - a) * up;
    };
    // the weight goes forward over the knee on the way up
    const lean = Math.sin(Math.PI * up) * 0.35 + Math.sin(Math.PI * swing) * 0.2;
    this.fisher.bone.mixamorigSpine.quaternion.multiply(_q.setFromEuler(_e.set(lean, 0, 0)));
    this.fisher.bone.mixamorigHips.position.set(this.rest.x + mix(0), this.rest.y + mix(1), this.rest.z);
  }

  /** both palms on the planks beside the hips, taking the weight until the turn is under way */
  _hands(w) {
    const root = this.fisher.root, bone = this.fisher.bone;
    root.updateMatrixWorld(true);
    const spin = root.getWorldQuaternion(new THREE.Quaternion());
    for (const [name, side] of [['Right', -1], ['Left', 1]]) {
      const arm = bone[`mixamorig${name}Arm`], fore = bone[`mixamorig${name}ForeArm`], hand = bone[`mixamorig${name}Hand`];
      const before = [arm.quaternion.clone(), fore.quaternion.clone()];
      const at = root.localToWorld(V().set(side * 0.34, 0.07, -0.14));
      at.y = this.deck + 0.07;
      reach(arm, fore, hand, at, V().set(side * 0.5, 0, -1).applyQuaternion(spin));
      arm.quaternion.slerpQuaternions(before[0], arm.quaternion.clone(), w);
      fore.quaternion.slerpQuaternions(before[1], fore.quaternion.clone(), w);
    }
  }

  _titlePose() {
    const c = this.cfg.camera, s = this.seat;
    const drift = Math.sin(this.t * 0.09) * c.drift, bob = Math.sin(this.t * 0.13 + 1) * c.drift * 0.4;
    return {
      position: V().set(s.x - c.back, s.y + c.height + bob, s.z + c.side + drift),
      look: V().set(s.x + c.lookAhead, s.y + c.lookHeight, s.z + c.lookSide),
    };
  }

  /** the title shot, or on the way round the fisher to the play camera */
  _camera(camera, total) {
    if (this.state !== 'rise') {
      const p = this._titlePose();
      camera.position.copy(p.position); camera.lookAt(p.look);
      return;
    }
    const k = smooth(0.2, total, this.u), a = this.from, b = this.end, pivot = this.stood;
    // round the fisher rather than through them: angle, distance and height each on their own
    const polar = (p) => ({ r: Math.hypot(p.x - pivot.x, p.z - pivot.z), a: Math.atan2(p.z - pivot.z, p.x - pivot.x), y: p.y });
    const from = polar(a.position), to = polar(b.position);
    let turn = to.a - from.a;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (Math.abs(turn) > 2.5) turn = Math.abs(turn);              // the side away from the barrel and the crate
    const angle = from.a + turn * k, r = from.r + (to.r - from.r) * k;
    camera.position.set(pivot.x + Math.cos(angle) * r, from.y + (to.y - from.y) * k, pivot.z + Math.sin(angle) * r);
    // the eye finds the fisher first and only at the end moves on to where the play camera looks
    const at = V().copy(this.fisher.root.position); at.y += 0.9;
    camera.lookAt(V().lerpVectors(a.look, at, smooth(0, 0.7, this.u)).lerp(b.look, smooth(total * 0.65, total, this.u)));
  }
}
