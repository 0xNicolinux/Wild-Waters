// The fishing loop (design/game-brief.md "First milestone"): charge and cast, wait, bite, hook, fight the
// line tension, land the fish. Pure state + update, no rendering and no UI: the world is passed in and the
// outcome comes back as events, so it can be tested.
//
//   idle     --press-->            charging
//   charging --release-->          flying
//   flying   --hits water-->       waiting     (hits land: idle)
//   waiting  --after nibbles-->    bite        (press: reel in, idle)
//   bite     --press in window-->  fighting    (too late: idle)
//   fighting --landed-->           caught      (line snaps or goes slack: idle)
//   caught   --press-->            idle

/** every state the loop can be in */
export const STATES = ['idle', 'charging', 'flying', 'waiting', 'bite', 'fighting', 'caught'];

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Picks a species among those that are out at this time.
 * @param {object[]} species src/data/fishing.json species
 * @param {boolean} night
 * @param {() => number} rand 0..1
 */
export function pickSpecies(species, night, rand) {
  const out = species.filter((s) => s.when === 'any' || (s.when === 'night') === night);
  let r = rand() * out.reduce((a, s) => a + s.weight, 0);
  for (const s of out) { r -= s.weight; if (r <= 0) return s; }
  return out[out.length - 1];
}

/** A fish of a species: size is skewed to the small end, length follows weight. */
export function rollFish(s, rand) {
  const t = rand() * rand();
  return { species: s, kg: lerp(s.kg[0], s.kg[1], t), cm: lerp(s.cm[0], s.cm[1], Math.cbrt(t)) };
}

export class Fishing {
  /**
   * @param {object} cfg src/data/fishing.json
   * @param {{groundAt:(x:number,z:number)=>number, waterAt:(x:number,z:number)=>number}} world ground and water surface height
   * @param {() => number} [rand]
   */
  constructor(cfg, world, rand = Math.random) {
    this.cfg = cfg; this.world = world; this.rand = rand;
    this.state = 'idle';
    this.charge = 0; this.tension = 0; this.distance = 0; this.sink = 0; this.pulling = false;
    this.bob = { x: 0, y: 0, z: 0 };
    this.fish = null; this.message = ''; this._msgT = 0; this._t = 0;
    this._vel = { x: 0, y: 0, z: 0 };
  }

  /** true while the player must stand still */
  get busy() { return this.state !== 'idle'; }

  /** water depth at (x,z), positive under the lake surface */
  depthAt(x, z) { return -this.world.groundAt(x, z); }

  /**
   * @param {number} dt seconds
   * @param {{pressed:boolean, held:boolean, released:boolean, wheel:number}} input primary button and wheel (negative = reel)
   * @param {{tip:{x,y,z}, player:{x,z}, yaw:number, night:boolean, rain:number}} ctx
   * @returns {string[]} events: cast, splash, ground, reeled, nibble, bite, hooked, missed, run, snapped, escaped, caught
   */
  update(dt, input, ctx) {
    const ev = [];
    if (this._msgT > 0 && (this._msgT -= dt) <= 0) this.message = '';
    this.sink *= Math.exp(-7 * dt);
    switch (this.state) {
      case 'idle':
        if (input.pressed) { this.state = 'charging'; this.charge = 0; this._t = 0; this.message = ''; }
        break;
      case 'charging':
        // the bar sweeps up and down while held, so full power is a matter of timing
        if (input.released || !input.held) { this._cast(ctx); ev.push('cast'); break; }
        this._t += dt / this.cfg.cast.chargeTime;
        this.charge = 1 - Math.abs((this._t % 2) - 1);
        break;
      case 'flying': this._fly(dt, ev); break;
      case 'waiting': this._wait(dt, input, ctx, ev); break;
      case 'bite':
        this._t -= dt;
        this.sink = this.cfg.bite.biteSink;
        this.bob.y = this.world.waterAt(this.bob.x, this.bob.z) - this.sink;
        if (input.pressed) { this._hook(ctx); ev.push('hooked'); }
        else if (this._t <= 0) { this._end('O peixe levou a isca e foi embora.'); ev.push('missed'); }
        break;
      case 'fighting': this._fight(dt, input, ctx, ev); break;
      case 'caught':
        this._t -= dt;                     // a short delay so a late reeling click does not skip the card
        if (input.pressed && this._t <= 0) { this.state = 'idle'; this.fish = null; }
        break;
    }
    return ev;
  }

  _range([a, b]) { return lerp(a, b, this.rand()); }

  _end(message) {
    this.state = 'idle'; this.fish = null; this.tension = 0; this.sink = 0;
    this.message = message; this._msgT = this.cfg.bite.messageTime;
  }

  _cast(ctx) {
    const c = this.cfg.cast, v = lerp(c.minSpeed, c.maxSpeed, this.charge);
    const h = Math.cos(c.angle) * v;
    Object.assign(this.bob, { x: ctx.tip.x, y: ctx.tip.y, z: ctx.tip.z });
    this._vel = { x: Math.sin(ctx.yaw) * h, y: Math.sin(c.angle) * v, z: Math.cos(ctx.yaw) * h };
    this.state = 'flying';
  }

  _fly(dt, ev) {
    const b = this.bob, v = this._vel;
    v.y -= this.cfg.cast.gravity * dt;
    b.x += v.x * dt; b.y += v.y * dt; b.z += v.z * dt;
    if (this.depthAt(b.x, b.z) > this.cfg.cast.minDepth) {
      const w = this.world.waterAt(b.x, b.z);
      if (b.y <= w) {
        b.y = w;
        this.state = 'waiting';
        this._t = this._range(this.cfg.bite.wait);
        this._nibbles = Math.round(this._range(this.cfg.bite.nibbles));
        ev.push('splash');
      }
    } else if (b.y <= Math.max(this.world.groundAt(b.x, b.z), 0)) {
      this._end('Caiu em terra. Mire na água.'); ev.push('ground');
    }
  }

  _wait(dt, input, ctx, ev) {
    const B = this.cfg.bite;
    this.bob.y = this.world.waterAt(this.bob.x, this.bob.z) - this.sink;
    if (input.pressed) { this._end(''); ev.push('reeled'); return; }
    // fish bite faster in the rain
    this._t -= dt / (ctx.rain > B.rainThreshold ? B.rainWaitScale : 1);
    if (this._t > 0) return;
    if (this._nibbles > 0) {
      this._nibbles--; this._t = this._range(B.nibbleGap);
      this.sink = B.nibbleSink; ev.push('nibble');
    } else {
      this.fish = rollFish(pickSpecies(this.cfg.species, ctx.night, this.rand), this.rand);
      this.state = 'bite'; this._t = B.window; ev.push('bite');
    }
  }

  _hook(ctx) {
    const F = this.cfg.fight;
    const dx = this.bob.x - ctx.player.x, dz = this.bob.z - ctx.player.z;
    this.state = 'fighting';
    this.distance = Math.hypot(dx, dz); this._angle = Math.atan2(dx, dz);
    this.tension = F.startTension; this.stamina = 1;
    this.pulling = true; this._t = this._range(F.pull);
    this._over = 0; this._slack = 0; this._pulse = 0; this._time = 0;
  }

  _fight(dt, input, ctx, ev) {
    const F = this.cfg.fight, s = this.fish.species;
    this._time += dt;
    if (input.wheel < 0) this._pulse = F.wheelPulse;
    const reeling = input.held || this._pulse > 0;
    this._pulse -= dt;
    if ((this._t -= dt) <= 0) {
      this.pulling = !this.pulling;
      // a tired fish runs shorter and rests longer
      this._t = this._range(this.pulling ? F.pull : F.rest) * (this.pulling ? 0.5 + 0.5 * this.stamina : 1.5 - 0.5 * this.stamina);
      if (this.pulling) ev.push('run');
    }
    const power = s.strength * (0.55 + 0.45 * this.stamina);
    let goal;
    if (reeling) goal = this.pulling ? F.reelPullBase + F.reelPullPower * power : F.reelRest;
    else goal = this.pulling ? F.slipPullBase + F.slipPullPower * power : 0;
    this.tension += (goal - this.tension) * (1 - Math.exp(-F.tensionRate * dt));
    if (this.pulling) this.stamina = Math.max(0, this.stamina - F.staminaDrain * dt * (reeling ? 1.5 : 1));

    let step = reeling ? -F.reelSpeed * (this.pulling ? 1 - 0.7 * power : 1) : 0;
    if (this.pulling) step += F.runSpeed * power * (reeling ? 0.4 : 1);
    const a = this._angle + (this.pulling ? Math.sin(this._time * 1.9) * 0.14 : 0);
    let d = Math.min(F.maxLine, Math.max(0, this.distance + step * dt));
    const at = (r) => ({ x: ctx.player.x + Math.sin(a) * r, z: ctx.player.z + Math.cos(a) * r });
    let p = at(d);
    // a running fish cannot climb out of the lake
    if (step > 0 && this.depthAt(p.x, p.z) <= F.shoreDepth) { d = this.distance; p = at(d); }
    this.distance = d;
    this.bob.x = p.x; this.bob.z = p.z;
    this.bob.y = this.world.waterAt(p.x, p.z) - (this.pulling ? 0.09 : 0.03);

    this._over = this.tension >= F.snapAt ? this._over + dt : 0;
    this._slack = this.tension <= F.slackAt ? this._slack + dt : 0;
    if (this._over >= F.snapTime) { this._end('A linha arrebentou!'); ev.push('snapped'); }
    else if (this._slack >= F.slackTime) { this._end('Linha frouxa: o peixe escapou.'); ev.push('escaped'); }
    else if (d <= F.landDistance || (reeling && this.depthAt(p.x, p.z) <= F.shoreDepth)) {
      this.state = 'caught'; this.tension = 0; this._t = this.cfg.bite.cardDelay; ev.push('caught');
    }
  }
}
