// The fishing loop (design/game-brief.md stages): charge and cast, wait, bite, hook, play the catch minigame
// (minigame.js), show the fish. Pure state + update, no rendering and no UI: the world is passed in and the
// outcome comes back as events, so it can be tested.
//
//   idle     --press-->            charging
//   charging --release-->          flying
//   flying   --hits water-->       waiting     (hits land: idle)
//   waiting  --after nibbles-->    bite        (press: reel in, idle)
//   bite     --press in window-->  minigame    (too late: idle)
//   minigame --meter full-->       caught      (meter empty: idle)
//   caught   --press-->            idle
import { Minigame } from './minigame.js';

/** every state the loop can be in */
export const STATES = ['idle', 'charging', 'flying', 'waiting', 'bite', 'minigame', 'caught'];

const lerp = (a, b, t) => a + (b - a) * t;

/** steps above common (fishing.json species rarity) */
const RARITY = { Comum: 0, Incomum: 1, Raro: 2, 'Lendário': 3 };

/** spawn weight of a species with this bait on the hook (src/data/baits.json): a better bait favours the rare */
export function speciesWeight(s, bait) {
  return s.weight * (bait ? (bait.likes[s.id] ?? bait.other) * (bait.rarityBoost ?? 1) ** (RARITY[s.rarity] ?? 0) : 1);
}

/**
 * Picks a species among those that are out at this time, here.
 * @param {object[]} species src/data/fishing.json species
 * @param {boolean} night
 * @param {() => number} rand 0..1
 * @param {string} [region] region id; species with a `region` only come out there
 * @param {{likes:Record<string,number>, other:number}} [bait] what is on the hook
 */
export function pickSpecies(species, night, rand, region, bait) {
  const out = species.filter((s) => (s.when === 'any' || (s.when === 'night') === night) && (!s.region || s.region === region));
  let r = rand() * out.reduce((a, s) => a + speciesWeight(s, bait), 0);
  for (const s of out) { const w = speciesWeight(s, bait); r -= w; if (w > 0 && r <= 0) return s; }
  return out[out.length - 1];
}

/**
 * A fish of a species: size is skewed to the small end, length follows weight.
 * @param {number} [bonus] 0..1 added to the size factor (far from the shore, high level)
 */
export function rollFish(s, rand, bonus = 0) {
  const t = Math.min(1, rand() * rand() + bonus);
  return { species: s, size: t, kg: lerp(s.kg[0], s.kg[1], t), cm: lerp(s.cm[0], s.cm[1], Math.cbrt(t)) };
}

/** how big it is for its kind, 0..3, from the size factor */
export function qualityOf(size, cuts) {
  return cuts.filter((c) => size >= c).length;
}

/**
 * What this one fish is like on the line: heavier is harder and longer.
 * @param {object} cfg fishing.json fight
 * @returns {{difficulty:number, stamina:number, heft:number, weightClass:number}} heft: 0.6..1.6, for how hard it jolts
 */
export function fightOf(cfg, species, kg, size) {
  const raw = species.difficulty * lerp(...cfg.sizeScale, size) + Math.min(cfg.kgMax, cfg.perKg * kg);
  const difficulty = Math.min(cfg.max, Math.max(cfg.min, raw));
  return {
    difficulty,
    stamina: 1 + cfg.stamina * Math.log2(1 + kg),
    heft: 0.6 + difficulty / 100,
    weightClass: cfg.classes.filter((from) => difficulty >= from).length - 1,
  };
}

export class Fishing {
  /**
   * @param {object} cfg src/data/fishing.json
   * @param {{groundAt:(x:number,z:number)=>number, waterAt:(x:number,z:number)=>number, regionAt?:(x:number,z:number)=>string,
   *   schoolAt?:(x:number,z:number,r:number)=>(object|null)}} world ground and water surface height, region id, species swimming there
   * @param {() => number} [rand]
   * @param {() => number} [fightRand] independent of ambient effects and bubbles
   */
  constructor(cfg, world, rand = Math.random, fightRand = rand) {
    this.fightRand = fightRand;
    this.cfg = cfg; this.world = world; this.rand = rand;
    this.state = 'idle';
    this.charge = 0; this.distance = 0; this.sink = 0; this.reeling = false; this.game = null;
    this.xp = 0; this.chests = 0; this.caughtIds = new Set();     // the game restores these from the save
    this.rod = null;                  // src/data/shop.json rod in hand
    this.bait = null;                 // set by the game before a cast (src/data/baits.json entry)
    this.bubbles = null; this._bubbleT = cfg.bubbles.gap[0];
    this.bob = { x: 0, y: 0, z: 0 };
    this.fish = null; this.message = ''; this._msgT = 0; this._t = 0;
    this._vel = { x: 0, y: 0, z: 0 };
  }

  /** true while the player must stand still */
  get busy() { return this.state !== 'idle'; }

  /** fishing level, 0..10 */
  get level() { return this.cfg.levels.filter((x) => this.xp >= x).length; }

  /** metres from (x,z) to the nearest dry ground, capped */
  shoreDistance(x, z) {
    const max = this.cfg.quality.farShore;
    for (let r = 1; r < max; r++) {
      for (let a = 0; a < 12; a++) {
        if (this.depthAt(x + Math.sin((a * Math.PI) / 6) * r, z + Math.cos((a * Math.PI) / 6) * r) <= 0) return r;
      }
    }
    return max;
  }

  /** water depth at (x,z), positive under the lake surface */
  depthAt(x, z) { return -this.world.groundAt(x, z); }

  /**
   * @param {number} dt seconds
   * @param {{pressed:boolean, held:boolean, released:boolean, edges?:{age:number,held:boolean}[], wheel:number}} input primary button and wheel (negative = reel)
   * @param {{tip:{x,y,z}, player:{x,z}, yaw:number, night:boolean, rain:number}} ctx
   * @returns {string[]} events: cast, splash, ground, reeled, approach, nibble, bite, hooked, missed, run, chest, escaped, caught
   */
  update(dt, input, ctx) {
    const ev = [];
    if (this._msgT > 0 && (this._msgT -= dt) <= 0) this.message = '';
    this.sink *= Math.exp(-7 * dt);
    this._bubble(dt, ctx);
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
      case 'minigame': this._play(dt, input, ctx, ev); break;
      case 'caught':
        this._t -= dt;                     // a short delay so a late reeling click does not skip the card
        if (input.pressed && this._t <= 0) { this.state = 'idle'; this.fish = null; }
        break;
    }
    return ev;
  }

  _range([a, b]) { return lerp(a, b, this.rand()); }

  _end(message) {
    this.state = 'idle'; this.fish = null; this.game = null; this.sink = 0;
    this.message = message; this._msgT = this.cfg.bite.messageTime;
  }

  _cast(ctx) {
    // the charge picks where the float lands (metres from the player); solve the arc's speed to get there
    const c = this.cfg.cast, d = lerp(c.minDistance, c.maxDistance + c.distancePerLevel * this.level + (this.rod?.castBonus ?? 0), this.charge);
    const along = (ctx.tip.x - ctx.player.x) * Math.sin(ctx.yaw) + (ctx.tip.z - ctx.player.z) * Math.cos(ctx.yaw);
    const r = Math.max(1, d - along);                 // the rod tip may be ahead of or behind the player
    const height = Math.max(0, ctx.tip.y - this.world.waterAt(ctx.player.x, ctx.player.z));
    const v = Math.sqrt((c.gravity * r * r) / (2 * Math.cos(c.angle) ** 2 * (height + r * Math.tan(c.angle))));
    const h = Math.cos(c.angle) * v;
    Object.assign(this.bob, { x: ctx.tip.x, y: ctx.tip.y, z: ctx.tip.z });
    this._vel = { x: Math.sin(ctx.yaw) * h, y: Math.sin(c.angle) * v, z: Math.cos(ctx.yaw) * h };
    this.state = 'flying';
  }

  /** the species of a school under the float that would take this bait, or null */
  _school() {
    const s = this.world.schoolAt?.(this.bob.x, this.bob.z, this.cfg.school.radius) ?? null;
    return s && speciesWeight(s, this.bait) > 0 ? s : null;
  }

  /** what is about to take the float */
  _pick(ctx) {
    const Q = this.cfg.quality;
    const bonus = (Q.shoreBonus * this.shoreDistance(this.bob.x, this.bob.z)) / Q.farShore + Q.levelBonus * this.level + (this.bait?.sizeBonus ?? 0);
    const school = this._school();
    const species = school && this.rand() < this.cfg.school.chance ? school
      : pickSpecies(this.cfg.species, ctx.night, this.rand, this.world.regionAt?.(this.bob.x, this.bob.z), this.bait);
    return rollFish(species, this.rand, bonus);
  }

  /** 0 = out of sight, 1 = at the float: how close the fish that will bite has come */
  get approach() {
    if (this.state === 'waiting' && this.nibbling) return 1;
    return this.state === 'waiting' && this.fish ? Math.max(0, Math.min(1, 1 - this._t / this.cfg.bite.approach)) : 0;
  }

  /** now and then a patch of bubbles shows up in front of the player: fish bite much faster there */
  _bubble(dt, ctx) {
    const B = this.cfg.bubbles;
    if ((this._bubbleT -= dt) > 0) return;
    if (this.bubbles) { this.bubbles = null; this._bubbleT = this._range(B.gap); return; }
    const a = ctx.yaw + (this.rand() * 2 - 1) * B.spread, r = this._range(B.distance);
    const x = ctx.player.x + Math.sin(a) * r, z = ctx.player.z + Math.cos(a) * r;
    if (this.depthAt(x, z) > B.minDepth) { this.bubbles = { x, z }; this._bubbleT = B.life; }
    else this._bubbleT = 1;                        // land there: try again soon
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
        const B = this.cfg.bite;
        this._t = Math.max(B.minWait, this._range(B.wait) - B.waitPerLevel * this.level) * (this.bait?.waitScale ?? 1);
        if (this.bubbles && Math.hypot(b.x - this.bubbles.x, b.z - this.bubbles.z) <= this.cfg.bubbles.radius) this._t /= this.cfg.bubbles.speedup;
        this._schoolBonus = !!this._school();
        if (this._schoolBonus) this._t /= this.cfg.school.speedup;
        this._nibbles = Math.round(this._range(this.cfg.bite.nibbles));
        this.fish = null; this.nibbling = false;
        // the wait is until the fish shows; then it takes its whole time coming up, so it is seen
        this._t += B.approach;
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
    // If the school flees, only the remaining search loses the bonus.
    // Once a fish is swimming in, keep that individual and its approach time.
    if (this._schoolBonus && !this.fish && !this._school()) {
      this._t = B.approach + Math.max(0, this._t - B.approach) * this.cfg.school.speedup;
      this._schoolBonus = false;
    }
    // fish bite faster in the rain
    this._t -= dt / (ctx.rain > B.rainThreshold ? B.rainWaitScale : 1);
    // the fish is settled a little before it arrives, so it can be seen swimming up
    if (!this.fish && this._t <= B.approach) { this.fish = this._pick(ctx); ev.push('approach'); }
    if (this._t > 0) return;
    if (this._nibbles > 0) {
      this._nibbles--; this.nibbling = true; this._t = this._range(B.nibbleGap);
      this.sink = B.nibbleSink; ev.push('nibble');
    } else {
      this.fish ??= this._pick(ctx);
      this.state = 'bite'; this._t = B.window; ev.push('bite');
    }
  }

  _hook(ctx) {
    const dx = this.bob.x - ctx.player.x, dz = this.bob.z - ctx.player.z;
    this.state = 'minigame';
    this.distance = Math.hypot(dx, dz); this._angle = Math.atan2(dx, dz); this._from = this.distance;
    const mg = this.cfg.minigame, f = this.fish;
    Object.assign(f, fightOf(this.cfg.fight, f.species, f.kg, f.size));
    this.game = new Minigame({ ...mg, barSize: mg.barSize + (this.rod?.barBonus ?? 0), gain: mg.gain / f.stamina },
      { ...f.species, difficulty: f.difficulty }, this.level, this.fightRand);
  }

  _play(dt, input, ctx, ev) {
    const g = this.game;
    this.reeling = input.held;
    ev.push(...g.update(dt, input.held, input.edges));
    // the float comes in as the meter fills, but never leaves the water
    const t = Math.max(0, (g.progress - this.cfg.minigame.startProgress) / (1 - this.cfg.minigame.startProgress));
    const d = lerp(this._from, Math.min(this._from, this.cfg.minigame.landDistance), t);
    const a = this._angle + Math.sin(g.time * 1.9) * 0.1;
    const x = ctx.player.x + Math.sin(a) * d, z = ctx.player.z + Math.cos(a) * d;
    if (this.depthAt(x, z) > this.cfg.cast.minDepth) { this.distance = d; this.bob.x = x; this.bob.z = z; }
    this.bob.y = this.world.waterAt(this.bob.x, this.bob.z) - 0.04 - Math.min(0.08, Math.abs(g.fishVel) * 0.2);

    if (g.result === 'escaped') { this._end('O peixe escapou.'); ev.push('escaped'); }
    else if (g.result === 'caught') { this._land(); ev.push('caught'); }
  }

  _land() {
    const f = this.fish, s = f.species, g = this.game, X = this.cfg.xp, before = this.level;
    f.perfect = g.perfect;
    f.quality = qualityOf(f.size, this.cfg.quality.cuts);
    f.first = !this.caughtIds.has(s.id);
    this.caughtIds.add(s.id);
    f.chest = g.gotChest;
    if (f.chest) this.chests++;
    // the harder the fight, the more it teaches; a clean one more still
    this.xp += Math.round(((f.quality + 1) * X.perTier + f.difficulty / X.difficultyDivisor) * (g.perfect ? X.perfect : 1));
    f.levelUp = this.level > before ? this.level : 0;
    this.state = 'caught'; this.game = null; this._t = this.cfg.bite.cardDelay;
  }
}
