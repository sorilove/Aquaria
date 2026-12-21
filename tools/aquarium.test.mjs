import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { Vector3 } from 'three'
import { preset, readSetup, makeItem, objectY } from '../src/world/setups.ts'
import {
  BACK,
  EDGE,
  FRONT,
  WATER,
  tankList,
  maxAnimals,
  maxItems,
  countAll,
  floorY,
  propList,
  speciesList,
  kinds,
  backgrounds,
  decorSections,
} from '../src/world/catalog.ts'
import { Life } from '../src/world/life.ts'
import { Current, outlets } from '../src/world/flow.ts'
import { fishGeometry } from '../src/scene/fish.ts'
import { creatureGeometry } from '../src/scene/creatures.ts'
import { foliage } from '../src/scene/plants.ts'

const sim = (life, secs) => {
  for (let i = 0; i < secs * 40; i++) life.update(0.025)
}
const path = (name) => new URL('../public/' + name, import.meta.url)

test('Every preset, inventory section, poster and animal has a matching runtime asset', () => {
  assert.equal(tankList.length, 7)
  assert.equal(speciesList.length, 29)
  assert.equal(propList.length, 38)
  assert.deepEqual(decorSections, [0, 11, 17, 22, 31])
  for (const t of tankList) {
    const a = preset(t)
    const b = preset(t)
    assert.deepEqual(a, b)
    assert.notEqual(a.items, b.items)
    assert.ok(existsSync(path('preview/' + t + '.webp')), t)
    assert.deepEqual(readSetup(t, JSON.parse(JSON.stringify(a))), a)
    assert.ok(countAll(a) <= maxAnimals)
    assert.ok(a.items.length < maxItems)
    for (const i of a.items) {
      assert.ok(propList.includes(i.id))
      assert.ok(Number.isFinite(objectY(i, t)))
    }
  }
  for (const b of backgrounds.filter((v) => !['photo', 'black', 'gradient'].includes(v)))
    assert.ok(existsSync(path('tex/' + b + '.webp')))
  for (const k of speciesList) assert.ok(existsSync(path('tex/' + kinds[k].page + '.webp')), k)
})

test('Saved item IDs remain stable after deletion. Malformed records are bounded.', () => {
  const setup = preset('forest')
  setup.items.splice(1, 2)
  assert.deepEqual(readSetup('forest', setup), setup)
  setup.counts = { blue: 1500, yellow: 21, other: 900 }
  setup.sizes = { blue: -69 }
  setup.items[0].x = Infinity
  setup.items.push(undefined, { id: 'not-an-item' }, setup.items[1])
  setup.settings.current = -100
  setup.settings.lights = false
  setup.settings.background = 'invalid'
  const clean = readSetup('forest', setup)
  assert.deepEqual(clean.counts, { blue: maxAnimals })
  assert.equal(clean.sizes.blue, 50)
  assert.equal(clean.settings.current, 0)
  assert.equal(clean.settings.lights, false)
  assert.equal(clean.settings.background, 'river')
  assert.equal(clean.items[0].x, EDGE)
  assert.equal(clean.items.length, new Set(clean.items.map((i) => i.uid)).size)
})

test('Body sections, fins, radial arms, and rooted leaves produce finite meshes', () => {
  for (const k of speciesList) {
    const geo = ['marine', 'turtle', 'macro'].includes(kinds[k].page) ? creatureGeometry(k) : fishGeometry(k)
    assert.ok(geo.index.count > 300, k)
    for (const attr of Object.values(geo.attributes)) {
      assert.equal(attr.count, geo.attributes.position.count, k)
      assert.ok(attr.array.every(Number.isFinite), k)
    }
    assert.ok(
      geo.index.array.every((i) => i < geo.attributes.position.count),
      k,
    )
    geo.dispose()
  }
  for (const id of propList.slice(0, decorSections[1])) {
    const mesh = foliage(makeItem(id, 1, 0, 0))
    const { position, flex, anchor } = mesh.geometry.attributes
    assert.equal(anchor.count, position.count)
    assert.ok(anchor.array.every(Number.isFinite), id)
    if (id === 'vallis' || id === 'sword' || id === 'fern') assert.ok(anchor.getW(0) > 0.8)
    assert.ok(flex.array.every(Number.isFinite), id)
    let tips = 0,
      roots = 0
    for (let i = 0; i < flex.count; i++) {
      if (position.getY(i) <= 0 && flex.getX(i) === 0) roots++
      // A millimetre-scale leaf should flex much less than a long ribbon.
      if (flex.getX(i) > (id === 'cuba' ? 0.01 : 0.1)) tips++
    }
    assert.ok(tips && roots, id)
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})

test('Nozzle layout and power affect the grid. Tank walls have no outward flow.', () => {
  const s = preset('studio')
  const pump = makeItem('pump', 1, 0, 0, 1, 0, 5.5, 120)
  const pipe = makeItem('spray', 2, 0, 0, 1, 63)
  s.items = [pipe, pump]
  const jets = outlets(s, 'studio')
  assert.equal(jets.length, 8)
  assert.ok(jets.slice(0, 7).every((j) => j.dir.x > 0 && j.pos.z > BACK))
  pipe.enabled = false
  const current = new Current(),
    out = new Vector3()
  current.build(s, 'studio', 0)
  assert.equal(current.jets.length, 1)
  const sample = current.jets[0].pos.clone().add(new Vector3(0, 0, 0.7))
  const moving = current.at(sample, out).z
  pump.enabled = false
  current.build(s, 'studio', 0)
  assert.ok(moving > current.at(sample, out).z + 0.4)
  assert.equal(current.at(new Vector3(-EDGE, 5, 0), out).x, 0)
  s.settings.current = 0
  current.calculate(s, 1)
  for (const field of [current.vx, current.vy, current.vz]) assert.ok(field.every((v) => v === 0))
  assert.ok(current.data.every((v, i) => v === (i % 4 === 3 ? 255 : 128)))
})
test('Equipment temperatures, bubbles, food consumption and water movement', () => {
  const s = preset('studio')
  const air = makeItem('air', 1, 2, 1)
  const heater = makeItem('heater', 2, -2, -5, 1, 0, 3.8, 110)
  s.items = [air, heater]
  const l = new Life('studio', s)
  assert.ok(l.bubbles.length > 0)
  const water = l.current.temperature
  air.enabled = false
  l.refresh()
  sim(l, 17.6)
  assert.equal(l.bubbles.length, 0)
  const warm = l.current.temperature
  assert.ok(warm > water && warm < 27)
  heater.enabled = false
  l.refresh()
  sim(l, 1)
  assert.ok(l.current.temperature < warm)
  const empty = l.animals.length
  assert.equal(empty, 0)
  for (const kind of ['jelly', 'krill']) {
    s.counts = { [kind]: 10 }
    const bio = new Life('studio', s)
    assert.equal(bio.feed(), true)
    assert.ok(bio.pellets.every((f) => f.plankton))
    for (let i = 0; i < 30; i++) bio.feed()
    assert.ok(bio.pellets.length <= 114)
  }
})

for (const tank of tankList) {
  test(tank + ' swimmers stay in bounds, steer smoothly, and take food', () => {
    const l = new Life(tank, preset(tank))
    const last = l.animals.map((a) => a.pos.clone())
    let max = 0,
      min = 1
    for (let i = 0; i < 680; i++) {
      if (i === 100 && l.animals.length) l.feed(0, 1.2)
      l.update(0.025)
      for (const [j, a] of l.animals.entries()) {
        const p = a.pos
        max = Math.max(max, p.distanceTo(last[j]))
        last[j].copy(p)
        assert.ok(Math.abs(p.x) < EDGE && p.z >= BACK && p.z <= FRONT, a.kind)
        assert.ok(p.y >= floorY(p.x, p.z, tank) - 0.01 && p.y <= WATER, a.kind)
        assert.ok(Number.isFinite(a.yaw + a.pitch + a.phase))
        for (let h = 0; h < j; h++) {
          const b = l.animals[h]
          min = Math.min(min, p.distanceTo(b.pos) / (a.length + b.length))
        }
      }
      assert.ok(l.bubbles.length <= 960)
      assert.ok(l.ripples.length <= 12)
    }
    assert.ok(max < 0.135, 'Single frame displacement ' + max)
    assert.ok(min > 0.088, 'Centres too close ' + min)
    if (l.animals.length) assert.ok(l.foodTaken > 0)
  })
}
test('Discus alternate between strokes and coasting without interrupting gill movement', () => {
  const s = preset('studio')
  s.counts = { red: 1 }
  s.settings.current = 0
  const life = new Life('studio', s)
  const fish = life.animals[0]
  let active = 0,
    slow = 0,
    activePhase = 0,
    slowPhase = 0
  for (let i = 0; i < 16 * 40; i++) {
    const { breath, phase } = fish
    life.update(1 / 40)
    const step = fish.phase - phase
    assert.ok(fish.breath > breath && step > 0 && step < 0.42)
    if (fish.drive > 0.92) {
      active++
      activePhase += step
    }
    if (fish.drive < 0.31) {
      slow++
      slowPhase += step
    }
  }
  assert.ok(active > 40 && slow > 40)
  assert.ok(activePhase / active > (1.4 * slowPhase) / slow)
})
test('A passing flake is consumed at the mouth, not through the tail', () => {
  const s = preset('studio')
  s.counts = { red: 1 }
  s.settings.current = 0
  const l = new Life('studio', s)
  const a = l.animals[0]
  l.feed()
  const f = l.pellets[0]
  l.pellets = [f]
  f.age = 3
  f.vel.set(0, 0, 0)
  a.yaw = a.pitch = 0
  f.pos.copy(a.pos).x += a.length * 0.33
  l.update(0.025)
  assert.equal(l.foodTaken, 0)
  f.pos.copy(a.pos).x -= a.length * 0.455
  l.update(0.025)
  assert.equal(l.foodTaken, 1)
  assert.equal(l.pellets.length, 0)
  assert.ok(a.bite > 0)
})
