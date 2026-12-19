import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Ray, Raycaster, Vector3, Texture } from 'three'
import { Cabinet } from '../src/scene/cabinet.ts'
import { CameraRig } from '../src/scene/camera.ts'
import { inhabited, observe } from './roaming.mjs'
import { BACK, EDGE, FRONT, WATER } from '../src/world/catalog.ts'
import { throughPane, virtualDistance } from '../src/scene/port.ts'
import { Life } from '../src/world/life.ts'
import { foliage } from '../src/scene/plants.ts'
import { makeItem, preset, readSetup } from '../src/world/setups.ts'
import { SurfaceWaves, cols, rows } from '../src/world/surface.ts'
const energy = (field) => field.height.reduce((total, h) => total + h * h, 0)

test('Room lighting is independent of the lamp, and old setups keep their light settings', () => {
  const original = preset('forest')
  delete original.settings.darkRoom
  original.settings.brightness = 76
  original.settings.lights = false
  const room = readSetup('forest', original)
  assert.equal(room.settings.darkRoom, true)
  assert.equal(room.settings.lights, false)
  assert.equal(room.settings.brightness, 76)
  room.settings.darkRoom = false
  assert.equal(readSetup('forest', JSON.parse(JSON.stringify(room))).settings.darkRoom, false)
  assert.equal(preset('reef').settings.darkRoom, true)
})

test('A tap forms an outward front, conserves volume, and dissipates at a stable rate', () => {
  const surface = new SurfaceWaves()
  surface.disturb(0, 0, 1.4, 0.43)
  surface.advance(0.25)
  let peak = 0,
    radius = 0,
    far = 0
  surface.height.forEach((v, i) => {
    const r = Math.hypot(
      ((i % cols) / (cols - 1)) * EDGE * 2 - EDGE,
      (Math.floor(i / cols) / (rows - 1)) * (FRONT - BACK) + BACK,
    )
    if (Math.abs(v) > peak) {
      peak = Math.abs(v)
      radius = r
    }
    if (r > 2) far = Math.max(far, Math.abs(v))
  })
  assert.ok(peak > 0.01 && radius > 0.6 && radius < 1)
  assert.ok(far < 0.00001)
  assert.ok(Math.abs(surface.height.reduce((t, h) => t + h, 0)) < 0.00001)
  const before = energy(surface)
  surface.advance(4)
  assert.ok(energy(surface) < before * 0.002)
  const second = new SurfaceWaves()
  second.disturb(0, 0, 1.4, 0.43)
  for (let i = 0; i < 255; i++) second.advance(1 / 60)
  assert.deepEqual(surface.height, second.height)
})

test('A disturbance at the glass returns into the tank and the packed field stays finite', () => {
  const field = new SurfaceWaves()
  const packed = new Uint8Array(4 * cols * rows)
  field.encode(packed)
  assert.deepEqual(Array.from(packed.slice(0, 4)), [128, 128, 128, 0])
  field.disturb(-EDGE, FRONT, 1.4, 0.35)
  field.advance(0.2)
  assert.ok(field.height.some((h, i) => i % cols > 4 && i % cols < 11 && Math.abs(h) > 0.001))
  assert.ok(Math.abs(field.height.reduce((t, h) => t + h, 0)) < 0.0001)
  for (let i = 0; i < 180; i++) {
    field.disturb(EDGE - 0.013, BACK + 0.13, 1.72, 0.41)
    field.disturb(-EDGE + 0.05, FRONT - 0.12, 0.94, 0.25)
    field.advance(1 / 60)
  }
  assert.ok(field.height.every((h) => Number.isFinite(h) && Math.abs(h) < 0.27))
  field.encode(packed)
  for (const component of [0, 1, 2]) assert.ok(packed.some((v, i) => i % 4 === component && v !== 128))
  assert.ok(packed.some((v, i) => i % 4 === 3 && v > 5))
})

test('Only near-surface swimmers and running outlets disturb still water', () => {
  const field = new SurfaceWaves()
  const fish = { pos: new Vector3(1, 3, 2), velocity: new Vector3(-1, 0, 0), length: 2, yaw: 0, phase: 2 }
  const pipe = { id: 'spray', pos: new Vector3(1, 9.2, -2), dir: new Vector3(0, 0, 1), power: 1 }
  field.advance(0.25, [pipe], [fish], 0)
  assert.equal(energy(field), 0)
  fish.pos.y = 9.26
  field.advance(0.25, [], [fish], 0)
  assert.ok(energy(field) > 1e-6)
  const jets = new SurfaceWaves()
  jets.advance(0.3, [pipe])
  assert.ok(energy(jets) > 1e-6)
})

test('A surface bubble floats briefly, bursts once, and feeding adds new waves', () => {
  const life = new Life('studio', preset('studio'))
  const bubble = {
    pos: new Vector3(1, WATER - 0.02, 0),
    vel: new Vector3(0, 1, 0),
    size: 0.072,
    noise: 0,
    cap: 0,
    age: 0,
  }
  life.bubbles.push(bubble)
  life.update(0.025)
  assert.ok(bubble.cap > 0 && bubble.pos.y < WATER)
  assert.equal(life.ripples.length, 0)
  for (let i = 0; i < 24; i++) life.update(0.025)
  assert.equal(life.bubbles.length, 0)
  assert.equal(life.ripples.length, 1)
  assert.ok(energy(life.surface) > 0)
  life.feed(-6, 2)
  life.update(0.05)
  assert.ok(life.ripples.some((r) => r.x < -3))
  for (let i = 0; i < 90; i++) life.update(0.025)
  assert.equal(life.ripples.length, 0)
})

test('Fish explore both ends, the front and the back without piling up at the centre', () => {
  for (const tank of inhabited) {
    const { left, right, centre, front, back, total } = observe(tank, 36)
    assert.ok(left > 0 && right > 0 && (left + right) / total > 0.12, tank + ' sides ' + [left, right, total])
    assert.ok(centre / total < 0.62, tank + ' middle ' + centre / total)
    assert.ok(front > 0 && back > 0, tank + ' depth ' + [front, back])
  }
})

test('Exterior picking follows the refracted centre ray at each of the three panes', () => {
  for (const side of [-1, 0, 1]) {
    const eye = new Vector3(side ? side * 25 : 10, 14, 35)
    const pane = new Vector3(side * EDGE, WATER * 0.5, side ? (FRONT + BACK) / 2 : FRONT)
    const normal = new Vector3(side, 0, side ? 0 : 1)
    const ray = new Ray(eye.clone(), pane.clone().sub(eye).normalize())
    const incidence = ray.direction.angleTo(normal.clone().negate())
    throughPane(ray)
    const refraction = ray.direction.angleTo(normal.negate())
    assert.ok(ray.origin.distanceTo(pane) < 1e-6)
    assert.ok(Math.abs(Math.sin(incidence) / Math.sin(refraction) - 1.333) < 1e-6)
    const real = ray.at(3, new Vector3())
    const apparent = real.clone()
    const axis = side ? 'x' : 'z'
    const ratio = Math.abs(eye[axis] - pane[axis]) / virtualDistance(eye, side)
    apparent[axis] = pane[axis] + ratio * (real[axis] - pane[axis])
    assert.ok(apparent.sub(eye).normalize().angleTo(pane.sub(eye)) < 1e-6)
  }
})

test('Orbiting the aquarium cannot put a wall between the viewer and the tank', () => {
  const maps = { walnut: new Texture(), plaster: new Texture() }
  const room = new Cabinet({ maps })
  const group = room.group
  group.visible = true
  group.updateMatrixWorld(true)
  const centre = new Vector3(0, 4.98, (BACK + FRONT) / 2)
  for (const [w, h] of [
    [1320, 780],
    [390, 844],
    [844, 390],
    [1920, 810],
  ]) {
    for (const dx of [-350, 350]) {
      const rig = new CameraRig()
      rig.resize(w, h)
      rig.display()
      rig.drag(dx, 96)
      rig.update(0.025, { tank: 'forest' })
      const eye = rig.camera.position
      const ray = new Raycaster(eye, centre.clone().sub(eye).normalize(), 1, eye.distanceTo(centre))
      assert.equal(ray.intersectObject(group, true).length, 0, w + '×' + h + ' ' + dx)
    }
  }
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose()
      obj.material.dispose()
    }
  })
  maps.walnut.dispose()
  maps.plaster.dispose()
})

test('Seven lily pads have radial texture coordinates and remain connected to their anchored stems', () => {
  const mesh = foliage(makeItem('lotus', 38, 0, 0))
  const { anchor, uv, flex, position } = mesh.geometry.attributes
  const tips = new Set(),
    petioles = new Set()
  for (let i = 0; i < anchor.count; i++) {
    const key = [anchor.getX(i), anchor.getY(i), anchor.getZ(i)].join()
    assert.ok(anchor.getW(i) < 0)
    if (uv.getX(i) < -1.99) {
      tips.add(key)
      assert.ok(Math.abs(flex.getX(i) - 0.65) < 1e-6)
      assert.ok(uv.getY(i) >= 0 && uv.getY(i) <= 1)
    } else if (position.getY(i) <= 0 && flex.getX(i) === 0) petioles.add(key)
  }
  assert.equal(tips.size, 7)
  assert.deepEqual(petioles, tips)
  mesh.geometry.dispose()
  mesh.material.dispose()
})
