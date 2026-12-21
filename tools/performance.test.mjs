import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { FrameClock } from '../src/frameRate.ts'
import { Assets } from '../src/scene/assets.ts'
import { schoolGeometry, Surface } from '../src/scene/geometry.ts'
import { PaneProjection } from '../src/scene/planeLens.ts'
import { Resources, roomResources } from '../src/scene/resources.ts'
import { SchoolView } from '../src/scene/school.ts'
import { WaterField } from '../src/scene/water.ts'
import { Controls } from '../src/ui/controls.ts'
import { SurfaceWaves } from '../src/world/surface.ts'
import { makeItem, preset } from '../src/world/setups.ts'
import { Current } from '../src/world/flow.ts'

test('Optional frame caps follow display timestamps, including a long pause and noninteger refresh periods', () => {
  for (const hz of [30, 60, 75, 90, 120, 144]) {
    for (const rate of [0, 30, 60]) {
      const clock = new FrameClock()
      let drawn = 0
      for (let frame = 0; frame < hz * 10; frame++)
        if (clock.ready(Math.round((1000 * frame) / hz), rate)) drawn++
      assert.equal(drawn, Math.min(hz, rate || hz) * 10)
      assert.ok(clock.ready(60000, 30))
      assert.ok(!clock.ready(60008, 30))
      assert.ok(clock.ready(60009, 0))
      assert.ok(clock.ready(60010, 60))
      assert.ok(!clock.ready(60019, 60))
      assert.ok(clock.ready(60027, 60))
    }
  }
})

test('Releasing construction memory leaves full normals, immutable shapes and independent instance data', () => {
  for (const flexSize of [0, 2, 4]) {
    const s = new Surface({ uv: flexSize === 4, flexSize })
    s.grid(2, 3, (u, v) => s.vertex(u, v, u * v, u, v, undefined, [1, 2, 3, 4]))
    const g = s.finish()
    for (const a of [s.points, s.colors, s.uv, s.flex, s.faces]) assert.equal(a.length, 0)
    assert.equal(g.index.count, 36)
    assert.equal(g.attributes.position.count, 12)
    assert.equal(g.attributes.flex?.itemSize ?? 0, flexSize)
    assert.equal(g.hasAttribute('uv'), flexSize === 4)
    const normals = g.attributes.normal.array
    g.deleteAttribute('normal')
    g.computeVertexNormals()
    assert.deepEqual(normals, g.attributes.normal.array)
    const left = schoolGeometry(g),
      right = schoolGeometry(g)
    assert.equal(left.attributes.position.array, right.attributes.position.array)
    assert.notEqual(left.attributes.position, right.attributes.position)
    left.setAttribute('turn', new T.InstancedBufferAttribute(new Float32Array(8), 4))
    left.setIndex([0, 1, 3])
    assert.equal(right.index.count, 36)
    assert.ok(!right.hasAttribute('turn'))
    left.dispose()
    right.dispose()
    g.dispose()
  }
})

test('Each camera draws its visible school in order then restores the picker, shadow and fin buffers', () => {
  const geometry = new T.BoxGeometry()
  const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), 4)
  const poses = new T.InstancedBufferAttribute(Float32Array.of(0, 10, 1, 11, 2, 12, 3, 13), 2)
  geometry.setAttribute('pose', poses)
  const fringe = new T.InstancedMesh(geometry, mesh.material, 4)
  fringe.instanceMatrix = mesh.instanceMatrix
  const fish = [-12, 0.4, 14, -0.7].map((x, i) => {
    const pos = new T.Vector3(x, 0, -5)
    mesh.setMatrixAt(i, new T.Matrix4().setPosition(pos))
    return { pos, length: 0.3 }
  })
  const initial = mesh.instanceMatrix.array.slice()
  const school = new SchoolView(mesh, fish, fringe)
  const projection = new PaneProjection()
  projection.attach(mesh)
  const view = new T.PerspectiveCamera(52, 1, 0.1, 10)
  const frustum = new T.Frustum().setFromProjectionMatrix(view.projectionMatrix)
  school.select(frustum, false)
  assert.equal(mesh.count, 4)
  for (const part of [mesh, fringe]) {
    part.onBeforeRender()
    assert.equal(part.count, 2)
    assert.equal(part.instanceMatrix.getComponent(0, 12), Math.fround(0.4))
    assert.equal(part.instanceMatrix.getComponent(1, 12), Math.fround(-0.7))
    assert.deepEqual(Array.from(poses.array.slice(0, 4)), [1, 11, 3, 13])
    part.onAfterRender()
    assert.equal(part.count, 4)
  }
  school.restore()
  assert.deepEqual(mesh.instanceMatrix.array, initial)
  assert.deepEqual(Array.from(poses.array), [0, 10, 1, 11, 2, 12, 3, 13])
  for (const f of fish) f.pos.y += 12
  school.select(frustum, false)
  assert.equal(mesh.intersectsFrustum(frustum), false)
  projection.field.value.x = 1
  assert.equal(mesh.intersectsFrustum(frustum), true)
  school.restore()
  mesh.dispose()
  fringe.dispose()
  geometry.dispose()
  mesh.material.dispose()
})

test('Flat water reuses its slope and caustic maps, including toggles at a paused instant', () => {
  const water = new WaterField(),
    source = new SurfaceWaves()
  water.init({}, true)
  let passes = 0
  const renderer = {
    setRenderTarget() {},
    render() {
      passes++
    },
  }
  const render = (t, lit, still) => water.render(renderer, source, t, true, lit, 1 / 60, still)
  render(1, false, true)
  const tex = water.uniforms.relief.value
  assert.equal(passes, 1)
  render(1.12, true, true)
  assert.equal(passes, 2)
  render(1.24, true, true)
  assert.equal(passes, 2)
  assert.equal(water.uniforms.relief.value, tex)
  render(1.24, true, false)
  assert.equal(passes, 4)
  render(1.24, true, true)
  assert.equal(passes, 6)
  water.reset()
  render(1.24, true, true)
  assert.equal(passes, 8)
})

test('A room only retains its active files, user photos survive, and shared model maps are disposed once', () => {
  const room = preset('studio')
  room.items = [makeItem('pot', 43, 0, 1)]
  room.settings.background = 'temple'
  const files = roomResources('studio', room)
  assert.ok(files.images.has('temple') && files.images.has(room.settings.floor + '_relief'))
  assert.deepEqual([...files.models], ['pot'])
  assert.ok(!files.images.has('limestone_diff'))
  const art = new Assets()
  assert.ok(art.missing(files))
  for (const k of files.images) art.maps[k] = new T.Texture()
  const photo = (art.maps.photo = new T.Texture())
  art.stones.pot = []
  assert.ok(!art.missing(files))
  const extra = (art.maps.unused = new T.Texture())
  const shared = new T.Texture()
  let disposed = 0
  for (const map of [photo, extra, shared]) map.addEventListener('dispose', () => disposed++)
  art.stones.moss = [0, 1].map(
    () => new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ map: shared })),
  )
  art.retain(files)
  assert.equal(disposed, 2)
  assert.equal(art.maps.photo, photo)
  assert.equal(art.maps.unused, undefined)
  assert.equal(art.stones.moss, undefined)
  assert.ok(!art.missing(files))
  art.retain(new Resources())
  assert.equal(art.maps.photo, photo)
  assert.ok(art.missing(files))
})

test('Slow downloads respect the latest selection, keep every fish tap, and allow retries', async (t) => {
  const panel = new Map()
  panel.setAttribute = panel.set
  panel.removeAttribute = panel.delete
  const previous = globalThis.document
  t.after(() => {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  })
  globalThis.document = { querySelector: () => panel }
  const applied = [],
    failures = []
  let gate
  const art = {
    missing: () => true,
    load: async () => gate?.promise,
    retain: () => {},
  }
  const c = Object.assign(Object.create(Controls.prototype), {
    app: { art, resources: () => new Resources(), text: { failed: 'retry' } },
    pageRevision: 0,
    apply: (token) => applied.push(token),
    toast: (message) => failures.push(message),
  })
  gate = Promise.withResolvers()
  const plant = c.action('add:cuba')
  assert.equal(panel.get('aria-busy'), 'true')
  await c.action('tab:1')
  gate.resolve()
  await plant
  assert.deepEqual(applied.splice(0), ['tab:1'])
  gate = Promise.withResolvers()
  const rooms = [c.action('tank:reef'), c.action('tank:meadow')]
  gate.resolve()
  await Promise.all(rooms)
  assert.deepEqual(applied.splice(0), ['tank:meadow'])
  gate = Promise.withResolvers()
  const fish = [c.action('more:red'), c.action('more:red'), c.action('less:red')]
  gate.resolve()
  await Promise.all(fish)
  assert.deepEqual(applied.splice(0), ['more:red', 'more:red', 'less:red'])
  gate = Promise.withResolvers()
  const unavailable = c.action('tank:forest')
  gate.reject(new Error('offline'))
  await unavailable
  assert.deepEqual(failures, ['retry'])
  assert.equal(applied.length, 0)
  gate = undefined
  await c.action('tank:forest')
  assert.deepEqual(applied, ['tank:forest'])
  assert.equal(panel.size, 0)
})

test('Editing an obstacle updates cached boundary faces and restarting flow agrees with a new field', () => {
  const room = preset('studio')
  const reused = new Current()
  room.items = [makeItem('stone', 36, 4, -2), makeItem('filter', 37, -3, 1)]
  reused.build(room, 'studio', 0)
  const old = reused.blocked.slice()
  room.items[0].x = -5
  room.items[0].angle = 27
  room.settings.current = 0
  reused.build(room, 'studio', 2)
  assert.ok(old.some((v, i) => v !== reused.blocked[i]))
  const fresh = new Current()
  fresh.build(room, 'studio', 2)
  room.settings.current = 72
  for (const field of [fresh, reused]) field.calculate(room, 2.25)
  for (const key of ['data', 'pressure', 'blocked', 'vx', 'vy', 'vz']) {
    assert.ok(Buffer.from(fresh[key].buffer).equals(Buffer.from(reused[key].buffer)), key)
  }
})
