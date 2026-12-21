import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { CameraRig } from '../src/scene/camera.ts'
import { Assets } from '../src/scene/assets.ts'
import { Scenery } from '../src/scene/scenery.ts'
import { roomResources } from '../src/scene/resources.ts'
import { foliage } from '../src/scene/plants.ts'
import { translations } from '../src/ui/locales/index.ts'
import { BACK, EDGE, FRONT, WATER, floorY } from '../src/world/catalog.ts'
import { Carpet, cubaBed, liftedPearl } from '../src/world/cuba.ts'
import { Life } from '../src/world/life.ts'
import { makeItem, preset, readSetup } from '../src/world/setups.ts'

test('Cuba is a distinct foreground plant in all four languages and preserves pre-existing layouts', () => {
  for (const t of Object.values(translations)) {
    assert.ok(t.items.cuba && t.inspectPlant)
    assert.notEqual(t.items.cuba, t.items.pearl)
  }
  const room = preset('meadow')
  assert.equal(room.items.filter((it) => it.id === 'cuba').length, 7)
  assert.deepEqual(readSetup('meadow', room).items, room.items)
  room.items = room.items.filter((it) => it.id !== 'cuba')
  assert.deepEqual(readSetup('meadow', room).items, room.items)
})

test('Both plant detail ranges keep each oval, stem and pearl on its own triangles', () => {
  const item = makeItem('cuba', 75, -5, 2.1, 1.27, -45)
  const m = foliage(item, new T.MeshBasicMaterial(), 'meadow')
  m.userData.update(item)
  const g = m.geometry
  const { botany, anchor, position, flex, normal, uv, color } = g.attributes
  for (const a of [botany, flex, normal, uv, color]) assert.ok(a.isFloat16BufferAttribute)
  assert.equal(anchor.array.BYTES_PER_ELEMENT, 4)
  let blade = 0
  for (let i = 0; i < position.count; i++) if (botany.getW(i) === 5) blade++
  // Every pair of opposite leaves has two 3 by 5 grids.
  assert.ok(blade / 15 >= 2000 && blade % 30 === 0)
  const idx = g.index.array
  for (let i = 0; i < idx.length; i += 3) {
    const group = botany.getW(idx[i])
    assert.ok(group === botany.getW(idx[i + 1]) && group === botany.getW(idx[i + 2]))
    if (group === 5) {
      assert.equal(botany.getZ(idx[i]), botany.getZ(idx[i + 1]))
      assert.equal(botany.getZ(idx[i]), botany.getZ(idx[i + 2]))
    }
  }
  const sites = m.userData.pearls
  assert.ok(sites.length > 12)
  const initial = sites.map((p) => p.point.clone())
  item.x += 4
  item.angle = 108
  item.scale *= 0.7
  m.userData.update(item)
  sites.forEach((p, i) => {
    assert.ok(p.point.distanceTo(initial[i]) > 1)
    assert.ok(p.radius > 0 && p.phase >= 0 && p.phase < 1)
    assert.ok(p.point.equals(liftedPearl(p, new T.Vector3(), 0, 0, 0)))
  })
  g.dispose()
  m.material.dispose()
})

test('Moving, lifting or removing a mat adjusts contact height, unrelated edits do not rebuild it', () => {
  const mat = makeItem('cuba', 7, 2.1, -0.2, 1.5, -71)
  const mat2 = makeItem('cuba', 8, 1.8, -0.64, 0.74, 27)
  const rock = makeItem('stone', 10, 3, 2)
  const bed = new Carpet()
  assert.equal(bed.build([rock]), false)
  assert.ok(bed.build([mat, mat2, rock]))
  const h1 = cubaBed(mat),
    h2 = cubaBed(mat2)
  for (let i = 0; i < 300; i++) {
    const x = mat.x + ((i % 17) - 8) * 0.167
    const z = mat.z + (Math.floor(i / 17) - 8) * 0.173
    assert.ok(Math.abs(bed.at(x, z) - Math.max(h1(x, z), h2(x, z))) < 0.012)
  }
  rock.x++
  assert.equal(bed.build([mat, mat2, rock]), false)
  mat.y = 0.24
  mat2.x += 5
  assert.ok(bed.build([mat, mat2]))
  assert.equal(bed.at(mat.x, mat.z), 0)
  assert.ok(bed.at(mat2.x, mat2.z) > 0)
  assert.ok(bed.build([]))
  assert.ok(bed.heights.every((x) => !x))
  assert.equal(bed.at(mat2.x, mat2.z), 0)
  assert.equal(bed.revision, 3)
})

test('Ground animals settle on the new leaves even with time stopped', () => {
  const room = preset('studio')
  room.counts = { shrimp: 1 }
  const life = new Life('studio', room)
  const pos = life.animals[0].pos
  const y = pos.y
  room.items.push(makeItem('cuba', 92, pos.x, pos.z))
  life.refresh()
  assert.ok(Math.abs(pos.y - y - life.carpet.at(pos.x, pos.z)) < 1e-6 && pos.y > y + 0.1)
  room.items.pop()
  life.refresh()
  assert.ok(Math.abs(pos.y - y) < 1e-6)
})

test('Incremental edits match rebuilding the full substrate and carpet, including old overlapping footprints', () => {
  const art = new Assets()
  const room = preset('studio')
  for (const name of roomResources('studio', room).images) art.maps[name] = new T.Texture()
  const view = new Scenery(art, 'studio', room)
  const bed = new Carpet()
  const a = makeItem('cuba', 2, -2, 2, 1.7, 30)
  const b = makeItem('cuba', 3, -1.7, 2.1, 1.3, 50)
  room.items.push(a, b, makeItem('stone', 4, -1.5, 2.4))
  function compare() {
    view.shade(room)
    bed.build(room.items)
    const ground = new Carpet()
    ground.build(room.items)
    assert.deepEqual(bed.heights, ground.heights)
    const current = view.base.geometry.attributes.color.array
    view.newFloor(room)
    assert.ok(
      Buffer.from(current.buffer).equals(Buffer.from(view.base.geometry.attributes.color.array.buffer)),
    )
  }
  compare()
  a.angle = -128
  compare()
  a.x = EDGE - 0.5
  a.z = FRONT - 0.3
  compare()
  b.y = 1
  compare()
  room.items.splice(0, 2)
  compare()
  view.dispose()
})

test('Only an illuminated, aerated leaf releases its bead and it starts rising at that spot', () => {
  const room = preset('studio')
  Object.assign(room.settings, { lights: true, brightness: 100, lighting: 'sun', current: 0, bubbles: 100 })
  const life = new Life('studio', room)
  const site = {
    point: new T.Vector3(0, 1, 0),
    axis: new T.Vector3(0, 0.15, 0),
    phase: 0.25,
    radius: 0.008,
    bend: 0.03,
    sway: 1,
    gain: 1,
  }
  life.pearls = [site]
  life.oxygen = 0.7499
  for (const control of ['lights', 'brightness', 'bubbles']) {
    const before = room.settings[control]
    room.settings[control] = 0
    life.update(1 / 60)
    assert.equal(life.oxygen, 0.7499)
    assert.equal(life.bubbles.length, 0)
    room.settings[control] = before
  }
  life.update(1 / 60)
  assert.equal(life.bubbles.length, 1)
  const b = life.bubbles[0]
  assert.equal(b.size, site.radius)
  assert.ok(b.pos.distanceTo(site.point) < 0.02 && b.pos.y > site.point.y)
  const first = b.pos.y
  life.update(1 / 60)
  assert.equal(life.bubbles.length, 1)
  assert.ok(b.pos.y > first)
})

test('Close inspection looks at the crown and keeps the eye inside all glass corners', () => {
  const life = new Life('studio', preset('studio'))
  for (const width of [390, 1600])
    for (const x of [-EDGE, EDGE, 0])
      for (const z of [BACK, FRONT, 1]) {
        const it = makeItem('cuba', 12, x, z, 1.2)
        const rig = new CameraRig()
        rig.resize(width, 844)
        rig.dive()
        rig.lookAtPlant(it, life)
        rig.update(1 / 60, life)
        const eye = rig.camera.position
        assert.ok(Math.abs(eye.x) < EDGE && eye.z > BACK && eye.z < FRONT && eye.y < WATER)
        const centre = new T.Vector3(x, floorY(x, z, 'studio') + it.scale * 0.132, z)
        assert.ok(rig.camera.getWorldDirection(new T.Vector3()).angleTo(centre.sub(eye)) < 1e-5)
      }
})
