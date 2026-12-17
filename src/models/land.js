import * as THREE from 'three'

// Animal studies. Local +X points towards the snout. Dimensions are for display.
export function land(id) {
  const { sin, cos, PI, max, sqrt } = Math
  const root = new THREE.Group()
  root.name = id
  const actions = [],
    materials = new Map(),
    spheres = new Map()
  const ink = 0x241d26,
    white = 0xfff9e6,
    cream = 0xffe5b6
  const both = [-1, 1]
  function joint(parent, x = 0, y = 0, z = 0) {
    const o = new THREE.Group()
    parent.add(o)
    o.position.set(x, y, z)
    return o
  }
  function mesh(parent, c, geometry, x = 0, y = 0, z = 0) {
    if (!materials.has(c))
      materials.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: c === ink ? 0.25 : 0.83 }))
    const o = new THREE.Mesh(geometry, materials.get(c))
    o.position.set(x, y, z)
    o.castShadow = true
    o.receiveShadow = true
    parent.add(o)
    return o
  }
  // Superellipsoids let the haunches, cheeks and muzzles have distinct silhouettes.
  function oval(parent, c, x, y, z, a, b = a, d = a, angle = 0, p = 1) {
    if (!spheres.has(p)) {
      const g = new THREE.SphereGeometry(1, 14, 10),
        v = g.attributes.position
      if (p !== 1) {
        const pow = (x) => Math.sign(x) * Math.abs(x) ** p
        for (let i = 0; i < v.count; i++) v.setXYZ(i, pow(v.getX(i)), pow(v.getY(i)), pow(v.getZ(i)))
        g.computeVertexNormals()
      }
      spheres.set(p, g)
    }
    const o = mesh(parent, c, spheres.get(p), x, y, z)
    o.scale.set(a, b, d)
    o.rotation.z = angle
    return o
  }
  // A tapered sweep, using parallel transport to avoid kinks at inflections.
  function sweep(parent, c, r, ...points) {
    const curve = new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v)))
    const n = points.length * 3,
      k = 8,
      frames = curve.computeFrenetFrames(n, false),
      pos = [],
      tri = []
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        a = curve.getPointAt(t),
        w = t * (r.length - 1),
        j = Math.min(Math.floor(w), r.length - 2)
      const radius = THREE.MathUtils.lerp(r[j], r[j + 1], w - j)
      for (let h = 0; h < k; h++) {
        const u = (2 * PI * h) / k
        const b = a
          .clone()
          .addScaledVector(frames.normals[i], cos(u) * radius)
          .addScaledVector(frames.binormals[i], sin(u) * radius)
        pos.push(...b.toArray())
        if (i) {
          const m = i * k + h,
            l = i * k + ((h + 1) % k)
          tri.push(m - k, l - k, m, l - k, l, m)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(tri)
    g.computeVertexNormals()
    return mesh(parent, c, g)
  }
  // Pass the absolute distance to the midline; only this function mirrors eyes.
  function eye(head, s, x, y, z, r) {
    const pivot = joint(head, x, y, z * s)
    pivot.name = s > 0 ? 'eye_R' : 'eye_L'
    pivot.rotation.y = -0.47 * s
    oval(pivot, ink, 0, 0, 0, r, r * 1.21, r * 0.66)
    oval(pivot, white, 0.25 * r, 0.46 * r, s * r * 0.57, 0.24 * r)
    oval(pivot, 0xeeb681, -0.36 * r, -0.48 * r, s * r * 0.51, 0.1 * r)
    actions.push((t) => (pivot.scale.y = 1 - 0.95 * Math.pow(max(0, cos(1.9 * t + 1.3)), 215)))
  }
  const body = joint(root)
  function turn(x, y, tilt = 0.06, yaw = 0.23) {
    const head = joint(body, x, y)
    head.userData.part = 'Cabeça'
    actions.push((t) => {
      head.rotation.y = yaw * (0.71 * sin(t * 1.35) + 0.29 * sin(t * 2.83))
      head.rotation.z = tilt * (sin(2.3 * t) + 0.36 * cos(5 * t))
      head.rotation.x = 0.048 * sin(1.84 * t + 0.7)
    })
    return head
  }
  function smile(head, x, y, w) {
    for (const s of both)
      sweep(
        head,
        ink,
        [0.008, 0.009, 0],
        [x, y, 0],
        [x - 0.006, y - 0.032, s * w * 0.45],
        [x - 0.026, y - 0.008, s * w],
      )
  }
  // Four-beat walk. Keep paws level during stance and ease the lift at both ends.
  // Every leg is evaluated from absolute clip time so the studio can scrub it backwards.
  const walks = {
    deer: [1.28, 0.378, 0.138],
    capybara: [1.34, 0.216, 0.079],
    otter: [0.92, 0.26, 0.081],
    turtle: [2.32, 0.151, 0.061],
  }
  function walk(f, s, animate) {
    const [period, stride, clearance] = walks[id]
    actions.push((t, motion) => {
      if (id === 'deer' && motion) {
        const { cycle, running, moving, cfg, rise } = motion
        // Hind pair drives first, then the staggered forefeet catch the body.
        const offset = running ? (f === 1 ? .42 : 0) + (s === 1 ? .095 : 0)
          : (s === 1 ? .5 : 0) + (f === 1 ? .24 : 0)
        const u = (cycle + 1 - offset) % 1
        const stance = running ? cfg.runStance : .64
        const length = (running ? cfg.runLength : cfg.walkLength) / cfg.scale
        const swing = max(0, (u - stance) / (1 - stance))
        const lift = sin(PI * swing) ** 2
        const dx = u < stance ? .5 - u / stance : -.5 * cos(PI * swing)
        animate(moving ? length * stance * dx : 0, moving ? (running ? cfg.lift : clearance) * lift - rise : 0, lift)
        return
      }
      const u = (t / period + (s === 1 ? 0.5 : 0) + (f === 1 ? 0.76 : 0)) % 1
      const swing = max(0, (u - 0.64) / 0.36)
      const advance = u < 0.64 ? 0.5 - u / 0.64 : -0.5 * cos(PI * swing)
      const lift = sin(PI * swing) ** 2
      animate(stride * advance, clearance * lift, lift)
    })
  }
  // Work in the sagittal plane. The upper and lower segments meet at a solved knee.
  function link(parent, color, r0, r1, name) {
    const part = joint(parent)
    part.name = name
    sweep(part, color, [r0, r1], [0, 0, 0], [0, -1, 0])
    return (x, y, z, x1, y1) => {
      part.position.set(x, y, z)
      part.rotation.z = Math.atan2(x1 - x, y - y1)
      part.scale.y = Math.hypot(x1 - x, y - y1)
    }
  }
  function knee(x, y, x1, y1, a, b, sign) {
    const dx = x1 - x,
      dy = y1 - y,
      d = Math.hypot(dx, dy)
    const along = (a * a + d * d - b * b) / (2 * d)
    const bend = sign * sqrt(max(0, a * a - along * along))
    return [x + (dx * along - dy * bend) / d, y + (dy * along + dx * bend) / d]
  }
  // Helpers for the small, compact legs of the mammals.
  function paw(f, s, x, y, z, width, height, offset, footR, fur, leather) {
    const thigh = joint(body, x, y, z),
      foot = joint(body)
    thigh.userData.part = 'Patas'
    foot.name = 'paw_' + f + '_' + s
    const ankle = height * 0.91
    const rest = y - ankle
    oval(thigh, fur, 0, -0.43 * rest, 0, width, 0.702 * rest, width * 0.866)
    oval(foot, leather, 0, 0, 0, footR, height, width * 0.676, 0, 0.8)
    for (let i = -1; i <= 1; i++)
      oval(
        foot,
        0x452b29,
        0.73 * footR,
        -0.43 * height,
        0.35 * width * i,
        0.403 * footR,
        0.435 * height,
        0.198 * width,
      )
    walk(f, s, (dx, dy) => {
      const target = (height + dy) / body.scale.y
      foot.position.set(x + offset + dx, target, z)
      foot.scale.y = 1 / body.scale.y
      thigh.rotation.z = Math.atan2(dx + offset * 0.51, y - target)
      thigh.scale.y = Math.hypot(dx + offset * 0.51, y - target) / rest
    })
  }
  function hop(period, duration, height) {
    const clip = { lift: 0, reach: 0 }
    actions.push((t) => {
      const phase = (t + period * 0.47) % period
      const a = Math.min(phase / duration, 1)
      const h = 4 * a * (1 - a)
      const preload =
        Math.exp(-(((phase - period + 0.115) / 0.103) ** 2)) + Math.exp(-(((phase + 0.115) / 0.103) ** 2))
      const recovery = Math.exp(-(((phase - duration - 0.064) / 0.108) ** 2))
      const squat = preload + recovery
      body.position.y = height * h
      body.scale.y = 1 - 0.171 * squat + 0.038 * h
      body.scale.z = 1 + 0.076 * squat
      body.rotation.z = 0.3 * h * cos(a * PI)
      clip.lift = h
      clip.reach = h * (1 + 0.49 * cos(PI * a))
    })
    return clip
  }
  if (id === 'rabbit') {
    const fur = 0xe2c2a4,
      light = 0xffebce,
      blush = 0xf19082
    const jump = hop(3.5, 0.54, 0.48)
    oval(body, fur, -0.076, 0.46, 0, 0.47, 0.445, 0.37, -0.31)
    oval(body, light, 0.135, 0.446, 0, 0.329, 0.39, 0.318, -0.26)
    oval(body, white, -0.546, 0.39, 0, 0.182, 0.175, 0.163)
    const head = turn(0.255, 0.823, 0.095, 0.38)
    oval(head, fur, 0, 0, 0, 0.392, 0.36, 0.4, 0, 0.88)
    oval(head, light, 0.249, -0.096, 0, 0.182, 0.162, 0.337)
    for (const s of both) {
      const haunch = joint(body, -0.241, 0.402, s * 0.234),
        arm = joint(body, 0.244, 0.415, s * 0.165)
      oval(haunch, fur, 0.013, -0.096, 0, 0.281, 0.285, 0.21, 0.27)
      haunch.userData.part = arm.userData.part = 'Patas'
      const hindpaw = joint(haunch, -0.043, -0.309, s * 0.054)
      oval(hindpaw, light, 0.182, 0, 0, 0.24, 0.087, 0.135, 0, 0.8)
      oval(arm, fur, 0.038, -0.154, 0, 0.119, 0.228, 0.124, 0.21)
      oval(arm, light, 0.11, -0.337, 0, 0.156, 0.078, 0.106)
      for (let i = -1; i <= 1; i++) {
        oval(arm, white, 0.204, -0.353, 0.045 * i, 0.063, 0.05, 0.036)
        oval(hindpaw, white, 0.348, -0.015, 0.062 * i, 0.085, 0.06, 0.046)
      }
      actions.push(() => {
        haunch.rotation.z = -1.13 * jump.reach
        hindpaw.rotation.z = 0.46 * jump.reach
        arm.rotation.z = 0.69 * jump.lift
      })
      const ear = joint(head, -0.09, 0.208, 0.158 * s)
      ear.userData.part = 'Orelhas'
      oval(ear, fur, 0, 0.329, 0, 0.146, 0.457, 0.112)
      oval(ear, blush, 0.071, 0.354, s * 0.023, 0.084, 0.342, 0.083)
      actions.push((t) => {
        ear.rotation.x = s * (0.206 + 0.09 * sin(t * 2 + s))
        ear.rotation.z =
          0.28 +
          0.43 * jump.reach +
          0.14 * s +
          0.08 * cos(t * 2.2) +
          0.32 * sin(t * 14 + s) * max(0, cos(t * 1.69 + s)) ** 12
      })
      eye(head, s, 0.283, 0.028, 0.279, 0.061)
      oval(head, blush, 0.28, -0.065, s * 0.275, 0.065, 0.036, 0.052)
      oval(head, light, 0.362, -0.109, s * 0.074, 0.091, 0.078, 0.092)
    }
    for (const s of both) {
      sweep(
        head,
        0x784235,
        [0.009, 0.007, 0],
        [0.459, -0.101, 0],
        [0.452, -0.131, s * 0.059],
        [0.436, -0.107, s * 0.125],
      )
    }
    const nose = oval(head, 0x8e4c4a, 0.449, -0.067, 0, 0.04, 0.032, 0.053)
    for (const s of both)
      for (let i = 0; i < 3; i++) {
        const h = (i - 1) * 0.046
        sweep(
          head,
          0xf7e2bc,
          [0.005, 0.003, 0],
          [0.413, -0.103 + h * 0.42, s * 0.117],
          [0.456, -0.096 + h, s * 0.236],
          [0.427, -0.11 + 1.55 * h, s * 0.37],
        )
      }
    actions.push((t) => {
      const twitch = sin(27 * t) * max(0, cos(3.2 * t)) ** 2
      nose.position.y = -0.067 + 0.011 * twitch
      nose.position.x = 0.449 + 0.005 * twitch
    })
  } else if (id === 'deer') {
    const fur = 0xb85c31,
      sun = 0xdc8644,
      dark = 0x603628
    oval(body, fur, -0.09, 1.106, 0, 0.759, 0.412, 0.325, 0.04)
    oval(body, cream, -0.07, 0.97, 0, 0.608, 0.292, 0.293)
    const tail = joint(body, -0.716, 1.24)
    tail.userData.part = 'Cauda'
    oval(tail, cream, -0.115, 0, 0, 0.182, 0.092, 0.093)
    oval(tail, sun, -0.096, 0.043, 0, 0.17, 0.078, 0.101)
    actions.push((t) => (tail.rotation.z = -0.42 - 0.27 * sin(12 * t) * max(0, cos(t * 2)) ** 5))
    actions.push((t) => (body.scale.y = 1 + 0.014 * sin((4 * PI * t) / 1.28)))
    const neck = joint(body, 0.403, 1.198)
    neck.userData.part = 'Pescoço'
    sweep(neck, fur, [0.261, 0.234, 0.179, 0.144], [0, 0, 0], [0.106, 0.32, 0], [0.225, 0.703, 0])
    oval(neck, cream, 0.21, 0.265, 0, 0.142, 0.402, 0.172, -0.31)
    actions.push((t) => (neck.rotation.z = -0.27 * max(0, sin(t * 1.28)) ** 5))
    const head = turn(0.226, 0.708, 0.073, 0.39)
    neck.add(head)
    oval(head, sun, 0.077, 0.006, 0, 0.319, 0.328, 0.293, -0.36)
    oval(head, cream, 0.27, -0.146, 0, 0.25, 0.169, 0.218, -0.22)
    oval(head, dark, 0.472, -0.13, 0, 0.091, 0.078, 0.139, 0, 0.81)
    for (const s of both) {
      for (const f of both) {
        const z = 0.189 * s,
          x = f === 1 ? 0.414 : -0.513
        const upper = joint(body, x, 1.065, z)
        upper.userData.part = 'Patas'
        oval(upper, fur, 0, -0.091, 0, f === 1 ? 0.168 : 0.208, 0.321, 0.16)
        const radius = f === 1 ? 0.107 : 0.131
        const thigh = link(body, fur, radius, 0.072, 'forearm')
        const shin = link(body, fur, 0.071, 0.053, 'cannon')
        const hock = oval(body, fur, 0, 0, z, 0.075, 0.083, 0.074)
        const hoof = joint(body, 0, 0, z)
        hoof.name = 'hoof_' + f + '_' + s
        oval(hoof, dark, 0.02, 0, 0, 0.098, 0.088, 0.077, 0, 0.72)
        oval(hoof, 0x8a5131, 0, 0.054, 0, 0.075, 0.061, 0.074)
        walk(f, s, (dx, dy) => {
          const tx = x + dx - 0.032 * f,
            ty = (0.088 + dy) / body.scale.y
          const elbowX = x - 0.073 * f + 0.38 * dx
          const elbowY = 0.737 + 0.29 * dy
          upper.rotation.z = Math.atan2(elbowX - x, 1.065 - elbowY)
          const [kx, ky] = knee(elbowX, elbowY, tx, ty + 0.069, 0.272, 0.324, f)
          thigh(elbowX, elbowY, z, kx, ky)
          hock.position.set(kx, ky, z)
          shin(kx, ky, z, tx, ty + 0.069)
          hoof.position.set(tx, ty, z)
          hoof.scale.y = 1 / body.scale.y
        })
      }
      for (let i = 0; i < 7; i++) {
        const x = -0.577 + i * 0.124,
          y = 1.29 + 0.061 * sin(i * 2.86)
        const localX = (x + 0.09) * cos(0.04) + (y - 1.106) * sin(0.04)
        const localY = -(x + 0.09) * sin(0.04) + (y - 1.106) * cos(0.04)
        const z = 0.325 * sqrt(max(0, 1 - (localX / 0.759) ** 2 - (localY / 0.412) ** 2))
        const normal = new THREE.Vector3(localX / 0.759 ** 2, localY / 0.412 ** 2, (z * s) / 0.325 ** 2)
        normal.applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.04).normalize()
        const spot = oval(body, cream, x, y, z * s, 0.047, 0.035, 0.012)
        spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, s), normal)
      }
      const ear = joint(head, -0.101, 0.158, 0.163 * s)
      ear.userData.part = 'Orelhas'
      ear.rotation.x = s * 0.986
      oval(ear, fur, 0, 0.197, 0, 0.095, 0.266, 0.142)
      oval(ear, 0xffbaa1, 0.049, 0.214, 0, 0.059, 0.205, 0.099)
      actions.push((t) => (ear.rotation.z = 0.39 + 0.21 * sin(t * 6 + s) * max(0, cos(2 * t + s)) ** 5))
      const horn = joint(head, 0, 0.237, 0.1 * s)
      horn.userData.part = 'Galhadas'
      sweep(
        horn,
        dark,
        [0.068, 0.055, 0.048, 0.034, 0],
        [0, 0, 0],
        [-0.055, 0.186, 0.062 * s],
        [-0.196, 0.355, 0.143 * s],
        [-0.2, 0.557, 0.186 * s],
      )
      sweep(
        horn,
        dark,
        [0.051, 0.033, 0],
        [-0.1, 0.249, 0.096 * s],
        [0.033, 0.365, 0.133 * s],
        [0.086, 0.476, 0.131 * s],
      )
      sweep(
        horn,
        dark,
        [0.041, 0.029, 0],
        [-0.2, 0.353, 0.142 * s],
        [-0.305, 0.425, 0.206 * s],
        [-0.346, 0.504, 0.234 * s],
      )
      eye(head, s, 0.243, 0.018, 0.245, 0.065)
      oval(head, cream, 0.26, 0.12, s * 0.22, 0.058, 0.023, 0.029, -0.12)
      oval(head, ink, 0.539, -0.121, s * 0.053, 0.026, 0.025, 0.023)
    }
  } else if (id === 'capybara') {
    const fur = 0xb96b37,
      dark = 0x6a3a2b,
      light = 0xd7904c
    oval(body, fur, -0.141, 0.591, 0, 0.827, 0.501, 0.465, -0.047, 0.84)
    oval(body, light, -0.027, 0.478, 0, 0.659, 0.407, 0.429)
    const head = turn(0.534, 0.884, 0.05, 0.24)
    oval(head, light, 0.093, 0.023, 0, 0.459, 0.377, 0.355, -0.19, 0.74)
    oval(head, dark, 0.41, -0.039, 0, 0.26, 0.249, 0.329, -0.08, 0.72)
    for (const s of both) {
      for (const f of both) {
        const x = f === 1 ? 0.365 : -0.604
        paw(f, s, x, 0.517, 0.282 * s, 0.191, 0.104, 0.044, 0.151, fur, dark)
      }
      const ear = joint(head, -0.106, 0.281, s * 0.223)
      ear.userData.part = 'Orelhas'
      oval(ear, dark, -0.014, 0.046, s * 0.017, 0.095, 0.122, 0.083, 0.47)
      oval(ear, 0x9b5946, 0.032, 0.056, s * 0.035, 0.069, 0.077, 0.06, 0.47)
      actions.push((t) => (ear.rotation.x = s * (0.13 + 0.32 * sin(t * 12) * max(0, cos(t * 2 + s)) ** 8)))
      eye(head, s, 0.234, 0.136, 0.329, 0.048)
      oval(head, 0xf4b366, 0.211, 0.219, 0.307 * s, 0.045, 0.014, 0.018, -0.08)
      for (let j = 0; j < 2; j++) {
        sweep(
          head,
          0xedbf8c,
          [0.005, 0.003, 0],
          [0.517, -0.067 + j * 0.042, 0.308 * s],
          [0.523, -0.058 + j * 0.045, 0.368 * s],
          [0.473, -0.099 + j * 0.061, 0.467 * s],
        )
      }
      const nostril = oval(head, ink, 0.653, 0.046, s * 0.135, 0.036, 0.039, 0.044)
      const height = nostril.scale.y
      actions.push((t) => (nostril.scale.y = height * (1 + 0.15 * sin(t * 5.28))))
      for (let i = 0; i < 3; i++)
        oval(head, 0xcf905e, 0.532 - i * 0.047, -0.057 - 0.018 * (i % 2), s * (0.311 + 0.006 * i), 0.014)
      sweep(
        head,
        ink,
        [0.013, 0.011, 0],
        [0.672, -0.117, 0],
        [0.65, -0.132, 0.151 * s],
        [0.616, -0.1, 0.232 * s],
      )
    }
    sweep(head, ink, [0.01, 0.011], [0.675, -0.117, 0], [0.671, 0.062, 0])
    actions.push((t) => (body.scale.y = 1 + 0.012 * sin(t * 2.64) + 0.024 * cos((4 * PI * t) / 1.34)))
  } else if (id === 'otter') {
    const fur = 0x8b4932,
      gold = 0xbb7040
    const tail = joint(body, -0.58, 0.36)
    tail.userData.part = 'Cauda'
    const brush = sweep(
      tail,
      fur,
      [0.193, 0.141, 0.099, 0.067, 0],
      [0, 0, 0],
      [-0.389, -0.173, 0.029],
      [-0.739, -0.201, 0.216],
      [-1.008, -0.162, 0.414],
    )
    const skin = brush.geometry.attributes.position,
      rest = skin.array.slice()
    skin.setUsage(THREE.DynamicDrawUsage)
    actions.push((t) => {
      for (let i = 0; i < skin.count; i++) {
        const x = rest[3 * i],
          z = rest[3 * i + 2],
          u = Math.min(1, max(0, -x))
        const a = 0.265 * u * sin(2.45 * t - 1.7 * u) + 0.052 * u * u * sin(4.9 * t - 2.5 * u)
        skin.setX(i, x * cos(a) + z * sin(a))
        skin.setZ(i, z * cos(a) - x * sin(a))
      }
      skin.needsUpdate = true
      brush.geometry.computeVertexNormals()
    })
    oval(body, fur, -0.063, 0.483, 0, 0.777, 0.333, 0.313, 0.222)
    oval(body, cream, 0.296, 0.467, 0, 0.481, 0.245, 0.225, 0.431)
    const head = turn(0.555, 0.868, 0.091, 0.42)
    oval(head, gold, 0.05, 0, 0, 0.349, 0.314, 0.383, 0, 0.91)
    oval(head, cream, 0.152, -0.119, 0, 0.285, 0.181, 0.343)
    for (const s of both) {
      oval(head, fur, -0.111, 0.158, 0.305 * s, 0.089, 0.109, 0.086)
      oval(head, 0x643126, -0.071, 0.164, 0.33 * s, 0.062, 0.069, 0.055)
      eye(head, s, 0.297, 0.039, 0.256, 0.054)
      oval(head, cream, 0.344, -0.069, 0.101 * s, 0.137, 0.115, 0.137)
      for (let i = 0; i < 3; i++) {
        const y = -0.093 + i * 0.039
        sweep(
          head,
          white,
          [0.008, 0.006, 0],
          [0.413, y, 0.181 * s],
          [0.449, y + 0.014, 0.329 * s],
          [0.394, y + (i - 1) * 0.052, 0.536 * s],
        )
      }
      for (const f of both) {
        const x = f === 1 ? 0.38 : -0.497
        paw(f, s, x, f === 1 ? 0.491 : 0.408, 0.216 * s, 0.14, 0.072, 0.071, 0.162, fur, 0x603728)
      }
    }
    oval(head, ink, 0.473, -0.015, 0, 0.061, 0.051, 0.081)
    smile(head, 0.468, -0.093, 0.122)
    actions.push((t) => (body.scale.y = 1 + 0.016 * cos(3 * t) + 0.031 * cos((4 * PI * t) / 0.92)))
  } else if (id === 'frog') {
    const green = 0x65ad46,
      lime = 0xa7d84c,
      shadow = 0x25745a
    const jump = hop(3.21, 0.66, 0.814)
    oval(body, green, -0.105, 0.355, 0, 0.56, 0.348, 0.497, 0.08)
    oval(body, cream, 0.143, 0.302, 0, 0.467, 0.295, 0.421)
    const head = turn(0.301, 0.605, 0.038, 0.117)
    oval(head, lime, 0, 0, 0, 0.442, 0.284, 0.55, 0, 0.867)
    const chin = oval(head, 0xffeeae, 0.071, -0.136, 0, 0.387, 0.198, 0.46)
    actions.push((t) => (chin.scale.y = 0.198 + 0.035 * max(0, sin(t * 4.7))))
    for (const s of both) {
      oval(head, green, 0.093, 0.198, 0.313 * s, 0.22, 0.221, 0.204)
      oval(head, 0xffd446, 0.187, 0.217, 0.355 * s, 0.151, 0.162, 0.152)
      eye(head, s, 0.271, 0.23, 0.414, 0.098)
      oval(head, 0xef8451, 0.274, -0.008, 0.406 * s, 0.089, 0.048, 0.067)
      oval(head, shadow, 0.423, 0.057, 0.117 * s, 0.022)
      sweep(
        head,
        shadow,
        [0.011, 0.009, 0],
        [0.465, -0.111, 0],
        [0.444, -0.111, 0.184 * s],
        [0.375, -0.086, 0.321 * s],
      )
      const thigh = joint(body, -0.325, 0.462, 0.32 * s)
      thigh.userData.part = 'Patas'
      const upper = joint(thigh, 0.325, -0.462, -0.32 * s)
      upper.userData.part = 'Patas'
      const ankle = joint(upper, -0.206, 0.231, 0.427 * s),
        hind = joint(ankle, 0.206, -0.231, -0.427 * s)
      const arm = joint(body, 0.201, 0.386, 0.347 * s),
        fore = joint(arm, -0.201, -0.386, -0.347 * s)
      arm.userData.part = 'Patas'
      actions.push(() => {
        thigh.rotation.z = -1.16 * jump.reach
        ankle.rotation.z = 0.93 * jump.reach
        arm.rotation.z = 1.01 * jump.lift
      })
      oval(upper, green, -0.268, 0.313, 0.393 * s, 0.249, 0.349, 0.186, -0.7)
      oval(hind, shadow, -0.371, 0.137, 0.413 * s, 0.282, 0.121, 0.117, -0.135)
      sweep(
        fore,
        green,
        [0.101, 0.079, 0.051],
        [0.201, 0.386, 0.347 * s],
        [0.183, 0.212, 0.452 * s],
        [0.369, 0.055, 0.444 * s],
      )
      for (const f of both) {
        const hand = f === 1 ? fore : hind
        oval(hand, green, f === 1 ? 0.392 : -0.182, 0.058, s * 0.443, 0.085, 0.041, 0.077)
        for (let i = -1; i <= 1; i++) {
          const x = f === 1 ? 0.36 : -0.22,
            z = 0.443 * s
          sweep(
            f === 1 ? fore : hind,
            lime,
            [0.036, 0.021],
            [x, 0.06, z],
            [x + 0.137 - 0.017 * Math.abs(i), 0.03, z + i * 0.091],
          )
          oval(
            f === 1 ? fore : hind,
            0xffb541,
            x + 0.137 - 0.017 * Math.abs(i),
            0.03,
            z + i * 0.091,
            0.043,
            0.03,
            0.04,
          )
        }
      }
      for (let i = 0; i < 3; i++) oval(upper, lime, -0.302 + 0.076 * i, 0.403 + 0.034 * i, 0.531 * s, 0.033)
    }
  } else if (id === 'turtle') {
    const skin = 0x70ae6d
    oval(body, 0xf5bf64, 0, 0.341, 0, 0.748, 0.183, 0.604)
    const shell = oval(body, 0x294e44, 0, 0.4, 0, 0.756, 0.493, 0.604)
    shell.geometry = new THREE.SphereGeometry(1, 36, 16, 0, 2 * PI, 0, PI * 0.51)
    oval(body, 0xcc813d, 0, 0.388, 0, 0.789, 0.076, 0.637)
    // Raised, bevelled plates follow the shell's curved surface.
    function tile(a, b, lo, hi, c) {
      const verts = [],
        faces = [],
        u = 7,
        v = 6
      for (let i = 0; i <= u; i++)
        for (let j = 0; j <= v; j++) {
          const theta = a + ((b - a) * i) / u,
            phi = lo + ((hi - lo) * j) / v
          const h = i === 0 || j === 0 || i === u || j === v ? 0.992 : 1.035
          verts.push(
            0.756 * h * sin(phi) * cos(theta),
            0.4 + 0.493 * h * cos(phi),
            0.604 * h * sin(phi) * sin(theta),
          )
          const m = i * (v + 1) + j
          if (i * j) faces.push(m - v - 2, m - 1, m, m - v - 2, m, m - v - 1)
        }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
      g.setIndex(faces)
      g.computeVertexNormals()
      mesh(body, c, g)
    }
    oval(body, 0x789544, 0, 0.864, 0, 0.287, 0.064, 0.234)
    for (let row = 0; row < 2; row++) {
      const n = row ? 11 : 7
      for (let j = 0; j < n; j++) {
        const a = (j * 2 * PI) / n + 0.23 * row
        tile(
          a + 0.008,
          a + (2 * PI) / n - 0.008,
          row ? 0.948 : 0.365,
          row ? 1.512 : 0.928,
          [0x497340, 0x6e9145, 0x538348][(j + row) % 3],
        )
      }
    }
    const head = turn(0.591, 0.377, 0.089, 0.29)
    oval(head, skin, 0.177, 0.057, 0, 0.324, 0.245, 0.259, 0.162)
    oval(head, 0xd5e789, 0.233, -0.018, 0, 0.268, 0.167, 0.23, 0.128)
    actions.push((t) => (head.position.x = 0.591 + 0.046 * sin(t * 1.93)))
    sweep(body, skin, [0.081, 0.051, 0], [-0.584, 0.289, 0], [-0.812, 0.243, 0], [-0.945, 0.214, 0])
    for (const s of both) {
      eye(head, s, 0.326, 0.113, 0.206, 0.057)
      oval(head, 0xf89e4e, 0.215, 0.08, s * 0.248, 0.066, 0.031, 0.017, 0.22)
      for (let i = 0; i < 3; i++)
        oval(head, 0xd5e789, 0.125 + 0.05 * i, 0.147 + 0.021 * sin(i * 1.8), s * (0.233 - 0.006 * i), 0.014)
      oval(head, 0x315042, 0.49, 0.103, s * 0.058, 0.013)
      sweep(
        head,
        0x254545,
        [0.008, 0.008, 0],
        [0.503, 0.025, 0],
        [0.487, 0.023, 0.08 * s],
        [0.435, 0.055, 0.156 * s],
      )
      for (const f of both) {
        const leg = joint(body, 0.422 * f, 0.267, 0.315 * s)
        oval(leg, skin, 0.044 * f, -0.078, 0.096 * s, 0.152, 0.183, 0.149, 0.46 * f, 0.83)
        oval(leg, skin, 0.062 * f, -0.194, 0.135 * s, 0.158, 0.073, 0.141)
        for (let i = -1; i <= 1; i++)
          oval(leg, cream, (0.172 - i * i * 0.023) * f, -0.223, 0.135 * s + i * 0.074, 0.067, 0.037, 0.035)
        leg.name = 'leg_' + f + '_' + s
        walk(f, s, (dx, dy, h) => {
          leg.position.x = 0.422 * f + dx * 0.47
          leg.position.y = 0.267 + dy
          leg.rotation.y = 2.61 * dx * s
          leg.rotation.z = 0.139 * h * f
        })
      }
    }
  } else throw new Error('Espécie desconhecida ' + id)
  return {
    root,
    update(t, motion) {
      if (id === 'deer') {
        const rise = motion?.running ? motion.cfg.bounce * (.5 - .5 * cos(4 * PI * (motion.cycle - .14))) : 0
        body.position.y = rise
        if (motion) motion.rise = rise
      }
      for (const action of actions) action(t, motion)
    },
  }
}
