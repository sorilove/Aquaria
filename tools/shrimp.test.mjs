import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { Animals } from '../src/scene/animals.ts'
import { creatureGeometry } from '../src/scene/creatures.ts'
import { TransmittedLight } from '../src/scene/lens.ts'
import { tissue, toePositions } from '../src/scene/shrimp.ts'
import { Life } from '../src/world/life.ts'
import { preset } from '../src/world/setups.ts'
import { floorY } from '../src/world/catalog.ts'

function habitat(counts) {
  const setup = preset('studio')
  setup.counts = counts
  setup.items = []
  return new Life('studio', setup)
}

for (const kind of ['shrimp', 'krill']) {
  test(kind + ' has six articulated plates, a paired fan and ten rooted swimmerets at both distances', () => {
    for (const close of [false, true]) {
      const g = creatureGeometry(kind, close)
      const { flex, position, uv } = g.attributes
      const seen = new Map(),
        tips = new Set()
      const roots = new Map(),
        blades = []
      assert.ok(g.index.count / 3 < (close ? 36500 : 4800))
      for (const attr of Object.values(g.attributes)) {
        assert.equal(attr.count, position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      for (let i = 0; i < flex.count; i++) {
        const part = flex.getW(i),
          x = flex.getX(i),
          y = flex.getY(i),
          side = flex.getZ(i)
        if (!seen.has(part)) seen.set(part, new Set())
        const label =
          part === tissue.walk || part === tissue.claw || part === tissue.basket
            ? Math.sign(side) * (y + 1)
            : part === tissue.eye || part === tissue.stem
              ? side
              : x
        seen.get(part).add(label)
        if (part === tissue.claw && x === 5) tips.add([label, Math.sign(Math.abs(side) - 1)].join('/'))
        if (part === tissue.stem && uv.getY(i) === 0) {
          roots.set(side, [x, y])
        }
        if (part === tissue.blade) blades.push([Math.round(side), x, y])
      }
      assert.deepEqual([...seen.get(tissue.shell)].sort(), [0, 1, 2, 3, 4, 5, 6])
      assert.deepEqual(
        [...seen.get(tissue.fan)].sort((a, b) => a - b),
        [-2, -1, 0, 1, 2],
      )
      assert.equal(seen.get(tissue.eye).size, 2)
      assert.equal(seen.get(tissue.stem).size, 10)
      assert.ok(blades.length > 100)
      for (const [index, x, y] of blades) {
        const hinge = roots.get(index)
        assert.ok(hinge && x === hinge[0] && y === hinge[1])
      }
      if (kind === 'krill') {
        assert.equal(seen.get(tissue.basket).size, 14)
        assert.ok(seen.has(tissue.comb) && !seen.has(tissue.walk))
      } else {
        assert.equal(seen.get(tissue.walk).size, 2 * toePositions.length)
        assert.equal(seen.get(tissue.claw).size, 4)
        assert.equal(tips.size, 8)
        assert.ok(!seen.has(tissue.basket))
      }
      g.dispose()
    }
  })
}

test('A grazing shrimp marches in proportion to distance and still works its brushes at rest', () => {
  const life = habitat({ shrimp: 1 })
  const a = life.animals[0]
  life.setup.settings.current = 0
  const dt = 1 / 60
  let slow = 0,
    fast = 0
  for (let i = 0; i < 780; i++) {
    const step = a.breath,
      feeler = a.phase
    life.update(dt)
    const speed = Math.hypot(a.velocity.x, a.velocity.z)
    const ground = floorY(a.pos.x, a.pos.z, life.tank)
    assert.ok(Math.abs(a.pos.y - ground - 0.181 * a.length) < 1e-6)
    assert.ok(a.phase > feeler)
    const advance = ((a.breath - step) * 0.176) / dt
    assert.ok(Math.abs(advance - speed / a.length - 0.085 * Math.abs(a.turn)) < 1e-7)
    if (speed < 0.02) slow++
    if (speed > 0.14) fast++
  }
  assert.ok(slow > 3 && fast > 25)
})

test('Krill keep the swimming cycle continuous across changes in flow and feeding', () => {
  const life = habitat({ krill: 6 })
  const dt = 1 / 60
  let drift = 0
  for (let i = 0; i < 480; i++) {
    if (i === 80) life.setup.settings.current = 150
    if (i === 230) life.feed()
    const angles = life.animals.map((a) => a.breath)
    life.update(dt)
    for (const [j, a] of life.animals.entries()) {
      const hz = (a.breath - angles[j]) / (dt * Math.PI * 2)
      assert.ok(hz > 2.6 && hz < 4.4)
      assert.ok(Math.abs(a.antennaDrift) <= 1)
      drift = Math.max(drift, Math.abs(a.antennaDrift))
    }
  }
  assert.ok(drift > 0.01)
})

test('Only visible or tracked shrimp use close-up geometry, keeping their pose, colour and identity', () => {
  const life = habitat({ krill: 4, shrimp: 2 })
  const animals = new Animals(life, {}, new TransmittedLight())
  const camera = new PerspectiveCamera(90, 1, 0.04, 50)
  camera.updateMatrixWorld()
  const krill = life.animals.filter((a) => a.kind === 'krill')
  const cherry = life.animals.filter((a) => a.kind === 'shrimp')
  for (const a of life.animals) {
    a.length = 1
    a.pos.set(0, 0, -9)
  }
  const [a, b, c, d] = krill
  const near = () =>
    animals.batches.filter((q) => q.mesh.geometry.index.count > 30000).flatMap((q) => q.members)
  a.pos.z = -2
  b.pos.z = -4
  c.pos.set(12, 0, -2)
  d.pos.z = 1
  const update = () => {
    animals.update(0.66, undefined, camera, 1000)
    assert.equal(animals.shadows.count, life.animals.length)
    const all = new Set()
    for (const batch of animals.batches) {
      assert.equal(batch.mesh.count, batch.members.length)
      for (const [i, animal] of batch.members.entries()) {
        all.add(animal)
        const matrix = new Matrix4()
        assert.ok(animals.portrait(animal, matrix))
        assert.ok(new Vector3().setFromMatrixPosition(matrix).distanceTo(animal.pos) < 1e-5)
        assert.ok(Math.abs(batch.variation.getX(i) - ((animal.uid * 0.618034) % 1)) < 1e-6)
        assert.ok(Math.abs(batch.variation.getY(i) - animal.breath) < 1e-5)
        assert.ok(Math.abs(batch.motion.getX(i) - animal.phase) < 1e-5)
      }
    }
    assert.equal(all.size, life.animals.length)
  }
  try {
    update()
    assert.deepEqual(near(), [a])
    a.pos.z = -4
    b.pos.z = -2
    update()
    assert.deepEqual(near(), [a, b])
    a.pos.z = -7
    life.observing = d
    update()
    assert.deepEqual(near(), [b, d])
    b.pos.z = -7
    life.observing = cherry[1]
    update()
    assert.deepEqual(near(), [cherry[1]])
  } finally {
    animals.dispose()
  }
})

test('Krill antennae in the jellyfish tank follow the same instances without drawing a triangle twice', () => {
  const life = habitat({ krill: 4, jelly: 1 })
  const animals = new Animals(life, {}, new TransmittedLight())
  const original = creatureGeometry('krill')
  try {
    const { mesh, filaments } = animals.batches.find((b) => b.filaments)
    const body = mesh.geometry,
      tips = filaments.geometry
    assert.equal(body.index.count + tips.index.count, original.index.count)
    for (const i of body.index.array) assert.notEqual(body.attributes.flex.getW(i), tissue.feeler)
    for (const i of tips.index.array) assert.equal(body.attributes.flex.getW(i), tissue.feeler)
    assert.equal(mesh.instanceMatrix, filaments.instanceMatrix)
    for (const key of ['position', 'motion', 'variation', 'flex'])
      assert.equal(body.attributes[key], tips.attributes[key])
    assert.ok(filaments.renderOrder > animals.batches.find((b) => b.mesh.name === 'jelly').mesh.renderOrder)
    for (const target of [...life.animals.filter((a) => a.kind === 'krill'), undefined]) {
      life.observing = target
      animals.update(1)
      assert.equal(mesh.count, target ? 1 : 0)
      assert.equal(mesh.count, filaments.count)
    }
  } finally {
    original.dispose()
    animals.dispose()
  }
})
