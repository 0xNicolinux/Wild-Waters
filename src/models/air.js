import * as THREE from 'three'

/** Lake birds and insects. Position the supplied root externally, then sample time in seconds. */
export function air(id) {
  const { sin, cos, PI } = Math
  const ink = 0x1c2234,
    cream = 0xfff1cb,
    white = 0xfffcf1,
    orange = 0xf3912d
  const root = new THREE.Group(),
    ticks = [],
    palette = new Map()
  root.name = id
  function place(p, obj, x = 0, y = 0, z = 0) {
    p.add(obj)
    obj.position.set(x, y, z)
    return obj
  }
  const group = (p, ...pos) => place(p, new THREE.Group(), ...pos)
  const body = group(root)
  function surface(c) {
    if (c.isMaterial) return c
    if (!palette.has(c)) palette.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }))
    return palette.get(c)
  }
  const sphere = new THREE.SphereGeometry(1, 20, 14)
  // At taper > 0 the narrow end points towards -X.
  function egg(p, c, x, y, z, a, b, d, r = 0, taper = 0) {
    const g = taper ? sphere.clone() : sphere
    if (taper) {
      const v = g.attributes.position
      for (let i = 0; i < v.count; i++) {
        const f = 1 + taper * v.getX(i)
        v.setY(i, v.getY(i) * f)
        v.setZ(i, v.getZ(i) * f)
      }
      g.computeVertexNormals()
    }
    const m = place(p, new THREE.Mesh(g, surface(c)), x, y, z)
    m.scale.set(a, b, d)
    m.rotation.z = r
    return m
  }
  function sweep(p, c, points, r1, r2 = r1) {
    const path = new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v)))
    const count = 6 * (points.length - 1),
      g = new THREE.TubeGeometry(path, count, 1, 12, false)
    const pos = g.attributes.position,
      n = new THREE.Vector3()
    for (let i = 0; i <= count; i++) {
      const u = i / count,
        mid = path.getPointAt(u),
        r = r1 + (r2 - r1) * u
      for (let j = i * 13; j < i * 13 + 13; j++) {
        n.fromBufferAttribute(pos, j).sub(mid).multiplyScalar(r).add(mid)
        pos.setXYZ(j, n.x, n.y, n.z)
      }
    }
    g.computeVertexNormals()
    return place(p, new THREE.Mesh(g, surface(c)))
  }
  function eyes(p, x, y, z, r, ring) {
    for (const s of [-1, 1]) {
      const eye = group(p, x, y, s * z)
      eye.userData.part = 'Olhos'
      eye.rotation.y = s * 0.35
      if (ring) egg(eye, ring, 0, 0, 0, r * 1.28, r * 1.28, r * 0.56)
      egg(eye, 0x131423, 0, 0, s * 0.3 * r, r, r * 1.06, r * 0.7)
      egg(eye, white, 0.25 * r, 0.38 * r, s * 0.93 * r, 0.25 * r, 0.25 * r, 0.14 * r)
      ticks.push((t) => (eye.scale.y = 1 - 0.96 * Math.pow(Math.max(0, cos(1.93 * t + 2)), 480)))
    }
  }
  function webFeet(p, s, c) {
    const shin = group(p, -0.09, -0.134, s * 0.136)
    shin.userData.part = 'Patas'
    sweep(
      shin,
      c,
      [
        [0, 0, 0],
        [-0.074, -0.112, 0],
        [-0.028, -0.221, 0],
      ],
      0.032,
      0.022,
    )
    const foot = group(shin, -0.028, -0.221, 0)
    foot.userData.part = 'Patas'
    egg(foot, c, 0.065, 0, 0, 0.115, 0.019, 0.076, 0, 0.35)
    for (let i = -1; i <= 1; i++)
      egg(foot, c, 0.085, 0, i * 0.042, 0.113, 0.018, 0.019).rotation.y = -i * 0.422
    ticks.push((t) => {
      const phase = t * (baby ? 6.4 : swan ? 3.44 : 4.82) + (s < 0 ? PI : 0)
      // Fold the webbing forward on the recovery stroke, open for the push.
      const push = 0.5 - 0.5 * cos(phase)
      shin.rotation.z = -0.38 + 0.775 * sin(phase)
      foot.rotation.z = -0.63 - 0.82 * push - 0.6 * shin.rotation.z
      foot.scale.z = 0.42 + 0.58 * push
    })
  }
  function waderLeg(p, s) {
    const gold = 0xbd893e,
      hip = group(p, -0.053, -0.074, s * 0.105)
    hip.userData.part = 'Patas'
    const upper = group(hip),
      lower = group(hip),
      foot = group(hip)
    const a = 0.439,
      b = 0.509
    sweep(
      upper,
      gold,
      [
        [0, 0, 0],
        [0, -a, 0],
      ],
      0.031,
      0.023,
    )
    egg(upper, 0xd6e3eb, 0, -0.115, 0, 0.087, 0.166, 0.06)
    egg(lower, gold, 0, 0, 0, 0.037, 0.047, 0.034)
    sweep(
      lower,
      gold,
      [
        [0, 0, 0],
        [0, -b, 0],
      ],
      0.023,
      0.016,
    )
    egg(foot, gold, 0, 0, 0, 0.027, 0.025, 0.023)
    for (const k of [-1, 0, 1]) {
      sweep(
        foot,
        gold,
        [
          [0, 0, 0],
          [0.103, -0.022, 0.049 * k],
          [0.23 - 0.047 * Math.abs(k), -0.031, 0.092 * k],
        ],
        0.016,
        0.005,
      )
    }
    sweep(
      foot,
      gold,
      [
        [0, 0, 0],
        [-0.109, -0.029, 0],
      ],
      0.015,
      0.004,
    )
    // Two-segment inverse kinematics, phase-shifted legs with a distinct planted interval.
    ticks.push((t) => {
      const phase = (t / 2.45 + (s < 0 ? 0.5 : 0)) % 1
      const u = Math.max(0, (phase - 0.59) / 0.41),
        lift = sin(PI * u) ** 2
      const x = 0.035 + s * 0.022 + 0.142 * (u ? -cos(PI * u) : 1 - (2 * phase) / 0.59),
        y = -0.9 + 0.177 * lift
      const d = Math.hypot(x, y),
        theta = Math.atan2(x, -y)
      const bend = Math.acos((a * a + d * d - b * b) / (2 * a * d))
      const angle = theta - bend,
        kx = a * sin(angle),
        ky = -a * cos(angle)
      upper.rotation.z = angle
      lower.position.set(kx, ky, 0)
      lower.rotation.z = Math.atan2(x - kx, ky - y)
      foot.position.set(x, y, 0)
      foot.rotation.z = -0.684 * lift * (1 - u)
    })
  }
  const baby = id === 'duckling',
    swan = id === 'swan',
    heron = id === 'heron'
  if (baby || swan || heron || id === 'duck') {
    const tall = swan || heron
    const back = tall ? white : baby ? 0xffcf43 : 0x755544
    const wing = tall ? 0xe5eef4 : baby ? 0xffdc56 : 0xb2a48c
    const chest = tall ? 0xdee7ee : baby ? 0xffe78b : 0x9c4625
    const crown = tall ? white : baby ? back : 0x127567
    body.position.y = heron ? 1.01 : 0.35
    const trunk = group(body)
    if (heron) trunk.rotation.z = 0.32
    if (baby) trunk.scale.set(0.787, 1, 0.966)
    egg(trunk, back, -0.05, 0, 0, 0.57, 0.28, 0.312, 0, 0.36)
    egg(trunk, tall ? white : baby ? cream : 0xe2d8bc, -0.035, -0.069, 0, 0.51, 0.23, 0.303, 0, 0.28)
    egg(trunk, chest, 0.289, 0.021, 0, 0.271, 0.247, 0.258, 0.1)
    for (const s of [-1, 1]) {
      egg(
        trunk,
        tall ? white : baby ? back : ink,
        -0.504,
        0.12,
        s * 0.06,
        0.265,
        0.083,
        0.105,
        -0.37,
        0.52,
      ).rotation.y = s * 0.23
      const folded = group(trunk, -0.066, 0.046, s * 0.23)
      folded.userData.part = 'Asas'
      folded.rotation.z = swan ? -0.41 : -0.12
      egg(folded, wing, -0.061, 0.025, 0, 0.42, 0.192, 0.112, 0, 0.5)
      for (let i = 0; i < 4; i++) {
        const col = tall
          ? [white, 0xecf5f8, 0xd6e5ed, 0xb6cdda]
          : baby
            ? [0xffe580, 0xffdd62, 0xffce38, 0xffbc26]
            : [0x988273, 0xffefd2, 0x3652a2, 0x3b3946]
        egg(
          folded,
          col[i],
          -0.21 + i * 0.043,
          0.124 - i * 0.067,
          s * (0.05 + i * 0.005),
          0.286 - i * 0.021,
          0.069,
          0.055,
          -0.18,
          0.64,
        )
      }
      egg(folded, baby ? back : tall ? white : wing, 0.044, 0.025, s * 0.077, 0.254, 0.137, 0.056, 0, 0.42)
      ticks.push((t) => (folded.rotation.x = -s * (0.06 + 0.065 * sin(2.7 * t))))
      if (!heron) webFeet(body, s, swan ? ink : orange)
      else waderLeg(body, s)
    }
    const neck = group(body, 0.28, 0.108, 0)
    neck.userData.part = 'Pescoço'
    const head = group(neck, baby ? 0.015 : 0.08, baby ? 0.243 : 0.336, 0)
    head.userData.part = 'Cabeça'
    if (baby) head.scale.setScalar(1.22)
    if (swan)
      for (const s of [-1, 1]) {
        const tips = group(trunk, -0.033, 0.175, s * 0.155)
        tips.userData.part = 'Asas'
        for (let i = 0; i < 5; i++)
          egg(
            tips,
            i % 2 ? 0xe4eef5 : white,
            -0.202 + i * 0.029,
            0.064 - i * 0.03,
            s * (0.013 + i * 0.019),
            0.349,
            0.077,
            0.079,
            -0.54 + i * 0.094,
            0.64,
          )
        ticks.push((t) => (tips.rotation.x = -s * (0.16 + 0.079 * sin(2.7 * t - 0.24))))
      }
    if (tall) {
      const pts = heron
        ? [
            [0, 0, 0],
            [0.236, 0.24, 0],
            [0.082, 0.606, 0],
            [0.157, 0.761, 0],
            [0.295, 0.794, 0],
          ]
        : [
            [0, 0, 0],
            [0.169, 0.218, 0],
            [0.018, 0.63, 0],
            [0.09, 0.812, 0],
            [0.249, 0.823, 0],
          ]
      head.position.set(...pts.at(-1))
      const shape = sweep(neck, white, pts, 0.146, 0.083)
      const coords = shape.geometry.attributes.position,
        rest = coords.array.slice()
      ticks.push((t) => {
        const fold = sin(2.1 * t) * 0.032 + 0.139 * (0.5 + 0.5 * sin(t * 1.47 - 2)) ** 8
        const height = pts.at(-1)[1]
        for (let i = 0; i < coords.count; i++) {
          const progress = Math.max(0, Math.min(1, rest[i * 3 + 1] / height))
          coords.setX(i, rest[i * 3] + fold * (progress - 0.54 * sin(PI * progress)))
        }
        head.position.x = pts.at(-1)[0] + fold
        coords.needsUpdate = true
        shape.geometry.computeVertexNormals()
      })
      head.scale.setScalar(0.726)
      if (heron) {
        for (let i = 0; i < 3; i++)
          egg(neck, 0xe9eff2, 0.218 + i * 0.045, 0.126, 0, 0.222, 0.049, 0.075, 1.14 + i * 0.19, 0.54)
        for (const s of [-1, 1])
          egg(head, 0x475670, -0.237, 0.071, s * 0.088, 0.291, 0.027, 0.034, 0.218, 0.82)
      }
    } else if (!baby) {
      sweep(
        neck,
        0x9c4625,
        [
          [0, -0.05, 0],
          [0.06, 0.15, 0],
        ],
        0.163,
        0.121,
      )
      sweep(
        neck,
        cream,
        [
          [0.06, 0.136, 0],
          [0.069, 0.196, 0],
        ],
        0.126,
        0.12,
      )
      sweep(
        neck,
        crown,
        [
          [0.066, 0.182, 0],
          [0.08, 0.31, 0],
        ],
        0.124,
        0.136,
      )
    }
    egg(head, crown, 0, 0, 0, 0.243, 0.214, 0.22, -0.082)
    if (baby) {
      egg(head, 0xffdd61, 0.07, -0.076, 0, 0.195, 0.136, 0.216)
      for (let k = 0; k < 2; k++)
        egg(head, back, -0.072, 0.192, k * 0.036, 0.132, 0.038, 0.041, -0.59 + k * 0.29, 0.5)
      for (const s of [-1, 1]) egg(head, 0xffa53c, 0.079, -0.083, s * 0.211, 0.049, 0.024, 0.014)
    }
    if (id === 'duck') {
      for (const s of [-1, 1]) {
        egg(head, 0x188273, -0.056, -0.059, s * 0.192, 0.112, 0.052, 0.019, 0.164)
        egg(head, 0x2a917e, 0.055, 0.094, s * 0.182, 0.076, 0.018, 0.016, -0.18)
      }
    }
    if (swan) for (const s of [-1, 1]) egg(head, ink, 0.15, 0.007, s * 0.134, 0.116, 0.063, 0.055, -0.31)
    eyes(
      head,
      0.096,
      0.03,
      0.196,
      baby ? 0.047 : 0.037,
      heron ? 0xfbb532 : id === 'duck' ? 0x50372a : undefined,
    )
    const bill = group(head, 0.185, -0.022, 0)
    bill.userData.part = 'Bico'
    if (heron) {
      sweep(
        bill,
        0xf4a52d,
        [
          [0, 0, 0],
          [0.651, -0.05, 0],
        ],
        0.077,
        0.002,
      )
      sweep(
        bill,
        0xffcf62,
        [
          [0, 0.03, 0],
          [0.633, -0.046, 0],
        ],
        0.06,
        0.002,
      )
    } else {
      bill.rotation.z = swan ? -0.349 : -0.08
      if (baby) bill.scale.setScalar(0.79)
      const jaw = group(bill, 0.009, -0.037, 0)
      egg(jaw, swan ? ink : 0xb4571d, 0.103, -0.005, 0, 0.137, 0.036, 0.099)
      ticks.push((t) => (jaw.rotation.z = -0.157 * (0.5 + 0.5 * sin(4.2 * t + 0.1)) ** 13))
      egg(bill, swan ? 0xfb6633 : 0xffb125, 0.113, -0.009, 0, 0.142, 0.054, 0.112, 0, 0.129)
      if (swan) egg(bill, ink, 0.026, 0.043, 0, 0.074, 0.078, 0.104)
      for (const s of [-1, 1]) egg(bill, 0x602e26, 0.119, 0.038, s * 0.044, 0.019, 0.008, 0.01)
    }
    ticks.push((t) => {
      const nod = Math.pow(0.5 + 0.5 * sin(t * 1.47 - 2), 8)
      neck.rotation.z = (heron ? -0.843 : swan ? -0.722 : -0.25) * nod + 0.046 * sin(t * 2.1)
      head.rotation.y = 0.37 * sin(t * 1.7) + 0.116 * sin(t * 4.1)
      head.rotation.z = -0.3 * nod + 0.066 * cos(t * 3)
      if (heron) {
        trunk.rotation.z = 0.32 - 0.091 * nod + 0.019 * sin(t * 2.5)
        trunk.position.y = 0.009 * cos((t * PI * 4) / 2.45)
      } else {
        body.position.y = 0.35 + 0.028 * sin(t * 2.3)
        body.rotation.x = 0.045 * cos(t * 2.4)
        body.rotation.z = 0.04 * sin(t * 2.1)
      }
    })
  } else if (id === 'kingfisher' || id === 'bird') {
    const king = id === 'kingfisher'
    const back = king ? 0x098fba : 0x3b506b,
      dark = king ? 0x11538b : 0x202c44
    egg(body, back, 0, 0, 0, 0.437, 0.199, 0.18, 0.057, 0.35)
    egg(body, king ? 0xf48828 : cream, 0.035, -0.064, 0, 0.376, 0.166, 0.171, 0.04, 0.39)
    const head = group(body, 0.337, 0.123, 0)
    head.userData.part = 'Cabeça'
    egg(head, back, 0, 0, 0, 0.211, 0.191, 0.184)
    egg(head, cream, 0.048, -0.086, 0, 0.161, 0.114, 0.151)
    for (const s of [-1, 1]) {
      if (king) {
        egg(head, cream, -0.156, -0.021, s * 0.106, 0.088, 0.056, 0.047, 0.32)
        egg(head, back, -0.157, 0.118, s * 0.052, 0.152, 0.053, 0.076, -0.21, 0.59)
        egg(head, 0xee6b1c, -0.062, -0.019, s * 0.165, 0.104, 0.057, 0.024, 0.17)
        for (let k = 0; k < 3; k++)
          egg(head, 0x53d6db, -0.061 + k * 0.052, 0.117, s * 0.139, 0.024, 0.014, 0.012, 0.46)
      }
      egg(head, dark, 0.039, 0.017, s * 0.17, 0.141, 0.049, 0.023, -0.022, 0.58)
      if (!king) {
        egg(head, 0xcb5231, 0.103, -0.054, s * 0.097, 0.107, 0.064, 0.055, 0.135)
        egg(head, 0xfe9a58, 0.144, 0.073, s * 0.086, 0.056, 0.021, 0.044, 0.1)
        egg(head, cream, 0.022, 0.078, s * 0.165, 0.063, 0.012, 0.013, 0.18)
      }
      const tail = group(body, -0.275, -0.027, s * 0.042)
      tail.userData.part = 'Cauda'
      for (let k = 0; k < 3; k++) {
        const length = (king ? 0.228 : 0.207) + k * (king ? 0.023 : 0.094)
        egg(
          tail,
          k === 2 ? dark : back,
          -length * 0.76,
          0.012 * k,
          s * 0.027 * k,
          length,
          0.021,
          0.055,
          0.069,
          0.374,
        ).rotation.y = s * (king ? 0.105 : 0.077 + k * 0.102)
      }
      ticks.push((t) => {
        tail.rotation.y = s * (0.065 + 0.079 * sin(2.17 * t))
        tail.rotation.z = 0.049 * cos(3.1 * t) - 0.053
      })
      // The toes trail behind the body during flight.
      egg(body, king ? orange : ink, -0.192, -0.142, s * 0.064, 0.09, 0.018, 0.024, 0.29, 0.47)
      for (let i = -1; i <= 1; i++)
        egg(
          body,
          king ? 0xca652c : ink,
          -0.27,
          -0.157,
          s * 0.065 + i * 0.015,
          0.045,
          0.008,
          0.008,
          0.058,
          0.17,
        )

      const arm = group(body, 0.035, 0.045, s * 0.111)
      arm.userData.part = 'Asas'
      const wrist = group(arm, 0.017, 0, s * 0.389)
      for (let j = 0; j < 4; j++) {
        const feather = egg(
          arm,
          king ? 0x12618d : 0x334258,
          -0.136,
          0.012,
          s * (0.104 + 0.083 * j),
          0.185,
          0.029,
          0.064,
          0.022,
          0.46,
        )
        feather.rotation.y = s * 0.29
      }
      egg(arm, back, -0.028, 0, s * 0.193, 0.231, 0.074, 0.32)
      for (let i = 0; i < 5; i++) {
        const m = egg(
          wrist,
          i < 2 ? dark : i < 4 ? (king ? 0x166797 : 0x304668) : ink,
          0.022 - i * 0.061,
          0,
          s * (0.283 - i * 0.051),
          0.077,
          0.029,
          (king ? 0.355 : 0.435) - i * 0.049,
        )
        m.rotation.y = -s * (0.345 + i * 0.126)
      }
      egg(wrist, back, -0.021, 0, s * 0.058, 0.177, 0.053, 0.253).rotation.y = -s * 0.433
      for (let k = 0; k < 4; k++)
        egg(
          arm,
          king ? 0x59cde3 : 0x8299ac,
          -0.04 - 0.021 * k,
          0.062,
          s * (0.124 + k * 0.068),
          0.061,
          0.014,
          0.026,
        )
      ticks.push((t) => {
        const cycle = t * (king ? 13 : 8.4),
          phase = cycle + 0.16 * cos(cycle),
          power = king ? 0.72 + 0.265 * sin(t * 2.18) : 0.99 * Math.max(0, 0.38 + 0.62 * sin(t * 2.18))
        arm.rotation.x = -s * (0.157 + power * 0.904 * sin(phase))
        arm.rotation.z = power * 0.165 * cos(phase)
        arm.rotation.y = s * power * 0.104 * cos(phase - 0.65)
        wrist.rotation.x = -s * (-0.141 + power * 0.598 * sin(phase - 1.25))
        wrist.rotation.y = -s * power * (0.196 - 0.194 * cos(phase))
      })
    }
    eyes(head, 0.083, 0.03, 0.174, 0.038, king ? 0x09436a : 0x5b6985)
    sweep(
      head,
      king ? ink : orange,
      [
        [0.155, 0, 0],
        [king ? 0.542 : 0.353, -0.024, 0],
      ],
      0.064,
      0.003,
    )
    ticks.push((t) => {
      body.rotation.z = 0.071 * sin(t * 2.42)
      body.rotation.x = 0.129 * sin(t * 1.72)
      body.position.y = 0.056 * sin(t * 2.1) + 0.015 * cos(t * (king ? 13 : 8.4))
      head.rotation.z = 0.084 * cos(t * 3.04) - body.rotation.z
      head.rotation.y = 0.155 * sin(t * 2.25)
      head.rotation.x = -body.rotation.x * 0.7
    })
  } else {
    const monarch = id === 'butterfly',
      dragon = id === 'dragonfly'
    const jade = 0x168096,
      gold = 0xffbb38
    egg(body, dragon ? jade : ink, 0, 0, 0, 0.195, 0.09, 0.09)
    egg(body, dragon ? jade : ink, 0.194, 0.014, 0, 0.104, 0.1, 0.098)
    if (dragon) {
      for (let i = 0; i < 10; i++) {
        egg(
          body,
          i % 3 === 1 ? ink : jade,
          -0.149 - i * 0.076,
          0,
          0,
          0.056,
          0.051 - 0.002 * i,
          0.05 - 0.002 * i,
        )
        egg(body, 0x44e7dc, -0.154 - i * 0.076, 0.046 - 0.002 * i, 0, 0.03, 0.009, 0.018)
      }
    } else if (monarch) egg(body, ink, -0.229, -0.023, 0, 0.205, 0.059, 0.064, 0.115, 0.37)
    else {
      egg(body, 0xb64830, 0.105, 0, 0, 0.089, 0.112, 0.112)
      const lamp = new THREE.MeshStandardMaterial({ color: 0xffeda1, emissive: 0xc7ff47 })
      egg(body, lamp, -0.284, -0.021, 0, 0.186, 0.114, 0.117, 0.159)
      egg(body, ink, -0.138, 0.028, 0, 0.17, 0.12, 0.124, 0.18)
      // A bell-shaped alpha profile avoids a hard edge at peak brightness.
      const pixels = new Uint8Array(64 * 64 * 4)
      for (let y = 0; y < 64; y++)
        for (let x = 0; x < 64; x++) {
          const q = ((x - 31.5) ** 2 + (y - 31.5) ** 2) / 1024
          pixels.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - q) ** 4)], 4 * (y * 64 + x))
        }
      const map = new THREE.DataTexture(pixels, 64, 64)
      map.magFilter = THREE.LinearFilter
      map.minFilter = THREE.LinearFilter
      map.needsUpdate = true
      const glow = new THREE.SpriteMaterial({
        map,
        color: 0xeaff54,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const halo = place(body, new THREE.Sprite(glow), -0.357, -0.035, 0)
      ticks.push((t) => {
        const pulse = (0.5 + 0.5 * sin(t * 4.32)) ** 3
        lamp.emissiveIntensity = 0.036 + 1.77 * pulse
        lamp.color.setRGB(0.38 + 0.36 * pulse, 0.19 + 0.71 * pulse, 0.022 + 0.154 * pulse)
        glow.opacity = 0.02 + 0.244 * pulse
        halo.scale.setScalar(0.544 + 0.13 * pulse)
      })
    }
    const glass = new THREE.MeshStandardMaterial({
      color: dragon ? 0x96e8f0 : 0xe3e3b2,
      transparent: true,
      opacity: 0.66,
      roughness: 0.27,
      depthWrite: false,
    })
    for (const s of [-1, 1]) {
      egg(body, dragon ? 0x124456 : 0x12131a, 0.231, 0.028, s * 0.077, 0.063, 0.071, 0.057)
      egg(body, white, 0.266, 0.062, s * 0.112, 0.017, 0.017, 0.015)
      if (!dragon) {
        sweep(
          body,
          ink,
          [
            [0.223, 0.077, s * 0.052],
            [0.288, 0.182, s * 0.076],
            [0.443, 0.259, s * 0.194],
          ],
          0.013,
          0.008,
        )
        egg(body, gold, 0.443, 0.259, s * 0.194, 0.024, 0.024, 0.024)
      }
      for (let k = -1; k <= 1; k++) {
        const x = 0.05 + 0.075 * k
        sweep(
          body,
          ink,
          [
            [x, -0.035, s * 0.035],
            [x + 0.041 * k, -0.1, s * 0.129],
            [x + 0.084 * k - 0.083, -0.192, s * 0.096],
          ],
          0.012,
          0.005,
        )
      }
      if (!monarch && !dragon) {
        const cover = group(body, 0.057, 0.052, s * 0.067)
        cover.userData.part = 'Asas'
        egg(cover, ink, -0.185, 0, 0, 0.233, 0.042, 0.084, 0, 0.53)
        egg(cover, 0xfdad40, -0.144, 0.032, s * 0.032, 0.132, 0.009, 0.011, 0, 0.31)
        cover.rotation.y = s * 0.439
        ticks.push((t) => (cover.rotation.z = -0.31 + 0.054 * sin(5 * t)))
      }
      for (let i = 0; i < (monarch || dragon ? 2 : 1); i++) {
        const wing = group(body, 0.063 - i * 0.119, 0.059, s * 0.035)
        wing.userData.part = 'Asas'
        const panel = group(wing)
        panel.rotation.y = s * (monarch ? (i ? -0.62 : 0.364) : dragon ? (i ? -0.397 : 0.153) : -0.694)
        if (monarch) {
          const L = i ? 0.704 : 0.966,
            W = i ? 0.26 : 0.295
          egg(panel, ink, 0, 0, s * L * 0.485, W, 0.031, L * 0.52)
          for (let k = -1; k <= 1; k++) {
            const cell = group(panel, 0, 0, s * 0.054)
            cell.rotation.y = s * k * 0.323
            const extent = k === 0 ? 0.389 : 0.342
            egg(cell, i ? 0xe95d24 : 0xff9326, 0, 0, s * L * extent, W * 0.259, 0.044, L * extent)
            egg(cell, i ? 0xff943a : gold, 0, 0, s * L * extent * 1.61, W * 0.185, 0.048, L * 0.094)
            egg(cell, 0x57302e, 0, 0, s * L * extent * 0.87, W * 0.044, 0.045, L * 0.187)
          }
          for (let k = -2; k <= 2; k++) {
            const ang = k * 0.469
            egg(
              panel,
              cream,
              W * 0.77 * sin(ang),
              0,
              s * L * (0.486 + 0.429 * cos(ang)),
              0.024,
              0.026,
              0.033,
            )
          }
        } else {
          const L = dragon ? 0.926 : 0.574,
            W = dragon ? 0.089 : 0.107
          egg(panel, glass, 0, 0, s * L * 0.5, W, 0.018, L * 0.502)
          sweep(
            panel,
            dragon ? jade : 0xa99971,
            [
              [0, 0, 0],
              [W * 0.816, 0, s * L * 0.51],
              [W * 0.36, 0, s * L * 0.947],
            ],
            0.009,
            0.004,
          )
          for (let vein = 0; vein < 3; vein++) {
            const f = 0.16 + 0.181 * vein
            sweep(
              panel,
              dragon ? 0x478997 : 0xcbad72,
              [
                [0.73 * W, 0, s * L * f],
                [0, 0.012, s * L * (f + 0.12)],
                [-0.77 * W, 0, s * L * (f + 0.196)],
              ],
              0.004,
              0.001,
            )
          }
          if (dragon) egg(panel, ink, W * 0.54, 0, s * L * 0.874, 0.015, 0.013, 0.048)
        }
        ticks.push((t) => {
          const phase = t * (monarch ? 8 : dragon ? 32 : 21) - i * (monarch ? 0.15 : 1.48)
          wing.rotation.x = -s * (monarch ? 0.585 + 0.707 * sin(phase) : 0.227 + 0.471 * sin(phase))
          panel.rotation.z = (monarch ? 0.091 : 0.279) * cos(phase)
        })
      }
    }
    ticks.push((t) => {
      body.position.y = 0.085 * sin(t * 3.21) + 0.019 * sin(t * 8)
      body.rotation.z = (dragon ? 0 : 0.15) + 0.078 * sin(t * 3.4)
      body.rotation.y = 0.245 * sin(t * 2.21)
      body.rotation.x = (dragon ? 0.178 : monarch ? 0.151 : 0.084) * sin(t * 3.023 - 0.28)
    })
  }
  function update(t) {
    for (const tick of ticks) tick(t)
  }
  update(0)
  return { root, update }
}
