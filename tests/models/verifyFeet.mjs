import tuning from '../../src/data/styled.json' with { type: 'json' }
import { fisher, v } from '../../src/models/model.js'
import assert from 'node:assert/strict'

// Evaluate the actual rounded boot vertices, including the toe cap and heel tab.
function lowPoint(foot) {
  let low = Infinity
  foot.traverse((o) => {
    if (!o.isMesh) return
    const p = o.geometry.attributes.position,
      m = o.matrixWorld.elements
    for (let i = 0; i < p.count; ++i)
      low = Math.min(low, m[1] * p.getX(i) + m[5] * p.getY(i) + m[9] * p.getZ(i) + m[13])
  })
  return low
}
const { root, update } = fisher(false)
const durations = [4, 2, 1.36, 2, 4, 2, 2, 8, 4, 4, 4, 2, 4, 4, 4, 4]
const feet = [-1, 1].map((s) => root.getObjectByName('Pé' + s))
let samples = 0,
  minY = Infinity,
  worstContact = 0
for (const [action, d] of durations.entries()) {
  const start = []
  const running = action === 2
  for (let i = 0; i <= Math.ceil(d * 120); i++) {
    const t = Math.min(i / 120, d)
    update(t, action, 1)
    root.updateMatrixWorld(true)
    for (const [side, foot] of feet.entries()) {
      const tag = [action, t, side].join(' ')
      const y = lowPoint(foot)
      samples++
      assert(Number.isFinite(y), tag)
      if (action !== 8) {
        minY = Math.min(minY, y)
        assert(y >= -1e-6, tag + ' underground')
      } else assert(v(0, 0, 1).transformDirection(foot.matrixWorld).z < -0.6, tag + ' swim kick')
      if (i === 0) start.push(foot.matrixWorld.clone())
      if (t === d)
        assert(
          foot.matrixWorld.elements.every((x, j) => Math.abs(x - start[side].elements[j]) < 1e-6),
          tag + ' loop',
        )
      if ([1, 2, 12].includes(action)) {
        const step = (t / (running ? 0.68 : 1) + (side === 0 ? 0.5 : 0)) % 1
        if (step < (running ? tuning.run.stance : tuning.walk.stance)) {
          worstContact = Math.max(worstContact, y)
          assert(y < 0.001, tag + ' unsupported')
        }
      }
    }
  }
}
console.log({ bootSamples: samples, minY, worstContact })
