import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera } from 'three'
import { hear, listener, mixRoom } from '../src/ui/soundscape.ts'
import { EDGE, WATER, maxItems, tankList } from '../src/world/catalog.ts'
import { outlets } from '../src/world/flow.ts'
import { Life } from '../src/world/life.ts'
import { defaultLevels, readLevels, makeItem, preset } from '../src/world/setups.ts'

function view(mode = 'outside', height = 5, turn = 0) {
  const camera = new PerspectiveCamera()
  camera.position.set(0, height, mode === 'outside' ? 16.5 : 0)
  camera.rotation.y = turn
  camera.updateMatrixWorld()
  return listener(camera, mode)
}
const front = view()
const room = preset('studio')
const levels = (items, settings = {}) =>
  mixRoom(front, outlets({ ...room, items }, 'studio'), { ...room.settings, ...settings })

test('Old saves have independent sound defaults and muted channels stay at zero', () => {
  const first = readLevels()
  assert.deepEqual(first, defaultLevels)
  first.water = 0
  assert.notEqual(first.water, readLevels().water)
  assert.deepEqual(readLevels({ volume: 0, water: 124, bubbles: -1, equipment: NaN }), {
    volume: 0,
    water: 100,
    bubbles: 0,
    equipment: defaultLevels.equipment,
  })
  assert.deepEqual(readLevels({ volume: null, bubbles: '8' }), defaultLevels)
})

test('Only active outlets make an equipment sound, including at zero ambient current', () => {
  const none = levels([], { waves: 0, current: 0 })
  for (const track of ['left', 'right', 'current', 'cascade', 'motor', 'depth']) assert.equal(none[track], 0)
  const air = makeItem('air', 1, -10, 0)
  const bubble = levels([air])
  assert.ok(bubble.left > bubble.right && bubble.motor > 0 && bubble.motorPan < 0)
  assert.equal(bubble.cascade, 0)
  const off = levels([air], { bubbles: 0 })
  assert.equal(off.left + off.right, 0)
  assert.equal(off.motor, bubble.motor)
  const flow = levels([makeItem('filter', 2, 9, 0)], { waves: 0, current: 0 })
  assert.ok(flow.motor > 0 && flow.cascade > 0 && flow.cascadePan > 0)
  assert.deepEqual(
    levels([{ ...air, enabled: false }, makeItem('heater', 3, 9, 0), makeItem('lamp', 4, -9, 0)]),
    levels([]),
  )
  assert.deepEqual(levels([{ ...air, power: 0 }]), levels([]))
})

test('A spray bar has one motor. Depth, power, current and wave controls affect the appropriate tracks', () => {
  const bar = makeItem('spray', 1, 0, 0)
  const normal = levels([bar])
  assert.ok(normal.motor < 1.1 * levels([makeItem('filter', 2, 0, 0)]).motor)
  assert.ok(normal.cascade > levels([{ ...bar, y: 1 }]).cascade)
  assert.ok(normal.cascade > levels([{ ...bar, power: 25 }]).cascade)
  assert.ok(levels([], { waves: 100 }).current > levels([], { waves: 5 }).current)
  assert.ok(levels([], { current: 140 }).current > levels([], { current: 10 }).current)
  assert.ok(levels([bar], { bubbles: 130 }).left > levels([bar], { bubbles: 15 }).left)
})

test('Panning rotates with the camera. Diving and following muffle the surface and favor nearby sources', () => {
  const forward = view('dive')
  const rear = view('dive', 5, Math.PI)
  const close = hear(forward, 2, 5, 0)
  assert.ok(close.pan > 0 && hear(rear, 2, 5, 0).pan < 0)
  assert.ok(close.gain > hear(forward, 10, 5, 0).gain)
  const tank = preset('forest')
  const jets = outlets(tank, 'forest')
  const at = (ear) => mixRoom(ear, jets, tank.settings)
  for (const mode of ['dive', 'follow']) {
    const deep = at(view(mode, 1)),
      shallow = at(view(mode, 9))
    assert.ok(deep.waterCutoff < shallow.waterCutoff && shallow.waterCutoff < at(front).waterCutoff)
    assert.ok(deep.depth > shallow.depth && shallow.depth > 0 && at(front).depth === 0)
    assert.ok(deep.cascade < at(front).cascade)
  }
})

test('Mix stays bounded for every preset and 240 spray bars at full power', () => {
  for (const id of tankList) {
    const setup = preset(id)
    if (id === 'studio') {
      setup.items = Array.from({ length: maxItems }, (_, i) =>
        makeItem('spray', i + 1, EDGE - 1, 0, 1, 0, 9.6, 150),
      )
      Object.assign(setup.settings, { current: 150, waves: 100, bubbles: 150 })
    }
    const jets = outlets(setup, id)
    for (const mode of ['outside', 'display', 'dive', 'follow']) {
      const state = mixRoom(view(mode), jets, setup.settings)
      for (const [name, value] of Object.entries(state)) {
        assert.ok(Number.isFinite(value))
        if (name.endsWith('Pan')) assert.ok(Math.abs(value) <= 1)
        else if (!name.endsWith('Cutoff')) assert.ok(value >= 0 && value < 1.7)
      }
    }
  }
})

test('Only live bubble releases and surface pops produce events, with their actual location and size', () => {
  const setup = preset('studio')
  setup.items = [makeItem('air', 1, -4, 2)]
  const life = new Life('studio', setup)
  const events = []
  life.onWater = (...event) => events.push(event)
  life.aerate(0.08, false)
  assert.equal(events.length, 0)
  life.bubbles.length = 0
  life.update(0.05)
  assert.equal(events.length, life.bubbles.length)
  assert.ok(events.length > 0)
  for (const [kind, x, y, z, size] of events) {
    assert.equal(kind, 'release')
    assert.ok(Math.abs(x + 4) < 0.3 && Math.abs(z - 2) < 0.3 && y < WATER / 2)
    assert.ok(life.bubbles.some((b) => b.size === size))
  }
  setup.settings.bubbles = 0
  const [surface, escaped] = life.bubbles
  surface.cap = 1
  surface.pos.y = WATER
  escaped.pos.x = EDGE + 1
  events.length = 0
  life.update(0.02)
  assert.deepEqual(events, [['pop', surface.pos.x, surface.pos.y, surface.pos.z, surface.size]])
})

test('Pellet sounds and a surface touch use the same positions as their visible rings', () => {
  const life = new Life('forest', preset('forest'))
  const events = []
  life.onWater = (...event) => events.push(event)
  life.feed(2, 1)
  life.addRipple(-4, 3, 1.72, 'touch')
  assert.equal(events.length, 6)
  assert.deepEqual(
    events,
    life.ripples.map(({ x, z, strength }, i) => [i < 5 ? 'feed' : 'touch', x, WATER, z, strength]),
  )
})
