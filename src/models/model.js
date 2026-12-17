import tuning from '../data/styled.json' with { type: 'json' }
import { equipment } from './transport.js'
import { fish as buildFish } from './fish.js'
import * as T from 'three'
import { group, mesh, egg, cyl, box, add, v, PI, sin, cos, sqrt } from './shapes.js'
export * from './shapes.js'
function lathe(p, c, a, depth = 1) {
  let m = mesh(
    p,
    new T.LatheGeometry(
      a.map(([x, y]) => new T.Vector2(x, y)),
      48,
    ),
    c,
  )
  m.scale.z = depth
  return m
}
function tube(p, c, r, ...points) {
  return mesh(p, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((a) => v(...a))), 20, r, 8, false), c)
}
const up = v(0, 1, 0),
  gold = 0xffb830,
  ink = 0x241828,
  skin = 0xffac77,
  rose = 0xe56e49,
  hair = 0x532522,
  rust = 0x873621,
  hat = 0xe89320,
  red = 0xe34723,
  white = 0xffedbb,
  green = 0x12635d,
  dark = 0x133742,
  leather = 0x703421,
  boot = 0x214749
const clamp = (x) => Math.min(1, Math.max(0, x)),
  ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
export function fisher(showCatch = true) {
  let root = new T.Group(),
    bones = []
  function joint(p, name, ...a) {
    let b = add(p, new T.Bone(), ...a)
    b.name = name
    bones.push(b)
    return b
  }
  let hip = joint(root, 'Pelve', 0, 0.8, 0),
    spine = joint(hip, 'Coluna', 0, 0.08, 0),
    chest = joint(spine, 'Tórax', 0, 0.25, 0),
    neck = joint(chest, 'Pescoço', 0, 0.36, 0),
    head = joint(neck, 'Cabeça', 0, 0.393, 0)
  egg(hip, dark, 0, 0.005, 0, 0.302, 0.19, 0.218)
  lathe(
    spine,
    green,
    [
      [0, -0.12],
      [0.28, -0.12],
      [0.327, -0.06],
      [0.335, 0.015],
      [0.35, 0.08],
      [0.34, 0.28],
      [0.345, 0.46],
      [0.31, 0.52],
      [0.18, 0.6],
      [0, 0.6],
    ],
    0.78,
  )
  lathe(
    hip,
    leather,
    [
      [0.29, -0.005],
      [0.352, 0.006],
      [0.359, 0.018],
      [0.359, 0.092],
      [0.352, 0.104],
      [0.311, 0.105],
    ],
    0.8,
  )
  box(hip, gold, 0, 0.05, 0.285, 0.14, 0.083, 0.025)
  box(hip, leather, 0, 0.05, 0.299, 0.093, 0.045, 0.01)
  box(spine, dark, 0, 0.27, 0.266, 0.042, 0.47, 0.026)
  box(spine, 0xd79c46, 0, 0.214, 0.279, 0.01, 0.343, 0.005)
  box(spine, gold, 0, 0.38, 0.282, 0.029, 0.062, 0.018)
  box(chest, leather, 0, 0.055, -0.29, 0.53, 0.484, 0.26, 0.095)
  box(chest, 0xb76329, 0, 0.11, -0.405, 0.545, 0.257, 0.085, 0.045)
  box(chest, 0x894422, 0, -0.094, -0.419, 0.399, 0.15, 0.079, 0.028)
  cyl(chest, 0x519699, 0, 0.312, -0.344, 0.097, 0.637).rotation.z = PI / 2
  // A rolled sleeping mat, visible while following the character from behind.
  for (const side of [-1, 1]) {
    const coil = Array.from({ length: 15 }, (_, i) => {
      const a = i * 0.88,
        r = 0.013 + i * 0.0048
      return [side * 0.32, 0.312 + r * cos(a), -0.344 + r * sin(a)]
    })
    tube(chest, 0x175e63, 0.007, ...coil)
    tube(
      chest,
      leather,
      0.039,
      [side * 0.176, 0.236, -0.312],
      [side * 0.233, 0.294, -0.052],
      [side * 0.228, 0.282, 0.139],
      [side * 0.223, 0.207, 0.189],
    )
  }
  // Enamel mountain badge on the flap.
  cyl(chest, gold, 0, 0.112, -0.453, 0.084, 0.014, undefined, 6).rotation.x = PI / 2
  cyl(chest, green, 0, 0.112, -0.463, 0.072, 0.01, undefined, 6).rotation.x = PI / 2
  for (const side of [-1, 1]) {
    const peak = mesh(
      chest,
      new T.CircleGeometry(side < 0 ? 0.046 : 0.035, 3, PI / 2),
      white,
      0.02 * side,
      side < 0 ? 0.116 : 0.11,
      -0.471,
    )
    peak.rotation.y = PI
  }
  cyl(neck, skin, 0, 0.006, 0, 0.136, 0.23)
  egg(neck, red, 0, -0.034, 0, 0.307, 0.116, 0.275)
  egg(neck, 0xff7028, 0, 0.009, 0, 0.306, 0.088, 0.279)
  let scarf = joint(neck, 'Lenço', 0.23, -0.05, -0.12)
  box(scarf, red, 0.113, -0.072, -0.07, 0.282, 0.106, 0.064).rotation.z = -0.51
  // One curved, painted face avoids seams and hovering blush patches in profile.
  const faceGeo = new T.SphereGeometry(1, 64, 48)
  const facePoints = faceGeo.attributes.position
  const faceColors = [],
    blush = new T.Color(0xfa6944)
  function faceDepth(x, y) {
    const cheeks = Math.exp(-(((Math.abs(x) - 0.232) / 0.122) ** 2 + ((y + 0.05) / 0.097) ** 2))
    return Math.sqrt(Math.max(0, 1 - (x / 0.398) ** 2 - (y / 0.379) ** 2)) * 0.365 + 0.05 * cheeks
  }
  for (let i = 0; i < facePoints.count; i++) {
    const x = facePoints.getX(i) * 0.398,
      y = facePoints.getY(i) * 0.379
    const isFront = facePoints.getZ(i) > 0
    facePoints.setXYZ(i, x, y, isFront ? faceDepth(x, y) : facePoints.getZ(i) * 0.365)
    const flush = Math.exp(-(((Math.abs(x) - 0.236) / 0.064) ** 2 + ((y + 0.048) / 0.041) ** 2))
    faceColors.push(...new T.Color(skin).lerp(blush, isFront ? flush : 0).toArray())
  }
  faceGeo.setAttribute('color', new T.Float32BufferAttribute(faceColors, 3))
  faceGeo.computeVertexNormals()
  const face = mesh(head, faceGeo, skin)
  face.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 })
  egg(head, hair, 0, 0.038, -0.108, 0.42, 0.394, 0.346)
  egg(head, hair, 0, -0.192, 0.044, 0.382, 0.259, 0.369)
  const eyes = [],
    brows = [],
    smile = group(head, 0, -0.219, 0.417)
  for (let s of [-1, 1]) {
    let pocket = group(spine, s * 0.17, 0.19, 0.213)
    pocket.rotation.y = s * 0.44
    pocket.scale.set(0.76, 0.76, 0.39)
    box(pocket, 0x328379, 0, 0, 0, 0.231, 0.204, 0.088, 0.036)
    box(pocket, 0x45998a, 0, 0.054, 0.034, 0.236, 0.088, 0.052)
    egg(pocket, gold, 0, 0.041, 0.064, 0.021, 0.021, 0.01)
    const strap = group(spine, s * 0.223, 0.44, 0.186)
    strap.rotation.set(0, s * 0.623, -s * 0.152)
    box(strap, leather, 0, 0, 0, 0.086, 0.209, 0.049, 0.016)
    box(strap, gold, 0, -0.048, 0.024, 0.096, 0.041, 0.024, 0.01)
    box(strap, leather, 0, -0.048, 0.036, 0.066, 0.015, 0.005, 0.002)
    box(chest, leather, s * 0.182, 0.107, -0.448, 0.06, 0.289, 0.035)
    box(chest, gold, s * 0.182, 0.04, -0.468, 0.071, 0.038, 0.02)
    cyl(chest, leather, s * 0.18, 0.312, -0.344, 0.101, 0.057).rotation.z = PI / 2
    egg(head, skin, s * 0.397, -0.009, -0.018, 0.086, 0.111, 0.074)
    egg(head, rose, s * 0.436, -0.009, 0.026, 0.039, 0.063, 0.029)
    egg(head, hair, s * 0.327, 0.044, 0.144, 0.081, 0.181, 0.087)
    for (let i = 0; i < 3; i++) {
      const x = s * (0.21 + 0.022 * i),
        y = -0.044 + 0.012 * (i % 2)
      egg(head, 0xbd5835, x, y, faceDepth(x, y) - 0.002, 0.0057)
    }
    let eye = joint(head, 'Olho' + s, s * 0.149, 0.017, 0.359)
    eyes.push(eye)
    eye.rotation.y = s * 0.338
    egg(eye, ink, 0, 0, 0.003, 0.034, 0.051, 0.023)
    eye.rotation.x = 0.31
    egg(eye, 0xfffdf5, -0.009, 0.018, 0.024, 0.009)
    egg(eye, 0xebb073, 0.008, -0.024, 0.022, 0.004)
    const brow = group(head, s * 0.155, 0.099, 0.335)
    brow.rotation.set(0, s * 0.413, -s * 0.12)
    brows.push(brow)
    egg(brow, hair, 0, 0, 0, 0.076, 0.024, 0.021)
    for (let i = 0; i < 4; i++)
      egg(
        head,
        i % 2 ? hair : 0x622b24,
        s * (0.322 - i * 0.072),
        -0.178 - 0.057 * i,
        0.178 + 0.044 * i,
        0.089,
        0.097,
        0.092,
      )
    egg(head, 0x783325, s * 0.115, -0.142, 0.371, 0.151, 0.065, 0.078).rotation.set(0, s * 0.37, -s * 0.228)
  }
  // Shape the smile along the round surface of the beard.
  for (const [c, w, h, depth, offset] of [
    [ink, 0.094, 0.033, 0.021, 0],
    [rose, 0.059, 0.012, 0.012, -0.017],
  ]) {
    const shape = new T.SphereGeometry(1, 24, 14)
    const coords = shape.attributes.position
    for (let i = 0; i < coords.count; i++) {
      const u = coords.getX(i),
        x = u * w
      coords.setXYZ(i, x, offset + h * coords.getY(i) + 3.4 * x * x, depth * coords.getZ(i) - 1.22 * x * x)
    }
    shape.computeVertexNormals()
    mesh(smile, shape, c, 0, 0, c === ink ? 0 : 0.009)
  }
  egg(head, 0xff9460, 0, -0.066, 0.38, 0.105, 0.077, 0.091)
  let cap = joint(head, 'Chapéu', 0, 0.216, -0.024)
  const crown = lathe(cap, hat, [
    [0, -0.016],
    [0.432, -0.016],
    [0.542, -0.068],
    [0.567, -0.048],
    [0.56, -0.025],
    [0.455, 0.047],
    [0.425, 0.077],
    [0.372, 0.264],
    [0.346, 0.29],
    [0.305, 0.304],
    [0, 0.311],
  ])
  const piping = lathe(cap, gold, [
    [0.56, -0.059],
    [0.577, -0.043],
    [0.57, -0.023],
    [0.557, -0.019],
  ])
  // The rolled rim and its piping share a deformation, keeping their contact edge.
  for (const piece of [crown, piping]) {
    const g = piece.geometry,
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i),
        r = Math.hypot(x, z)
      const curl = ease((r - 0.43) / 0.135) * (0.061 * (x / 0.58) ** 2 - 0.022 * x + 0.013 * z)
      const dent =
        ease((y - 0.17) / 0.13) *
        (0.052 * (1 - ease(r / 0.34)) + 0.025 * Math.exp(-((x / 0.118) ** 2)) * Math.max(0, z / 0.32))
      p.setXYZ(i, x, y + curl - dent, z)
    }
    g.computeVertexNormals()
    // LatheGeometry duplicates its seam. Restore smooth shading on the shared meridian.
    const n = g.attributes.normal,
      stride = p.count / 49
    for (let i = 0; i < stride; i++) {
      const j = i + 48 * stride
      const normal = v().fromBufferAttribute(n, i).add(v().fromBufferAttribute(n, j)).normalize()
      n.setXYZ(i, ...normal.toArray())
      n.setXYZ(j, ...normal.toArray())
    }
  }
  for (const side of [-1, 1])
    for (const a of [1.11, 1.44]) {
      const vent = group(cap, side * 0.397 * sin(a), 0.202, 0.397 * cos(a))
      vent.rotation.set(-0.235, side * a, 0, 'YXZ')
      mesh(vent, new T.TorusGeometry(0.021, 0.005, 8, 20), gold)
      mesh(vent, new T.CircleGeometry(0.018, 20), leather, 0, 0, 0.001)
    }
  lathe(cap, leather, [
    [0.456, 0.045],
    [0.429, 0.089],
    [0.415, 0.139],
    [0.402, 0.144],
  ])
  cyl(cap, gold, 0, 0.097, 0.435, 0.076, 0.03).rotation.x = PI / 2
  egg(cap, green, -0.009, 0.097, 0.455, 0.038, 0.022, 0.009)
  mesh(cap, new T.CircleGeometry(0.028, 3, PI), green, 0.035, 0.097, 0.456)
  egg(cap, gold, -0.023, 0.1, 0.464, 0.005)
  let feather = joint(cap, 'Pena', -0.35, 0.094, 0.235)
  feather.rotation.y = -0.42
  // Curved quill, offset vanes and cut barbs, with a cream tip.
  const quill = (u) => [-0.057 * u * u, 0.34 * u, 0.034 * u * (1 - u)]
  const vane = new T.BufferGeometry(),
    coords = [],
    colors = [],
    tri = []
  for (let i = 0; i <= 40; i++) {
    const u = i / 40,
      [x, y, z] = quill(u)
    for (let j = 0; j < 5; j++) {
      const f = (j - 2) / 2
      const notch = (f > 0 ? [15, 28] : [10, 21, 32]).includes(i)
      const width = 0.061 * Math.pow(Math.max(0, sin(PI * u)), 0.72) * (0.79 + 0.39 * u) * (1 + 0.13 * f)
      coords.push(
        x + width * f * (notch && Math.abs(f) === 1 ? 0.42 : 1),
        y - 0.4 * width * Math.abs(f),
        z - 0.27 * width * f * f,
      )
      const color = new T.Color(
        u > 0.8 + 0.05 * Math.abs(f)
          ? white
          : u > 0.7 + 0.05 * Math.abs(f)
            ? 0x115554
            : f < 0
              ? 0x11a49a
              : 0x35d3b4,
      )
      colors.push(...color.toArray())
      let k = i * 5 + j
      if (i < 40 && j < 4) tri.push(k, k + 1, k + 5, k + 1, k + 6, k + 5)
    }
  }
  vane.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  vane.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  vane.setIndex(tri)
  vane.computeVertexNormals()
  add(feather, new T.Mesh(vane, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })))
  tube(feather, 0xffde92, 0.005, ...Array.from({ length: 7 }, (_, i) => quill(i / 7)))
  // Two-link chains. Compute desired orientations in model space, then convert to parent space.
  const fingers = []
  const wristMeshes = new WeakMap()
  const limbs = []
  function limb(p, s, leg) {
    let a = joint(p, (leg ? 'Coxa' : 'Braço') + s, s * (leg ? 0.166 : 0.333), leg ? 0 : 0.213, 0),
      b = joint(a, (leg ? 'Canela' : 'Antebraço') + s),
      end = joint(b, (leg ? 'Pé' : 'Mão') + s)
    let upper = group(a),
      lower = group(b)
    function seg(g, c, r, r2, endHeight = 1) {
      // Round both ends in model units, then use a normalized axis for the IK link.
      const path = []
      for (let i = 0; i <= 6; i++) {
        const a = (i * PI) / 12
        path.push([r * sin(a), (-r * cos(a)) / L])
      }
      for (let i = 0; i <= 6; i++) {
        const a = (i * PI) / 12
        path.push([r2 * cos(a), endHeight + (r2 * sin(a)) / L])
      }
      lathe(g, c, path)
    }
    const L = leg ? 0.367 : 0.359
    if (leg) {
      seg(upper, 0x305363, 0.145, 0.124)
      seg(lower, boot, 0.127, 0.108)
      cyl(lower, 0x182f32, 0, 0.235, 0, 0.141, 0.156)
      cyl(lower, gold, 0, 0.141, 0, 0.143, 0.067)
      // Reinforced toe, pull loop and leather tab.
      box(end, 0x19393c, 0, -0.016, 0.176, 0.237, 0.161, 0.162, 0.065)
      box(end, leather, 0, 0.081, -0.112, 0.066, 0.111, 0.027, 0.013)
      egg(end, gold, 0, 0.093, -0.129, 0.012, 0.012, 0.006)
      box(end, boot, 0, -0.004, 0.053, 0.231, 0.191, 0.386, 0.084)
      box(end, 0x19282d, 0, -0.088, 0.054, 0.245, 0.079, 0.401, 0.035)
      box(end, 0xb16f36, 0, -0.058, 0.054, 0.245, 0.029, 0.398, 0.014)
    } else {
      seg(upper, red, 0.128, 0.103, 0.598)
      seg(lower, skin, 0.089, 0.051, 0.975)
      for (let i of [0.21, 0.435]) cyl(upper, 0xa63826, 0, i, 0, 0.131 - i * 0.041, 0.072)
      lathe(upper, white, [
        [0.094, 0.54],
        [0.122, 0.56],
        [0.128, 0.6],
        [0.125, 0.768],
        [0.118, 0.807],
        [0.086, 0.826],
        [0, 0.826],
      ])
      cyl(upper, 0xeabc86, 0, 0.694, 0, 0.128, 0.046)
      lathe(lower, leather, [
        [0.055, 0.6],
        [0.078, 0.61],
        [0.079, 0.62],
        [0.073, 0.81],
        [0.067, 0.827],
        [0.048, 0.83],
      ])
      wristMeshes.set(end, lower)
      // The palm wraps the outside of a cylindrical grip along local Z.
      const palm = group(end)
      // Rounded metacarpals keep the outside fingers attached when the palm opens.
      const pad = new T.SphereGeometry(1, 32, 22)
      const coord = pad.attributes.position
      const soften = (x) => Math.sign(x) * Math.abs(x) ** 0.68
      for (let i = 0; i < coord.count; i++) {
        const y = soften(coord.getY(i))
        coord.setXYZ(
          i,
          0.035 * soften(coord.getX(i)) - s * 0.009 * y * y,
          0.073 * y,
          0.085 * soften(coord.getZ(i)),
        )
      }
      pad.computeVertexNormals()
      mesh(palm, pad, skin, s * 0.069, -0.001, 0)
      egg(palm, skin, s * 0.055, 0.059, 0.028, 0.038, 0.035, 0.053)
      const digits = []
      for (let i = 0; i < 4; i++) {
        const length = [0.067, 0.076, 0.08, 0.077][i]
        const proximal = joint(end, 'Dedo ' + s + '/' + i, s * 0.05, -0.046, (i - 1.5) * 0.039)
        const distal = joint(proximal, 'Falange ' + s + '/' + i, 0, -length, 0)
        egg(proximal, skin, 0, -length * 0.46, 0, 0.024, length * 0.5 + 0.017, 0.022)
        egg(distal, skin, 0, -length * 0.32, 0, 0.021, length * 0.41 + 0.015, 0.02)
        digits.push({ proximal, distal })
      }
      const thumb = joint(end, 'Polegar ' + s, s * 0.024, 0.06, 0.038)
      const tip = joint(thumb, 'Ponta do polegar ' + s, -s * 0.065, 0, 0)
      egg(thumb, skin, -s * 0.031, 0, 0, 0.056, 0.029, 0.031)
      egg(tip, skin, -s * 0.012, -0.021, 0, 0.027, 0.045, 0.028).rotation.z = -s * 0.49
      fingers.push((q, action, t) => {
        const loaded = q.fish || action === 9 || action >= 13 || ((action === 11 || action === 12) && s < 0)
        const flex = loaded
          ? 1
          : q.swim
            ? 0.045
            : action === 2
              ? 0.69
              : 0.29 + 0.08 * sin(t * PI * 2 + s * 0.7) - 0.19 * q.air
        // Reduce the aperture for thinner handles, particularly the reel knob.
        const inset = !loaded
          ? 0.014
          : q.fish && s > 0
            ? 0.013
            : action === 12 || action === 15
              ? 0.007
              : action === 11
                ? 0.004
                : 0
        palm.position.x = -s * (0.041 * (1 - flex) + inset * flex)
        for (const [i, { proximal, distal }] of digits.entries()) {
          proximal.position.x = s * (0.022 + (0.027 - inset) * flex)
          proximal.position.y = -0.046 + inset * flex
          const rest = 0.08 + 0.043 * (1.5 - i)
          proximal.rotation.z = -s * (rest + (1.278 - 8 * inset - rest) * flex)
          proximal.rotation.x = (1.5 - i) * (0.09 + 0.069 * q.swim) * (1 - flex)
          distal.rotation.z =
            -s * (0.21 + ([0.955, 1.17, 1.245, 1.19][i] + (i === 0 ? 47 : 42) * inset) * flex)
        }
        thumb.position.y = 0.062 - inset * flex - (1 - flex) * 0.024
        thumb.position.x = s * (0.024 - (1 - flex) * 0.023 + inset * flex * 0.46)
        thumb.rotation.y = s * ((1 - flex) * 0.94 - 0.1)
        thumb.rotation.z = s * ((1 - flex) * 1.04 - 0.03)
        tip.rotation.z = s * (0.35 * (1 - flex) + 0.095 + inset * 8)
      })
    }
    return (target, guide, plantedKnee = null) => {
      let start = a.getWorldPosition(v()),
        delta = target.clone().sub(start),
        d = delta.length(),
        axis = delta.normalize()
      let pole = guide ?? (leg ? v(s * 0.18, 0, 1) : v(s * 0.88, -1, -0.66))
      pole.addScaledVector(axis, -axis.dot(pole)).normalize()
      let bend = sqrt(Math.max(0.0001, L * L - d * d * 0.25)),
        mid = start.clone().lerp(target, 0.5).addScaledVector(pole, bend)
      if (plantedKnee) mid.copy(plantedKnee)
      function aim(j, next, g, dir) {
        let len = dir.length()
        j.quaternion
          .copy(j.parent.getWorldQuaternion(new T.Quaternion()).invert())
          // The rest axis points down. Referencing +Y produced half-turns under the hip.
          .multiply(new T.Quaternion().setFromUnitVectors(v(0, -1, 0), dir.normalize()))
          .multiply(new T.Quaternion(0, 0, 1, 0))
        g.scale.y = len
        next.position.y = len
      }
      aim(a, b, upper, mid.clone().sub(start))
      aim(b, end, lower, target.clone().sub(mid))
      end.quaternion.copy(b.getWorldQuaternion(new T.Quaternion()).invert())
      return end
    }
  }
  for (let s of [-1, 1]) limbs.push({ s, leg: limb(hip, s, true), arm: limb(chest, s, false) })
  const rod = joint(root, 'Vara'),
    crank = joint(rod, 'Manivela', 0.144, -0.109, -0.045)
  function shaft(p, c, z, r, l) {
    cyl(p, c, 0, 0, z, r, l).rotation.x = PI / 2
  }
  shaft(rod, leather, -0.009, 0.036, 0.382)
  for (let i of [-0.19, -0.156, 0.12, 0.166]) shaft(rod, gold, i, 0.04, 0.025)
  cyl(rod, dark, 0.042, -0.149, 0.18, 0.086, 0.13).rotation.z = PI / 2
  cyl(rod, gold, 0.106, -0.149, 0.18, 0.069, 0.03).rotation.z = PI / 2
  // Offset reel foot and gear case keep the winding hand clear of the spool.
  box(rod, dark, 0, -0.055, 0.157, 0.041, 0.083, 0.051, 0.012)
  box(rod, leather, 0.103, -0.136, 0.066, 0.036, 0.064, 0.274, 0.017).rotation.x = 0.19
  cyl(rod, gold, 0.13, -0.109, -0.045, 0.033, 0.031).rotation.z = PI / 2
  box(crank, dark, 0, 0.037, 0, 0.022, 0.096, 0.023)
  cyl(crank, leather, 0.105, 0.079, 0, 0.023, 0.187).rotation.z = PI / 2
  cyl(crank, gold, 0.012, 0.079, 0, 0.014, 0.045).rotation.z = PI / 2
  const spool = group(rod, 0.042, -0.149, 0.18)
  cyl(spool, 0x1f8275, 0.089, 0, 0, 0.055, 0.009).rotation.z = PI / 2
  for (let i = 0; i < 6; i++)
    cyl(spool, dark, 0.095, 0.035 * sin((i * PI) / 3), 0.035 * cos((i * PI) / 3), 0.009, 0.006).rotation.z =
      PI / 2
  const guides = []
  let parts = [],
    base = rod
  for (let i = 0; i < 12; i++) {
    base = joint(base, 'Vara ' + i, 0, 0, i ? 0.128 : 0.178)
    shaft(base, dark, 0.064, 0.018 - i * 0.00094, 0.132)
    if (i % 2 || !i) shaft(base, i % 4 === 1 ? red : gold, 0.116, 0.02 - i * 0.00094, 0.024)
    if (i % 3 === 2 || i === 0) {
      const r = 0.024 - 0.0011 * i
      const guide = group(base, 0, -r - 0.019, 0.125)
      mesh(guide, new T.TorusGeometry(r, 0.0032, 6, 16), 0xead7a5)
      cyl(guide, dark, 0, r + 0.009, 0, 0.004, 0.02)
      guides.push(guide)
    }
    parts.push(base)
  }
  const filament = new T.Line(
    new T.BufferGeometry().setFromPoints([v(), ...guides.map(() => v())]),
    new T.LineBasicMaterial({ color: 0x688887, transparent: true, opacity: 0.83 }),
  )
  filament.frustumCulled = false
  root.add(filament)
  let line = new T.Line(
    new T.BufferGeometry().setFromPoints(Array.from({ length: 25 }, () => v())),
    new T.LineBasicMaterial({ color: 0x376260, transparent: true, opacity: 0.75 }),
  )
  root.add(line)
  line.frustumCulled = false
  let bob = group(root)
  bob.name = 'Boia'
  egg(bob, white, 0, 0, 0, 0.049, 0.079, 0.049)
  egg(bob, red, 0, 0.029, 0, 0.051, 0.058, 0.051)
  cyl(bob, dark, 0, 0.09, 0, 0.01, 0.081)
  let boat = group(root)
  // Flared hull with a separate gunwale and inner wall.
  function hull(c, y0, w0, d0, y1, w1, d1) {
    const points = []
    function edge(i, y, w, d) {
      let a = (2 * PI * i) / 32
      return [w * sin(a) * (1 - 0.18 * cos(a)), y + 0.081 * cos(a) ** 4, d * cos(a)]
    }
    for (let i = 0; i < 32; i++) {
      let a = edge(i, y0, w0, d0),
        b = edge(i + 1, y0, w0, d0),
        c = edge(i, y1, w1, d1),
        d = edge(i + 1, y1, w1, d1)
      points.push(...a, ...b, ...d, ...a, ...d, ...c)
    }
    let geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.computeVertexNormals()
    let wall = mesh(boat, geo, c)
    wall.material.side = T.DoubleSide
  }
  hull(green, -0.39, 0.51, 1.21, 0.363, 0.688, 1.6)
  hull(white, 0.242, 0.667, 1.55, 0.306, 0.686, 1.59)
  hull(0xc57635, 0.365, 0.69, 1.605, 0.435, 0.701, 1.621)
  hull(0xe59a4e, 0.435, 0.701, 1.621, 0.435, 0.614, 1.528)
  hull(leather, 0.435, 0.614, 1.528, -0.25, 0.46, 1.2)
  cyl(boat, 0x9c532d, 0, -0.043, 0, 0.55, 0.078).scale.z = 2.25
  box(boat, 0xcf8141, 0, 0.4, -0.118, 1.288, 0.07, 0.35)
  for (let s of [-1, 1]) {
    cyl(boat, gold, s * 0.652, 0.505, 0.43, 0.038, 0.161)
    egg(boat, dark, s * 0.652, 0.573, 0.43, 0.065)
  }
  let stool = group(root),
    hammer = group(root),
    workpiece = group(root, -0.368, 0, 0.635),
    oars = [],
    contacts = []
  for (let i = 0; i < 3; i++)
    box(workpiece, [0x9d532d, 0xc58449, 0xf1ab63][i], 0, 0.035 + i * 0.07, 0, 0.29, 0.07, 0.24, 0.009)
  cyl(workpiece, dark, 0, 0.21, 0, 0.017, 0.003)
  cyl(stool, leather, 0, 0.203, -0.127, 0.231, 0.407, 0.263, 12)
  cyl(stool, 0xc58449, 0, 0.416, -0.127, 0.241, 0.034)
  hammer.name = 'Martelo'
  cyl(hammer, leather, 0, 0.094, 0, 0.032, 0.433)
  cyl(hammer, gold, 0, -0.107, 0, 0.039, 0.019)
  cyl(hammer, gold, 0, 0.203, 0, 0.036, 0.032)
  for (let i = 0; i < 3; i++) cyl(hammer, 0x9b5238, 0, 0.102 + i * 0.026, 0, 0.033, 0.015)
  for (let s of [-1, 1]) cyl(hammer, 0x778d97, 0, 0.286, s * 0.137, 0.062, 0.023).rotation.x = PI / 2
  box(hammer, 0x415263, 0, 0.286, 0, 0.128, 0.135, 0.298, 0.028)
  for (let side of [-1, 1]) {
    let paddle = group(root)
    cyl(paddle, 0xb66937, 0, 0.727, 0, 0.036, 1.62)
    box(paddle, 0xe39642, 0, 1.518, 0, 0.249, 0.56, 0.064, 0.031)
    box(paddle, green, 0, 1.68, 0, 0.252, 0.082, 0.066)
    paddle.name = 'Remo' + side
    oars.push(paddle)
    let shadow = new T.Mesh(
      new T.CircleGeometry(1, 32),
      new T.MeshBasicMaterial({ color: 0x582b1d, transparent: true, opacity: 0.38, depthWrite: false }),
    )
    add(root, shadow)
    shadow.rotation.x = -PI / 2
    shadow.userData.ignore = true
    contacts.push(shadow)
  }
  boat.userData.part = 'Barco'
  stool.userData.part = 'Banco'
  workpiece.userData.part = 'Madeira'
  line.userData.part = filament.userData.part = 'Linha'
  spool.userData.part = 'Carretel'
  const leader = group(bob),
    catchPivot = group(leader, 0, -0.155, 0),
    trout = showCatch ? buildFish('truta') : null
  if (trout) {
    catchPivot.add(trout.root)
    cyl(leader, 0xe2f8ed, 0, -0.1, 0, 0.003, 0.11)
  }
  // The IK target is the centre of the grip. The wrist ends on the palm side.
  function wrist(hand, held, s) {
    const lower = wristMeshes.get(hand)
    const local = hand.worldToLocal(hand.parent.getWorldPosition(v()))
    if (held) hand.rotateZ(s * Math.atan2(local.y, s * local.x))
    const anchor = held ? v(s * 0.094, 0, 0) : local.normalize().multiplyScalar(0.044)
    const dir = hand.parent.worldToLocal(hand.localToWorld(anchor))
    lower.scale.y = dir.length()
    lower.quaternion.setFromUnitVectors(up, dir.normalize())
  }
  const kit = equipment(root)
  let prev = null,
    blend = 0,
    source
  function update(t, action, dt = 0.016, game = null) {
    const ride = kit.sample(action, t, game?.vehicle),
      carry = action === 12 || !!game?.carry
    let run = action === 2,
      moving = action === 1 || run || action === 12,
      fish = game ? game.rod : action === 0 || (action >= 4 && action <= 7),
      gait = run ? tuning.run : tuning.walk,
      phase = moving && game?.stride != null ? 2 * PI * game.stride : (2 * PI * t) / (run ? 0.68 : carry && !moving ? 4 : 1),
      sway = -cos(phase - (run ? 0.13 : 0.24)),
      cycle = (2 * PI * t) / [4, 2, 1.36, 2, 4, 2, 2, 4, 4, 4, 4, 2, 4, 4, 4, 4][action],
      breath = sin(cycle)
    let cast = action === 4 ? t : action === 7 ? t : 0
    let pulse = (a, b, c, d) => ease((cast - a) / (b - a)) * (1 - ease((cast - c) / (d - c)))
    let charge = pulse(0.12, 1.02, 1.04, 1.48),
      snap = pulse(1.02, 1.46, 1.46, 2.17),
      out = pulse(1.31, 2.13, action === 7 ? 5.87 : 3.13, action === 7 ? 6.79 : 3.98)
    let strike =
      action === 5
        ? ease((t - 0.38) / 0.21) * (1 - ease((t - 0.72) / 0.98))
        : action === 7
          ? pulse(3.25, 3.46, 3.58, 4.32)
          : 0
    let reel = action === 6 ? 1 : action === 7 ? pulse(3.73, 4.18, 5.99, 6.62) : 0
    if (action === 5 || action === 6) out = 1
    let landed = action === 7 ? pulse(5.97, 6.79, 7.48, 8) : 0
    let pull = sin(PI * 2 * t) * reel
    let jump = action === 3 ? clamp((t - 0.42) / 0.83) : 0,
      air = 4 * jump * (1 - jump),
      crouch =
        action === 3
          ? ease(t / 0.33) * (1 - ease((t - 0.33) / 0.14)) +
            ease((t - 1.17) / 0.21) * (1 - ease((t - 1.38) / 0.53))
          : 0
    let swim = action === 8,
      row = action === 9,
      sit = action === 10 || row,
      build = action === 11
    let stroke = PI * t,
      drive = cos(stroke),
      sweep = sin(stroke),
      swing = t % 1,
      windup = +build * ease((swing - 0.08) / 0.31) * (1 - ease((swing - 0.39) / 0.19)),
      hit = +build * ease((swing - 0.412) / 0.283) * (1 - ease((swing - 0.72) / 0.28))
    boat.visible = row
    stool.visible = sit && !row
    hammer.visible = workpiece.visible = build
    oars.forEach((o) => (o.visible = row))
    const ramp = (u) => (u <= 0 ? 0 : u < 0.3 ? (u * u) / 0.6 : u - 0.15)
    // Evaluate damped follow-through in clip time, including when scrubbing in reverse.
    const settle = (age, frequency, damping, duration) => {
      if (age <= 0 || age >= duration) return 0
      return (
        sin(age * frequency) * Math.exp(-damping * age) * ease(age / 0.047) * ease((duration - age) / 0.14)
      )
    }
    const castRebound = settle(cast - 1.45, 23, 5.9, 1.05)
    const landing = action === 3 ? settle(t - 1.25, 19, 6.5, 0.72) : 0
    const impact = build ? settle(swing - 0.695, 32, 12, 0.3) : 0
    let pose = {
      castRebound,
      follow: 0.13 * castRebound + 0.22 * landing + 0.13 * impact,
      trail: moving ? (run ? 0.28 : 0.14) * sin(2 * phase - 1.25) : 0,
      setback: -0.113 * crouch,
      x: moving ? 0.044 * sin(phase) : 0.015 * breath + -0.012 * charge,
      y:
        0.8 +
        0.01 * breath +
        (moving
          ? run
            ? -0.059 - 0.052 * cos(phase * 2 - 1.16)
            : -0.027 - 0.029 * cos(phase * 2 - 0.55)
          : 0) -
        0.082 * charge -
        0.073 * snap -
        0.1 * strike -
        0.046 * reel -
        0.18 * crouch +
        0.39 * air,
      lean:
        (run ? 0.25 : moving ? 0.105 : 0.035) +
        0.018 * breath -
        0.16 * charge +
        0.15 * snap -
        0.23 * strike -
        0.1 * reel +
        0.071 * pull +
        0.31 * crouch +
        0.14 * air,
      turn: (moving ? -0.214 * sway : 0) - 0.592 * charge + 0.186 * snap + 0.14 * strike,
      tilt:
        0.456 +
        0.319 * landed +
        0.035 * breath +
        1.68 * charge -
        0.375 * snap +
        0.8 * strike +
        0.26 * reel -
        0.194 * pull,
      gripX: -0.099 - 0.349 * charge - 0.055 * sin(PI * charge) - 0.024 * strike + 0.045 * reel,
      gripY:
        1.19 + 0.014 * breath + 0.211 * charge + 0.038 * snap + 0.198 * strike + 0.048 * reel - 0.07 * pull,
      gripZ:
        0.549 - 0.143 * charge + 0.047 * sin(PI * charge) + 0.059 * snap - 0.009 * strike + 0.003 * reel,
      out,
      reel,
      charge,
      snap,
      strike,
      landed,
      swim: +swim,
      build: +build,
      hit,
      blink: Math.exp(-((((t % 4) - 2.68) / 0.065) ** 2)),
      nod: 0.038 * sin(cycle * 2) + 0.15 * hit + 0.18 * build + 0.12 * crouch - 0.11 * landed,
      look: (moving || swim ? 0 : -0.16) + 0.1 * breath + 0.35 * landed + 0.22 * reel,
      roll: 0.04 * breath + 0.057 * charge,
      flick: sin(cycle * 4),
      air,
      fish: +fish,
      // Ramp crank speed up and down, preserving five full turns.
      spin: action === 7 ? PI * 4 * (ramp(t - 3.84) - ramp(t - 6.34)) : reel * PI * 4 * t,
    }
    if (sit) {
      pose.y = 0.625
      pose.lean = row ? 0.1 + 0.241 * drive : 0.02 + 0.047 * breath
    }
    if (swim) {
      pose.y = -0.52 + 0.061 * sweep
      pose.lean = 0.92 + 0.077 * drive
      pose.turn = 0.15 * sweep
    }
    // Solve pelvis height around a fixed kneeling contact. Neither the knee
    // nor the boot tip should skate sideways during the hammer swing.
    let plantedKnee
    if (build) {
      pose.lean = 0.225 + 0.409 * hit - 0.05 * windup
      pose.turn = 0.06 * hit
      plantedKnee = v(-0.301, 0.128, -0.417 + sqrt(0.367 ** 2 - 0.082 ** 2 - 0.1345 ** 2))
      const yaw = -0.34 * pose.turn
      const dx = pose.x - 0.166 * cos(yaw) - plantedKnee.x
      const dz = 0.166 * sin(yaw) - plantedKnee.z
      pose.y = plantedKnee.y + sqrt(0.367 ** 2 - dx ** 2 - dz ** 2)
    }
    for (let { s } of limbs) {
      pose['ax' + s] = (run ? 0.509 : 0.467) * s
      let step = ((phase + (s < 0 ? PI : 0)) % (2 * PI)) / (2 * PI),
        stance = gait.stance,
        u = clamp((step - stance) / (1 - stance)),
        lift = sin(PI * u) ** 2
      // The swing enters and leaves with the same rearward speed as the planted boot.
      let edge = u < 0.5 ? u : 1 - u
      let recovery =
        -cos(PI * u) - ((Math.sign(0.5 - u) * 2 * (1 - stance)) / stance) * edge * (1 - ease(edge / 0.18))
      pose['z' + s] =
        (moving ? gait.reach * (step < stance ? 1 - (2 * step) / stance : recovery) : s * 0.083) +
        0.127 * s * air
      if (moving) {
        // Roll the rounded sole around its contact edge. Integrating the
        // arc length keeps the planted toe/heel from sliding on the dock.
        const push = run ? 0.43 : 0.32,
          strikeAngle = run ? -0.082 : -0.15,
          contact = step / stance,
          pitch =
            step < stance
              ? strikeAngle * (1 - ease(contact / 0.24)) + push * ease((contact - 0.55) / 0.45)
              : push * (1 - ease(u / 0.67)) +
                strikeAngle * ease((u - 0.51) / 0.49) +
                lift * ((run ? 0.66 : 0.47) * (1 - u) - 0.18 * u),
          edgeZ = pitch >= 0 ? 0.2195 : -0.1115,
          travel = 0.0925 * sin(pitch) + edgeZ * (1 - cos(pitch)) + 0.035 * pitch
        pose['r' + s] = pitch
        const vertical = sin(pitch)
        const rocker = 0.054 * vertical + 0.1655 * Math.hypot(vertical, 0.097 * lift)
        pose['h' + s] = 0.0925 * (cos(pitch) - 1) + rocker + lift * (run ? 0.103 : 0.105)
        pose['z' + s] += travel * cos(0.139)
        pose['rollX' + s] = s * travel * sin(0.139)
      } else {
        pose['rollX' + s] = 0
        pose['h' + s] = air * (0.484 + 0.063 * s)
        pose['r' + s] = air * 0.31
      }
      pose['az' + s] =
        s * sway * (run ? 0.378 : moving ? 0.296 : 0) - 0.255 * crouch + 0.337 * air + (run ? 0.145 : 0)
      pose['ay' + s] =
        0.744 +
        (moving ? 0.1 * sway * sway : 0) +
        (run ? 0.235 + 0.148 * s * sway : 0) +
        0.52 * air -
        0.13 * crouch
      if (sit) {
        pose['z' + s] = 0.449
        pose['h' + s] = 0
        let rowingAxis = v(s * 0.864, -0.583 - 0.19 * sweep, -0.62 * drive).normalize()
        pose['az' + s] = row ? 0.43 - 0.312 * rowingAxis.z : 0.264
        pose['ay' + s] = row ? 0.573 - 0.312 * rowingAxis.y : 0.721
        pose['ax' + s] = row ? s * 0.652 - 0.312 * rowingAxis.x : s * 0.389
      }
      if (swim) {
        pose['z' + s] = -0.661
        pose['h' + s] = pose.y - 0.129 + s * 0.111 * sin(stroke * 4)
        pose['r' + s] = 2.49 + 0.175 * s * sin(stroke * 4 - 0.77)
        pose['az' + s] = 0.591 + 0.216 * drive
        pose['ay' + s] = -0.243 - 0.107 * sweep + 0.05 * drive
        pose['ax' + s] = s * (0.63 + 0.123 * sweep)
      }
      if (build) {
        pose['z' + s] = s < 0 ? -0.417 : 0.57
        if (s < 0) pose['h' + s] = 0.1345
        pose['rollX' + s] = s < 0 ? -0.026 : 0.136
        pose['r' + s] = s < 0 ? 1.48 : 0
        pose['az' + s] = s < 0 ? 0.535 - 0.186 * hit + 0.069 * sin(PI * hit) : 0.454
        pose['ay' + s] = s < 0 ? 1.087 - 0.727 * hit + 0.061 * windup : 0.734
        pose['ax' + s] = s < 0 ? -0.368 - 0.166 * (1 - hit) : 0.479
      }
    }
    if (carry) {
      pose['ax-1'] = -0.662 + 0.013 * cos(phase)
      pose['ay-1'] = 0.796 - 0.019 * cos(phase * 2 - 0.42)
      pose['az-1'] = 0.06 - 0.102 * sway
      pose.turn *= 0.55
      pose.x = 0.031 + 0.018 * sin(phase)
      pose.roll = -0.035
    }
    if (game) {
      // The world owns vertical jump displacement and water level.
      if (action === 3) pose.y -= 0.39 * air
      if (game.opening) {
        const { rise, fold } = game.opening
        pose.y += 0.175 * rise
        pose.lean += 0.25 * sin(PI * rise)
        for (const { s } of limbs) {
          pose['z' + s] = T.MathUtils.lerp(0.449 + 0.032 * s * sin(t * 1.1) * (1 - fold), s * 0.083, rise)
          pose['az' + s] *= 1 - rise
          pose['h' + s] = 0.1 * sin(PI * fold)
        }
      }
      if (game.handles) {
        pose.lean =
          0.08 + 0.58 * ease((Math.max(game.handles.right.at.z, game.handles.left.at.z) - 0.3) / 0.56)
        pose['h-1'] = pose.h1 = 0.071
        for (const { s } of limbs) {
          const { at } = game.handles[s < 0 ? 'right' : 'left']
          pose['ax' + s] = at.x
          pose['ay' + s] = at.y
          pose['az' + s] = at.z
        }
      }
      if (game.heightAt && [0, 1, 2, 4, 5, 6, 7, 12].includes(action)) {
        for (const { s } of limbs)
          pose['h' + s] += game.heightAt(s * 0.193 + pose['rollX' + s], pose['z' + s])
      }
    }
    if (ride) {
      const { height, tilt, lean, sway, turn } = ride
      pose.x = -height * sin(tilt) + sway
      pose.y = height * cos(tilt) + (ride.ground ?? 0)
      pose.turn = 0.103 * turn
      pose.lean = lean
      pose.look = 0.332 * turn
      pose.roll = -tilt * 0.65
      pose.nod = -0.035 + 0.022 * sin(phase * 2)
    }
    // A different support or prop starts a fresh pose, avoiding interpolation through the torso.
    if (prev && (action >= 8 || prev.action >= 8 || prev.pose.fish !== pose.fish)) {
      prev = null
      blend = 0
    }
    if (prev && prev.action !== action) {
      source = { ...prev.pose }
      // Blend the shortest angular path even after several completed crank turns.
      source.spin -= Math.round((source.spin - pose.spin) / (2 * PI)) * 2 * PI
      blend = 1
    }
    blend = Math.max(0, blend - dt * 3.9)
    if (blend) for (let k in pose) {
      // The feet already follow the distance travelled during acceleration.
      if (moving && game?.stride != null && /^(z|h|r|rollX)-?1$/.test(k)) continue
      pose[k] += (source[k] - pose[k]) * ease(blend)
    }
    prev = { action, pose }
    const q = pose
    fingers.forEach((fn) => fn(q, carry ? 12 : action, t))
    hip.position.set(q.x, q.y, q.setback)
    hip.rotation.set(0, -q.turn * 0.34, ride?.tilt ?? 0)
    spine.rotation.set(q.lean * 0.62, q.turn * 0.86, ride ? ride.tilt * 0.45 : -q.x * 0.7)
    chest.rotation.set(q.lean * 0.38, q.turn * 0.48, ride ? 0 : -q.x * 0.37)
    head.rotation.set(-q.lean * 0.75 + q.nod, q.look - 0.68 * q.turn, q.roll)
    for (let e of eyes) e.scale.y = 1 - 0.965 * q.blink
    brows.forEach(
      (b, i) =>
        (b.rotation.z =
          (i ? 1 : -1) * (-0.12 + 0.26 * q.charge + 0.23 * q.strike + 0.12 * q.reel - 0.12 * q.landed)),
    )
    smile.scale.y = 1 + 0.48 * q.strike + 0.31 * q.landed - 0.28 * q.charge
    brows.forEach(
      (b, i) =>
        (b.position.y =
          0.099 + 0.015 * q.strike + 0.011 * q.landed - 0.012 * q.charge + 0.004 * sin(cycle + i)),
    )
    smile.scale.x = 1 + 0.22 * q.landed - 0.13 * q.charge
    feather.rotation.z = 0.48 + 0.069 * q.flick + q.lean * 0.4 + q.follow + 0.29 * q.trail
    scarf.rotation.x = 0.24 * sin(4 * cycle - 0.58) + q.lean + 0.12 * q.reel + q.trail - q.follow
    scarf.rotation.z = 0.15 * q.trail + 0.27 * q.follow
    rod.visible = line.visible = bob.visible = q.fish > 0.5
    // The primary hand carries the rod even during equipment transitions.
    rod.position.set(q['ax-1'], q['ay-1'], q['az-1']).lerp(v(q.gripX, q.gripY, q.gripZ), q.fish)
    rod.rotation.set(-q.tilt, 0.24, 0.32 * q.charge, 'ZYX')
    crank.rotation.x = q.spin
    spool.rotation.x = q.spin * 2 + q.out * 8 * PI
    parts.forEach(
      (p, i) =>
        (p.rotation.x =
          ((0.007 +
            0.037 * q.reel +
            0.119 * q.strike +
            0.077 * q.snap -
            0.077 * q.charge +
            0.043 * q.castRebound * ((i + 1) / 12) ** 2) *
            (i + 1)) /
          12),
    )
    for (let { s, leg, arm } of limbs) {
      if (ride) {
        const i = s < 0 ? 0 : 1
        contacts[i].visible = false
        const ankle = ride.supports[i]
          .clone()
          .add(v(0, 0.1475, -0.066).applyAxisAngle(v(0, 0, 1), ride.tilt))
        const foot = leg(ankle, v(s * (ride.jeep ? 0.246 : 0.69), 0.19, 1))
        foot.rotateZ(ride.tilt)
        const hand = arm(ride.grips[i], v(s * 0.92, -1, -0.52))
        if (ride.jeep) {
          hand.rotateX(-0.197)
          hand.rotateZ(-0.55 * ride.turn)
          hand.rotateX(-PI / 2)
        } else {
          hand.rotateZ(ride.tilt)
          hand.rotateY(PI * 0.5 + ride.turn * (action === 13 ? 0.164 : 0.193))
          hand.rotateZ(-s * 1.05)
        }
        wrist(hand, true, s)
        continue
      }
      let foot = leg(
        v(s * 0.193 + q['rollX' + s], 0.128 + q['h' + s], q['z' + s]),
        v(s * 0.14, -q.swim, 1 - q.swim),
        s < 0 ? plantedKnee : null,
      )
      foot.rotateY(s * 0.139)
      foot.rotateX(q['r' + s])
      let handle = s < 0 ? rod.position : crank.localToWorld(v(0.104, 0.079, 0))
      let hand = arm(
        v(q['ax' + s], q['ay' + s], q['az' + s]).lerp(handle, s < 0 ? 1 : q.fish),
        v(
          s * (1.22 + q.swim * 0.36 + 0.63 * q.fish) + (s > 0 ? 0.38 * q.fish : 0),
          -1 + q.swim * 0.81,
          -0.66 - 0.54 * q.swim + (s > 0 ? 0.14 * q.fish : 0.56 * q.fish),
        ),
      )
      let j = s < 0 ? 0 : 1
      let shade = contacts[j]
      const soleOffset = 0.054 * cos(q['r' + s]) - 0.0925 * sin(q['r' + s])
      shade.position.set(
        s * 0.193 + q['rollX' + s] + s * sin(0.139) * soleOffset,
        0.003,
        q['z' + s] + cos(0.139) * soleOffset,
      )
      shade.visible = !swim && !row
      shade.scale.set(0.159, 0.223, 1)
      shade.material.opacity = 0.34 * clamp(1 - q['h' + s] * 5)
      if (row) {
        let o = oars[j]
        o.position.copy(hand.getWorldPosition(v()))
        o.quaternion.setFromUnitVectors(
          up,
          game?.handles
            ? game.handles[s < 0 ? 'right' : 'left'].dir.clone().negate()
            : v(s * 0.864, -0.583 - 0.19 * sweep, -0.62 * drive).normalize(),
        )
      }
      if (build && s < 0) {
        hammer.position.copy(hand.getWorldPosition(v()))
        hammer.rotation.x = 0.4 + (PI / 2 - 0.4) * q.hit - 0.18 * windup
      }
      if (!q.fish && !row && !(s < 0 && (build || carry))) {
        hand.rotateX(q.swim * 1.4 + 0.36 * q['az' + s] - 0.09 + 0.24 * q.air)
        hand.rotateZ(s * (q.swim * 0.45 + 0.1))
      }
      if (q.fish) hand.quaternion.multiply(rod.quaternion)
      if (s > 0 && q.fish) hand.rotateY(PI / 2)
      if (row)
        hand.quaternion.multiply(
          new T.Quaternion().setFromUnitVectors(
            v(0, 0, 1),
            v(0, 1, 0).applyQuaternion(oars[j].quaternion).multiplyScalar(s),
          ),
        )
      if (build && s < 0) {
        hand.quaternion.multiply(hammer.quaternion)
        hand.rotateX(-PI / 2)
      }
      if (swim) {
        hand.rotateZ(-s * 1.15)
        hand.rotateX(-0.45 + 0.28 * sin(stroke))
      }

      if (carry && s < 0) {
        kit.bucket.position.copy(hand.getWorldPosition(v()))
        kit.bucket.rotation.set(
          0.185 * cos(phase - 0.68),
          0.07 * sin(phase),
          -0.034 + 0.039 * sin(phase - 0.27),
        )
        hand.quaternion.multiply(kit.bucket.quaternion)
        hand.rotateY(PI / 2)
      }
      wrist(hand, q.fish || row || ((build || carry) && s < 0), s)
    }
    filament.visible = rod.visible
    const thread = filament.geometry.attributes.position
    thread.setXYZ(0, ...rod.localToWorld(v(0.035, -0.149, 0.264)).toArray())
    guides.forEach((g, i) => thread.setXYZ(i + 1, ...g.getWorldPosition(v()).toArray()))
    thread.needsUpdate = true
    let tip = guides.at(-1).getWorldPosition(v()),
      end = tip.clone().add(v(0.03 * sin(t * PI), -0.764 - 0.06 * breath, 0.094 * sin(PI * t)))
    end.lerp(v(0.55, -0.205 + 0.028 * sin(t * PI * 2), 2.53), q.out)
    // Release the float into a parabolic flight and pull it back along the water.
    const flight = cast < 2.2 ? sin(PI * q.out) : 0
    end.y += 0.51 * flight
    end.z += 0.35 * flight - 0.31 * q.reel
    const bite =
      action === 7 ? pulse(2.65, 2.77, 2.79, 2.96) * 0.058 + pulse(3.02, 3.23, 3.26, 3.47) * 0.135 : 0
    end.y -= bite
    bob.position.copy(end)
    bob.rotation.z = 0.13 * q.out * sin(4 * PI * t) + bite * 2
    leader.visible = !!trout && action === 7 && t > 5.86 && t < 7.94
    if (leader.visible) {
      trout.update(t * 1.8)
      trout.root.position.copy(trout.mouth()).negate()
      catchPivot.rotation.set(0.17 * sin(t * 9), -0.34 + 0.32 * cos(t * 6), PI / 2 + 0.28 * sin(t * 10))
      catchPivot.scale.setScalar(0.68 * pulse(5.86, 6.23, 7.68, 7.94))
    }
    let a = line.geometry.attributes.position
    for (let i = 0; i <= 24; i++) {
      let f = i / 24,
        b = tip.clone().lerp(end, f)
      a.setXYZ(
        i,
        b.x,
        b.y + sin(PI * f) * (0.185 * flight - (0.095 - 0.065 * q.reel) * q.out),
        b.z + 0.026 * sin(PI * f),
      )
    }
    a.needsUpdate = true
    if (game) {
      // The lake already supplies the line, float, hull, oars, seat and dropped items.
      line.visible = bob.visible = boat.visible = stool.visible = false
      for (const o of oars) o.visible = false
      kit.bucket.visible = game.bucket
      for (const o of contacts) o.visible = false
      if (game.search) hammer.visible = workpiece.visible = false
    }
  }
  return { root, bones, update, bob, tip: guides.at(-1), rod }
}
