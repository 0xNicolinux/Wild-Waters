// The animals about the lake: grazers and runners on land, ducks, turtles and frogs at the water, fish that
// leap and shoals of fry, insects and birds in the air. Pure state + update (no rendering), so it can be
// tested with a fake valley. Values: src/data/fauna.json; drawn by src/render/fauna.js.

const TAU = Math.PI * 2;
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;

export class Fauna {
  /**
   * @param {object} cfg src/data/fauna.json
   * @param {{heightAt:(x:number,z:number)=>number, biome:(x:number,z:number)=>{forest:number,autumn:number,snow:number,meadow:number,beach:number},
   *   free:(x:number,z:number)=>boolean}} world free: nothing built there
   * @param {() => number} [rand]
   */
  constructor(cfg, world, rand = Math.random) {
    this.cfg = cfg; this.world = world; this.rand = rand;
    this.types = Object.keys(cfg).filter((k) => !k.startsWith('_'));
    this.groups = Object.fromEntries(this.types.map((t) => [t, []]));
    this.peers = Object.fromEntries(this.types.map(t => [t, this.types.filter(other =>
      cfg[other].kind === cfg[t].kind && cfg[other].groups > 0)]));
    this._wait = 1;
    this.t = 0;
  }

  _range([a, b]) { return lerp(a, b, this.rand()); }
  _int([a, b]) { return a + Math.floor(this.rand() * (b - a + 1)); }
  _depth(x, z) { return -this.world.heightAt(x, z); }

  /** may an animal of this type stand, swim or hover here */
  fits(type, x, z) {
    const c = this.cfg[type], h = this.world.heightAt(x, z);
    switch (c.kind) {
      case 'walker': {
        if (h < c.y[0] || h > c.y[1] || !this.world.free(x, z)) return false;
        if (c.wet) return true;                     // waders stand in the shallows, whatever grows there
        const b = this.world.biome(x, z);
        if (b.snow > 0.2) return false;
        if (b.beach > 0.4) return c.biomes.includes('beach');
        return c.biomes.some((name) => b[name] > 0.3);
      }
      case 'swimmer': case 'minnow': return -h >= c.depth[0] && -h <= c.depth[1] && this.world.free(x, z);
      case 'frog': return h >= c.y[0] && h <= c.y[1] && this.world.free(x, z);
      case 'flyer': return c.over === 'land' ? h > 0.25 && this.world.biome(x, z).snow < 0.2 : c.over === 'shallows' ? h < 0.1 && h > -2 : h > -2;
      default: return !c.overWater || h < -0.2;
    }
  }

  /** a spot in the ring around the focus where the type fits, or null */
  _spot(type, focus, from) {
    const c = this.cfg[type];
    const gap = this.cfg._spacing?.[c.kind] ?? 0;
    let best = null, bestClearance = -1;
    for (let k = 0; k < 6; k++) {
      // Equal probability per square metre across the ring.
      const a = this.rand() * TAU, r = Math.sqrt(lerp(from ** 2, c.far ** 2, this.rand()));
      const x = focus.x + Math.sin(a) * r, z = focus.z + Math.cos(a) * r;
      if (!this.fits(type, x, z)) continue;
      if (!gap) return { x, z };
      let clearance = Infinity;
      for (const peer of this.peers[type]) {
        for (const g of this.groups[peer]) {
          clearance = Math.min(clearance, (g.x - x) ** 2 + (g.z - z) ** 2);
        }
      }
      if (clearance >= gap ** 2) return { x, z };
      // Narrow shores may have only one viable patch.
      if (clearance > bestClearance) { bestClearance = clearance; best = { x, z }; }
    }
    return best;
  }

  _animal(type, x, z) {
    const c = this.cfg[type];
    return { type, x, z, y: 0, yaw: this.rand() * TAU, pitch: 0, phase: this.rand() * TAU, gait: 0, head: 0, glow: 0,
      size: this._range(c.size), color: c.colors ? Math.floor(this.rand() * c.colors.length) : 0, fear: 0, wait: this.rand() * 3, speed: 0 };
  }

  _spawn(type, focus, from) {
    const c = this.cfg[type], at = this._spot(type, focus, from);
    if (!at) return null;
    const g = { x: at.x, z: at.z, list: [] };
    const n = this._int(c.group);
    if (c.kind === 'flock') {
      Object.assign(g, { angle: this.rand() * TAU, radius: this._range(c.radius), height: this._range(c.height), turn: this.rand() < 0.5 ? -1 : 1 });
      for (let i = 0; i < n; i++) g.list.push(this._animal(type, at.x, at.z));
    } else if (c.kind === 'minnow') {
      Object.assign(g, { yaw: this.rand() * TAU, under: 0.25 + this.rand() * 0.5 });
      for (let i = 0; i < n; i++) g.list.push({ ...this._animal(type, at.x, at.z), side: (this.rand() - 0.5) * 1.1, along: (this.rand() - 0.5) * 1.4 });
    } else {
      for (let i = 0; i < n; i++) {
        let x = at.x + (i ? (this.rand() - 0.5) * 2.5 : 0), z = at.z + (i ? (this.rand() - 0.5) * 2.5 : 0);
        if (!this.fits(type, x, z)) ({ x, z } = at);
        const a = this._animal(type, x, z);
        if (c.kind === 'flyer') Object.assign(a, { hx: x, hz: z, height: this._range(c.height) });
        g.list.push(a);
      }
    }
    return g;
  }

  /**
   * @param {number} dt seconds
   * @param {{focus:{x:number,z:number}, night:boolean, threats:{x:number,z:number}[]}} now
   *   focus: where life is kept (the player); threats: what frightens animals
   * @returns {{x:number,z:number,depth:number,radius:number}[]} splashes made in the water this step
   */
  update(dt, { focus, night, threats }) {
    const first = this.t === 0, splashes = [];
    this.t += dt;
    for (const type of this.types) {
      const c = this.cfg[type], awake = c.when === 'any' || (c.when === 'night') === night;
      let groups = this.groups[type];
      if (c.kind === 'leaper') { if (awake) this._leapers(dt, type, focus, splashes); continue; }
      if (c.groups === 0) {                       // followers move with their leader and leave with it
        this.groups[type] = groups.filter((b) => awake && this.groups.duck.includes(b.mother));
        continue;
      }
      groups = this.groups[type] = groups.filter((g) => awake && g.list.length && Math.hypot(g.x - focus.x, g.z - focus.z) <= c.drop);
      for (let tries = 0; awake && groups.length < c.groups && tries < (first ? c.groups * 3 : 1); tries++) {
        // the first may be close; later ones arrive from further out, so none appears at the feet
        const g = this._spawn(type, focus, first ? c.near : (c.near + c.far) / 2);
        if (g) groups.push(g);
      }
      for (const g of groups) this[`_${c.kind}`](dt, c, g, threats, splashes);
    }
    return splashes;
  }

  /** every animal alive, by type */
  each(f) { for (const type of this.types) for (const g of this.groups[type]) for (const a of g.list) f(a, type); }

  /** where the nearest threat within r is, as the heading away from it; null if none */
  _scare(a, threats, r) {
    let angle = null, best = Infinity;
    const b = this.cfg._behavior;
    for (const q of threats) {
      const dx = a.x - q.x, dz = a.z - q.z, d = dx * dx + dz * dz;
      const radius = q.pace == null ? r : r * lerp(b.calmRadius,b.runRadius,Math.min(1,q.pace/b.runSpeed));
      if (d < radius*radius && d < best) { best = d; angle = Math.atan2(dx, dz); }
    }
    return angle;
  }

  /** turn toward a heading and step ahead if the way is open; otherwise turn about. @returns {boolean} moved */
  _step(dt, type, a, heading, speed, rate) {
    a.yaw += wrap(heading - a.yaw) * Math.min(1, dt * rate);
    const x = a.x + Math.sin(a.yaw) * speed * dt, z = a.z + Math.cos(a.yaw) * speed * dt;
    if (!this.fits(type, x, z)) {
      // Swimmers and small runners turn parallel to the bank before doubling back.
      for (const turn of [1, -1, 2, -2, 3, -3, 4]) {
        const angle = heading + turn * Math.PI / 4;
        const nx = a.x + Math.sin(angle)*speed*dt, nz = a.z + Math.cos(angle)*speed*dt;
        if (!this.fits(type, nx, nz)) continue;
        a.x=nx; a.z=nz; a.goal=a.yaw=angle;
        return true;
      }
      a.goal = a.yaw + Math.PI;
      return false;
    }
    a.x = x; a.z = z;
    return true;
  }

  // Probe both sides of a blocked escape path. A deer can leave its
  // preferred biome while fleeing but must stay on dry, unobstructed ground.
  _escape(dt, c, a) {
    const distance = c.flee.speed * dt;
    const clear = (angle, r) => {
      const x = a.x + Math.sin(angle) * r, z = a.z + Math.cos(angle) * r;
      const y = this.world.heightAt(x, z);
      return y >= c.y[0] && y <= c.y[1] && this.world.free(x, z);
    };
    const turn = wrap(a.goal - a.yaw);
    const facing = a.yaw + turn * Math.min(1, dt * c.flee.turnRate);
    const side = turn < 0 ? -1 : 1;
    for (const offset of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const angle = facing + side * offset * Math.PI / 4;
      if (!clear(angle, distance) || !clear(angle, Math.max(distance, c.flee.probe))) continue;
      a.yaw = angle;
      a.x += Math.sin(angle) * distance;
      a.z += Math.cos(angle) * distance;
      return true;
    }
    return false;
  }

  /** on the ground, along its slope: front and back are `foot` metres from the middle (level: stays upright) */
  _stand(c, a) {
    a.y = this.world.heightAt(a.x, a.z);
    if (c.level) { a.pitch = 0; return; }
    const l = c.foot * a.size, dx = Math.sin(a.yaw) * l, dz = Math.cos(a.yaw) * l;
    const front = this.world.heightAt(a.x + dx, a.z + dz);
    const back = this.world.heightAt(a.x - dx, a.z - dz);
    a.pitch = -Math.atan2(front - back, 2 * l);
    a.y = Math.max(a.y, (front + back) / 2);
  }

  /** the highest ground under a small animal */
  _floor(x, z, r) {
    const w = this.world;
    return Math.max(w.heightAt(x,z), w.heightAt(x+r,z), w.heightAt(x-r,z),
      w.heightAt(x,z+r), w.heightAt(x,z-r));
  }

  _walker(dt, c, g, threats) {
    const b = this.cfg._behavior;
    // Only direct sightings propagate. A frightened pair cannot keep renewing each other's fear.
    for (const a of g.list) a.alarm = this._scare(a, threats, c.flee.radius);
    for (const a of g.list) {
      const away = a.alarm;
      const witness = away === null && g.list.find(o => o.alarm !== null &&
        Math.hypot(a.x-o.x,a.z-o.z) < b.alarmRange);
      a.alert = this._scare(a, threats, c.flee.radius*b.alert) !== null;
      if (away !== null) {
        a.fear = b.memory; a.goal = away;
      } else if (witness) {
        a.fear = Math.max(a.fear,b.alarmTime);
        a.goal = witness.alarm + b.spread * Math.sign((a.x-witness.x)*Math.cos(witness.alarm)-(a.z-witness.z)*Math.sin(witness.alarm));
      }
      a.fear = Math.max(0, a.fear - dt);
      if ((a.wait -= dt) <= 0 && !a.fear) {
        a.walking = this.rand() < 0.45;
        a.goal = a.yaw + (this.rand() - 0.5) * 2.5;
        a.wait = a.walking ? 2 + this.rand() * 4 : 2 + this.rand() * 6;
      }
      const speed = a.fear ? c.flee.speed : a.walking && !a.alert ? c.speed : 0;
      const moved = a.fear && c.motion ? this._escape(dt, c, a)
        : speed > 0 && this._step(dt, a.type, a, a.goal ?? a.yaw, speed, a.fear ? 7 : 2);
      a.speed = moved ? speed : 0;
      if (c.motion) {
        const length = a.fear ? c.motion.runLength : c.motion.walkLength;
        a.phase += TAU * dt * a.speed / (length * a.size);
      } else if (moved) a.phase += dt * c.stride * (a.fear ? 2.2 : 1);
      a.gait += ((moved ? (a.fear ? 1 : 0.55) : 0) - a.gait) * Math.min(1, dt * 6);
      // standing still they graze, looking up now and then
      a.head += ((!moved && !a.fear && !a.alert && Math.sin(this.t * 0.45 + a.size * 40) > -0.2 ? 1 : 0) - a.head) * Math.min(1, dt * 2.5);
      this._stand(c, a);
      a.y += Math.abs(Math.sin(a.phase)) * c.hop * a.gait;
    }
    g.x = g.list[0].x; g.z = g.list[0].z;
  }

  _swimmer(dt, c, g, threats) {
    for (const a of g.list) {
      const away = this._scare(a, threats, c.flee.radius);
      if (away !== null) { a.fear = this.cfg._behavior.memory; a.goal = away; }
      a.fear = Math.max(0, a.fear - dt);
      if ((a.wait -= dt) <= 0 && !a.fear) { a.goal = a.yaw + (this.rand() - 0.5) * 2; a.wait = 2 + this.rand() * 5; }
      a.speed = a.fear ? c.flee.speed : c.speed;
      this._step(dt, a.type, a, a.goal ?? a.yaw, a.speed, a.fear ? 5 : 1);
      a.phase += dt * (3 + a.speed * 6);
      a.gait = 0.5;
      // some go under on their own now and then
      const down = c.dive && (a.fear || (c.plunge && Math.sin(this.t * 0.6 + a.size * 90) > 1 - c.plunge)) ? c.dive : 0;
      a.y += (-down - a.y) * Math.min(1, dt * 4);
    }
    g.x = g.list[0].x; g.z = g.list[0].z;
    if (c.young) this._brood(dt, c.young, g);
  }

  /** the young paddle in a line behind their mother */
  _brood(dt, Y, g) {
    const lead = g.list[0];
    if (!g.young) {
      g.young = Array.from({ length: this._int(Y.count) }, () => this._animal(Y.type, lead.x, lead.z));
      if (g.young.length) this.groups[Y.type].push({ x: lead.x, z: lead.z, list: g.young, mother: g });
    }
    let ahead = lead;
    for (const a of g.young) {
      const tx = ahead.x - Math.sin(ahead.yaw) * Y.gap, tz = ahead.z - Math.cos(ahead.yaw) * Y.gap, k = Math.min(1, dt * (lead.fear ? this.cfg._behavior.duckCatchUp : 3));
      const dx = tx - a.x, dz = tz - a.z;
      if (Math.hypot(dx, dz) > 0.02) a.yaw += wrap(Math.atan2(dx, dz) - a.yaw) * k;
      const water = (x,z) => this.fits(lead.type,x,z);
      if (water(a.x+dx*k,a.z+dz*k)) { a.x += dx*k; a.z += dz*k; }
      else {
        const x = lerp(a.x,ahead.x,k), z = lerp(a.z,ahead.z,k);
        if (water(x,z)) { a.x=x; a.z=z; }
      }
      a.y = 0; a.phase += dt * 9;
      ahead = a;
    }
  }

  /** frogs sit, hop toward the water when someone comes, and float there; they are never taken away in sight */
  _frog(dt, c, g, threats, splashes) {
    for (const a of g.list) {
      if (a.jump === undefined) {
        a.phase += dt * 4;
        a.y = a.afloat ? -c.sink : this._floor(a.x, a.z, c.foot * a.size);
        a.pitch = 0; a.gait = 0;
        a.rest = Math.max(0, (a.rest ?? 0) - dt);
        if (a.afloat || a.rest || this._scare(a, threats, c.flee.radius) === null) continue;
        // away to wherever the water is; on flat ground, simply away
        const away = this._scare(a, threats, c.flee.radius), ground = (yaw) => this.world.heightAt(a.x + Math.sin(yaw) * c.hop, a.z + Math.cos(yaw) * c.hop);
        let low = ground(away) - 0.05;
        a.yaw = away;
        for (let k = 0; k < 8; k++) {
          const yaw = (k / 8) * TAU, h = ground(yaw);
          if (h < low) { low = h; a.yaw = yaw; }
        }
        a.jump = 0; a.from = { x: a.x, z: a.z, y: a.y };
      }
      a.jump = Math.min(1, a.jump + dt * c.flee.speed / c.hop);
      a.x = a.from.x + Math.sin(a.yaw) * c.hop * a.jump; a.z = a.from.z + Math.cos(a.yaw) * c.hop * a.jump;
      const under = this.world.heightAt(a.x, a.z), land = under < 0 ? -c.sink : under;
      a.y = Math.max(Math.min(under, -c.sink), lerp(a.from.y, land, a.jump) + Math.sin(a.jump * Math.PI) * c.arc);
      if (under > 0) a.y = Math.max(a.y, under);
      a.pitch = (a.jump - 0.5) * 1.2; a.gait = 1;
      if (a.jump < 1) continue;
      a.jump = undefined; a.rest = c.rest; a.pitch = 0;
      if (under < 0) { a.afloat = true; a.y = -c.sink; splashes.push({ x: a.x, z: a.z, depth: 0.04, radius: 0.2 }); }
      else a.y = this._floor(a.x, a.z, c.foot * a.size);
    }
  }

  _leapers(dt, type, focus, splashes) {
    const c = this.cfg[type];
    let groups = this.groups[type];
    if ((this._wait -= dt) <= 0) {
      this._wait = this._range(c.every);
      const at = this._spot(type, focus, c.near);
      if (at && this._depth(at.x, at.z) >= c.minDepth) {
        const a = this._animal(type, at.x, at.z);
        Object.assign(a, { jump: 0, from: at, height: this._range(c.height), length: this._range(c.length) });
        groups.push({ x: at.x, z: at.z, list: [a] });
        splashes.push({ x: at.x, z: at.z, depth: 0.05, radius: 0.22 });
      }
    }
    for (const { list: [a] } of groups) {
      a.jump = Math.min(1, a.jump + dt / c.time);
      a.x = a.from.x + Math.sin(a.yaw) * a.length * a.jump; a.z = a.from.z + Math.cos(a.yaw) * a.length * a.jump;
      a.y = Math.sin(a.jump * Math.PI) * a.height - 0.08;
      a.pitch = -Math.atan2(Math.cos(a.jump * Math.PI) * Math.PI * a.height, a.length);
      a.phase += dt * 18; a.gait = 1;
      if (a.jump === 1) splashes.push({ x: a.x, z: a.z, depth: 0.07, radius: 0.3 });
    }
    this.groups[type] = groups.filter((g) => g.list[0].jump < 1);
  }

  _minnow(dt, c, g, threats) {
    const away = this._scare(g, threats, c.flee.radius);
    if (away !== null) { g.fear = 1.5; g.goal = away; }
    g.fear = Math.max(0, (g.fear ?? 0) - dt);
    // they dart and pause, all together
    if ((g.wait = (g.wait ?? 0) - dt) <= 0 && !g.fear) { g.goal = g.yaw + (this.rand() - 0.5) * 3; g.wait = 0.6 + this.rand() * 2.4; g.burst = 1; }
    g.burst = Math.max(0.15, (g.burst ?? 1) - dt * 0.8);
    g.yaw += wrap((g.goal ?? g.yaw) - g.yaw) * Math.min(1, dt * 5);
    const speed = g.fear ? c.flee.speed : c.speed * g.burst * 1.6;
    const x = g.x + Math.sin(g.yaw) * speed * dt, z = g.z + Math.cos(g.yaw) * speed * dt;
    if (this._depth(x, z) >= c.depth[0]) { g.x = x; g.z = z; } else { g.goal = g.yaw + Math.PI; g.wait = 1; }
    const s = Math.sin(g.yaw), co = Math.cos(g.yaw);
    for (const a of g.list) {
      const k = Math.min(1, dt * 4), spread = g.fear ? 1.9 : 1;
      a.x += (g.x + (co * a.side + s * a.along) * spread - a.x) * k;
      a.z += (g.z + (-s * a.side + co * a.along) * spread - a.z) * k;
      a.yaw += wrap(g.yaw + Math.sin(this.t * 3 + a.phase) * 0.2 - a.yaw) * k;
      a.y = -Math.min(g.under, this._depth(a.x, a.z) * 0.6);
      a.phase += dt * (8 + speed * 14); a.gait = 1;
    }
  }

  _flyer(dt, c, g, threats) {
    const b = this.cfg._behavior;
    for (const a of g.list) {
      if ((a.wait -= dt) <= 0) { a.goal = this.rand() * TAU; a.wait = c.dart ? 0.4 + this.rand() * c.dart : 0.3 + this.rand() * 0.8; a.hover = c.dart && this.rand() < 0.45; }
      // never far from home
      const far = Math.hypot(a.x - a.hx, a.z - a.hz) > c.roam;
      const away = far ? null : this._scare(a, threats, b.insectRadius);
      const goal = far ? Math.atan2(a.hx - a.x, a.hz - a.z) : away ?? a.goal ?? a.yaw;
      a.rise = lerp(a.rise ?? 0, away === null ? 0 : b.insectLift, Math.min(1,dt*c.turn));
      a.yaw += wrap(goal - a.yaw) * Math.min(1, dt * c.turn);
      const speed = a.hover && away === null ? 0 : c.speed;
      a.x += Math.sin(a.yaw) * speed * dt; a.z += Math.cos(a.yaw) * speed * dt;
      const ground = Math.max(0, this.world.heightAt(a.x, a.z));
      a.y = ground + a.height + a.rise + Math.sin(this.t * 2.3 + a.size * 30) * c.bob;
      a.phase += dt * c.flap; a.gait = 1;
      a.glow = c.glow ? c.glow * Math.max(0, Math.sin(a.phase)) ** 2 : 0;
    }
  }

  _flock(dt, c, g) {
    g.angle += (dt * c.speed / g.radius) * g.turn;
    const lead = { x: g.x + Math.sin(g.angle) * g.radius, z: g.z + Math.cos(g.angle) * g.radius };
    const yaw = g.angle + g.turn * Math.PI / 2, s = Math.sin(yaw), co = Math.cos(yaw);
    let top = 0;
    top = Math.max(top, this.world.heightAt(lead.x, lead.z));
    g.floor = g.floor === undefined ? top : g.floor + (top - g.floor) * Math.min(1, dt);
    g.list.forEach((a, i) => {
      // a loose V behind the leader
      const rank = Math.ceil(i / 2), wing = i % 2 ? 1 : -1, back = rank * c.gap, side = wing * rank * c.gap * 0.8;
      a.x = lead.x - s * back + co * side; a.z = lead.z - co * back - s * side;
      a.y = Math.max(0, g.floor) + g.height + Math.sin(this.t * 1.3 + a.phase * 0.1) * 0.6;
      a.yaw = yaw;
      // flapping in spells, gliding in between
      const beat = Math.sin(this.t * 0.8 + a.size * 50) > -0.1;
      a.phase += dt * c.flap * (beat ? 1 : 0.12); a.gait = beat ? 1 : 0.15;
    });
  }
}
