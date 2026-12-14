// Plays the baked motion clips (src/data/mocap.json, made by tools/anim/bake.py). Pure sampling.
import * as THREE from 'three';

const _a = new THREE.Quaternion(), _b = new THREE.Quaternion();

/**
 * Adds a clip's pose at a moment into `out`, weighted against what is already there.
 * @param {{bones:string[], fps:number, clips:object}} data
 * @param {string} name clip
 * @param {number} phase 0..1 through the clip (wraps if loop)
 * @param {number} weight 0..1 how much of this clip over what `out` holds
 * @param {{rot:Record<string,THREE.Quaternion>, hips:number[]}} out
 * @param {boolean} [loop]
 */
export function sample(data, name, phase, weight, out, loop = true) {
  if (weight <= 0) return out;
  const clip = data.clips[name], n = data.bones.length, frames = clip.rot.length / (n * 4);
  const p = loop ? phase - Math.floor(phase) : Math.min(1, Math.max(0, phase));
  const at = p * (frames - 1), i = Math.floor(at), j = Math.min(frames - 1, i + 1), u = at - i;
  data.bones.forEach((bone, k) => {
    _a.fromArray(clip.rot, (i * n + k) * 4).slerp(_b.fromArray(clip.rot, (j * n + k) * 4), u);
    (out.rot[bone] ??= _a.clone()).slerp(_a, weight);
  });
  for (let c = 0; c < 2; c++) {
    const v = clip.hips[i * 2 + c] * (1 - u) + clip.hips[j * 2 + c] * u;
    out.hips[c] += (v - out.hips[c]) * weight;
  }
  return out;
}

/**
 * How much bigger the body playing the clips is than the one they were baked for, by leg length (hips over
 * ankle at rest). Strides and hip travel in the clips are in the baked body's metres; multiply them by this.
 * @param {number} hipsY rest height of the hips over the root, metres
 * @param {number} ankleY rest height of the ankle over the root, metres
 * @param {number} bakedLeg the baked body's hips-over-ankle, metres (animation.json mocapLeg)
 */
export function legScale(hipsY, ankleY, bakedLeg) {
  const leg = hipsY - ankleY;
  return leg > 0 && bakedLeg > 0 ? leg / bakedLeg : 1;
}

/**
 * Ground covered by one full walk/run cycle, blended by how much of a run it is, for this body.
 * The baked stride (twice the foot's reach) misses the time the foot spends on the ground and, running, in the
 * air: `fit` corrects it per clip, measured as the value where the planted toe stops sliding.
 * @param {object} clips mocap.json clips (walk.stride, run.stride)
 * @param {number} run 0 walking .. 1 running
 * @param {number} scale legScale()
 * @param {{walk:number, run:number}} [fit] animation.json strideFit
 */
export function strideAt(clips, run, scale, fit = { walk: 1, run: 1 }) {
  const walk = clips.walk.stride * fit.walk, jog = clips.run.stride * fit.run;
  return (walk + (jog - walk) * run) * scale;
}
