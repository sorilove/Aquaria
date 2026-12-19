import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera, Texture, Vector3 } from 'three'
import { Animals } from '../src/scene/animals.ts'
import { creatureGeometry } from '../src/scene/creatures.ts'
import { TransmittedLight } from '../src/scene/lens.ts'
import { Life } from '../src/world/life.ts'
import { preset } from '../src/world/setups.ts'
import { CameraRig } from '../src/scene/camera.ts'
import { putCoil } from '../src/scene/coil.ts'
import { floorY, kinds } from '../src/world/catalog.ts'

const other = ['turtle', 'seahorse', 'ray', 'crab', 'star', 'snail', 'jelly']
function tank(counts) {
  const setup = preset('studio')
  setup.items = []
  setup.counts = counts
  return new Life('studio', setup)
}
function collect(kind, close) {
  const geometry = creatureGeometry(kind, close)
  const { flex, position, uv } = geometry.attributes
  const group = (part, field = 'getZ', test = () => true) => {
    const parts = new Set()
    for (let i = 0; i < flex.count; i++) if (flex.getW(i) === part && test(i)) parts.add(flex[field](i))
    return parts
  }
  return { geometry, flex, position, uv, group }
}
for (const close of [true, false]) {
  const level = close ? 'macro' : 'tank'
  test('Complete shells, gills, eyes, articulated feet and fans at ' + level + ' scale', () => {
    for (const kind of other) {
      const { geometry, position, group, flex } = collect(kind, close)
      for (const attribute of Object.values(geometry.attributes)) {
        assert.equal(attribute.count, position.count)
        assert.ok(attribute.array.every(Number.isFinite), kind)
      }
      assert.ok(
        geometry.index.array.every((i) => i < position.count),
        kind,
      )
      const side = new Set([-1, 1])
      if (!['star', 'jelly'].includes(kind)) assert.deepEqual(group(-9), side, kind)
      if (kind === 'turtle') {
        for (const part of [6, 7]) {
          assert.deepEqual(group(part, 'getY'), side)
          assert.deepEqual(
            group(part, 'getY', (i) => flex.getX(i) === 0),
            side,
          )
          assert.deepEqual(
            group(part, 'getY', (i) => flex.getX(i) === 1),
            side,
          )
        }
      }
      if (kind === 'seahorse') {
        assert.ok(group(-4).size > 0)
        for (const membrane of [1, 2, 3]) assert.equal(Math.min(...group(membrane, 'getY')), 0)
      }
      if (kind === 'ray') {
        assert.deepEqual(group(4), side)
        for (const sign of side)
          assert.deepEqual(
            group(5, 'getY', (i) => flex.getZ(i) === sign),
            new Set([0, 1, 2, 3, 4]),
          )
      }
      if (kind === 'crab')
        for (const sign of side) {
          assert.deepEqual(
            group(3, 'getY', (i) => flex.getZ(i) === sign && flex.getX(i) === 5),
            new Set([0, 1, 2, 3]),
          )
          assert.deepEqual(
            group(4, 'getY', (i) => flex.getZ(i) === sign),
            new Set([-1, 0, 1]),
          )
        }
      if (kind === 'star')
        assert.deepEqual(
          group(3, 'getZ', (i) => flex.getY(i) === 1),
          new Set([0, 1, 2, 3, 4]),
        )
      if (kind === 'snail') {
        assert.ok(Math.max(...group(0, 'getX')) > 4 * Math.PI)
        assert.deepEqual(
          group(7, 'getZ', (i) => flex.getX(i) === 0),
          side,
        )
      }
      geometry.dispose()
    }
  })
  test('Every moon jelly tentacle starts on the moving edge at ' + level + ' scale', () => {
    const { geometry, position, flex, group } = collect('jelly', close)
    const point = (i) => [position.getX(i), position.getY(i), position.getZ(i), flex.getZ(i)].join('/')
    const rim = new Set(),
      roots = new Set()
    for (let i = 0; i < position.count; i++) {
      if (flex.getX(i) !== 1 || flex.getY(i) !== 0) continue
      if (flex.getW(i) === 0) rim.add(point(i))
      if (flex.getW(i) === 1) roots.add(point(i))
    }
    assert.equal(roots.size, close ? 176 : 80)
    for (const root of roots) assert.ok(rim.has(root), root)
    assert.equal(group(2).size, 4)
    assert.equal(group(3).size, 4)
    assert.equal(group(6).size, 8)
    geometry.dispose()
  })
}

test('The tank mesh is lighter, with the same characteristic bounds and separate GPU handles', () => {
  for (const kind of other) {
    const far = creatureGeometry(kind, false),
      near = creatureGeometry(kind, true),
      copy = creatureGeometry(kind, true)
    assert.ok(far.index.count < near.index.count * 0.46, kind)
    assert.ok(near.index.count / 3 < 95000, kind)
    assert.notEqual(near.attributes.position, copy.attributes.position)
    assert.notEqual(near.index, copy.index)
    assert.equal(near.attributes.position.array, copy.attributes.position.array)
    for (const g of [near, far]) g.computeBoundingBox()
    assert.ok(near.boundingBox.min.distanceTo(far.boundingBox.min) < 0.085, kind)
    assert.ok(near.boundingBox.max.distanceTo(far.boundingBox.max) < 0.085, kind)
    for (const g of [near, far, copy]) g.dispose()
  }
})

test('Observation preserves each identity and pose across near, far and hidden instances', () => {
  const life = tank(Object.fromEntries(other.map((k) => [k, 3])))
  const texture = new Texture()
  const actors = new Animals(
    life,
    { marine: texture, turtle: texture, macro: texture },
    new TransmittedLight(),
  )
  const camera = new PerspectiveCamera(90, 1, 0.04, 50)
  camera.updateMatrixWorld()
  const matrix = new Matrix4()
  try {
    for (let n = 0; n < 4; n++) {
      life.update(1 / 60)
      for (const a of life.animals) {
        const category = (a.index + n) % 3
        a.pos.set(0, 0, [1, -1.33, -12][category])
        a.length = 1
      }
      life.observing = life.animals[n]
      actors.update(0.8, undefined, camera, 1000)
      const seen = new Set()
      for (const b of actors.batches) {
        assert.equal(b.mesh.count, b.members.length)
        for (const [i, a] of b.members.entries()) {
          assert.ok(!seen.has(a))
          seen.add(a)
          const macro = a === life.observing || a.pos.z === -1.33
          const g = actors.portrait(a, matrix)
          assert.equal(g.index.count, creatureGeometry(a.kind, macro).index.count, a.kind)
          assert.ok(new Vector3().setFromMatrixPosition(matrix).distanceTo(a.pos) < 1e-5)
          assert.ok(Math.abs(b.variation.getX(i) - ((a.uid * 0.618034) % 1)) < 1e-6, a.kind)
          assert.ok(Math.abs(b.motion.getX(i) - a.phase) < 1e-5)
          if (!a.undulation) assert.ok(Math.abs(b.variation.getY(i) - a.breath) < 1e-5)
        }
      }
      assert.equal(seen.size, life.animals.length)
    }
  } finally {
    actors.dispose()
    texture.dispose()
  }
})

test('Walking cycles track stride distance while the sensory organs keep their own cadence', () => {
  for (const kind of ['snail', 'star', 'crab']) {
    const life = tank({ [kind]: 1 })
    const a = life.animals[0],
      dt = 1 / 60
    let distance = 0
    const start = a.breath,
      phase = a.phase
    for (let i = 0; i < 240; i++) {
      if (i === 95) a.goal.set(9, 0, -2)
      life.update(dt)
      distance += dt * (Math.hypot(a.velocity.x, a.velocity.z) / a.length + 0.178 * Math.abs(a.turn))
    }
    assert.ok(a.phase > phase + 1)
    const stride = kind === 'crab' ? 0.174 : kind === 'snail' ? 0.093 : 0.047
    assert.ok(Math.abs((a.breath - start) * stride - distance) < 1e-6, kind)
    assert.equal(kinds[kind].mode, 'crawler')
  }
})

test('A turning moon jelly carries the oral arms through the yaw seam without a jump', () => {
  const life = tank({ jelly: 1 }),
    a = life.animals[0]
  const actors = new Animals(life, {}, new TransmittedLight())
  const prev = new Matrix4(),
    next = new Matrix4()
  try {
    a.yaw = Math.PI - 0.0001
    a.turn = 0.65
    a.goal.set(6, 4, -2)
    actors.update(1)
    actors.portrait(a, prev)
    life.update(1 / 60)
    assert.ok(a.yaw < 0)
    actors.update(1)
    actors.portrait(a, next)
    for (let i = 0; i < 12; i++) assert.ok(Math.abs(next.elements[i] - prev.elements[i]) < 0.04 * a.length)
  } finally {
    actors.dispose()
  }
})

test('Each tapered nerite feeler has a shared seam and two closed ends', () => {
  for (const close of [true, false]) {
    const { geometry, flex } = collect('snail', close)
    const index = geometry.index.array
    for (const side of [-1, 1]) {
      const edges = new Map()
      for (let i = 0; i < index.length; i += 3) {
        const start = index[i]
        if (flex.getW(start) !== 7 || flex.getZ(start) !== side) continue
        for (let j = 0; j < 3; j++) {
          const a = index[i + j],
            b = index[i + ((j + 1) % 3)]
          const key = [Math.min(a, b), Math.max(a, b)].join('/')
          const balance = edges.get(key) ?? { count: 0, sum: 0 }
          balance.count++
          balance.sum += a < b ? 1 : -1
          edges.set(key, balance)
        }
      }
      assert.ok(edges.size > 250)
      for (const { count, sum } of edges.values()) {
        assert.equal(count, 2, 'open edge')
        assert.equal(sum, 0, 'inconsistent winding')
      }
    }
    geometry.dispose()
  }
})

test('Following a seahorse or nerite leaves room for the extended tail and feelers on narrow screens', () => {
  const pt = new Vector3()
  const model = new Matrix4()
  for (const kind of ['seahorse', 'snail']) {
    const life = tank({ [kind]: 1 })
    const a = life.animals[0]
    life.observing = a
    a.pos.set(0, kind === 'seahorse' ? 4.7 : floorY(0, 1, life.tank) + a.length * 0.218, 1)
    a.velocity.setScalar(0)
    a.pitch = a.turn = 0
    if (a.undulation) {
      a.undulation.stretch = 0.87
      a.undulation.drift = 0
      a.undulation.bank = 0
    }
    const texture = new Texture()
    const actors = new Animals(life, { [kinds[kind].page]: texture }, new TransmittedLight())
    try {
      for (const [width, height] of [
        [360, 844],
        [390, 844],
        [428, 926],
        [768, 1024],
        [900, 900],
        [1280, 760],
      ]) {
        for (const yaw of [0, Math.PI]) {
          a.yaw = yaw
          const rig = new CameraRig()
          rig.resize(width, height)
          rig.follow(a)
          rig.update(1 / 60, life, 0)
          actors.update(1)
          const mesh = actors.portrait(a, model)
          const inView = () => {
            pt.applyMatrix4(model).project(rig.camera)
            assert.ok(
              Math.abs(pt.x) < 0.99 && (width < height ? pt.y > -0.5 && pt.y < 0.74 : Math.abs(pt.y) < 0.99),
              [kind, width, yaw, pt.x, pt.y].join('/'),
            )
          }
          if (kind === 'seahorse') {
            const coil = new Float32Array(14 * 4)
            putCoil(coil, 0, a)
            for (let i = 0; i < coil.length; i += 4) {
              pt.set(coil[i], coil[i + 1], 0)
              inView()
            }
            pt.set(-0.3, 0.24, 0)
            inView()
          } else {
            const { position, flex } = mesh.attributes
            for (let i = 0; i < position.count; i++) {
              if (flex.getW(i) !== 7 || flex.getX(i) !== 1) continue
              pt.fromBufferAttribute(position, i)
              inView()
            }
          }
        }
      }
    } finally {
      actors.dispose()
      texture.dispose()
    }
  }
})
