// The fisher's own motion, written for our skeleton (no captured clips): standing, walking, running, in the air,
// kneeling and swimming. Pure: each function returns joint rotations (XYZ euler, radians, our identity-rest T
// skeleton facing +z), a hips offset (metres, x and y) and, when standing on something, where each ankle goes in
// body space (metres: +x left, +z ahead, y over the ground) with the sole's pitch (+ toes up). The animator turns
// the feet into leg IK. Tuning: src/data/animation.json "motion".
//
// Axes: a leg or a lowered arm swings forward with -x; +x bends a knee; spine +x leans forward; +y turns left;
// an arm hangs with z -1.5 (left) / +1.5 (right); a left forearm bends forward with -y, a right one with +y.

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);
const frac = (v) => v - Math.floor(v);

/** all joints a pose may set */
export const BODY = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder',
  'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];

const blank = () => Object.fromEntries(BODY.map((n) => [n, [0, 0, 0]]));

/**
 * Mixes two poses (rotations, hips and feet); feet only if both have them.
 * @returns {{rot:object, hips:number[], feet:Array|null}}
 */
export function mixPose(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const rot = {};
  for (const n of BODY) rot[n] = a.rot[n].map((v, i) => lerp(v, b.rot[n][i], t));
  const feet = a.feet && b.feet ? a.feet.map((f, i) => f.map((v, k) => lerp(v, b.feet[i][k], t))) : (t < 0.5 ? a.feet : b.feet);
  return { rot, hips: [lerp(a.hips[0], b.hips[0], t), lerp(a.hips[1], b.hips[1], t)], feet };
}

/** arms hanging, elbows soft; the swing (+ = left arm forward) and how bent the elbows are */
function arms(r, c, swing, elbow, flare = 0) {
  r.LeftArm = [-swing, 0, -c.armDown + flare];
  r.RightArm = [swing, 0, c.armDown - flare];
  // the elbow bends more as the arm comes forward
  r.LeftForeArm = [0, -(elbow + c.elbowSwing * Math.max(0, swing)), 0];
  r.RightForeArm = [0, elbow + c.elbowSwing * Math.max(0, -swing), 0];
  r.LeftHand = [0, 0, -0.12]; r.RightHand = [0, 0, 0.12];
}

/**
 * Standing still: breathing, the weight drifting from foot to foot, the head looking about.
 * @param {object} c animation.json motion
 * @param {number} t clock, seconds
 * @param {{hipW:number, leg:number}} b body measures (measure())
 */
export function idlePose(c, t, b) {
  const i = c.idle, r = blank();
  const breath = Math.sin(TAU * t / i.breath), shift = Math.sin(TAU * t / i.shift);
  r.Hips = [0.02, 0.04 * Math.sin(TAU * t / (i.shift * 1.7)), i.roll * shift];
  r.Spine = [0.01, 0, -i.roll * shift * 0.6];
  r.Spine1 = [0.012 * breath, 0, 0];
  r.Spine2 = [0.018 * breath, 0, -i.roll * shift * 0.3];
  r.LeftShoulder = [0, 0, 0.012 * breath]; r.RightShoulder = [0, 0, -0.012 * breath];
  // a slow look about: two slow waves, so it does not repeat in an obvious way
  const look = Math.sin(t * 0.31) * Math.sin(t * 0.113 + 1);
  r.Neck = [0.03, look * 0.12, 0]; r.Head = [0.02 - 0.01 * breath, look * 0.22, 0];
  arms(r, c, 0.04 + 0.01 * breath, i.elbow);
  // The arms counter the weight shift, with a short delay at the wrists.
  const trail = Math.sin(TAU * t / i.shift - .5);
  r.LeftArm[0] += .045 * shift;
  r.RightArm[0] -= .045 * shift;
  r.LeftForeArm[1] -= .032 * breath;
  r.RightForeArm[1] += .032 * Math.sin(TAU * t / i.breath - .55);
  r.LeftHand[1] = r.RightHand[1] = .046 * trail;
  const w = b.hipW * i.width;
  return {
    rot: r,
    hips: [i.sway * shift, -i.knees * b.leg],
    feet: [[w, 0, 0.035, 0, 0], [-w, 0, -0.02, 0, 0]],  // [x, y, z, sole pitch, 1 when held to the ground]
  };
}

/** Full strides per second for this speed, walking (run 0) to running (run 1), for this leg length */
export function cadence(c, speed, run, leg) {
  const f = lerp(c.walk.freq[0] + c.walk.freq[1] * speed, c.run.freq[0] + c.run.freq[1] * speed, run);
  return f * Math.pow(c.refLeg / leg, 0.8);
}

/**
 * Walking and running: feet planted on the ground while it slides back under the body, lifted and carried
 * forward on a curve; hips bobbing, swaying over the standing foot, turning and dipping with the legs; the chest
 * turning against the hips; arms swinging against the legs.
 * @param {object} c animation.json motion
 * @param {{phase:number, speed:number, run:number, lean:number}} s phase 0..1 of the stride (cycles);
 *   speed m/s; run 0 walk .. 1 run; lean extra forward lean (accelerating)
 * @param {{hipW:number, leg:number, ankle:number, hipJoint:number, foot:number}} b body measures
 */
export function gaitPose(c, s, b) {
  const p = {};
  for (const k of Object.keys(c.walk)) p[k] = Array.isArray(c.walk[k]) ? c.walk[k] : lerp(c.walk[k], c.run[k], s.run);
  const scale = b.leg / c.refLeg;
  const f = cadence(c, s.speed, s.run, b.leg);
  const L = s.speed / Math.max(f, 1e-3);                  // ground covered by one full cycle (two steps)
  const reach = L * p.duty;                                // how far a foot travels under the body while down
  const r = blank(), ph = s.phase, mid = ph - p.duty / 2;
  const energy = smooth(clamp(s.speed / 1.35, 0, 1));
  const feet = [0, 0.5].map((off, i) => {
    const u = frac(ph + off), side = i === 0 ? 1 : -1;
    let z, pitch, lift = 0, arc = 0, held = 0;
    if (u < p.duty) {
      const k = u / p.duty;
      z = reach * (0.5 - k);
      held = 1;
      // Settle on the heel, load the sole, then roll off the ball of the foot.
      pitch = p.heel * (1 - smooth(clamp(k / 0.22, 0, 1))) - p.toeOff * smooth(clamp((k - 0.55) / 0.45, 0, 1));
    } else {
      const k = (u - p.duty) / (1 - p.duty), edge = k * (1 - k);
      arc = 16 * edge * edge;
      // The heel folds up first. Match the ground velocity on both sides of
      // the swing so the boot is already moving back when it touches down.
      const swing = smooth(k - p.kick * 0.12 * arc);
      const sweep = edge * (1 - 2 * k) * Math.pow(1 - 4 * edge, 2);
      z = reach * (swing - 0.5) - L * (1 - p.duty) * sweep;
      const heel = 45.5625 * edge * edge * (1 - k) * (1 - k); // peaks at one third
      // Add clearance while extending at both ends of the swing.
      const clearance = 4 * edge * edge * Math.pow(1 - 4 * edge, 4);
      lift = scale * (p.lift * arc + p.kickLift * heel) + L * (1 - p.duty) * clearance;
      const extension = smooth(clamp((k - 0.60) / 0.30, 0, 1)) * (1 - smooth(clamp((k - 0.90) / 0.10, 0, 1)));
      lift += 0.04 * scale * s.run * extension;
      pitch = lerp(-p.toeOff, p.heel, smooth(clamp((k - 0.08) / 0.74, 0, 1))) - p.kick * 0.25 * heel;
    }
    pitch *= energy;
    // Ankle height must account for the heel or toe below it as the boot rolls.
    const y = lift * energy + b.foot * (pitch < 0 ? -0.94 : 0.40) * Math.sin(pitch);
    const width = p.width + 0.12 * arc * energy;
    return [side * b.hipW * width, y, z + p.ahead * scale * energy, pitch, held];
  });
  // Shift weight over the supporting leg. Walking rises over a planted foot,
  // running compresses there and rises in flight.
  const half = reach / 2 * c.reachEase, legReach = b.leg * 0.985;
  const top = Math.sqrt(Math.max(legReach * legReach - half * half, 0.25 * legReach * legReach));
  const drop = Math.min(0, top - (b.hipJoint - b.ankle));
  // A little phase lead compensates for the animator's smoothing. Carry the
  // bounce through the jog instead of cancelling it as the sign changes.
  const beat = TAU * 2 * mid + 0.68;
  const jog = Math.sin(s.run * Math.PI);
  const bob = (p.bob * Math.cos(beat) + 0.018 * Math.sin(beat) * jog) * scale * energy;
  const support = Math.cos(TAU * mid + 0.22);
  const sway = p.sway * scale * support * energy;
  const yaw = -p.pelvisYaw * Math.cos(TAU * ph + 0.22) * energy;
  const roll = p.pelvisRoll * support * energy;
  r.Hips = [p.pelvisTilt, yaw, roll];
  const lean = p.lean + s.lean * 0.45; // the animator also leans into acceleration
  // Rotate the ribcage against the pelvis. Let the head absorb the twist and roll.
  r.Spine = [lean * 0.4, -yaw * 0.5, -roll * 0.5];
  r.Spine1 = [lean * 0.35, -yaw * 0.5, -roll * 0.35];
  r.Spine2 = [lean * 0.25, -yaw * 0.5, -roll * 0.35];
  r.Neck = [-lean * 0.35, yaw * 0.25, roll * 0.1];
  r.Head = [-(lean * 0.65 + p.pelvisTilt) + p.look, yaw * 0.25, roll * 0.1];
  // Shoulders lead, then the arms and finally the forearms. Flexing a little
  // through the forward swing keeps the wrists clear of the hips.
  const swing = -Math.cos(TAU * ph + 0.12) * energy;
  const shrug = 0.025 * Math.sin(TAU * ph + 0.4) * energy;
  r.LeftShoulder = [0, -yaw * 0.4, shrug];
  r.RightShoulder = [0, -yaw * 0.4, shrug];
  arms(r, c, p.arm * swing, p.elbow, p.flare);
  const lag = 0.09 * Math.cos(TAU * ph - 0.38) * energy;
  r.LeftForeArm[1] += lag; r.RightForeArm[1] += lag;
  // A relaxed wrist trails the elbow, then settles as the arm reverses.
  const wrist = energy * (.065 + .035 * s.run) * Math.cos(TAU * ph - .83);
  r.LeftHand[1] = r.RightHand[1] = wrist;
  r.LeftHand[2] += .4 * wrist;
  r.RightHand[2] += .4 * wrist;
  // Stand taller at a brisk walk, then soften the knees through the transition.
  const rise = scale * (0.025 * (1 - s.run) * smooth(clamp(s.speed - 1.1, 0, 1)) - 0.012 * jog);
  return { rot: r, hips: [sway, drop + rise + bob], feet };
}

/**
 * In the air: pushed off with the legs trailing, then knees drawn up and arms out for balance.
 * @param {object} c animation.json motion
 * @param {number} air seconds since leaving the ground
 */
export function airPose(c, air) {
  const a = c.air, r = blank(), k = smooth(clamp(air / a.tuckTime, 0, 1));
  r.Spine = [0.08, 0, 0]; r.Spine1 = [0.05, 0, 0]; r.Head = [-0.1, 0, 0];
  r.LeftUpLeg = [lerp(0.15, -a.thigh, k), 0, 0.05]; r.LeftLeg = [lerp(0.25, a.knee, k), 0, 0]; r.LeftFoot = [lerp(0.4, -0.2, k), 0, 0];
  r.RightUpLeg = [lerp(-0.3, -a.thigh * 0.6, k), 0, -0.05]; r.RightLeg = [lerp(0.5, a.knee * 1.2, k), 0, 0]; r.RightFoot = [0.2, 0, 0];
  arms(r, c, 0.2 * k, 0.5, a.armsOut * k);
  return { rot: r, hips: [0, 0], feet: null };
}

/**
 * On one knee (building the camp, getting up from the pier): right knee on the ground, left foot ahead, leaning
 * over the work with the hands busy in front.
 * @param {object} c animation.json motion
 * @param {number} t clock
 * @param {{thigh:number, hipY:number, hipW:number}} b body measures
 * @param {number} [busy] 0..1 how much the hands work (0: resting on the knee)
 */
export function kneelPose(c, t, b, busy = 1) {
  const r = blank(), w = Math.sin(t * c.kneel.work) * busy, w2 = Math.sin(t * c.kneel.work * 0.5 + 1) * busy;
  r.LeftUpLeg = [-1.45, 0, 0.12]; r.LeftLeg = [1.45, 0, 0]; r.LeftFoot = [0, 0, 0];
  r.RightUpLeg = [-0.05, 0, -0.06]; r.RightLeg = [1.55, 0, 0]; r.RightFoot = [-0.55, 0, 0];
  r.Spine = [0.32, 0.05, 0]; r.Spine1 = [0.22, 0.04, 0]; r.Spine2 = [0.12, 0, 0]; r.Neck = [0.1, 0, 0]; r.Head = [0.25, 0.1 * w2, 0];
  r.LeftArm = [-0.75 - 0.12 * w, 0.1, -1.25]; r.LeftForeArm = [0, -0.9 - 0.15 * w, 0];
  r.RightArm = [-0.85 + 0.15 * w, -0.1, 1.25]; r.RightForeArm = [0, 0.8 + 0.2 * w2, 0];
  r.LeftHand = [0, 0, -0.2]; r.RightHand = [0.2 * w, 0, 0.2];
  // the hips sit a thigh's length over the knee on the ground
  return { rot: r, hips: [0, b.thigh + c.kneel.knee - b.hipY], feet: null };
}

/**
 * In deep water: treading water standing up (go 0), or breaststroke lying forward (go 1).
 * @param {object} c animation.json motion
 * @param {number} t clock
 * @param {number} phase 0..1 through the stroke (cycles)
 * @param {number} go 0..1 how much it is swimming forward
 */
export function swimPose(c, t, phase, go) {
  const tread = blank(), sw = c.swim;
  const a = t * sw.treadSpeed;
  tread.Head = [-0.12, 0, 0]; tread.Spine = [0.05, 0, 0];
  for (const [side, s, off] of [['Left', 1, 0], ['Right', -1, Math.PI]]) {
    tread[`${side}UpLeg`] = [-0.45 + 0.3 * Math.sin(a + off), 0, s * 0.15];
    tread[`${side}Leg`] = [0.9 + 0.35 * Math.sin(a + off + 1.2), 0, 0];
    tread[`${side}Foot`] = [0.3, 0, 0];
    // sculling: the arms sweep out and in just under the surface
    tread[`${side}Arm`] = [-0.35 + 0.3 * Math.sin(a * 0.8 + off * 0.2), s * 0.25 * Math.sin(a * 0.8), -s * (0.55 + 0.1 * Math.sin(a * 0.8))];
    tread[`${side}ForeArm`] = [0, -s * (0.5 + 0.25 * Math.sin(a * 0.8 + 0.6)), 0];
  }
  const swim = blank(), u = frac(phase);
  swim.Hips = [sw.lie, 0, 0]; swim.Spine = [-0.08, 0, 0]; swim.Neck = [-0.3, 0, 0]; swim.Head = [-sw.lie * 0.6, 0, 0];
  // arms: pull out and back (0-.35), hands in under the chin (.35-.55), shoot forward and glide
  let reach, spread, bend;
  if (u < 0.35) { const k = smooth(u / 0.35); reach = lerp(-2.9, -1.7, k); spread = lerp(0.1, 0.7, k); bend = lerp(0.1, 0.6, k); }
  else if (u < 0.55) { const k = smooth((u - 0.35) / 0.2); reach = lerp(-1.7, -2.2, k); spread = lerp(0.7, 0.05, k); bend = lerp(0.6, 1.9, k); }
  else { const k = smooth(clamp((u - 0.55) / 0.2, 0, 1)); reach = lerp(-2.2, -2.9, k); spread = 0.1; bend = lerp(1.9, 0.1, k); }
  // legs: drawn up while the arms come in, then a frog kick out and together, then straight for the glide
  let thigh, knee, wide;
  if (u < 0.3) { thigh = 0; knee = 0.1; wide = 0; }
  else if (u < 0.6) { const k = smooth((u - 0.3) / 0.3); thigh = lerp(0, -0.85, k); knee = lerp(0.1, 1.9, k); wide = lerp(0, 0.45, k); }
  else if (u < 0.75) { const k = smooth((u - 0.6) / 0.15); thigh = lerp(-0.85, 0.05, k); knee = lerp(1.9, 0.05, k); wide = lerp(0.45, 0.6, k) * (1 - k); }
  else { thigh = 0.05; knee = 0.05; wide = 0; }
  for (const [side, s] of [['Left', 1], ['Right', -1]]) {
    swim[`${side}Arm`] = [reach, 0, -s * (1.5 - spread)];
    swim[`${side}ForeArm`] = [0, -s * bend, 0];
    swim[`${side}UpLeg`] = [thigh, 0, s * wide];
    swim[`${side}Leg`] = [knee, 0, 0];
    swim[`${side}Foot`] = [0.6, 0, 0];
  }
  const out = mixPose({ rot: tread, hips: [0, 0], feet: null }, { rot: swim, hips: [0, 0], feet: null }, smooth(clamp(go, 0, 1)));
  return { ...out, feet: null };
}

/**
 * Lengths of the body that the motion is fitted to, from the skeleton at rest (identity-rest T).
 * @param {(name:string)=>{x:number,y:number,z:number}} at world position of a bone by joint name, relative to the root
 */
export function measure(at) {
  const hip = at('LeftUpLeg'), knee = at('LeftLeg'), ankle = at('LeftFoot'), toe = at('LeftToeBase');
  const d = (a, b2) => Math.hypot(a.x - b2.x, a.y - b2.y, a.z - b2.z);
  return {
    thigh: d(hip, knee), shin: d(knee, ankle), leg: d(hip, knee) + d(knee, ankle),
    ankle: ankle.y, hipY: at('Hips').y, hipJoint: hip.y, hipW: Math.abs(hip.x), foot: Math.max(0.1, d(ankle, toe)),
  };
}
