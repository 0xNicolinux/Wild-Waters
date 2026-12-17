// Implements design/game-brief.md "Controls" (WASD, mouse orbit camera) for the first milestone.
// The player on foot: walks over the terrain relative to the camera, wades into the shallows, swims on the
// surface where it is deep, jumps and falls; and a third-person orbit camera that follows them and stays above the ground and the water.
// Neither goes through solid things (game/collision.js).
import * as THREE from 'three';

const TAU = Math.PI * 2;
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

/**
 * Player movement. Pure state + update so it can be tested with a fake terrain.
 * @param {{heightAt:(x:number,z:number)=>number}} terrain
 * @param {object} cfg src/data/player.json
 */
export class Player {
  constructor(terrain, cfg, x = 0, z = 0) {
    this.terrain = terrain; this.cfg = cfg;
    this.pos = new THREE.Vector3(x, terrain.heightAt(x, z), z);
    this.vel = new THREE.Vector2();
    this.yaw = 0;               // facing; 0 looks along +z
    this.speed = 0;
    this._step = 0;
    this.vy = 0; this.air = false;      // jumping: vertical speed, and whether the feet are off the ground
    this.swim = false; this.impact = 0; // swimming; downward speed of the last landing
    this.solids = null;         // game/collision.js, set by the game
  }

  /** water depth at (x,z): positive under the lake surface (y = 0) */
  depthAt(x, z) { return -this.terrain.heightAt(x, z); }

  /**
   * @param {number} dt seconds
   * @param {{x:number,z:number}} move wish direction in camera space (x right, z forward), length <= 1
   * @param {boolean} run
   * @param {number} camYaw camera heading
   * @param {boolean} [jump] jump wanted (taken only with the feet on the ground)
   * @returns {boolean} true on a footstep, a stroke or a landing in water (for a ripple)
   */
  update(dt, move, run, camYaw, jump = false) {
    const c = this.cfg;
    const s = Math.sin(camYaw), co = Math.cos(camYaw);
    // camera forward on the ground is (s, co); right is (-co, s)
    let wx = move.z * s - move.x * co, wz = move.z * co + move.x * s;
    const len = Math.hypot(wx, wz);
    if (len > 1) { wx /= len; wz /= len; }
    const top = this.swim ? (run ? c.swimFast : c.swimSpeed) : run ? c.runSpeed : c.walkSpeed;
    // deeper water slows you down
    const d = this.depthAt(this.pos.x, this.pos.z);
    const drag = d > 0 && !this.swim && !this.air ? 1 - c.wadeDrag * Math.min(d / c.maxWadeDepth, 1) : 1;
    const k = 1 - Math.exp(-c.accel * dt);
    this.vel.x += (wx * top * drag - this.vel.x) * k;
    this.vel.y += (wz * top * drag - this.vel.y) * k;
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.y * dt;
    if (this.solids && this.vel.lengthSq() > 1e-4) [nx, nz] = this.solids.move(this.pos.x, this.pos.z, nx, nz, c.radius);
    // from the water or mid-air a wall (the side of the pier) is only passed from above
    if ((this.swim || this.air) && this.terrain.heightAt(nx, nz) > this.pos.y + c.stepUp) {
      nx = this.pos.x; nz = this.pos.z; this.vel.set(0, 0);
    }
    const ground = this.terrain.heightAt(nx, nz), deep = -ground > c.swimDepth;
    // how low the body floats: upright while treading water, flat and higher while swimming
    const sink = c.sinkStill + (c.sinkSwim - c.sinkStill) * Math.min(1, this.vel.length() / c.swimSpeed);
    const floor = deep ? -sink : ground;
    let y = this.pos.y, landed = false;
    if (jump && !this.air) { this.air = true; this.vy = this.swim ? c.climbSpeed : c.jumpSpeed; this.swim = false; }
    // walked off an edge
    else if (!this.air && !this.swim && y - floor > c.stepDown) { this.air = true; this.vy = 0; }
    if (this.air) {
      this.vy -= c.gravity * dt;
      y += this.vy * dt;
      if (y <= floor && this.vy <= 0) { landed = true; this.impact = -this.vy; y = floor; this.vy = 0; this.air = false; this.swim = deep; }
      y = Math.max(y, ground);
    } else {
      this.swim = deep;
      y = deep ? y + (floor - y) * (1 - Math.exp(-6 * dt)) : ground;
    }
    // Drive gait and facing from actual travel after collision resolution.
    const dx = nx - this.pos.x, dz = nz - this.pos.z;
    this.pos.set(nx, y, nz);
    this.speed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
    if (this.speed > 0.15) {
      const want = Math.atan2(dx, dz);
      this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-c.turnRate * dt));
    }
    if (this.air) return false;
    if (landed) return this.depthAt(nx, nz) > 0.02;
    if (this.swim) {
      this._step += dt * (0.3 + this.speed);
      if (this._step > c.rippleEvery * 1.5) { this._step = 0; return true; }
      return false;
    }
    this._step += this.speed * dt;
    if (this._step > c.rippleEvery * (run ? c.runRippleScale : 1)) { this._step = 0; return this.depthAt(nx, nz) > 0.02; }
    return false;
  }
}

/** Orbit camera around the player's head. */
export class FollowCamera {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {{heightAt:(x:number,z:number)=>number}} terrain
   * @param {object} cfg src/data/player.json camera block
   */
  constructor(camera, terrain, cfg) {
    this.camera = camera; this.terrain = terrain; this.cfg = cfg;
    this.yaw = Math.PI; this.pitch = cfg.pitch; this.dist = cfg.distance;
    this.target = new THREE.Vector3();
    this._first = true;
    this.solids = null; this._reach = 1;
  }

  /** @param {[number,number]} look mouse delta px  @param {number} wheel notches */
  update(dt, player, look, wheel) {
    const c = this.cfg;
    this.yaw -= look[0] * c.sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch + look[1] * c.sensitivity * (c.invertY ? -1 : 1), c.minPitch, c.maxPitch);
    this.dist = THREE.MathUtils.clamp(this.dist * Math.pow(1.12, wheel), c.minDistance, c.maxDistance);
    const side = c.shoulder ?? 0;
    const goal = _v.set(player.pos.x - Math.cos(this.yaw) * side, player.pos.y + c.targetHeight, player.pos.z + Math.sin(this.yaw) * side);
    if (this._first) { this.target.copy(goal); this._first = false; }
    else this.target.lerp(goal, 1 - Math.exp(-c.follow * dt));
    // camera sits behind the heading yaw (looking along +yaw)
    const cp = Math.cos(this.pitch);
    const p = this.camera.position.set(
      this.target.x - Math.sin(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z - Math.cos(this.yaw) * cp * this.dist);
    if (this.solids) {
      // in front of whatever stands in the way at once, back out again gently
      const open = Math.max(this.solids.reach(this.target, p), Math.min(1, c.nearest / this.dist));
      this._reach = Math.min(open, this._reach + dt * c.backOff);
      p.lerpVectors(this.target, p, this._reach);
    }
    const floor = Math.max(this.terrain.heightAt(p.x, p.z) + c.clearGround, c.clearWater);
    // held up by the ground, the camera still tilts: it looks up past the player at the sky
    const lift = Math.max(0, floor - p.y);
    p.y += lift;
    this.camera.lookAt(_v.copy(this.target).setY(this.target.y + lift));
  }
}

const _v = new THREE.Vector3();
