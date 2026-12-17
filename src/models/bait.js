import { v, egg, group, sin, cos, mesh } from './model.js'
import * as T from 'three'

const TAU = 2 * Math.PI,
  dark = 0x351f27,
  up = v(0, 1, 0)
const ease = (x) => {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}
function line(parent, color, r, ...points) {
  return mesh(
    parent,
    new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => v(...p))), 16, r, 7, false),
    color,
  )
}
function face(head, x, y, z, r) {
  const eyes = []
  for (let s of [-1, 1]) {
    const eye = group(head, x, y, z * s)
    eye.userData.part = 'Olhos'
    eyes.push(eye)
    egg(eye, dark, 0, 0, 0, r, r * 1.14, 0.83 * r)
    egg(eye, 0xfffaf1, 0.48 * r, 0.49 * r, s * 0.565 * r, 0.247 * r)
    egg(eye, 0xffda99, 0.13 * r, -0.36 * r, s * 0.78 * r, 0.096 * r)
  }
  return (t) => {
    const lid = 1 - 0.966 * Math.exp(-((((t % 2) - 1.36) / 0.056) ** 2))
    for (const eye of eyes) eye.scale.y = lid
  }
}

// A shared, closed skin keeps the annuli connected even on the inside of bends.
function worm(root) {
  const head = group(root),
    blink = face(head, 0.094, 0.042, 0.084, 0.031)
  head.userData.part = 'Cabeça'
  egg(head, 0xfe806b, 0, 0, 0, 0.136, 0.131, 0.13)
  line(head, 0x7b302c, 0.005, [0.116, -0.034, -0.056], [0.125, -0.048, 0], [0.116, -0.034, 0.056])
  for (let s of [-1, 1])
    egg(head, 0xf55751, 0.081, -0.008, s * 0.097, 0.026, 0.014, 0.014).rotation.y = s * 0.635

  const segments = 120,
    sides = 16,
    verts = (segments + 1) * sides
  const body = new T.BufferGeometry(),
    positions = new T.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = [],
    indices = []
  const rows = []
  for (let i = 0; i <= segments; i++) {
    const u = i / segments
    const collar = ease((u - 0.6) / 0.022) * (1 - ease((u - 0.748) / 0.024))
    const annulus = (1 - cos((TAU * i) / 5)) * 0.5
    const radius =
      (0.046 + 0.046 * ease(u / 0.32) + 0.013 * collar + 0.008 * annulus) *
      Math.sqrt(1 - (1 - ease(i / 6)) ** 2)
    const paint = new T.Color(0xc94749)
      .lerp(new T.Color(0xf77765), 0.27 + 0.64 * annulus)
      .lerp(new T.Color(0xffac70), collar * 0.92)
    rows.push({ p: v(), u, radius })
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides)
      if (i < segments) indices.push(a, b, a + sides, b, b + sides, a + sides)
      colors.push(
        ...paint
          .clone()
          .lerp(new T.Color(0xffb578), 0.38 * Math.max(0, -cos((j * TAU) / sides)))
          .toArray(),
      )
    }
  }
  body.setAttribute('position', positions)
  body.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  body.setIndex(indices)
  const skin = new T.Mesh(body, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.67 }))
  root.add(skin)
  skin.castShadow = skin.receiveShadow = true
  const tangent = v(),
    normal = v(),
    side = v(),
    axis = v(0, 0, 1)
  function update(t) {
    blink(t)
    const phase = (TAU * t) / 2,
      look = 0.5 + 0.5 * sin(phase / 2)
    for (const row of rows) {
      const { p, u, radius } = row
      const wave = TAU * u + phase
      // Axial compression thickens each segment as the contraction travels rearward.
      row.r = radius * (1 + 0.077 * cos(wave))
      p.set(
        -0.73 + 1.39 * u - 0.038 * sin(wave),
        row.r +
          0.014 * (1 + cos(wave)) ** 2 +
          (0.156 + 0.159 * look) * u ** 6 +
          0.041 * (1 - ease(u / 0.055)),
        0.078 * sin(TAU * u + phase / 2) + 0.054 * Math.sin(phase) * u ** 5,
      )
    }
    let floor = Infinity
    for (let i = 0; i <= segments; i++) {
      const { p, r } = rows[i]
      tangent.subVectors(rows[Math.min(segments, i + 1)].p, rows[Math.max(0, i - 1)].p).normalize()
      normal.crossVectors(axis, tangent).normalize()
      side.crossVectors(tangent, normal)
      for (let j = 0; j < sides; j++) {
        const a = (TAU * j) / sides,
          dy = cos(a) * r,
          dz = sin(a) * r
        const y = p.y + normal.y * dy + side.y * dz
        floor = Math.min(floor, y)
        positions.setXYZ(
          i * sides + j,
          p.x + normal.x * dy + side.x * dz,
          y,
          p.z + normal.z * dy + side.z * dz,
        )
      }
    }
    for (let k = 1; k < positions.array.length; k += 3) positions.array[k] -= floor
    positions.needsUpdate = true
    body.computeVertexNormals()
    body.computeBoundingSphere()
    head.position.copy(rows[segments].p).addScaledVector(tangent, 0.035)
    head.position.y -= floor
    head.rotation.set(0.08 * sin(phase), -0.285 * sin(phase / 2), 0.15 + 0.124 * cos(phase))
  }
  update(0)
  return { root, update }
}

function cricket(root) {
  const body = group(root),
    head = group(body, 0.347, 0.383, 0),
    blink = face(head, 0.09, 0.049, 0.153, 0.079)
  const olive = 0x456023,
    lime = 0x9ebf39,
    amber = 0xeeae38
  egg(body, olive, -0.128, 0.291, 0, 0.462, 0.182, 0.167)
  egg(body, 0xcbcc57, -0.111, 0.23, 0, 0.352, 0.125, 0.149)
  egg(body, lime, 0.157, 0.315, 0, 0.205, 0.19, 0.2)
  egg(head, 0x82a833, 0, 0, 0, 0.212, 0.212, 0.213)
  egg(head, 0xbcd551, 0.133, -0.066, 0, 0.085, 0.102, 0.135)
  line(head, dark, 0.006, [0.204, -0.075, -0.059], [0.213, -0.094, 0], [0.204, -0.075, 0.059])
  const feelers = [],
    legs = []
  for (const s of [-1, 1]) {
    // Wing case, leading edge and tapered sensory appendages.
    egg(body, 0x719334, -0.23, 0.376, 0.104 * s, 0.418, 0.112, 0.087).rotation.z = 0.17
    line(
      body,
      0xc7d65a,
      0.01,
      [0.098, 0.465, 0.146 * s],
      [-0.143, 0.432, 0.189 * s],
      [-0.401, 0.368, 0.183 * s],
      [-0.609, 0.31, 0.135 * s],
    )
    line(
      body,
      olive,
      0.012,
      [-0.474, 0.259, 0.071 * s],
      [-0.599, 0.284, 0.101 * s],
      [-0.724, 0.347, 0.139 * s],
    )
    head.userData.part = 'Cabeça'
    const feeler = group(head, 0.089, 0.145, s * 0.067)
    feeler.userData.part = 'Antenas'
    feelers.push(feeler)
    egg(feeler, amber, 0, 0, 0, 0.027)
    line(
      feeler,
      dark,
      0.009,
      [0, 0, 0],
      [0.136, 0.246, s * 0.045],
      [0.379, 0.357, s * 0.197],
      [0.49, 0.325, s * 0.267],
    )
    egg(feeler, amber, 0.49, 0.325, s * 0.267, 0.018)
    for (let i = 0; i < 3; i++) {
      const hind = i === 2
      const hip = v([0.249, 0.045, -0.128][i], 0.278, 0.133 * s)
      const foot = v([0.473, 0.03, -0.34][i], 0.022, [0.258, 0.313, 0.348][i] * s)
      const thigh = egg(root, hind ? lime : olive, 0, 0, 0, hind ? 0.072 : 0.034)
      const tibia = egg(root, hind ? 0x8d4d23 : 0x673a26, 0, 0, 0, hind ? 0.023 : 0.019)
      const knee = egg(root, amber, 0, 0, 0, hind ? 0.043 : 0.03)
      const pad = egg(root, dark, 0, 0, 0, 0.074, 0.022, 0.028)
      const pole = v([0.87, -0.45, -1][i], hind ? 1.32 : 0.25, s * (hind ? 0.44 : 0.87))
      legs.push({
        hip,
        foot,
        thigh,
        tibia,
        knee,
        pad,
        pole,
        i,
        s,
        L: [0.206, 0.167, 0.392][i],
        M: [0.256, 0.245, 0.548][i],
      })
    }
  }
  const delta = v(),
    a = v(),
    f = v(),
    bend = v()
  function align(m, u, w) {
    m.position.copy(u).lerp(w, 0.5)
    m.scale.y = u.distanceTo(w) * 0.524
    m.quaternion.setFromUnitVectors(up, delta.subVectors(w, u).normalize())
  }
  function update(t) {
    blink(t)
    const phase = (TAU * t) / 2,
      local = t % 2
    const crouch = ease((local - 0.36) / 0.29) * (1 - ease((local - 0.65) / 0.15))
    const recover = ease((local - 1.31) / 0.106) * (1 - ease((local - 1.416) / 0.29))
    const fly = Math.max(0, Math.min(1, (local - 0.8) / 0.51))
    const arc = 4 * fly * (1 - fly)
    body.position.y = 0.197 * arc - 0.071 * crouch - 0.059 * recover + 0.009 * sin(phase * 2)
    body.rotation.z = 0.124 * arc * cos(Math.PI * fly) - 0.058 * crouch + 0.037 * recover
    head.rotation.y = 0.126 * sin(phase / 2)
    head.rotation.z = 0.067 * sin(phase) - 0.118 * crouch
    feelers.forEach((o, i) => (o.rotation.z = 0.117 * sin(phase * 2 + i) - 0.206 * arc + 0.133 * recover))
    for (const { hip, foot, thigh, tibia, knee, pad, pole, i, s, L, M } of legs) {
      a.copy(hip).applyQuaternion(body.quaternion).add(body.position)
      f.copy(foot)
      const kick = arc * (1 - fly)
      f.x += i === 2 ? -0.463 * kick : 0.069 * arc
      f.y += i === 2 ? 0.183 * arc - 0.149 * kick : 0.245 * arc
      pad.position.copy(f)

      pad.rotation.z = (i === 2 ? 0.747 : 0.185) * arc
      pad.position.x += 0.037 * cos(pad.rotation.z)
      pad.position.y += 0.037 * sin(pad.rotation.z)
      // Two-link solve pins tarsi throughout anticipation and touchdown.
      delta.subVectors(f, a)
      const length = delta.length()
      delta.multiplyScalar(1 / length)
      const d = (L * L - M * M + length * length) / (2 * length)
      bend.copy(pole).addScaledVector(delta, -delta.dot(pole)).normalize()
      knee.position
        .copy(a)
        .addScaledVector(delta, d)
        .addScaledVector(bend, Math.sqrt(Math.max(0, L * L - d * d)))
      align(thigh, a, knee.position)
      align(tibia, knee.position, f)
    }
  }
  update(0)
  return { root, update }
}

/** Living bait, facing +X with the contact plane at local Y=0. */
export function bait(id) {
  const root = new T.Group()
  if (id === 'minhoca') return worm(root)
  if (id === 'grilo') return cricket(root)
  throw new RangeError('Isca desconhecida ' + id)
}
