import { fisher, v } from '../../src/models/model.js'
import { Line3, Box3 } from 'three'
import assert from 'node:assert/strict'

// Conservative local proxies for the brim, vest, jaw and joints. Values in model units.
const { root, bones, update } = fisher(false)
const B = Object.fromEntries(bones.map((b) => [b.name, b]))
const pos = (n) => B[n].getWorldPosition(v())
const durations = [4, 2, 1.36, 2, 4, 2, 2, 8, 4, 4, 4, 2, 4, 4, 4, 4]
const minima = {},
  bounds = new Box3()
const near = (ray, center) => ray.closestPointToPoint(center, true, v()).distanceTo(center)
let samples = 0
for (let [a, d] of durations.entries()) {
  for (let f = 0; f < d * 120; f++) {
    const t = f / 120
    update(t, a, 1)
    root.updateMatrixWorld(true)
    samples++
    const check = (name, distance) => {
      assert(Number.isFinite(distance) && distance >= -1e-6, [name, a, t, distance].join(' '))
      minima[name] = Math.min(minima[name] ?? Infinity, distance)
    }
    const garment = (pt, r) => {
      const p = B.Coluna.worldToLocal(pt)
      if (p.y < -0.036 || p.y > 0.48) return
      check('vest', Math.hypot(p.x / (0.349 + r), p.z / (0.27 + r)) - 1)
    }
    if (B.Vara.visible) {
      garment(B.Vara.localToWorld(v(0, 0, -0.2)), 0.035)
      const hat = B['Chapéu'].matrixWorld.clone().invert()
      const face = B['Cabeça'].localToWorld(v(0, -0.1, 0.055))
      for (let i = -1; i < 12; i++)
        for (let j = 0; j <= 16; j++) {
          const pt =
            i < 0
              ? B.Vara.localToWorld(v(0, 0, -0.202 + (0.38 * j) / 16))
              : B['Vara ' + i].localToWorld(v(0, 0, (0.128 * j) / 16))
          check('face', pt.distanceTo(face) - 0.433)
          pt.applyMatrix4(hat)
          if (pt.y > -0.083 && pt.y < 0.086) check('brim', Math.hypot(pt.x, pt.z) - 0.595)
        }
    }
    const jaw = B['Cabeça'].localToWorld(v(0, -0.193, 0.062))
    for (const s of [-1, 1]) {
      const h = pos('Mão' + s),
        k = pos('Canela' + s)
      const gripAxis = v(0, 0, 1).transformDirection(B['Mão' + s].matrixWorld)
      const align = (obj, axis) => {
        const dot = Math.abs(gripAxis.dot(axis.transformDirection(obj.matrixWorld)))
        assert(dot > 1 - 1e-7, [a, t, s, obj.name, dot].join(' '))
      }
      if (B.Vara.visible) align(s < 0 ? B.Vara : B.Manivela, s < 0 ? v(0, 0, 1) : v(1, 0, 0))
      if (a === 9) align(root.getObjectByName('Remo' + s), v(0, 1, 0))
      if (a === 11 && s < 0) align(root.getObjectByName('Martelo'), v(0, 1, 0))
      if (a === 12 && s < 0) align(root.getObjectByName('Balde'), v(1, 0, 0))
      const ray = new Line3(pos('Antebraço' + s), h)
      check('knee', near(ray, k) - 0.229)
      check('jaw', near(ray, jaw) - 0.385)
      for (let i = 0; i <= 8; i++) garment(ray.at(i / 8, v()), i === 8 ? 0.09 : 0.097)
      if (a === 12) {
        const p = root.getObjectByName('Balde')
        check('pail', p.localToWorld(v(0, -0.422, 0)).distanceTo(k) - 0.333)
        if (s < 0) {
          assert(p.position.distanceTo(h) < 1e-6)
          check('floor', bounds.setFromObject(p, true).min.y)
        }
      }
      if (a >= 13) {
        const rig = root.children.find((o) => o.visible && o.getObjectByName('Grip1'))
        align(rig.getObjectByName('Grip' + s), v(0, 1, 0))
        const support = rig.getObjectByName('Support' + s)
        const sole = B['Pé' + s].localToWorld(v(0, -0.1275, 0.066))
        assert(sole.distanceTo(support.localToWorld(v(0, 0.02, 0))) < 1e-6)
        assert(h.distanceTo(rig.getObjectByName('Grip' + s).getWorldPosition(v())) < 1e-6)
      }
    }
  }
}
console.log({ samples, minima })
