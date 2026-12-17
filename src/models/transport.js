import * as T from 'three'
import { group, mesh, box, egg, cyl, v, PI, sin, cos } from './shapes.js'
const tire = 0x202531,
  metal = 0x748b8c,
  chrome = 0xc6d4cb,
  ink = 0x24343e,
  cream = 0xffe6b7,
  honey = 0xf8af30,
  hide = 0x763f29,
  red = 0xb73522,
  green = 0x177567
const sides = [-1, 1],
  tau = Math.PI * 2
function axle(p, c, x, y, z, r, h) {
  const a = cyl(p, c, x, y, z, r, h)
  a.rotation.z = PI / 2
  return a
}
function ring(p, c, x, y, z, r, w) {
  return mesh(p, new T.TorusGeometry(r, w, 10, 48), c, x, y, z)
}
function strut(p, c, r, A, B) {
  const a = v(...A),
    b = v(...B),
    m = cyl(p, c, ...a.clone().lerp(b, 0.5).toArray(), r, a.distanceTo(b), r, 12)
  m.quaternion.setFromUnitVectors(v(0, 1, 0), b.sub(a).normalize())
  return m
}
function wheel(parent, r, w, bike = false) {
  const hub = group(parent)
  hub.userData.part = 'Rodas'
  for (let [c, R, W] of [
    [tire, r - w, w],
    [metal, r - w * 1.93, w * 0.21],
    [cream, r - w * 1.66, w * 0.078],
  ]) {
    let m = ring(hub, c, 0, 0, 0, R, W)
    m.rotation.y = PI / 2
    if (c === cream) m.position.x = w * 0.76
  }
  axle(hub, ink, 0, 0, 0, 0.079, w * 2.16)
  const n = bike ? 14 : 7
  for (let i = 0; i < n; i++) {
    const a = group(hub)
    a.rotation.x = (i * tau) / n
    box(
      a,
      bike ? chrome : metal,
      0,
      (r - 2 * w) * 0.52,
      0,
      bike ? 0.012 : w * 1.13,
      r - 2 * w,
      bike ? 0.012 : 0.052,
      0.006,
    )
    if (!bike)
      for (let f = 0; f < 4; f++) {
        const g = group(a)
        g.rotation.x = (f * tau) / (n * 4)
        box(g, 0x2c3039, 0, r - 0.012, 0, w * 1.55, 0.029, 0.049, 0.008)
      }
  }
  for (let s of sides) axle(hub, honey, w * s, 0, 0, 0.041, 0.034)
  return hub
}
function twoWheels(parent, bike) {
  const rig = group(parent),
    r = bike ? 0.398 : 0.429,
    w = bike ? 0.04 : 0.105,
    rear = bike ? -0.585 : -0.715,
    front = bike ? 0.887 : 1.051,
    c = bike ? green : red
  const steering = group(rig, 0, 0, front)
  steering.userData.part = 'Direção'
  const back = group(rig, 0, r, rear),
    nose = group(steering, 0, r, 0)
  const wheels = [wheel(back, r, w, bike), wheel(nose, r, w, bike)]
  const H = bike ? 1.102 : 1.012,
    base = bike ? 0.477 : 0.392
  const center = group(rig, 0, base, 0.163)
  if (bike) center.userData.part = 'Pedais'
  for (let s of sides) {
    const x = s * (w + 0.034)
    strut(rig, c, 0.027, [x, r, rear], [x, base, 0.163])
    strut(rig, c, 0.025, [x, r, rear], [x, H - 0.27, 0])
    strut(steering, metal, 0.03, [x, r, 0], [x, 1.204, -0.13])
    strut(steering, c, 0.043, [x, r, 0], [x, 0.78, -0.057])
  }
  strut(rig, c, 0.047, [0, base, 0.163], [0, H - 0.25, 0])
  strut(rig, c, 0.048, [0, base, 0.163], [0, 1.07, front - 0.119])
  strut(rig, c, 0.04, [0, H - 0.29, 0], [0, 1.103, front - 0.12])
  strut(steering, ink, 0.039, [0, 1.057, -0.113], [0, 1.318, -0.2])
  box(
    rig,
    hide,
    0,
    H - 0.2385,
    bike ? -0.073 : -0.126,
    bike ? 0.258 : 0.355,
    0.105,
    bike ? 0.267 : 0.554,
    0.051,
  )
  if (!bike) {
    box(rig, ink, 0, 0.565, 0.29, 0.36, 0.39, 0.5, 0.094)
    for (let i = 0; i < 5; i++) box(rig, metal, 0, 0.444 + i * 0.052, 0.349, 0.399, 0.025, 0.275)
    egg(rig, red, 0, 0.834, 0.503, 0.182, 0.176, 0.267)
    cyl(rig, chrome, 0, 1.007, 0.486, 0.066, 0.023)
    for (let s of sides) {
      axle(rig, chrome, 0.191 * s, 0.49, 0.161, 0.14, 0.044)
      axle(rig, ink, 0.217 * s, 0.49, 0.161, 0.108, 0.012)
      strut(rig, metal, 0.067, [s * 0.224, 0.279, -0.956], [s * 0.224, 0.238, -0.191])
      box(rig, red, 0, 0.849, -0.677, 0.265, 0.083, 0.487)
    }
    box(rig, 0xff472f, 0, 0.849, -0.93, 0.169, 0.066, 0.045)
  }
  const barZ = 0.681 - front,
    barY = bike ? 1.399 : 1.355,
    targets = [],
    feet = []
  for (let s of sides) {
    strut(steering, metal, 0.024, [0, 1.311, -0.196], [s * 0.354, barY, barZ])
    const grip = axle(steering, ink, s * 0.427, barY, barZ, 0.036, 0.193)
    grip.name = 'Grip' + s
    targets.push(grip)
    axle(steering, honey, s * 0.522, barY, barZ, 0.039, 0.022)
    if (bike) {
      const arm = group(center, s * 0.167, 0, 0)
      box(arm, metal, 0, 0.069 * s, 0, 0.025, 0.159, 0.035)
      axle(arm, metal, 0.074 * s, 0.138 * s, 0, 0.018, 0.166)
      const pedal = group(arm, 0.147 * s, 0.138 * s, 0)
      box(pedal, ink, 0, 0, 0, 0.249, 0.039, 0.14)
      box(pedal, honey, 0, 0, 0.07, 0.172, 0.022, 0.009)
      pedal.name = 'Support' + s
      feet.push(pedal)
    } else {
      axle(rig, ink, s * 0.267, 0.3605, 0.249, 0.032, 0.299)
      const foot = group(rig, s * 0.347, 0.373, 0.249)
      foot.name = 'Support' + s
      feet.push(foot)
    }
  }
  if (bike) {
    axle(center, ink, 0, 0, 0, 0.105, 0.036)
    ring(center, chrome, -0.025, 0, 0, 0.093, 0.01).rotation.y = PI / 2
    for (let s of sides)
      strut(rig, ink, 0.009, [-0.123, base + s * 0.094, 0.163], [-0.123, r + s * 0.052, rear])
  }
  // Curved fenders and cables follow the steering fork rather than the frame.
  for (const [holder, x0, x1] of [
    [nose, 0.79, 2.54],
    [back, 1.13, 2.75],
  ]) {
    const arc = new T.TorusGeometry(r + 0.046, bike ? 0.025 : 0.047, 8, 32, x1 - x0)
    const guard = mesh(holder, arc, c)
    guard.rotation.order = 'YXZ'
    guard.rotation.y = -PI / 2
    guard.rotation.z = x0
    guard.scale.z = bike ? 1.72 : 2.54
  }
  for (let s of sides) {
    const brake = new T.CatmullRomCurve3([
      v(s * 0.32, barY, barZ),
      v(s * 0.25, barY - 0.022, barZ + 0.136),
      v(s * 0.132, 1.035, 0.011),
      v(s * (w + 0.034), r + 0.122, -0.016),
    ])
    mesh(steering, new T.TubeGeometry(brake, 18, 0.009, 6, false), ink)
    strut(steering, chrome, 0.011, [s * 0.317, barY, barZ], [s * 0.454, barY - 0.029, barZ + 0.094])
    if (!bike) {
      strut(steering, ink, 0.013, [s * 0.309, barY, barZ], [s * 0.518, barY + 0.225, barZ + 0.06])
      egg(steering, ink, s * 0.518, barY + 0.225, barZ + 0.06, 0.096, 0.059, 0.029)
      egg(steering, chrome, s * 0.518, barY + 0.225, barZ + 0.044, 0.087, 0.051, 0.019)
    }
  }
  const light = group(steering, 0, 1.096, -0.014)
  for (let [z, col, R] of [
    [0, ink, 0.126],
    [0.045, chrome, 0.114],
    [0.075, cream, 0.098],
  ])
    cyl(light, col, 0, 0, z, bike ? R * 0.59 : R, 0.061).rotation.x = PI / 2
  return {
    rig,
    targets,
    feet,
    pose(t, vehicle) {
      const a = t * tau,
        turn = vehicle ? -vehicle.steer : sin(a / 4),
        tilt = vehicle ? 0 : -turn * (bike ? 0.045 : 0.093)
      rig.rotation.z = tilt
      rig.position.y = (r - w) * (1 - cos(tilt))
      steering.rotation.y = turn * (bike ? 0.164 : 0.193)
      center.rotation.x = a
      feet.forEach((o) => (o.rotation.x = bike ? -a : 0))
      wheels.forEach((o) => (o.rotation.x = vehicle ? vehicle.rolled / r : a * (bike ? 2 : 3)))
      return {
        height: H,
        ground: rig.position.y,
        tilt,
        turn,
        lean: (bike ? 0.26 : 0.225) + 0.016 * sin(2 * a),
        sway: bike ? 0.019 * sin(a) : 0,
      }
    },
  }
}
function jeep(parent) {
  const rig = group(parent),
    shell = group(rig, -0.464, 0, 0),
    paint = 0x476d44
  const wheels = [],
    pivots = [],
    targets = [],
    feet = []
  box(shell, ink, 0, 0.409, 0.185, 1.817, 0.118, 2.977, 0.061)
  box(shell, paint, 0, 0.676, 1.2, 1.795, 0.55, 0.946, 0.082)
  box(shell, 0x739453, 0, 0.972, 1.144, 1.81, 0.094, 1.041, 0.044)
  box(shell, paint, 0, 0.784, -0.934, 1.791, 0.66, 0.478, 0.063)
  box(shell, ink, 0, 0.365, 1.724, 2.028, 0.143, 0.176)
  box(shell, ink, 0, 0.365, -1.189, 2.028, 0.143, 0.176)
  for (let i = -3; i <= 3; i++) box(shell, ink, i * 0.139, 0.705, 1.683, 0.082, 0.34, 0.069, 0.034)
  for (let s of sides) {
    for (let z of [-0.803, 1.153]) {
      let pivot = group(shell, s * 0.975, 0.422, z)
      wheels.push(wheel(pivot, 0.42, 0.119))
      if (z > 0) pivots.push(pivot)
      box(shell, paint, 0.938 * s, 0.923, z, 0.477, 0.11, 1.014, 0.039)
    }
    box(shell, paint, s * 0.906, 0.653, -0.111, 0.089, 0.414, 1.454)
    box(shell, 0x739453, s * 0.906, 0.861, -0.111, 0.11, 0.04, 1.45)
    box(shell, ink, s * 0.919, 0.426, -0.086, 0.25, 0.081, 0.804)
    for (let [z, col, r] of [
      [1.692, ink, 0.162],
      [1.744, cream, 0.128],
    ])
      cyl(shell, col, s * 0.682, 0.728, z, r, 0.068).rotation.x = PI / 2
    box(shell, honey, s * 0.861, 0.576, 1.677, 0.102, 0.092, 0.051)
    box(shell, 0xdd3926, s * 0.704, 0.827, -1.175, 0.226, 0.124, 0.051)
    const x = s * 0.464
    box(shell, ink, x, 0.553, -0.059, 0.534, 0.19, 0.404, 0.036)
    box(shell, hide, x, 0.733, -0.049, 0.666, 0.184, 0.499, 0.071)
    box(shell, hide, x, 1.067, -0.586, 0.663, 0.78, 0.152, 0.074)
    box(shell, 0xab6638, x, 1.465, -0.585, 0.501, 0.217, 0.177, 0.064)
    strut(shell, ink, 0.034, [s * 0.851, 0.94, 0.794], [s * 0.851, 1.665, 0.722])
    box(shell, ink, s * 0.995, 1.218, 0.711, 0.19, 0.133, 0.076)
    box(rig, ink, s * 0.194, 0.466, 0.523, 0.14, 0.017, 0.15, 0.006)
    const foot = box(rig, metal, s * 0.194, 0.49, 0.523, 0.186, 0.039, 0.19)
    foot.name = 'Support' + s
    feet.push(foot)
  }
  box(shell, ink, 0, 1.665, 0.722, 1.773, 0.072, 0.074)
  box(shell, ink, 0, 1.007, 0.717, 1.73, 0.123, 0.196)
  const glass = box(shell, 0x9fedef, 0, 1.333, 0.757, 1.665, 0.603, 0.018)
  glass.rotation.x = -0.1
  glass.material = new T.MeshBasicMaterial({
    color: 0x9fedef,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
  })
  glass.castShadow = false
  const spare = group(shell, 0, 0.909, -1.296)
  spare.rotation.y = PI / 2
  wheel(spare, 0.379, 0.103)
  for (let s of sides) {
    box(shell, ink, s * 0.24, 1.025, 1.141, 0.047, 0.015, 0.769)
    box(shell, metal, s * 0.954, 0.789, -0.34, 0.045, 0.044, 0.165)
    strut(shell, ink, 0.017, [s * 0.851, 1.197, 0.771], [s * 0.995, 1.218, 0.711])
    box(shell, metal, s * 0.615, 0.401, 1.823, 0.119, 0.182, 0.059)
    for (let j = 0; j < 4; j++) box(shell, ink, s * 0.9, 0.785, 1.016 + j * 0.102, 0.016, 0.127, 0.041)
  }
  box(shell, cream, 0, 0.364, 1.817, 0.352, 0.108, 0.021)
  const steer = group(rig, 0, 1.423, 0.576)
  steer.userData.part = 'Volante'
  steer.rotation.order = 'XYZ'
  steer.rotation.x = -0.197
  ring(steer, ink, 0, 0, 0, 0.239, 0.029)
  box(steer, metal, 0, 0, 0, 0.463, 0.044, 0.035)
  box(steer, metal, 0, -0.119, 0, 0.052, 0.223, 0.033)
  cyl(steer, ink, 0, 0, 0, 0.072, 0.082).rotation.x = PI / 2
  strut(rig, ink, 0.045, [0, 1.4, 0.593], [0, 1.022, 0.802])
  for (let s of sides) {
    let hand = group(steer, s * 0.239, 0, 0)
    hand.name = 'Grip' + s
    targets.push(hand)
  }
  return {
    rig,
    targets,
    feet,
    pose(t, vehicle) {
      const turn = vehicle ? -vehicle.steer : sin((t * PI) / 2)
      pivots.forEach((o) => (o.rotation.y = turn * 0.225))
      wheels.forEach((o) => (o.rotation.x = vehicle ? vehicle.rolled / 0.42 : t * tau * 2))
      steer.rotation.z = -0.55 * turn
      return { height: 1.011, tilt: 0, turn, lean: 0.038 + 0.012 * sin(PI * 4 * t), sway: 0.014 * turn }
    },
  }
}
function pail(root) {
  const p = group(root)
  p.name = 'Balde'
  const cup = group(p, 0, -0.261, 0)
  for (let s of sides) {
    strut(p, chrome, 0.012, [s * 0.105, 0, 0], [s * 0.21, -0.261, 0])
    axle(cup, honey, s * 0.21, 0, 0, 0.032, 0.031)
  }
  axle(p, hide, 0, 0, 0, 0.029, 0.231)
  const g = new T.LatheGeometry(
    [
      [0, -0.329],
      [0.157, -0.329],
      [0.203, 0.046],
      [0.182, 0.046],
      [0.146, -0.304],
      [0, -0.304],
    ].map((a) => new T.Vector2(...a)),
    40,
  )
  mesh(cup, g, metal).material.side = T.DoubleSide
  for (let y of [0.04, -0.278, -0.109])
    ring(cup, chrome, 0, y, 0, 0.19 + 0.117 * y, 0.012).rotation.x = PI / 2
  cyl(cup, green, 0, -0.133, 0, 0.186, 0.123, 0.171)
  const water = group(cup, 0, -0.034, 0)
  water.name = 'Water'
  water.userData.part = 'Água do balde'
  cyl(water, 0x2c96b5, 0, 0, 0, 0.17, 0.01)
  egg(water, 0xa1eced, -0.054, 0.006, 0.081, 0.062, 0.002, 0.011)
  egg(water, 0x83dfe2, 0.048, 0.006, -0.073, 0.045, 0.002, 0.008)

  egg(cup, cream, 0, -0.134, 0.188, 0.059, 0.029, 0.008)
  return p
}
export function equipment(root) {
  const bucket = pail(root),
    cache = new Map()
  bucket.visible = false
  function sample(action, t, vehicle) {
    bucket.visible = action === 12
    if (bucket.visible) {
      const water = bucket.getObjectByName('Water')
      water.rotation.set(-0.166 * cos(tau * t - 0.84), 0, 0.035 - 0.03 * sin(tau * t - 0.45))
    }
    if (action >= 13 && !cache.has(action))
      cache.set(action, action === 15 ? jeep(root) : twoWheels(root, action === 13))
    for (const [id, o] of cache) o.rig.visible = id === action
    if (action < 13) return null
    const entry = cache.get(action),
      body = entry.pose(t, vehicle)
    entry.rig.updateMatrixWorld(true)
    return {
      ...body,
      grips: entry.targets.map((o) => o.getWorldPosition(v())),
      supports: entry.feet.map((o) => o.getWorldPosition(v())),
      jeep: action === 15,
    }
  }
  return { sample, bucket }
}
