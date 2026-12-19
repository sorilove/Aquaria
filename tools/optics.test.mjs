import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Texture, Vector3 } from 'three'
import { CameraRig } from '../src/scene/camera.ts'
import { reefObject } from '../src/scene/reef.ts'
import { Assets } from '../src/scene/assets.ts'
import { Current, flowInterval } from '../src/world/flow.ts'
import { BACK, EDGE, FRONT, WATER } from '../src/world/catalog.ts'
import { makeItem, preset, readSetup } from '../src/world/setups.ts'

test('Fresh and legacy setups keep zeroes, cap blur and recover missing preferences', () => {
  const s = preset('studio')
  delete s.settings.blur
  assert.equal(readSetup('studio', s).settings.blur, 64)
  Object.assign(s.settings, { brightness: 0, blur: 143, waves: 0, speed: 0 })
  const { settings } = readSetup('studio', s)
  assert.equal(settings.lights, false)
  assert.equal(settings.blur, 100)
  assert.equal(settings.waves, 0)
  assert.equal(settings.speed, 25)
})

test('All clear sides of the exterior fit in portrait and wide views at the default zoom', () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [1440, 900],
    [1920, 1080],
    [3440, 1440],
  ]) {
    for (const dx of [-240, -90, 0, 67, 280])
      for (const dy of [-280, 0, 177]) {
        const rig = new CameraRig()
        rig.resize(w, h)
        rig.display()
        rig.drag(dx, dy)
        rig.update(1 / 60, { tank: 'forest' })
        for (const x of [-EDGE, EDGE])
          for (const y of [-0.51, WATER + 0.39])
            for (const z of [BACK, FRONT]) {
              const projection = new Vector3(x, y, z).project(rig.camera)
              assert.ok(
                Math.abs(projection.x) < 1 && Math.abs(projection.y) < 1 && Math.abs(projection.z) < 1,
                `${w} / ${dx},${dy}`,
              )
            }
      }
  }
})

test('Animated soft corals and ruffled shelves have valid buffers and flexible tips', () => {
  const art = new Assets()
  art.maps.coral_nor_gl = new Texture()
  art.maps.coral_diff = new Texture()
  for (const id of ['plate', 'sponge', 'fan', 'anemone']) {
    const obj = reefObject(art, makeItem(id, 11, 0, 0))
    const g = obj.geometry
    for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite), id)
    assert.ok(g.index.array.every((idx) => idx < g.attributes.position.count))
    if (id === 'anemone') {
      const f = g.attributes.flex
      assert.ok(f.array.some((v, i) => i % 4 === 0 && v > 0.98))
      assert.ok(f.array.some((v, i) => i % 4 === 0 && v === 0))
    }
    g.dispose()
    obj.material.dispose()
  }
  art.maps.coral_nor_gl.dispose()
  art.maps.coral_diff.dispose()
})

test('A swimming tail changes nearby water and both field snapshots reach the plant shader', () => {
  const s = preset('studio')
  const still = new Current(),
    wake = new Current()
  still.build(s, 'studio', 0)
  wake.build(s, 'studio', 0)
  const a = new Assets()
  a.stream(wake, 0, s.settings.current)
  const before = a.field.image.data.slice()
  const fish = { pos: new Vector3(0, 4, 1), velocity: new Vector3(-1, 0, 0), length: 2, yaw: 0, phase: 5.4 }
  wake.calculate(s, 0.3, false, [fish])
  still.calculate(s, 0.3)
  const loc = new Vector3(0.96, 4, 1)
  assert.ok(wake.at(loc, new Vector3()).distanceTo(still.at(loc, new Vector3())) > 0.045)
  a.stream(wake, 0.3 + flowInterval * 0.5, s.settings.current)
  assert.deepEqual(a.previous.image.data, before)
  assert.notDeepEqual(a.field.image.data, before)
  assert.ok(Math.abs(a.uniforms.frameMix.value - 0.5) < 1e-5)
  const beforeStopping = a.field.image.data.slice()
  s.settings.current = 0
  wake.calculate(s, 0.62, false, [fish])
  a.stream(wake, 0.62, 0)
  assert.equal(wake.at(loc, new Vector3()).length(), 0)
  assert.deepEqual(a.previous.image.data, beforeStopping)
  assert.notDeepEqual(a.field.image.data, wake.data)
  assert.equal(a.uniforms.strength.value, 0)
  assert.ok(a.uniforms.leafStrength.value > 0)
  for (let i = 1; i <= 20; i++) {
    const now = 0.62 + 0.125 * i
    wake.calculate(s, now)
    a.stream(wake, now, 0)
  }
  assert.deepEqual(a.field.image.data, wake.data)
  assert.ok(a.uniforms.leafStrength.value < 0.0001)
})
test('Leaves retain a short damped motion after the pump shuts off', () => {
  const tank = preset('studio')
  const art = new Assets()
  const water = new Current()
  const pump = makeItem('pump', 1, 0, 0, 1, 0, 4.7, 120)
  tank.items = [pump]
  tank.settings.current = 100
  water.build(tank, 'studio', 0)
  art.stream(water, 0, 100)
  const load = art.field.image.data
  const idx = load.findIndex((byte, i) => i % 4 === 2 && byte > 208)
  assert.ok(idx >= 0)
  const initial = load[idx]
  pump.enabled = false
  water.build(tank, 'studio', 0.13)
  art.stream(water, 0.13, 100)
  assert.ok(load[idx] < initial && load[idx] > water.data[idx] + 32)
  for (let k = 2; k < 14; k++) {
    const time = k * 0.13
    water.calculate(tank, time)
    art.stream(water, time, 100)
  }
  assert.ok(Math.abs(load[idx] - water.data[idx]) < 5)
  // Switching tanks must not carry a residual bend into the new room.
  const fresh = new Current()
  fresh.build(tank, 'studio', 0)
  art.stream(fresh, 0, 100)
  assert.deepEqual(load, fresh.data)
  assert.deepEqual(art.previous.image.data, fresh.data)
})
