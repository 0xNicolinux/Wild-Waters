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
