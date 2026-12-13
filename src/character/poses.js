// The fisher's animation, written as poses: what every joint does while standing, walking, running, casting,
// fighting a fish, building a camp or sitting. Pure; character/animator.js puts the result on the skeleton.
// Axes (our skeleton rests with identity rotations, facing +z): for a leg or a lowered arm, -x swings forward;
// +x bends a knee; spine +x leans forward; right shoulder goes back with spine -y.

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** carrying the rod, arms down */
const CARRY = {
  LeftArm: [0, 0, -1.2], LeftForeArm: [0, -0.25, 0], RightArm: [0, 0.15, 1.15], RightForeArm: [0, 1.35, 0],
  Spine: [0, 0, 0], Spine1: [0, 0, 0], Head: [0, 0, 0],
  LeftUpLeg: [0, 0, 0], RightUpLeg: [0, 0, 0], LeftLeg: [0, 0, 0], RightLeg: [0, 0, 0], LeftFoot: [0, 0, 0], RightFoot: [0, 0, 0],
};

export const JOINTS = Object.keys(CARRY);

/** both knees bent by k radians; the thighs and feet make up for it so the soles stay flat */
function crouch(p, k) {
  for (const side of ['Left', 'Right']) {
    p[`${side}UpLeg`][0] -= k / 2; p[`${side}Leg`][0] += k; p[`${side}Foot`][0] -= k / 2;
  }
  return -k * k * 0.11;
}

/**
 * @param {object} cfg src/data/animation.json
 * @param {{t:number, phase:number, move:number, run:number, state:string, charge:number, since:number, reeling:boolean, camp:string}} s
 *   t clock; phase of the step cycle; move 0..1 how much it is walking; run 0..1 walk to run;
 *   state of the fishing loop; since: seconds in that state; camp: mode of the camp loop
 * @returns {{joints:Record<string,number[]>, hips:number}} rotations (XYZ euler) and the hips' height offset
 */
export function pose(cfg, s) {
  const p = Object.fromEntries(Object.entries(CARRY).map(([n, v]) => [n, [...v]]));
  let hips = 0;
  const breath = Math.sin(s.t * 1.7);

  if (s.camp === 'building') {
    // bent over the work, hands busy
    const hit = Math.sin(s.t * 9);
    p.Spine[0] = 0.35; p.Spine1[0] = 0.3; p.Head[0] = 0.1;
    hips = crouch(p, 1.0);
    p.LeftArm = [-0.9 - 0.2 * hit, 0, -1.2]; p.RightArm = [-0.9 + 0.35 * hit, 0.15, 1.15];
    p.LeftForeArm = [0, -0.6, 0]; p.RightForeArm = [0, 0.8 + 0.4 * hit, 0];
    return { joints: p, hips };
  }
  if (s.camp === 'sitting' || s.camp === 'choosing') {
    p.Spine1[0] = 0.12 + 0.02 * breath; p.Head[1] = 0.15 * Math.sin(s.t * 0.43);
    p.RightArm = [-0.55, 0.15, 1.15]; p.RightForeArm = [0, 0.75, 0];
    p.LeftArm = [-0.35, 0, -1.2]; p.LeftForeArm = [0, -0.7, 0];
    return { joints: p, hips };
  }

  // standing: breathing and an idle look around
  p.Spine1[0] = 0.025 * breath;
  p.LeftArm[2] += 0.025 * breath; p.RightArm[2] -= 0.015 * breath;
  p.Head[1] = 0.22 * Math.sin(s.t * 0.37) * Math.max(0, Math.sin(s.t * 0.11)) * (1 - s.move);

  if (s.move > 0) {
    const g = (k) => lerp(cfg.walk[k], cfg.run[k], s.run) * s.move;
    const sin = Math.sin(s.phase), cos = Math.cos(s.phase);
    for (const [side, dir] of [['Left', 1], ['Right', -1]]) {
      const thigh = -g('thigh') * sin * dir;
      const knee = g('knee') * Math.max(0, cos * dir) + 0.08 * s.move;           // bends while it swings forward
      p[`${side}UpLeg`][0] = thigh; p[`${side}Leg`][0] = knee; p[`${side}Foot`][0] = -(thigh + knee) * 0.5;
    }
    p.LeftArm[0] = g('arm') * sin;
    p.RightArm[0] = -g('arm') * sin * 0.3;                                       // the rod hand stays steady
    p.LeftForeArm[1] = -0.25 - s.run * s.move * 1.1;
    p.Spine[0] = g('lean');
    p.Spine1[1] = g('twist') * sin;
    p.Head[0] = -g('lean') * 0.5;
    hips = g('bob') * (Math.abs(cos) - 0.6);
  }

  if (s.state === 'charging') {
    // the rod goes back over the shoulder, the body turns with it
    const c = 0.35 + 0.65 * s.charge;
    p.RightArm = [0.7 * c, 0.15, lerp(1.15, 0.25, c)]; p.RightForeArm = [0, 1.35 + 0.5 * c, 0];
    p.LeftArm = [-0.7 * c, -0.3 * c, -1.15]; p.LeftForeArm = [0, -0.25 - 0.7 * c, 0];
    p.Spine1 = [-0.14 * c, -0.45 * c, 0]; p.Head[1] = 0.3 * c;
    p.LeftUpLeg[0] = -0.22 * c; p.RightUpLeg[0] = 0.2 * c;
  } else if (s.state === 'flying' || (s.state === 'waiting' && s.since < cfg.castTime)) {
    // thrown forward, then settling
    const k = s.state === 'flying' ? 1 : 1 - clamp01(s.since / cfg.castTime);
    p.RightArm = [-1.05 * k - 0.3, 0.15, 1.05]; p.RightForeArm = [0, lerp(1.0, 0.35, k), 0];
    p.LeftArm = [0.35 * k - 0.3, -0.3, -1.1]; p.LeftForeArm = [0, -0.8, 0];
    p.Spine1 = [0.26 * k, 0.28 * k, 0];
    p.LeftUpLeg[0] = -0.3 * k; p.LeftLeg[0] = 0.25 * k;
  } else if (s.state === 'waiting' || s.state === 'bite') {
    p.RightArm = [-0.35, 0.15, 1.1]; p.RightForeArm = [0, 1.05, 0];
    p.LeftArm = [-0.55, -0.35, -1.05]; p.LeftForeArm = [0, -1.0, 0];
    if (s.state === 'bite') { p.RightArm[0] = -0.1 + 0.12 * Math.sin(s.t * 34); p.Spine1[0] = -0.06; hips = crouch(p, 0.3); }
  } else if (s.state === 'minigame') {
    // leaning against the fish; the left hand cranks the reel while the button is held
    const crank = s.reeling ? s.t * 13 : 0, pull = Math.sin(s.t * 3.1);
    p.Spine = [-0.1, 0, 0]; p.Spine1 = [-0.14 - 0.05 * pull, -0.12, 0.03 * pull];
    p.RightArm = [-0.5 + 0.08 * pull, 0.15, 0.95]; p.RightForeArm = [0, 1.25, 0];
    p.LeftArm = [-0.75 + 0.18 * Math.sin(crank), -0.45, -1.0 + 0.12 * Math.cos(crank)]; p.LeftForeArm = [0, -1.15, 0];
    hips = crouch(p, 0.42);
    p.LeftUpLeg[0] -= 0.2; p.RightUpLeg[0] += 0.15;
  } else if (s.state === 'caught') {
    // shows off the catch, with a little hop at first
    const hop = s.since < 1.2 ? Math.abs(Math.sin(s.since * 8)) * (1 - s.since / 1.2) : 0;
    p.LeftArm = [-0.3, 0, 0.55]; p.LeftForeArm = [0, -0.9, 0];
    p.RightArm = [-0.25, 0.15, 1.0]; p.RightForeArm = [0, 1.0, 0];
    p.Spine1[0] = -0.08; p.Head[0] = -0.12;
    hips = 0.09 * hop;
  }
  return { joints: p, hips };
}
