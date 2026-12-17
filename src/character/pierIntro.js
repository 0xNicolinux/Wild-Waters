// Camera path and the local frame for the styled fisher on the pier.
import * as THREE from 'three';
const V = () => new THREE.Vector3();
const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export class PierIntro {
  /** The pose is applied by styledPlayer.opening after the camera advances. */
  constructor({ pier, cfg }) {
    this.cfg = cfg;
    this.root = new THREE.Group();
    this.seat = V().set(pier.x1 - cfg.seatBack, pier.y, pier.z);
    this.stood = V().set(pier.x1 - cfg.standBack, pier.y, pier.z);
    /** 'sit' behind the menu, 'rise' after play, null once the game has the fisher */
    this.state = 'sit';
    this.t = 0; this.u = 0; this.done = null; this.end = null;
    this.root.position.copy(this.seat);
    this.root.rotation.set(0, Math.PI / 2, 0);                // facing the lake (+x)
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

  /** Advance the title camera and player transform while active. */
  update(dt, camera) {
    this.t += dt;
    const c = this.cfg.rise, total = c.swing + c.kneel + c.stand;
    if (this.state === 'rise') this.u += dt;
    const u = this.u, root = this.root;
    // turning round on the seat of the trousers while the legs come up onto the planks
    const swing = smooth(0, c.swing, u);
    root.position.lerpVectors(this.seat, this.stood, smooth(c.swing * 0.3, c.swing + c.kneel, u));
    const yaw = this.state === 'rise' ? Math.PI / 2 + Math.PI * swing : Math.PI / 2;
    root.rotation.y = yaw;
    this._camera(camera, total);
    if (this.state === 'rise' && u >= total) {
      this.state = null;
      this.done?.();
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
    const at = V().copy(this.root.position); at.y += 0.9;
    camera.lookAt(V().lerpVectors(a.look, at, smooth(0, 0.7, this.u)).lerp(b.look, smooth(total * 0.65, total, this.u)));
  }
}
