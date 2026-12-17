import * as THREE from 'three'
import data from './fishData.json' with { type: 'json' }

// Project station profiles are the starting point. Give the heads more volume,
// shorten the snout, then paint in side projection so both flanks match.
const palettes = {
  tucunare: '146350 eeb328 ff7625',
  lambari: '32697a afdce1 f79430',
  truta: '256b62 90cbaa de6765',
  traira: '3c342f b3844c ab5b35',
  bagre: '202446 516583 3b446d',
  lua: 'bb5918 ffb515 46dbea',
  carpa: '904127 e49331 e44525',
  tilapia: '284858 84b9be d66858',
  piapara: '344a75 b2cfe5 ffbb28',
  cascudo: '302e34 88704e 986037',
  pintado: '183953 92b5c2 5e8796',
  jacunda: '235143 abc642 ef6e24',
  corvina: '755238 e8c576 ed9830',
  peixinho: '147979 e8c650 e85427',
  minnow: '124d46 68c3a3 50a675',
  leaper: '175977 66bfcb f69931',
}
// Cauda: frequência angular, amplitude, atraso entre a cabeça e a ponta.
// Os peixes pequenos batem a cauda mais depressa. O cascudo descansa entre impulsos.
const swimming = {
  tucunare: [5.65, 0.58, 5.7],
  lambari: [9.1, 0.58, 6.7],
  truta: [6.8, 0.61, 6.4],
  traira: [4.25, 0.57, 6.5],
  bagre: [4.35, 0.78, 6.85],
  lua: [5.35, 0.57, 5.3],
  carpa: [4.4, 0.51, 5.1],
  tilapia: [6.05, 0.51, 5.45],
  piapara: [7.05, 0.57, 6.2],
  cascudo: [3.8, 0.43, 6.15],
  pintado: [4.95, 0.74, 7.3],
  jacunda: [6.65, 0.6, 6.65],
  corvina: [5.45, 0.61, 6.15],
  peixinho: [8.55, 0.6, 5.45],
  minnow: [10.25, 0.67, 7.2],
  leaper: [8.2, 0.64, 6.6],
}
const { sin, cos, PI } = Math
const clamp = (x) => Math.max(0, Math.min(1, x))
const lerp = THREE.MathUtils.lerp
const noise = (i) => {
  let n = sin(i * 8912.42) * 4321.456
  return n - Math.floor(n)
}
function paint(s, id, at, ink, eye) {
  const canvas = document.createElement('canvas')
  canvas.width = 1152
  canvas.height = 512
  const c = canvas.getContext('2d')
  c.setTransform(1024, 0, 0, -1024, 608, 256)
  const dot = (x, y, w, h, col, a = 1) => {
    c.globalAlpha = a
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, PI * 2)
    c.fill()
  }
  const path = (points, col, width, alpha = 1) => {
    c.globalAlpha = alpha
    c.strokeStyle = col
    c.lineWidth = width
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    points.forEach(([x, y]) => c.lineTo(x, y))
    c.stroke()
  }
  const glow = '#fff9ca',
    dark = '#241d32'
  for (let i = 0; i < 1152; i++) {
    let x = (i - 608) / 1024,
      g = c.createLinearGradient(0, at(x, 1), 0, at(x, -1))
    for (const [p, col] of [
      [0, ink.back],
      [0.17, ink.back],
      [0.44, ink.side],
      [0.63, ink.side],
      [0.84, ink.belly],
      [1, ink.belly],
    ])
      g.addColorStop(p, col)
    c.fillStyle = g
    c.fillRect(x, -0.25, 0.002, 0.5)
  }
  for (const [x, y, w, h, col, a] of s.blobs || []) dot(x, y, w, h, ink[col], a)
  for (const [x, w] of s.bars || []) {
    const p = Array.from({ length: 32 }, (_, i) => {
      const a = (i / 16) * PI
      return [x + w * 0.52 * cos(a) + 0.015 * sin(a), at(x, 0.32 + 0.81 * sin(a))]
    })
    c.globalAlpha = s.barAlpha ?? 0.92
    c.fillStyle = ink.mark
    c.beginPath()
    p.forEach(([x, y]) => c.lineTo(x, y))
    c.fill()
  }
  const stripe = (f) =>
    Array.from({ length: 50 }, (_, i) => {
      const x = lerp(-0.38, s.gill, i / 49)
      return [x, at(x, f)]
    })
  for (const [f, w, a, k] of s.stripes || []) path(stripe(f), ink[k], w, a)
  if (id === 'truta') {
    for (let j = 0; j < 6; j++) {
      const w = 0.094 - 0.011 * j
      path(stripe(0.01), '#ff8494', w, 0.117)
      dot(s.gill + 0.039, -0.004, 0.061 - 0.006 * j, 0.054 - 0.005 * j, '#ff7b87', 0.145)
    }
    path(stripe(-0.22), '#ffdeb3', 0.004, 0.45)
  }
  const pitch = s.plates ? 0.066 : Math.max(0.033, (s.scales || 0.02) * 1.9)
  if (s.scales !== 0 || s.plates)
    for (let j = -8; j <= 8; j++)
      for (let i = 0; i < 22; i++) {
        const x = s.gill - 0.033 - (i + (j % 2) * 0.5) * pitch,
          y = j * pitch * 0.52
        if (x < -0.36 || y > at(x, 0.89) || y < at(x, -0.67)) continue
        const points = Array.from({ length: 9 }, (_, k) => [
          x + pitch * (k - 4) ** 2 * 0.014,
          y + pitch * (k - 4) * 0.072,
        ])
        path(points, dark, 0.004, s.plates ? 0.45 : 0.12)
        path(
          points.map(([x, y]) => [x + 0.005, y]),
          glow,
          0.004,
          0.07 + noise(j + i * 36) * 0.23,
        )
      }
  for (const [n, x0, x1, y0, y1, r, a] of s.spots || [])
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, noise(i + 3)),
        y = at(x, lerp(y0, y1, noise(i + 211))),
        w = r * (0.48 + 0.68 * noise(i + 532))
      if (Math.hypot(x - eye.x, y - eye.y) > eye.r * 1.4) dot(x, y, w, w * 0.86, ink.mark, a)
    }
  for (const [x, f, r, ring] of s.marks || []) {
    if (ring) dot(x, at(x, f), r * 1.3, r * 1.3, ink.ring)
    dot(x, at(x, f), r, r, ink.mark)
  }
  const g = s.gill
  const cover = Array.from({ length: 30 }, (_, j) => [
    g + 0.037 * ((j - 13) / 15) ** 2,
    at(g, 0.44 - j * 0.042),
  ])
  path(cover, dark, 0.008, 0.5)
  path(
    cover.map(([x, y]) => [x + 0.008, y]),
    glow,
    0.005,
    0.7,
  )
  dot(g + 0.048, -0.021, 0.029, 0.014, '#f87a55', 0.58)
  for (let i = 0; i < 3; i++)
    dot(g + 0.03 + i * 0.015, -0.018 + sin(i * 3) * 0.012, 0.004, 0.004, glow, 0.87)
  const [[, lip], [, bend], [corner, end]] = s.mouth
  const smile = Array.from({ length: 22 }, (_, i) => {
    const t = i / 21
    return [
      lerp(0.503, corner, t),
      lerp(lerp(lip, bend, t), lerp(bend, end + 0.009, t), t) - 0.007 * sin(PI * t),
    ]
  })
  if (id !== 'cascudo') {
    path(
      smile.map(([x, y]) => [x, y - 0.006]),
      glow,
      0.006,
      0.56,
    )
    path(smile, dark, 0.008)
  }
  if (s.teeth)
    for (let i = 5; i < 18; i += 5) {
      const [x, y] = smile[i]
      path(
        [
          [x - 0.004, y],
          [x, y - 0.006],
          [x + 0.004, y],
        ],
        glow,
        0.004,
      )
    }
  if (id === 'lua') {
    dot(-0.31, 0, 0.04, 0.04, '#a0ffff')
    dot(-0.295, 0.009, 0.034, 0.034, ink.side)
    for (let i = 0; i < 14; i++) {
      const x = -0.23 + i * 0.033,
        y = at(x, noise(i) * 0.88)
      path(
        [
          [x - 0.006, y],
          [x + 0.006, y],
        ],
        glow,
        0.004,
      )
      path(
        [
          [x, y - 0.01],
          [x, y + 0.01],
        ],
        glow,
        0.004,
      )
    }
  }
  // Fade scales into the translucent-looking rays without a vertical color seam.
  const wash = c.createLinearGradient(-0.346, 0, -0.465, 0)
  wash.addColorStop(0, ink.fin + '00')
  wash.addColorStop(0.46, ink.fin + '92')
  wash.addColorStop(1, ink.fin)
  c.globalAlpha = 1
  c.fillStyle = wash
  c.fillRect(-0.59, -0.23, 0.249, 0.46)
  const tip = Math.max(...s.fins.tail.points.map((p) => p[1]))
  for (let j = -11; j <= 11; j++) {
    const h = j / 11
    const line = []
    for (let k = 0; k <= 12; k++) {
      const u = k / 12
      line.push([-0.366 - 0.203 * u, h * (0.023 + tip * 1.25 * u ** 1.25)])
    }
    path(line, '#411e25', 0.0025, 0.17)
    path(
      line.map(([x, y]) => [x, y + 0.0017]),
      '#ffedc1',
      0.0014,
      0.31,
    )
  }
  if (id === 'truta') {
    for (let ray = -5; ray <= 5; ray++)
      for (let j = 0; j < 5; j++) {
        const u = (j + 0.36 * noise(ray + 21) + 0.4) / 5
        const y = (ray / 5) * (0.021 + tip * 0.97 * u ** 1.25)
        dot(-0.37 - 0.164 * u, y, 0.0049, 0.004, '#291e26', 0.78)
      }
  } else if (s.finSpots) {
    for (let i = 0; i < 58; i++) {
      const x = -0.392 - 0.15 * noise(3 * i)
      dot(x, tip * (2 * noise(3 * i + 1) - 1), 0.0045, 0.0035, '#361f24', 0.52)
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Schools use a fixed sampling grid along the same silhouette at all distances.
export function fish(id, { school = false } = {}) {
  const s = structuredClone(
    data[id === 'peixinho' ? 'tilapia' : id === 'minnow' ? 'lambari' : id === 'leaper' ? 'piapara' : id],
  )
  if (id === 'peixinho') {
    s.marks = []
    s.stripes = []
    s.bars = [
      [0.07, 0.03],
      [-0.04, 0.024],
      [-0.145, 0.023],
    ]
    s.profile.forEach((p) => {
      p[1] *= 0.87
      p[2] *= 0.87
      p[3] *= 1.08
    })
    s.eye.radius *= 1.27
  }
  if (id === 'minnow') {
    s.marks = []
    s.stripes = [
      [0.12, 0.031, 0.93, 'stripe'],
      [-0.05, 0.016, 0.84, 'mark'],
    ]
    s.fins.tail.points = [
      [-0.35, 0.035],
      [-0.52, 0.14],
      [-0.51, 0],
      [-0.52, -0.14],
      [-0.35, -0.035],
    ]
    delete s.fins.adipose
  }
  if (id === 'leaper') {
    s.marks = []
    s.stripes = []
    s.spots = [[24, -0.3, 0.25, 0.25, 0.88, 0.009, 0.63]]
    s.profile.forEach((p) => {
      p[1] *= 1.19
      p[2] *= 1.12
    })
    s.fins.dorsal.points = [
      [0.09, 0.12],
      [0.03, 0.255],
      [-0.05, 0.18],
      [-0.12, 0.088],
    ]
  }
  const [back, side, fin] = palettes[id].split(' ').map((k) => '#' + k)
  const ink = { ...s.colors, back, side, fin }
  const root = new THREE.Group(),
    body = new THREE.Group()
  root.add(body)
  body.scale.set(1, 1.12, 1.42)
  const eye = { x: s.eye.x - 0.026, y: s.eye.y * 0.8, r: s.eye.radius * 0.92 + 0.016 }
  const stations = s.profile.map(([x, u, v, w]) => {
    const round = 1 + clamp((x - 0.21) * 5) * 0.18
    return [x, u * round, v * round, w * round]
  })
  function section(x, k) {
    let i = 0
    while (i < stations.length - 2 && stations[i + 1][0] < x) i++
    const a = stations[i],
      b = stations[i + 1],
      u = clamp((x - a[0]) / (b[0] - a[0]))
    // Cubic interpolation with a zero tangent at each extremum.
    function tangent(j) {
      if (!j || j === stations.length - 1) return (b[k] - a[k]) / (b[0] - a[0])
      const l = stations[j - 1],
        c = stations[j],
        r = stations[j + 1]
      const before = (c[k] - l[k]) / (c[0] - l[0]),
        after = (r[k] - c[k]) / (r[0] - c[0])
      return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
    }
    return (
      lerp(a[k], b[k], u * u * (3 - 2 * u)) +
      (b[0] - a[0]) * u * (1 - u) * ((1 - u) * tangent(i) - u * tangent(i + 1))
    )
  }
  const at = (x, f) => lerp(section(x, 2), section(x, 1), 0.5 + f * 0.5)
  const width = (x, y) =>
    section(x, 3) * Math.sqrt(clamp(1 - ((y - at(x, 0)) / (at(x, 1) - at(x, 0))) ** 2))
  const animated = []
  const names = {
    dorsal: 'Dorsal',
    adipose: 'Adiposa',
    anal: 'Anal',
    pectoral: 'Peitoral',
    pelvic: 'Pélvica',
  }
  function mesh(geo, options, part = 'Boca') {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.62, ...options }))
    m.userData.part = part
    body.add(m)
    return m
  }
  function sheet(n, m, fn, options, key = null, dir = 0) {
    const p = [],
      uv = [],
      col = [],
      idx = []
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const [x, y, z, c] = fn(i / n, j / m, i, j)
        p.push(x, y, z)
        uv.push((x * 1024 + 608) / 1152, y * 2 + 0.5)
        if (c) col.push(c.r, c.g, c.b)
        const a = i * (m + 1) + j,
          b = a + m + 1
        if (i < n && j < m) idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    if (options.map) {
      // The belly/back seam uses a shared UV projection, so share its normals too.
      for (let k = 0; k < idx.length; k++) if (idx[k] % (m + 1) === m) idx[k] -= m
    }
    g.setIndex(idx)
    g.computeVertexNormals()
    g.attributes.position.setUsage(THREE.DynamicDrawUsage)
    g.attributes.normal.setUsage(THREE.DynamicDrawUsage)
    // Soft operculum expansion, with the fin roots sharing the same displacement.
    const gill = Float32Array.from(
      { length: p.length / 3 },
      (_, i) => p[3 * i + 2] * Math.exp(-(((p[3 * i] - s.gill) / 0.054) ** 2)),
    )
    animated.push({ g, p, gill, key, dir, stride: m + 1 })
    const part = key ? names[key] + (dir ? (dir > 0 ? ' D' : ' E') : '') : 'Corpo e cauda'
    const surface = mesh(g, options, part)
    if (!key) surface.userData.tailIndices = (school ? 12 : 24) * m * 6
    surface.frustumCulled = false
  }
  // One surface from snout to caudal margin. The last trunk ring is shared
  // with the peduncle. Its derivatives continue into the expanding fin.
  const tail = s.fins.tail.points
  const top = tail.reduce((a, b) => (a[1] > b[1] ? a : b))
  const bottom = tail.reduce((a, b) => (a[1] < b[1] ? a : b))
  const notch = tail[(tail.length - 1) / 2][0]
  const join = lerp(-0.37, 0.497, 2 / 63)
  const forked = notch > top[0] + 0.027
  const slope = (k) => (section(join + 0.004, k) - section(join, k)) / 0.004
  sheet(
    school ? 46 : 91,
    school ? 16 : 32,
    (u, v, ring) => {
      const i = (school ? Math.min(91, ring * 2) : ring) - 21
      const h = cos(v * 2 * PI),
        side = sin(v * 2 * PI)
      if (i < 3) {
        const t = (3 - i) / 24
        const [corner, outer] = h >= 0 ? top : bottom
        const length = join - lerp(notch, corner, Math.abs(h) ** (forked ? 1.48 : 3))
        const y0 = at(join, h)
        const dy = lerp(slope(2), slope(1), 0.5 + 0.5 * h)
        const height = outer * Math.abs(h) + 0.001 * (1 - Math.abs(h))
        const w = section(join, 3)
        // Narrow the muscular stalk before widening the lobes. A thin membrane
        // persists past the last scales and closes at the trailing edge.
        const width =
          (w + (2 * w - 0.0024 * PI - length * slope(3)) * t) * (1 - t) ** 2 * Math.exp(-5 * t * t) +
          0.0024 * sin(PI * t)
        const y = y0 - dy * length * t * (1 - t) ** 2 + (height - y0) * t * t * (1.8 - 0.8 * t)
        const cornerEase = clamp((t - 0.79) / 0.21) ** 3 * Math.abs(h) ** 9
        return [join - length * t, y - outer * (forked ? 0.042 : 0.105) * cornerEase, width * side]
      }
      const x = lerp(-0.37, 0.497, clamp((i - 1) / 63))
      const cap = (Math.max(0, i - 64) * PI) / 12
      const r = cos(cap)
      return [x + 0.012 * sin(cap), at(x, r * h), r * section(x, 3) * side]
    },
    { map: paint(s, id, at, ink, eye) },
  )
  for (const [key, f] of Object.entries(s.fins).filter(([key]) => key !== 'tail'))
    for (const dir of f.pair ? [-1, 1] : [0]) {
      const edge = new THREE.SplineCurve(f.points.map((p) => new THREE.Vector2(...p)))
      const base = new THREE.Color(dir && id !== 'lua' ? ink.finLow : fin)
      const edgeColor = new THREE.Color(id === 'lua' ? '#dcffff' : '#ffe1a0')
      const paired = key === 'pectoral',
        a = edge.getPoint(0),
        b = edge.getPoint(1)
      sheet(
        school ? 24 : 48,
        school ? 5 : 9,
        (u, v, i, j) => {
          const tip = edge.getPoint(u),
            origin = a.clone().lerp(b, u)
          // Root points in the source sketches describe an outline. Fit each one
          // inside the actual belly or back before animating the free edge.
          const dorsal = key === 'dorsal' || key === 'adipose'
          const anchorY = paired
            ? THREE.MathUtils.clamp(origin.y, at(origin.x, paired ? -0.68 : -0.89), at(origin.x, 0.89))
            : at(origin.x, dorsal ? 0.9 : key === 'pelvic' ? -0.75 : -0.88)
          const x = lerp(origin.x, tip.x, v),
            y = lerp(anchorY, tip.y, v)
          const reach = clamp(origin.distanceTo(tip) * 9) * v
          const baseZ = width(origin.x, anchorY) * (paired ? 0.88 : 0.59)
          const z =
            dir * (baseZ + reach * (paired ? 0.099 : 0.048) + 0.016 * sin(PI * v) * sin(PI * u)) +
            0.0025 * sin(u * PI * 15) * reach
          const color = base
            .clone()
            .lerp(edgeColor, 0.19 * v)
            .multiplyScalar(0.68 + v * 0.4 + (i % 4 === 1 ? 0.31 : 0))
          if (s.finBands && j % 3 === 1) color.multiplyScalar(0.52)
          if ((s.finSpots || (id === 'truta' && dorsal)) && noise(i * 9 + j) < 0.09)
            color.multiplyScalar(0.36)
          if (v === 1) color.lerp(edgeColor, 0.75)
          return [x, y, z, color]
        },
        { side: THREE.DoubleSide, vertexColors: true },
        key,
        dir,
      )
    }
  const whiskers = []
  if (id === 'cascudo') {
    const lip = mesh(new THREE.TorusGeometry(0.036, 0.01, 10, 32), { color: 0xc79a70 })
    lip.position.set(0.452, -0.054, 0)
    lip.rotation.x = PI / 2
    lip.rotation.y = 0.22
    lip.scale.y = 1.42
    const mouth = mesh(new THREE.CircleGeometry(0.035, 32), { color: 0x331e22, side: THREE.DoubleSide })
    mouth.position.copy(lip.position)
    mouth.position.y -= 0.008
    mouth.rotation.copy(lip.rotation)
    mouth.scale.copy(lip.scale)
  }
  for (const dir of [-1, 1]) {
    const { x, y, r } = eye,
      z = width(x, y) - r * 0.103
    function lens(dx, dy, dz, size, depth, color) {
      const l = mesh(new THREE.SphereGeometry(1, school ? 10 : 24, school ? 8 : 16), { color, roughness: 0.33 }, 'Olhos')
      l.position.set(x + r * dx, y + r * dy, dir * (z + r * dz))
      l.scale.set(r * size, r * size, r * depth)
      // Match the rounded head rather than placing a flat disc against its side.
      const offset = l.position.clone().sub(new THREE.Vector3(x, y, dir * z))
      l.rotation.y = dir * 0.19
      l.rotation.x = -dir * 0.095
      l.position.add(offset.clone().applyEuler(l.rotation).sub(offset))
    }
    lens(0, 0, 0, 1.1, 0.46, '#282134')
    lens(0, 0, 0.1, 1, 0.46, s.eye.iris)
    lens(0.085, 0.05, 0.23, 0.77, 0.43, '#12172a')
    lens(0.28, 0.35, 0.62, 0.215, 0.09, '#ffffff')
    lens(-0.26, -0.19, 0.63, 0.089, 0.06, '#fff5d7')
    for (const whisker of s.barbels || []) {
      const curve = new THREE.CatmullRomCurve3(
        whisker.points.map(([x, y, z], i) => {
          if (!i) {
            y = Math.max(y, at(x, -0.79))
            z = Math.min(z, width(x, y) * 0.79)
          }
          return new THREE.Vector3(x, y, dir * z)
        }),
      )
      const g = new THREE.TubeGeometry(curve, 22, whisker.radius, 7)
      const attr = g.attributes.position
      for (let i = 0; i < attr.count; i++) {
        const t = g.attributes.uv.getX(i)
        const offset = whisker.radius * (0.25 - 0.95 * t * t)
        attr.setXYZ(
          i,
          attr.getX(i) + offset * g.attributes.normal.getX(i),
          attr.getY(i) + offset * g.attributes.normal.getY(i),
          attr.getZ(i) + offset * g.attributes.normal.getZ(i),
        )
      }
      mesh(g, { color: new THREE.Color(ink.back).lerp(new THREE.Color(ink.side), 0.18) }, 'Barbilhões')
      whiskers.push({ g, dir, rest: attr.array.slice(), span: curve.getLength() })
    }
  }
  // Integrate tangent angles along a fixed-length spine to avoid tail stretching.
  const count = 120,
    step = 0.009,
    X = new Float32Array(count),
    Z = new Float32Array(count)
  const C = new Float32Array(count),
    S = new Float32Array(count)
  function update(t) {
    const [speed, amplitude, delay] = swimming[id]
    const phase = t * speed + 0.96 * sin(t * 1.51)
    const effort = 0.5 + 0.5 * cos(t * 1.51)
    const beat = amplitude * (id === 'cascudo' ? 0.11 + effort ** 2 : 0.74 + 0.48 * effort)
    for (const { g, dir, rest, span } of whiskers) {
      const attr = g.attributes.position
      for (let i = 0; i < attr.count; i++) {
        const f = g.attributes.uv.getX(i),
          k = 3 * i
        const sway = f * f * span * 0.066
        attr.setXYZ(
          i,
          rest[k],
          rest[k + 1] + sway * sin(phase * 0.6 - 3 * f),
          rest[k + 2] + sway * sin(phase * 0.83 - 4 * f + 0.24 * dir),
        )
      }
      attr.needsUpdate = true
      g.computeVertexNormals()
    }
    X[0] = 0.29
    Z[0] = 0
    for (let i = 0; i < count; i++) {
      const d = i * step,
        angle = beat * 1.23 * d * sin(phase - delay * d - 0.53 * clamp((d - 0.63) / 0.19) ** 2)
      C[i] = cos(angle)
      S[i] = sin(angle)
      if (i) {
        // Integrate in physical space, compensating for the stylized body width.
        // A tangent in unscaled mesh coordinates would visibly stretch the tail.
        const a = 0.5 * (C[i - 1] + C[i]),
          b = 0.5 * (S[i - 1] + S[i]),
          ds = step / Math.hypot(a, b)
        X[i] = X[i - 1] - ds * a
        Z[i] = Z[i - 1] - (ds * b) / body.scale.z
      }
    }
    const breath = 0.036 * (1 + sin(5.3 * t + 0.35 * sin(2 * t)))
    for (const { g, p, gill, key, dir, stride } of animated) {
      const pos = g.attributes.position
      // Rotate each ray around its own attachment. Pelvic fins trail the
      // pectoral stroke. Margins follow the base with a short elastic delay.
      const pelvic = key === 'pelvic',
        cycle = 0.67 * phase - (pelvic ? 1.24 : 0) + dir * 0.23 * sin(0.93 * t)
      const rotations = key
        ? Array.from({ length: stride }, (_, i) => {
            const u = i / (stride - 1),
              wave = cycle - 0.45 * u * u
            const yaw = dir * (pelvic ? 0.12 : 0.32) * sin(wave)
            const pitch = dir
              ? dir * (pelvic ? 0.2 : 0.135) * cos(wave)
              : (key === 'adipose' ? 0.05 : 0.13) * u * sin(phase - 2.65 - 0.62 * u)
            return [cos(yaw), sin(yaw), cos(pitch), sin(pitch)]
          })
        : null
      for (let i = 0, k = 0; i < pos.count; i++, k += 3) {
        let x = p[k],
          y = p[k + 1],
          z = p[k + 2] + breath * gill[i]
        if (key && i % stride) {
          const j = i - (i % stride),
            b = j * 3
          const [cy, sy, cx, sx] = rotations[i % stride]
          const base = p[b + 2] + breath * gill[j]
          const dx = x - p[b],
            dy = (y - p[b + 1]) * body.scale.y,
            dz = (p[k + 2] - p[b + 2]) * body.scale.z
          const sweep = dz * cy - dx * sy
          x = p[b] + dx * cy + dz * sy
          y = p[b + 1] + (dy * cx - sweep * sx) / body.scale.y
          z = base + (dy * sx + sweep * cx) / body.scale.z
          // Transport the whole ray in the tangent frame at its attachment.
          // Sampling the spine at the tip instead would stretch it on turns.
          const q = Math.max(0, (0.29 - p[b]) / step),
            j0 = Math.floor(q),
            f = q - j0
          const c = lerp(C[j0], C[j0 + 1], f),
            s = lerp(S[j0], S[j0 + 1], f)
          const rx = x - p[b],
            rz = (z - base) * body.scale.z
          pos.setXYZ(i, pos.getX(j) + rx * c - rz * s, y, pos.getZ(j) + (rx * s + rz * c) / body.scale.z)
          continue
        }
        if (x >= 0.29) {
          pos.setXYZ(i, x, y, z)
          continue
        }
        const q = (0.29 - x) / step,
          j = Math.floor(q),
          u = q - j
        pos.setXYZ(
          i,
          lerp(X[j], X[j + 1], u) - z * body.scale.z * lerp(S[j], S[j + 1], u),
          y,
          lerp(Z[j], Z[j + 1], u) + z * lerp(C[j], C[j + 1], u),
        )
      }
      pos.needsUpdate = true
      g.computeVertexNormals()
    }
    const jump = id === 'leaper' ? Math.max(0, sin(t * 2)) ** 2 : 0
    body.position.y = (id === 'cascudo' ? 0.009 : 0.024) * sin(t * 2.1) + jump * 0.17
    body.position.x = 0.025 * sin(1.51 * t) + 0.044 * jump
    body.rotation.set(
      0.055 * sin(phase * 0.5),
      0.09 * sin(phase - 1) + 0.13 * sin(0.9 * t),
      0.04 * cos(t * 2.1) + 1.13 * jump * cos(t * 2),
    )
  }
  update(0)
  function mouth() {
    body.updateMatrix()
    return new THREE.Vector3(...s.mouth[0], 0).applyMatrix4(body.matrix)
  }
  return { root, update, mouth }
}
