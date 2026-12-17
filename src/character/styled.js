import * as T from 'three'
import { fisher } from '../models/model.js'
import { equipment } from '../models/transport.js'
import tuning from '../data/styled.json' with { type: 'json' }
import boatConfig from '../data/boat.json' with { type: 'json' }
import playerConfig from '../data/player.json' with { type: 'json' }
const { scale } = tuning
const clamp = T.MathUtils.clamp
const vehicleTime = (v) =>
  v.id === 'bicycle' ? v.pedalled / tuning.pedalDistance : v.rolled / tuning.pedalDistance

function vehicleFrame(root, v) {
  root.rotation.set(-v.pitch, v.yaw, v.roll + v.tilt, 'YXZ')
  root.position.set(v.x, v.y, v.z)
  if (v.id === 'car') root.translateX(tuning.carOffset * scale)
  root.scale.setScalar(scale)
}

/** Parked and mounted versions share the same geometry, world origin and steering. */
export function parkedVehicle(scene, v) {
  const root = new T.Group(),
    mount = new T.Group(),
    kit = equipment(mount)
  root.add(mount)
  scene.add(root)
  return {
    root,
    update() {
      root.visible = true
      vehicleFrame(root, v)
      root.updateMatrix()
      // Solve in the same local frame as the rider, before applying the world transform.
      root.matrixWorld.identity()
      root.matrixWorldAutoUpdate = false
      try {
        kit.sample(tuning.ride[v.id], vehicleTime(v), v)
      } finally {
        root.matrixWorldAutoUpdate = true
      }
    },
  }
}

/** Day, night and rain use the same light directions as the terrain. */
export function modelLights(scene, globals) {
  const ambient = new T.HemisphereLight(),
    key = new T.DirectionalLight()
  scene.add(ambient, key)
  return () => {
    key.position.copy(globals.uSun.value)
    key.color.setRGB(...globals.uSunCol.value.toArray())
    ambient.color.setRGB(...globals.uSkyCol.value.toArray()).multiplyScalar(3.6)
    ambient.groundColor.setRGB(...globals.uGndCol.value.toArray()).multiplyScalar(4)
  }
}

/** Translate game state to local rig time without advancing physics or spawning a second catch. */
export function styledPlayer(scene, shadow) {
  const rig = fisher(false),
    root = rig.root,
    hand = root.getObjectByName('Mão-1')
  root.visible = false
  scene.add(root)
  const frame = new T.Group(),
    tip = new T.Vector3()
  const actor = {
    root,
    bone: { mixamorigHips: root.getObjectByName('Pelve') },
    socket: (name) => (name === 'hand_R' ? hand : root.getObjectByName('Mão1')),
  }
  let stride = 0,
    clock = 0,
    elapsed = 0,
    oldState = '',
    lastCharge = 0,
    action = -1
  const game = { rod: false }
  function terrain(x, z) {
    const p = new T.Vector3(x, 0, z).applyMatrix4(frame.matrixWorld)
    return clamp((game.ground(p.x, p.z) - p.y) / scale, -tuning.stepLimit, tuning.stepLimit)
  }
  // Reuse the title camera and its timing. The seated hips start on the pier.
  function opening(dt, intro, base) {
    const { swing, kneel, stand } = intro.cfg.rise
    const rise = T.MathUtils.smoothstep(intro.u, swing + 0.55 * kneel, swing + kneel + stand)
    const fold = T.MathUtils.smoothstep(intro.u, 0, swing * 0.55)
    root.position.setScalar(0)
    root.quaternion.identity()
    root.scale.setScalar(1)
    rig.update(intro.t, 10, dt, { rod: false, opening: { rise, fold } })
    root.visible = true
    root.position.copy(base.position)
    root.position.y -= 0.435 * scale * (1 - fold)
    root.quaternion.copy(base.quaternion)
    root.scale.setScalar(scale)
    root.updateMatrixWorld(true)
  }
  function update(
    dt,
    { player: p, state: f, holding, ride, rowing, boat, boatView, camp, search, water, seatY, rodColor },
  ) {
    const vehicle = ride?.v,
      aboard = !!boat,
      speed = p.speed,
      moving = speed > tuning.walkThreshold
    const carry = (holding === 'bucket' || holding === 'fish') && !camp.busy && !search
    const rod =
      holding === 'rod' && !camp.busy && !camp.placing && !search && !rowing && !vehicle && !p.swim
    const state = rod ? f.state : 'idle'
    if (state !== oldState) {
      elapsed = 0
      oldState = state
    }
    elapsed += dt
    let next = 0,
      rate = 1
    if (vehicle) next = tuning.ride[vehicle.id]
    else if (rowing) next = 9
    else if (p.swim) {
      next = 8
      rate = 0.55 + (speed / playerConfig.swimSpeed) * 0.45
    } else if (camp.sitting) next = 10
    else if (camp.mode === 'building' || search) next = 11
    else if (p.air) next = 3
    else if (state === 'charging' || state === 'flying') next = 4
    else if (state === 'minigame') next = elapsed < 0.68 ? 5 : 6
    else if (state === 'caught') next = 7
    else if (moving) {
      next = speed > tuning.movement.runSpeed * tuning.runFraction ? 2 : carry ? 12 : 1
      // During stance the boot travels twice its reach relative to the body.
      const gait = next === 2 ? tuning.run : tuning.walk
      stride = (stride + speed * dt * gait.stance / (2 * gait.reach * scale)) % 1
    }
    game.stride = stride
    if (next !== action) {
      clock = 0
      action = next
    }
    clock += dt * rate
    let t = clock
    if (vehicle) t = vehicleTime(vehicle)
    if (action === 3) t = 0.42 + 0.83 * clamp((1 - p.vy / playerConfig.jumpSpeed) * 0.5, 0, 1)
    if (state === 'idle') lastCharge = 0.12
    if (state === 'charging') t = lastCharge = 0.12 + 0.9 * f.charge
    if (state === 'flying')
      t = T.MathUtils.lerp(lastCharge, 1.46, Math.min(1, elapsed / 0.36)) + Math.max(0, elapsed - 0.36)
    if (action === 5) t = 0.36 + clock
    if (action === 6 && !f.reeling) {
      clock -= dt * 0.9
      t = clock
    }
    if (action === 7) t = Math.min(7.38, 5.94 + elapsed)
    if (rowing) t = boat.phase * 2
    if (vehicle) vehicleFrame(frame, vehicle)
    else {
      frame.position.copy(p.pos)
      frame.rotation.set(0, p.yaw, 0, 'YXZ')
      frame.scale.setScalar(scale)
      if (p.swim) frame.position.y = water + 0.18
      if (rowing) {
        frame.quaternion.copy(boatView.root.quaternion)
        frame.rotateY(Math.PI)
        frame.position.copy(boatView.world(0, seatY + 0.0225 - 0.435 * scale, boatConfig.hull.seatZ - 0.05))
      }
    }
    frame.updateMatrixWorld(true)
    Object.assign(game, {
      rod,
      carry: carry && !camp.busy,
      bucket: carry && holding === 'bucket',
      search,
      vehicle,
      heightAt: aboard || vehicle || p.air || p.swim ? null : terrain,
      ground: (x, z) => p.terrain.heightAt(x, z),
      handles: null,
    })
    if (rowing) {
      game.handles = boatView.handles()
      for (const grip of Object.values(game.handles)) {
        frame.worldToLocal(grip.at)
        grip.dir.applyQuaternion(frame.quaternion.clone().invert())
      }
    }
    // All world-space IK queries inside the preview rig run in a unit frame.
    root.position.setScalar(0)
    root.quaternion.identity()
    root.scale.setScalar(1)
    rig.update(t, action, dt, game)
    root.position.copy(frame.position)
    root.quaternion.copy(frame.quaternion)
    root.scale.copy(frame.scale)
    root.visible = true
    if (rod && rodColor != null) trim.color.set(rodColor)
    root.updateMatrixWorld(true)
    rig.tip.getWorldPosition(tip)
  }
  const first = rig.rod.children.find((o) => o.isMesh)
  const trim = (first.material = first.material.clone())
  // Only major silhouettes enter the three world shadow passes.
  root.traverse((o) => {
    if (!o.isMesh || o.userData.ignore) return
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    if (o.geometry.boundingSphere.radius * Math.max(...o.scale.toArray()) > tuning.shadowSize)
      o.userData.shadow = shadow
  })
  return {
    actor,
    tip,
    opening,
    update,
    get action() {
      return action
    },
    get rod() {
      return game.rod
    },
  }
}
