import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Assets } from '../src/scene/assets.ts'
import { foliage } from '../src/scene/plants.ts'
import { ornament } from '../src/scene/ornaments.ts'
import { reefObject } from '../src/scene/reef.ts'
import { overgrowth } from '../src/scene/growth.ts'
import { stones } from '../src/scene/scenery.ts'
import { removeGroup } from '../src/scene/geometry.ts'
import { floorY, BACK, FRONT, EDGE } from '../src/world/catalog.ts'
import { makeItem, preset, readSetup } from '../src/world/setups.ts'
import { Current } from '../src/world/flow.ts'

function materials() {
  const art = new Assets()
  for (const k of ['oxide', 'lichen', 'limestone', 'bark']) {
    for (const map of ['diff', 'nor_gl']) art.maps[k + '_' + map] = new T.Texture()
  }
  art.maps.plaster = new T.Texture()
  art.stones.slab = [new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())]
  return art
}

function finite(model) {
  model.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry,
      p = g.getAttribute('position')
    assert.ok(p.count)
    for (const [name, a] of Object.entries(g.attributes)) {
      assert.equal(a.count, p.count, name)
      assert.ok(a.array.every(Number.isFinite), name)
    }
    if (g.index) assert.ok(g.index.array.every((i) => i < p.count))
    if (o.isInstancedMesh) assert.ok(o.instanceMatrix.array.every(Number.isFinite))
  })
}

test('Reef surfaces retain their normals and each plate has a closed, continuous rim', () => {
  const art = materials()
  art.maps.coral_diff = new T.Texture()
  art.maps.coral_nor_gl = new T.Texture()
  for (const id of ['fan', 'plate', 'anemone', 'sponge']) {
    const model = reefObject(art, makeItem(id, 7, 0, 0))
    finite(model)
    const g = model.geometry
    const before = g.attributes.normal.array
    g.deleteAttribute('normal')
    g.computeVertexNormals()
    assert.ok(Buffer.from(before.buffer).equals(Buffer.from(g.attributes.normal.array.buffer)), id)
    if (id === 'plate') {
      // Find each shelf by its connected triangles. Only the central stem
      // has exposed boundary edges. The two skins must join along all rims.
      const count = g.attributes.position.count
      const parent = Int32Array.from({ length: count }, (_, i) => i)
      const edges = new Map()
      function root(i) {
        while (parent[i] !== i) {
          parent[i] = parent[parent[i]]
          i = parent[i]
        }
        return i
      }
      const idx = g.index.array
      for (let i = 0; i < idx.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const a = idx[i + j],
            b = idx[i + ((j + 1) % 3)]
          parent[root(a)] = root(b)
          const key = Math.min(a, b) * count + Math.max(a, b)
          edges.set(key, (edges.get(key) || 0) + 1)
        }
      }
      const stem = root(0)
      const shelves = new Set()
      for (const [key, uses] of edges) {
        const surface = root(Math.floor(key / count))
        if (surface === stem) continue
        shelves.add(surface)
        assert.equal(uses, 2)
      }
      assert.ok(shelves.size >= 6 && shelves.size <= 9)
    }
    removeGroup(model)
  }
})

test('Stem and leaf buffers retain anchored crowns, near details and correct distant ranges', () => {
  const mat = new T.MeshBasicMaterial()
  mat.userData.shared = true
  for (const id of [
    'sword',
    'nana',
    'fern',
    'redStem',
    'vallis',
    'lotus',
    'pearl',
    'cuba',
    'willow',
    'carpet',
    'moss',
  ]) {
    const it = makeItem(id, 25, 6.2, -1.36, 0.92, -32)
    const mesh = foliage(it, mat, 'meadow')
    finite(mesh)
    const g = mesh.geometry
    const { anchor, position } = g.attributes
    const rest = position.array.slice()
    const initial = anchor.array.slice()
    for (const angle of [32, -75, 174]) {
      it.angle = angle
      mesh.userData.update?.(it)
      const a = (angle * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a)
      const h = floorY(it.x, it.z, 'meadow')
      const point = new T.Vector3()
      for (let i = 0; i < position.count; i += 9) {
        assert.ok(g.boundingSphere.containsPoint(point.fromBufferAttribute(position, i)), id)
        if (anchor.getW(i) < 0) continue
        const x = initial[4 * i],
          z = initial[4 * i + 2]
        const rise =
          (floorY(it.x + (c * x + s * z) * it.scale, it.z + (c * z - s * x) * it.scale, 'meadow') - h) /
          it.scale
        assert.ok(Math.abs(anchor.getY(i) - initial[4 * i + 1] - rise) < 1e-5, id)
        assert.ok(Math.abs(position.getY(i) - rest[3 * i + 1] - rise) < 1e-5, id)
      }
    }
    it.y = 1
    mesh.userData.update?.(it)
    assert.deepEqual(position.array, rest, id)
    const high = g.drawRange.count
    mesh.onBeforeShadow()
    assert.equal(g.drawRange.start, high)
    assert.ok(g.drawRange.count < high && g.drawRange.start + g.drawRange.count === g.index.count, id)
    mesh.onAfterShadow()
    assert.equal(g.drawRange.start, 0)
    assert.equal(g.drawRange.count, high)
    removeGroup(mesh)
  }
  mat.dispose()
})

test('Changing water flow after a long swim never teleports the leaf phase', () => {
  const art = new Assets(),
    room = preset('forest'),
    flow = new Current()
  flow.build(room, 'forest', 1024)
  art.stream(flow, 1024, 15)
  const start = art.uniforms.leafPhase.value
  art.stream(flow, 1024, 150)
  assert.equal(art.uniforms.leafPhase.value, start)
  art.stream(flow, 1024 + 0.016, 150)
  assert.ok(art.uniforms.leafPhase.value > start && art.uniforms.leafPhase.value < start + 0.026)
  assert.ok(art.uniforms.leafStrength.value > 0.15 && art.uniforms.leafStrength.value < 0.35)
})

test('The surface slider changes only the visible clusters, preserves zero and restores placements', () => {
  const art = materials(),
    it = makeItem('bridge', 6, 0, 0)
  const root = ornament(art, it)
  const density = new T.Uniform(1)
  overgrowth(root, art, it, 'zen', density)
  const growth = root.getObjectByName('epiphytes')
  assert.ok(growth)
  const baked = growth.geometry.attributes.position.array.slice()
  const ends = []
  for (const p of [0, 0.1, 0.5, 0.8, 1]) {
    density.value = p
    root.userData.cover()
    assert.equal(growth.visible, p > 0)
    if (ends.length) assert.ok(growth.geometry.drawRange.count > ends.at(-1))
    ends.push(growth.geometry.drawRange.count)
    assert.deepEqual(growth.geometry.attributes.position.array, baked)
  }
  assert.equal(ends[0], 0)
  assert.equal(ends.at(-1), growth.geometry.index.count)
  removeGroup(root)
  const s = preset('zen')
  delete s.settings.growth
  assert.equal(readSetup('zen', s).settings.growth, preset('zen').settings.growth)
  s.settings.growth = 0
  s.settings.litter = 0
  const copy = readSetup('zen', JSON.parse(JSON.stringify(s)))
  assert.equal(copy.settings.growth, 0)
  assert.equal(copy.settings.litter, 0)
  s.settings.growth = 131
  s.settings.litter = 111
  assert.equal(readSetup('zen', s).settings.growth, 100)
  assert.equal(readSetup('zen', s).settings.litter, 100)
})

test('Moving a cluster seats each rock on the slope and carries every patch with its own rock', () => {
  const art = materials()
  const rock = new T.Mesh(
    new T.IcosahedronGeometry(0.49, 2),
    new T.MeshStandardMaterial({ map: new T.Texture() }),
  )
  art.stones.lichen = art.stones.slab = art.stones.moss = [rock]
  const setup = makeItem('peak', 5, -1.23, -1.94, 0.72, 49)
  const root = stones(art, setup, 'meadow')
  const hosts = root.children.slice()
  const original = hosts.map((m) => m.position.clone())
  overgrowth(root, art, setup, 'meadow', new T.Uniform(1))
  const growth = root.getObjectByName('epiphytes')
  const p = growth.geometry.attributes.position
  const rest = p.array.slice(),
    pt = new T.Vector3()
  let displaced = 0
  for (const [x, z, yaw, size, h] of [
    [-5.3, -2.11, 30, 1, 0],
    [12.8, 4.6, 171, 1.95, 0.71],
    [-13.2, -5.7, -44, 2.2, 0.35],
  ]) {
    const moved = { ...setup, x, z, angle: yaw, scale: size, y: h }
    root.position.set(x, floorY(x, z, 'meadow') + h, z)
    root.rotation.y = T.MathUtils.degToRad(yaw)
    root.scale.setScalar(size)
    root.userData.update(moved)
    root.updateMatrixWorld(true)
    const translations = hosts.map((m, i) => {
      let min = Infinity
      const pos = m.geometry.attributes.position
      for (let j = 0; j < pos.count; j++) {
        pt.fromBufferAttribute(pos, j).applyMatrix4(m.matrixWorld)
        if (Math.abs(pt.x) <= EDGE && pt.z >= BACK && pt.z <= FRONT)
          min = Math.min(min, pt.y - h - floorY(pt.x, pt.z, 'meadow'))
      }
      assert.ok(min < -0.01, 'stone ' + i + ' gap ' + min)
      return m.position.clone().sub(original[i])
    })
    for (let i = 0; i < p.count; i++) {
      pt.set(p.getX(i) - rest[3 * i], p.getY(i) - rest[3 * i + 1], p.getZ(i) - rest[3 * i + 2])
      assert.ok(translations.some((d) => d.distanceToSquared(pt) < 1e-11))
      if (pt.lengthSq() > 0.001) displaced++
    }
  }
  assert.ok(displaced > 0)
  root.userData.update(setup)
  assert.deepEqual(p.array, rest)
  removeGroup(root)
})

test('Curved chest lid has no open seams between the staves when seen from inside', () => {
  const obj = ornament(materials(), makeItem('chest', 6, -4, 1.2), 'ruin')
  const lid = obj.getObjectByName('barrel-lid')
  obj.updateMatrixWorld(true)
  const ray = new T.Raycaster()
  const hits = []
  for (const x of [-0.51, 0.16, 0.57]) {
    const origin = lid.localToWorld(new T.Vector3(x, -0.484, 0.614))
    for (let k = 0; k <= 224; k++) {
      const a = 1.8 * (k / 224 - 0.5)
      ray.set(origin, new T.Vector3(0, Math.cos(a), Math.sin(a)).transformDirection(lid.matrixWorld))
      hits.length = 0
      ray.intersectObject(lid, true, hits)
      assert.ok(hits.length && hits[0].distance < 0.84, 'open stave at ' + x + ', angle ' + a)
    }
  }
  removeGroup(obj)
})

test('Stonework, shell valves, hinges and displaced coins keep finite coordinates', () => {
  const art = materials()
  for (const id of ['chest', 'gate', 'toro', 'bridge', 'column', 'arch', 'shell']) {
    const it = makeItem(id, 6, -4, 1.2)
    const obj = ornament(art, it, 'forest')
    const coins = obj.getObjectByName('coins')
    const state = coins?.instanceMatrix.array.slice()
    if (id === 'chest') assert.ok(coins?.count > 80)
    obj.userData.update?.({ ...it, x: 6.66, z: -2.1, angle: 81, scale: 1.5 })
    if (coins) {
      assert.notDeepEqual(coins.instanceMatrix.array, state)
      obj.userData.update(it)
      assert.deepEqual(coins.instanceMatrix.array, state)
    }
    finite(obj)
    removeGroup(obj)
  }
})

// A centreline must cross the opening of its neighbour exactly once.
// Merely checking for overlapping bounding boxes would miss an unlinked ring.
function pierced(a, b, outer = false) {
  const test = new T.Matrix4().copy(a).invert().multiply(b)
  const width = outer ? 0.213 : 0.089,
    height = outer ? 0.213 : 0.137
  let crosses = 0,
    old
  for (let i = 0; i <= 60; i++) {
    const t = (i * Math.PI) / 30
    const p = new T.Vector3(0.089 * Math.cos(t), 0.137 * Math.sin(t), 0).applyMatrix4(test)
    if (old && p.z * old.z < 0) {
      const v = old.clone().lerp(p, old.z / (old.z - p.z))
      if ((v.x / width) ** 2 + (v.y / height) ** 2 < 1) crosses++
    }
    old = p
  }
  return crosses === 1
}
test('All 18 iron links remain interlocked over sloping banks', () => {
  const art = materials()
  for (const tank of ['forest', 'reef', 'ruin', 'studio', 'meadow', 'zen']) {
    const obj = ornament(art, makeItem('anchor', 9, 1, 1), tank)
    finite(obj)
    for (let i = 0; i < 48; i++) {
      const item = makeItem(
        'anchor',
        9,
        11 * Math.sin(i * 3.1),
        4.8 * Math.cos(i * 4.76),
        0.5 + 0.5 * (i % 4),
        (i * 138) % 360,
      )
      obj.userData.update(item)
      const chain = obj.getObjectByName('chain')
      assert.equal(chain.count, 18)
      let prev = new T.Matrix4()
        .copy(obj.children[0].matrix)
        .multiply(new T.Matrix4().makeTranslation(0, 2.51, 0))
      for (let j = 0; j < chain.count; j++) {
        const next = new T.Matrix4()
        chain.getMatrixAt(j, next)
        assert.ok(pierced(prev, next, j === 0), [tank, i, j].join(' '))
        prev = next
      }
    }
    removeGroup(obj)
  }
})
