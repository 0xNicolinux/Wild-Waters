// Poses written by hand for what the captured motion does not have: sitting by the fire, and the arms carrying
// the rod. Fishing is in character/rodPose.js. Pure; character/animator.js puts the result on the skeleton.
// Axes (our skeleton rests with identity rotations, facing +z): for a leg or a lowered arm, -x swings forward;
// +x bends a knee; spine +x leans forward; right shoulder goes back with spine -y.

/** carrying the rod, arms down */
const CARRY = {
  LeftArm: [0, 0, -1.2], LeftForeArm: [0, -0.25, 0], RightArm: [0, 0.15, 1.15], RightForeArm: [0, 1.35, 0],
  Spine: [0, 0, 0], Spine1: [0, 0, 0], Head: [0, 0, 0],
  LeftUpLeg: [0, 0, 0], RightUpLeg: [0, 0, 0], LeftLeg: [0, 0, 0], RightLeg: [0, 0, 0], LeftFoot: [0, 0, 0], RightFoot: [0, 0, 0],
};

export const JOINTS = Object.keys(CARRY);

/**
 * @param {object} cfg src/data/animation.json
 * @param {{t:number, camp:string}} s t clock; camp: mode of the camp loop
 * @returns {{joints:Record<string,number[]>, hips:number}} rotations (XYZ euler) and the hips' height offset
 */
export function pose(cfg, s) {
  const p = Object.fromEntries(Object.entries(CARRY).map(([n, v]) => [n, [...v]]));
  let hips = 0;
  const breath = Math.sin(s.t * 1.7);

  if (s.camp === 'sitting' || s.camp === 'choosing') {
    p.Spine1[0] = 0.12 + 0.02 * breath; p.Head[1] = 0.15 * Math.sin(s.t * 0.43);
    p.RightArm = [-0.55, 0.15, 1.15]; p.RightForeArm = [0, 0.75, 0];
    p.LeftArm = [-0.35, 0, -1.2]; p.LeftForeArm = [0, -0.7, 0];
    return { joints: p, hips };
  }

  // standing: breathing
  p.Spine1[0] = 0.025 * breath;
  p.LeftArm[2] += 0.025 * breath; p.RightArm[2] -= 0.015 * breath;
  return { joints: p, hips };
}
