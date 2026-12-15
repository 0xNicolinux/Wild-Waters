// Where the hands, the rod and the body should be at each moment of fishing (src/data/rodPose.json). Pure.

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => ({
  grip: a.grip.map((v, i) => lerp(v, b.grip[i], t)), dir: a.dir.map((v, i) => lerp(v, b.dir[i], t)),
  left: b.left, twist: lerp(a.twist, b.twist, t), lean: lerp(a.lean, b.lean, t), stance: lerp(a.stance, b.stance, t), crouch: lerp(a.crouch, b.crouch, t),
});

/**
 * @param {object} cfg src/data/rodPose.json
 * @param {{t:number, state:string, charge:number, since:number, cast:number, reeling:boolean}} s
 *   t clock; since: seconds in this state; cast: seconds since the rod was swung forward
 * @returns {{grip:number[], dir:number[], left:number[]|null, along:number|null, twist:number, lean:number, stance:number, crouch:number, stiff:number}}
 *   left: where the left hand goes, in body space; stiff: spring strength to follow with
 */
export function rodPose(cfg, s) {
  let p, stiff = cfg.spring, cranking = false;
  if (s.state === 'charging') p = mix(cfg.ready, cfg.back, 0.4 + 0.6 * s.charge);
  else if (s.state === 'flying' || (s.state === 'waiting' && s.cast < cfg.releaseTime)) {
    p = s.cast < cfg.releaseTime ? cfg.release : mix(cfg.release, cfg.wait, 0.45);
    stiff = cfg.throwSpring;
  } else if (s.state === 'waiting') p = cfg.wait;
  else if (s.state === 'bite') p = cfg.bite;
  else if (s.state === 'minigame') { p = cfg.fight; cranking = s.reeling; }
  else p = cfg.caught;

  const grip = [...p.grip], len = Math.hypot(...p.dir), dir = p.dir.map((v) => v / len);
  let { lean, twist, crouch } = p;
  const breath = Math.sin(s.t * 1.7);
  if (s.state === 'waiting') {
    // Let the ribs and elbows breathe while the gaze stays on the float.
    const settle = Math.sin(s.t * .93);
    twist += .035 * settle;
    lean += .016 * breath;
    grip[0] += .012 * settle;
    dir[1] += .014 * Math.sin(s.t * 1.7 - .45);
  }
  grip[1] += 0.008 * breath;
  if (s.state === 'bite') { const jerk = Math.sin(s.since * 34) * Math.exp(-s.since * 4); grip[1] += 0.025 * jerk; dir[1] += 0.08 * jerk; }
  if (s.state === 'minigame') { const pull = Math.sin(s.t * 3.1); grip[2] -= 0.04 * pull; dir[1] += 0.1 * pull; lean -= 0.06 * pull; twist += 0.05 * pull; crouch += (cfg.pullCrouch ?? 0) * Math.max(0, pull); }

  let left = null;
  if (cranking) {
    const r = cfg.reel, a = s.t * r.speed;
    left = grip.map((v, i) => v + dir[i] * r.along + r.out[i]);
    left[1] += Math.sin(a) * r.radius; left[2] += Math.cos(a) * r.radius;
  } else if (p.left !== null) left = grip.map((v, i) => v + dir[i] * p.left);
  return { grip, dir, left, along: cranking ? null : p.left, twist, lean, stance: p.stance, crouch, stiff };
}
