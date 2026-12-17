import { fisher, v } from '../../src/models/model.js'
import { Box3, Ray, Matrix4 } from 'three'
const cache = new WeakMap(),
  ray = new Ray(),
  point = v(),
  delta = v(),
  box = new Box3()
function tree(g) {
  if (cache.has(g)) return cache.get(g)
  const vertices = Array.from({ length: g.attributes.position.count }, (_, i) =>
    v().fromBufferAttribute(g.attributes.position, i),
  )
  const indices = g.index?.array ?? vertices.map((_, i) => i)
  const faces = []
  for (let i = 0; i < indices.length; i += 3) {
    const pts = [0, 1, 2].map((k) => vertices[indices[i + k]]),
      bounds = new Box3().setFromPoints(pts)
    faces.push({ pts, box: bounds, center: bounds.getCenter(v()) })
  }
  function divide(items) {
    const box = new Box3()
    for (let f of items) box.union(f.box)
    if (items.length <= 6) return { box, items }
    let size = box.getSize(v()),
      axis = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z'
    items.sort((a, b) => a.center[axis] - b.center[axis])
    const mid = items.length >> 1
    return { box, left: divide(items.slice(0, mid)), right: divide(items.slice(mid)) }
  }
  const root = divide(faces)
  cache.set(g, root)
  return root
}
function cuts(a, b) {
  for (let i = 0; i < 3; i++) {
    ray.origin.copy(a[i])
    ray.direction.subVectors(a[(i + 1) % 3], a[i])
    if (
      ray.intersectTriangle(...b, false, point) &&
      delta.subVectors(point, ray.origin).lengthSq() <= ray.direction.lengthSq()
    )
      return true
  }
  return false
}
const tmp = [v(), v(), v()],
  mat = new Matrix4(),
  faceBox = new Box3()
function hits(a, b) {
  mat.copy(b.matrixWorld).invert().multiply(a.matrixWorld)
  function visit(x, y) {
    if (!box.copy(x.box).applyMatrix4(mat).intersectsBox(y.box)) return false
    if (!x.items) return visit(x.left, y) || visit(x.right, y)
    if (!y.items) return visit(x, y.left) || visit(x, y.right)
    for (let f of x.items) {
      for (let i = 0; i < 3; i++) tmp[i].copy(f.pts[i]).applyMatrix4(mat)
      faceBox.setFromPoints(tmp)
      for (let h of y.items)
        if (faceBox.intersectsBox(h.box) && (cuts(tmp, h.pts) || cuts(h.pts, tmp))) return true
    }
    return false
  }
  return visit(tree(a.geometry), tree(b.geometry))
}
const { root, update } = fisher(false)
function label(o) {
  if (o.parent.name === 'Vara' && o.position.y < -0.08) return 'Caixa'
  for (let p = o; p !== root; p = p.parent) {
    if (p.name === 'Vara' || p.name.startsWith('Vara ')) return 'Vara'
    if (
      p.isBone &&
      /^(Mão|Pé|Canela|Coxa|Braço|Antebraço|Pelve|Tórax|Coluna|Cabeça|Chapéu|Manivela)/.test(p.name)
    )
      return p.name
    if (p.name === 'Pescoço') return 'Pescoço'
    if (p.name === 'Balde' || p.name === 'Martelo' || p.name.startsWith('Remo')) return p.name
    if (p.userData.part) return p.userData.part
  }
  return 'Extra'
}
function test(a, b) {
  if (a === b) return false
  const combo = [a, b].sort().join(' ')
  if (!/Mão|Canela|Pé|Coxa|Braço|Antebraço/.test(combo))
    return (
      /Chapéu|Cabeça|Tórax|Coluna|Pelve/.test(combo) &&
      /Extra|Vara|Martelo|Volante|Balde|Remo|Direção/.test(combo)
    )
  if (/(Antebraço|Braço|Mão)(-?1) (Braço|Mão)\2|Canela(-?1) (Coxa|Pé)\1/.test(combo)) return false
  return !/Braço.*(Tórax|Coluna|Pescoço)|Coxa.*Pelve/.test(combo)
}
const durations = [4, 2, 1.36, 2, 4, 2, 2, 8, 4, 4, 4, 2, 4, 4, 4, 4]
// Exclude assembled seams and deliberate hand-to-object contact.
const allowed = new Set([
  'Coluna/Coxa1',
  'Coluna/Coxa-1',
  'Mão-1/Vara',
  'Mão1/Manivela',
  'Mão1/Remo1',
  'Mão-1/Remo-1',
  'Mão-1/Martelo',
  'Mão-1/Balde',
  'Mão-1/Direção',
  'Mão1/Direção',
  'Mão-1/Volante',
  'Mão1/Volante',
])
const hz = +(process.argv[2] || 30)
if (!Number.isFinite(hz) || hz < 1) throw Error('Invalid frequency')
let samples = 0
for (let [a, d] of durations.entries()) {
  if (process.argv[3] && !process.argv[3].split(',').includes(String(a))) continue
  let data = new Map(),
    meshes = []
  update(0, a, 1)
  root.traverseVisible((o) => {
    if (o.isMesh && !o.userData.ignore) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
      meshes.push({ o, name: label(o), bounds: new Box3() })
    }
  })
  const pairs = []
  for (let [i, x] of meshes.entries())
    for (let y of meshes.slice(i + 1))
      if (test(x.name, y.name) && !allowed.has(x.name + '/' + y.name)) pairs.push([x, y])
  for (let f = 0; f < d * hz; f++) {
    samples++
    update(f / hz, a, 1)
    root.updateMatrixWorld(true)
    for (const x of meshes) x.bounds.copy(x.o.geometry.boundingBox).applyMatrix4(x.o.matrixWorld)
    const seen = new Set()
    for (let [x, y] of pairs) {
      if (!x.bounds.intersectsBox(y.bounds)) continue
      const name = [x.name, y.name].join('/')
      if (seen.has(name)) continue
      if (hits(x.o, y.o)) {
        const xyz = (o) =>
          o.position
            .toArray()
            .map((x) => +x.toFixed(3))
            .join(',')
        if (!data.has(name)) data.set(name, { first: f / hz, xyz: xyz(x.o) + ' : ' + xyz(y.o), n: 0 })
        data.get(name).n++
        seen.add(name)
      }
    }
  }
  if (data.size) process.exitCode = 1
  console.log(
    a,
    data.size,
    [...data]
      .map(
        ([k, c]) =>
          k + '=' + c.n + '@' + c.first.toFixed(2) + (process.env.DETAIL ? '(' + c.xyz + ')' : ''),
      )
      .join(' '),
  )
}

console.log({ samples, hz })
