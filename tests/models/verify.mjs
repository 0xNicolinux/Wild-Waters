import { fisher } from '../../src/models/model.js'
import { Quaternion, Vector3 } from 'three'
import assert from 'node:assert/strict'
const { root, bones, update } = fisher(false)
assert.equal(bones.length, 56)
const point = (name) => root.getObjectByName(name).getWorldPosition(new Vector3())
let samples = 0,
  maxGap = 0,
  maxStretch = 0
for (let [a, d] of [4, 2, 1.36, 2, 4, 2, 2, 8, 4, 4, 4, 2, 4, 4, 4, 4].entries()) {
  for (let i = 0; i < d * 120; i++) {
    update(i / 120, a, 0.31)
    root.updateMatrixWorld(true)
    samples++
    for (let b of bones) {
      assert(b.matrixWorld.elements.every(Number.isFinite), b.name)
      if (/Antebraço|Canela/.test(b.name))
        maxStretch = Math.max(maxStretch, b.position.y - (/Canela/.test(b.name) ? 0.367 : 0.359))
    }
    if (a === 0 || (a >= 4 && a <= 7)) {
      const grip = point('Vara'),
        knob = root.getObjectByName('Manivela').localToWorld(new Vector3(0.104, 0.079, 0))
      maxGap = Math.max(maxGap, grip.distanceTo(point('Mão-1')), knob.distanceTo(point('Mão1')))
      for (let s of [-1, 1]) assert(Math.abs(point('Pé' + s).y - 0.128) < 1e-6)
    }
  }
}
console.log({ samples, maxGap, maxStretch })
assert(maxGap < 1e-6)
assert(maxStretch < 0.002)

// Exercise each ordered transition from different phases of the previous action.
let changes = 0
const durations = [4, 2, 1.36, 2, 4, 2, 2, 8, 4, 4, 4, 2, 4, 4, 4, 4]
for (let from = 0; from < 16; from++)
  for (let to = 0; to < 16; to++) {
    if (from === to) continue
    changes++
    for (let phase = 0; phase < 12; phase++) {
      update((durations[from] * phase) / 12, from, 1)
      for (let i = 0; i < 16; i++) {
        update(i / 60, to, 1 / 60)
        for (let b of bones)
          if (/Antebraço|Canela/.test(b.name)) {
            let nominal = /Canela/.test(b.name) ? 0.367 : 0.359
            assert(Math.abs(b.position.y - nominal) < 0.001, from + ' -> ' + to + ' ' + b.name)
          }
      }
    }
  }
console.log({ changes })

// Inspect each joint separately. Endpoint checks alone miss twists around a segment.
for (const [action, seconds] of durations.entries()) {
  const steps = Math.ceil(seconds * 120),
    first = [],
    previous = []
  let peak = 0,
    joint = ''
  for (let i = 0; i <= steps; i++) {
    update((i * seconds) / steps, action, 1)
    root.updateMatrixWorld(true)
    for (const [k, bone] of bones.entries()) {
      const q = bone.getWorldQuaternion(new Quaternion()).normalize()
      if (!i) first[k] = q
      else {
        const speed = (q.angleTo(previous[k]) * steps) / seconds
        if (speed > peak) {
          peak = speed
          joint = bone.name
        }
        assert(speed < 20, [action, bone.name, i, speed].join(' '))
      }
      if (i === steps) assert(q.angleTo(first[k]) < 1e-5, [action, bone.name, 'loop'].join(' '))
      previous[k] = q
    }
  }
  console.log(action, joint, peak.toFixed(2), 'rad/s')
}
