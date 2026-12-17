import tuning from '../../../src/data/styled.json'
import { describe, expect, it } from 'vitest'
import { Scene, Vector3 } from 'three'
import { styledPlayer, parkedVehicle } from '../../../src/character/styled.js'
import { Vehicle } from '../../../src/game/vehicle.js'
import vehicles from '../../../src/data/vehicles.json'
import { makeBoat } from '../../../src/render/boat.js'
import boatCfg from '../../../src/data/boat.json'
import { Boat } from '../../../src/game/boat.js'

function setup() {
  const scene = new Scene(),
    rig = styledPlayer(scene, null)
  const call = {
    player: { pos: new Vector3(-813, 1, 42), speed: 0, yaw: 1.3, terrain: { heightAt: () => 1 } },
    state: { state: 'idle' },
    holding: 'hands',
    camp: {},
    water: 0,
  }
  const pos = (name) => rig.actor.root.getObjectByName(name).getWorldPosition(new Vector3())
  return { scene, rig, call, pos }
}
describe('Pescador articulado no mundo', () => {
  it('resolves each movement, tool and fishing state in the game frame', () => {
    const { rig, call, pos } = setup()
    for (const [speed, swim, air, holding, state, mode, action] of [
      [0, false, false, 'hands', 'idle', 'free', 0],
      [1, false, false, 'hands', 'idle', 'free', 1],
      [4, false, false, 'hands', 'idle', 'free', 2],
      [2, false, true, 'hands', 'idle', 'free', 3],
      [0, false, false, 'rod', 'charging', 'free', 4],
      [0, false, false, 'rod', 'flying', 'free', 4],
      [0, false, false, 'rod', 'minigame', 'free', 5],
      [0, false, false, 'rod', 'caught', 'free', 7],
      [1, true, false, 'hands', 'idle', 'free', 8],
      [0, false, false, 'hands', 'idle', 'sitting', 10],
      [0, false, false, 'hands', 'idle', 'building', 11],
      [1, false, false, 'bucket', 'idle', 'free', 12],
    ]) {
      Object.assign(call.player, { speed, swim, air, vy: 1 })
      Object.assign(call, {
        holding,
        state: { state, charge: 0.8, reeling: true },
        camp: { mode, sitting: mode === 'sitting', busy: mode !== 'free' },
      })
      for (let i = 0; i < 26; i++) rig.update(1 / 60, call)
      expect(rig.action).toBe(action)
      expect(pos('Cabeça').distanceTo(call.player.pos)).toBeLessThan(3)
      if (holding === 'rod') {
        expect(pos('Mão-1').distanceTo(pos('Vara'))).toBeLessThan(1e-6)
        expect(rig.tip.distanceTo(pos('Vara'))).toBeLessThan(1.4)
        if (state === 'minigame') {
          rig.update(0.4, call)
          expect(rig.action).toBe(6)
        }
      }
      if (action === 12) expect(pos('Mão-1').distanceTo(pos('Balde'))).toBeLessThan(1e-6)
    }
  })
  it('keeps the same body from the title until play', () => {
    const { rig, pos } = setup()
    const intro = { t: 0, u: 0, cfg: { rise: { swing: 1.3, kneel: 0.6, stand: 1.1 } } }
    const base = new Scene()
    for (let i = 0; i <= 90; i++) {
      intro.t = intro.u = i / 30
      rig.opening(1 / 30, intro, base)
      expect(pos('Cabeça').y).toBeGreaterThan(0.8)
    }
    expect(rig.actor.root.position.y).toBeCloseTo(0)
  })
  it.each(vehicles.list)('matches parked and ridden contacts for $id', (def) => {
    const { scene, rig, call, pos } = setup(),
      v = new Vehicle(def, vehicles)
    call.ride = { v }
    const parked = parkedVehicle(scene, v)
    for (let k = 0; k < 10; k++) {
      Object.assign(v, {
        steer: Math.sin(k),
        pedalled: 0.2 * k,
        rolled: 0.31 * k,
        yaw: 1.4 + k * 0.3,
        pitch: 0.05,
        roll: 0.03,
      })
      parked.update()
      rig.update(0.016, call)
      for (let s of [-1, 1]) {
        const grip = parked.root.getObjectByName('Grip' + s).getWorldPosition(new Vector3())
        expect(pos('Mão' + s).distanceTo(grip)).toBeLessThan(1e-6)
        const pad = parked.root.getObjectByName('Support' + s).localToWorld(new Vector3(0, 0.02, 0))
        const sole = rig.actor.root.getObjectByName('Pé' + s).localToWorld(new Vector3(0, -0.1275, 0.066))
        expect(sole.distanceTo(pad)).toBeLessThan(1e-6)
      }
    }
  })
  it('uses both oar handles while the hull turns', () => {
    const { scene, rig, call, pos } = setup(),
      view = makeBoat(scene, boatCfg)
    const boat = new Boat(boatCfg)
    Object.assign(call, { boat, boatView: view, rowing: true, seatY: boatCfg.hull.seatY })
    for (let k = 0; k < 12; k++) {
      Object.assign(boat, { phase: k / 12, yaw: k * 0.15, effort: { right: 1, left: 0.5 } })
      view.update(0.1, boat, () => 0, true)
      call.player.yaw = boat.yaw + Math.PI
      call.player.pos.copy(view.world(0, 0, boatCfg.hull.seatZ))
      rig.update(0.1, call)
      const { right, left } = view.handles()
      expect(
        Math.max(...[-1, 1].map((s) => rig.actor.root.getObjectByName('Antebraço' + s).position.y)),
      ).toBeLessThan(0.361)
      expect(pos('Mão-1').distanceTo(right.at)).toBeLessThan(1e-6)
      expect(pos('Mão1').distanceTo(left.at)).toBeLessThan(1e-6)
    }
  })
})

it.each([30, 60, 120].flatMap(fps => [tuning.movement.walkSpeed, tuning.movement.runSpeed].flatMap(speed => ['hands', 'bucket'].map(item => [speed, item, fps]))))('holds a flat boot still at %s m/s with %s at %i fps', (speed, holding, fps) => {
  const { rig, call, pos } = setup()
  call.holding = holding
  Object.assign(call.player, { yaw: 0, speed })
  const dt = 1 / fps
  const gait = speed === tuning.movement.runSpeed ? tuning.run : tuning.walk
  const length = 2 * gait.reach * tuning.scale / gait.stance
  const start = call.player.pos.z
  let samples = 0, drift = 0
  for (let i = 0; i < 180; i++) {
    call.player.pos.z += speed * dt
    rig.update(dt, call)
    // At 30 fps the flat portion of a running step can last less than one frame.
    // Compare each sample to its landing point, even without consecutive samples.
    const cycle = (i + 1) * speed * dt / length
    const contact = (cycle % 1) / gait.stance
    if (contact > 0.24 && contact < 0.55) {
      samples++
      const landing = start + Math.floor(cycle) * length + gait.reach * tuning.scale
      drift = Math.max(drift, Math.abs(pos('Pé1').z - landing))
    }
  }
  expect(samples).toBeGreaterThan(8)
  expect(drift).toBeLessThan(0.0001)
})
