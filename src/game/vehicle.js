// Land vehicles (src/data/vehicles.json): how they roll, turn, lie on the ground and are stopped by water, steep
// banks and solid things. Pure: the world is passed in. Requested 2026-12-13: a car, a bicycle and a motorcycle.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

export class Vehicle {
  /** @param {object} def one entry of vehicles.json list @param {object} cfg vehicles.json */
  constructor(def, cfg) {
    this.def = def; this.cfg = cfg; this.id = def.id;
    this.x = def.park.x; this.z = def.park.z; this.yaw = def.park.yaw * Math.PI / 180;
    this.y = 0; this.pitch = 0; this.roll = 0; this.tilt = 0;   // roll: leaning into a turn; tilt: the ground's
    this.speed = 0; this.steer = 0; this.rolled = 0;
    this.pedalled = 0;                                // metres made under the rider's own legs
  }

  /** a point in vehicle space as a world {x, z} */
  point(side, along) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { x: this.x + c * side + s * along, z: this.z - s * side + c * along };
  }

  distance(x, z) { return Math.hypot(x - this.x, z - this.z); }

  /** lies on the ground: height and pitch from under both axles, and with four wheels the side slope too */
  settle(heightAt) {
    const { wheelbase, track = 0 } = this.def;
    const at = (side, along) => { const p = this.point(side, along); return heightAt(p.x, p.z); };
    const half = wheelbase / 2, w = track / 2;                     // +side is the rider's left
    const fl = at(w, half), fr = at(-w, half), bl = at(w, -half), br = at(-w, -half);
    this.y = (fl + fr + bl + br) / 4;
    this.pitch = Math.atan2((fl + fr - bl - br) / 2, wheelbase);
    this.tilt = track ? Math.atan2((fl + bl - fr - br) / 2, track) : 0;
  }

  /**
   * @param {number} dt
   * @param {{forward:number, turn:number}} input each -1..1; turn +1 is to the rider's right
   * @param {{heightAt:(x:number,z:number)=>number, move?:(x:number,z:number,nx:number,nz:number,r:number)=>number[]}} world
   */
  update(dt, input, world) {
    const d = this.def, { forward, turn } = input;
    if (forward > 0) this.speed = toward(this.speed, d.speed * forward, (this.speed < 0 ? d.brake : d.accel) * dt);
    else if (forward < 0) this.speed = toward(this.speed, -d.reverse, (this.speed > 0 ? d.brake : d.accel) * dt);
    else this.speed = toward(this.speed, 0, d.drag * dt);
    this.steer += (turn - this.steer) * (1 - Math.exp(-8 * dt));
    // it only turns while rolling, and backwards the other way
    this.yaw -= this.steer * d.turnRate * clamp(this.speed / d.turnFrom, -1, 1) * dt;
    this.roll = d.lean * this.steer * this.speed;
    const before = this.rolled;
    this._advance(this.speed * dt, world);
    // the legs go the way it is being driven, backwards in reverse; braking or letting go, they stop
    if (forward * (this.rolled - before) > 0) this.pedalled += this.rolled - before;
    this.settle(world.heightAt);
  }

  _advance(step, world) {
    if (!step) return;
    const d = this.def, lead = Math.sign(step) * d.wheelbase / 2;
    const here = this.point(0, lead), there = this.point(0, lead + step);
    const h0 = world.heightAt(here.x, here.z), h1 = world.heightAt(there.x, there.z);
    if (-h1 > this.cfg.maxWade || (h1 - h0) / Math.abs(step) > this.cfg.maxSlope) { this.speed = 0; return; }
    const to = this.point(0, step);
    const [nx, nz] = world.move ? world.move(this.x, this.z, to.x, to.z, d.radius) : [to.x, to.z];
    const made = Math.hypot(nx - this.x, nz - this.z);
    if (made < Math.abs(step) * 0.6) this.speed *= 0.4;                 // ran into something
    this.x = nx; this.z = nz; this.rolled += step;
  }

  /**
   * Where the rider steps down: beside it, on ground that is not water and clear of solids.
   * @returns {{x:number,z:number}|null}
   */
  dismount(world) {
    for (const side of [1, -1]) {
      const p = this.point(side * (this.def.radius + 0.55), 0);
      if (-world.heightAt(p.x, p.z) > this.cfg.maxWade) continue;
      const [x, z] = world.move ? world.move(p.x, p.z, p.x, p.z, 0.4) : [p.x, p.z];
      return { x, z };
    }
    return null;
  }
}

/** the closest of `list` within its own reach of (x, z), or null */
export function nearestVehicle(list, x, z) {
  let best = null, gap = Infinity;
  for (const v of list) {
    const d = v.distance(x, z);
    if (d <= v.def.reach && d < gap) { best = v; gap = d; }
  }
  return best;
}
