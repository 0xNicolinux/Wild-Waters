import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
export const v = (...a) => new T.Vector3(...a),
  { sin, cos, PI, sqrt } = Math
const mat = new Map()
export function add(p, m, x = 0, y = 0, z = 0) {
  p.add(m)
  m.position.set(x, y, z)
  return m
}
export function group(p, ...a) {
  return add(p, new T.Group(), ...a)
}
export function mesh(p, g, c, ...a) {
  if (!mat.has(c)) mat.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.81 }))
  let m = add(p, new T.Mesh(g, mat.get(c)), ...a)
  m.castShadow = m.receiveShadow = true
  return m
}
const sphere = new T.SphereGeometry(1, 20, 14),
  simple = new T.SphereGeometry(1, 8, 4)
export function egg(p, c, x, y, z, w, h = w, d = w) {
  let m = mesh(p, w > 0.6 || h < 0.004 ? simple : sphere, c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function box(p, c, x, y, z, w, h, d, r = 0.02) {
  return mesh(p, new RoundedBoxGeometry(w, h, d, 3, r), c, x, y, z)
}
export function cyl(p, c, x, y, z, r, h, r2 = r, n = 32) {
  return mesh(p, new T.CylinderGeometry(r, r2, h, n), c, x, y, z)
}
