import { land } from '../../src/models/land.js'
import { air } from '../../src/models/air.js'
import { bait } from '../../src/models/bait.js'
import { fish } from '../../src/models/fish.js'
import data from '../../src/models/fishData.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { Box3 } from 'three'

let total = 0
const ground = ['rabbit', 'deer', 'capybara', 'otter', 'turtle', 'frog']
const flyers = [
  'duck',
  'duckling',
  'swan',
  'heron',
  'kingfisher',
  'bird',
  'butterfly',
  'dragonfly',
  'firefly',
]
for (let [factory, ids] of [
  [land, ground],
  [air, flyers],
  [bait, ['minhoca', 'grilo']],
])
  for (let id of ids) {
    const obj = factory(id),
      box = new Box3()
    let min = Infinity,
      max = -Infinity
    for (let frame = 0; frame <= 480; frame++) {
      obj.update(frame / 60)
      box.setFromObject(obj.root, true)
      assert([...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite), id)
      min = Math.min(min, box.min.y)
      max = Math.max(max, box.min.y)
    }
    if (factory !== air) {
      assert(min >= -0.002, id + ' crosses floor')
      assert(min < 0.002, id + ' never touches floor')
      if (!['rabbit', 'frog', 'grilo'].includes(id)) assert(max < 0.002, id + ' lifts all feet')
    }
    if (id === 'heron') assert(max - min < 0.002)
    total++
  }
// Headless geometry checks only. Texture painting is reviewed in WebGL.
globalThis.document = {
  createElement() {
    const c = new Proxy({}, { get: () => () => c })
    return { getContext: () => c }
  },
}
for (let id of [...Object.keys(data).slice(1), 'minnow', 'peixinho', 'leaper']) {
  let f = fish(id),
    m = f.root.children[0].children
  let fins = m.filter((o) => o.geometry.attributes.position.count === 490)
  let maxRatio = 0,
    shortest = Infinity,
    longest = 0
  const breadth = f.root.children[0].scale.z
  assert(
    m.every((o) => typeof o.userData.part === 'string' && o.userData.part.length > 0),
    id + ' unlabeled mesh',
  )
  const rayLengths = new Map(fins.map((o) => [o, [Infinity, 0]]))
  for (let t = 0; t < 70; t++) {
    f.update(t * 0.13)
    for (let obj of m)
      for (let attr of Object.values(obj.geometry.attributes))
        if (!attr.array.every(Number.isFinite)) throw Error(id)
    const trunk = m[0].geometry.attributes.position
    const span = (i) =>
      Math.hypot(...['getX', 'getY', 'getZ'].map((k) => trunk[k](33 * i + 8) - trunk[k](33 * i + 24)))
    // Check both flanks of each lobe and measure the animated midline after scaling.
    const center = (row, k) => 0.5 * (trunk[k](row * 33 + 8) + trunk[k](row * 33 + 24))
    let length = 0
    for (let row = 1; row <= 84; row++) {
      length += Math.hypot(
        center(row, 'getX') - center(row - 1, 'getX'),
        breadth * (center(row, 'getZ') - center(row - 1, 'getZ')),
      )
    }
    shortest = Math.min(shortest, length)
    longest = Math.max(longest, length)
    for (let j = 1; j < 16; j++) {
      for (const k of ['getX', 'getY', 'getZ'])
        assert(Math.abs(trunk[k](j) - trunk[k](32 - j)) < 1e-6, id + ' open lobe')
    }
    assert(span(0) < 1e-6, id + ' open tail edge')
    for (let row = 1; row <= 24; row++) {
      assert(span(row) > 0 && span(row) < span(row + 1), id + ' tail thickness ' + row)
    }
    for (const o of fins) {
      let p = o.geometry.attributes.position,
        b = m[0].geometry.attributes.position
      const ray = rayLengths.get(o)
      const len = Math.hypot(
        p.getX(249) - p.getX(240),
        f.root.children[0].scale.y * (p.getY(249) - p.getY(240)),
        breadth * (p.getZ(249) - p.getZ(240)),
      )
      ray[0] = Math.min(ray[0], len)
      ray[1] = Math.max(ray[1], len)
      for (let j = 0; j <= 48; j++) {
        let x = p.getX(j * 10),
          y = p.getY(j * 10),
          z = p.getZ(j * 10)
        let i = 24
        while (i < 84 && b.getX((i + 1) * 33) < x) i++
        let a = (x - b.getX(i * 33)) / (b.getX((i + 1) * 33) - b.getX(i * 33))
        const at = (n, k) => b['get' + k](i * 33 + n) * (1 - a) + b['get' + k]((i + 1) * 33 + n) * a
        let y0 = at(0, 'Y'),
          y1 = at(16, 'Y'),
          w = at(8, 'Z') - at(0, 'Z')
        z -= at(0, 'Z')
        maxRatio = Math.max(maxRatio, Math.hypot((y - 0.5 * (y0 + y1)) / (0.5 * (y0 - y1)), z / w))
      }
    }
  }
  assert(longest / shortest - 1 < 0.0001, id + ' axial stretch')
  for (const [o, [min, max]] of rayLengths)
    assert(min > 0 && max / min - 1 < 0.002, id + ' fin stretch ' + o.userData.part)
  if (maxRatio >= 1) throw Error(id + ' loose fin ' + maxRatio)
  assert(fins.length > 0, id)
  total++
}
assert.equal(total, 33)
console.log({ animals: total })
