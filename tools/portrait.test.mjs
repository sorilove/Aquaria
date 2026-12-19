import { WaterField } from '../src/scene/water.ts'
import { SurfaceWaves } from '../src/world/surface.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Ray, Vector3, Matrix4, Quaternion } from 'three'
import { CameraRig } from '../src/scene/camera.ts'
import { PebbleShade } from '../src/scene/bed.ts'
import { frontIndex, throughFront } from '../src/scene/planeLens.ts'
import { throughPane, virtualDistance } from '../src/scene/port.ts'
import { fishGeometry, plans } from '../src/scene/fish.ts'
import { BACK, EDGE, FRONT, WATER, atlasSize, kinds, speciesList } from '../src/world/catalog.ts'
import { Life } from '../src/world/life.ts'
import { preset } from '../src/world/setups.ts'
import { boneCount, makeStroke, writeSpine } from '../src/world/swimming.ts'

test('The close view and external front pane pick the same angled ray in the water', () => {
  const eye = new Vector3(2.7, 4.53, 16.5)
  const index = frontIndex(eye.z)
  assert.equal(index, 1.333)
  const camera = eye.clone()
  camera.z = FRONT + (eye.z - FRONT) / index
  for (const x of [-EDGE + 0.01, -6.13, -0.35, 5.3, EDGE - 0.01]) {
    for (const y of [0.27, 2.8, 6.11, WATER - 0.02]) {
      const pane = new Vector3(x, y, FRONT)
      const a = new Ray(eye.clone(), pane.clone().sub(eye).normalize())
      const b = new Ray(camera.clone(), pane.clone().sub(camera).normalize())
      throughFront(a)
      throughPane(b)
      assert.ok(a.origin.distanceTo(pane) < 1e-6)
      assert.ok(a.direction.distanceTo(b.direction) < 1e-6)
      const point = a.at(6.63, new Vector3())
      const apparent = point.clone()
      const dist = virtualDistance(camera, 0, pane)
      apparent.z = FRONT + ((point.z - FRONT) * (eye.z - FRONT)) / dist
      assert.ok(apparent.sub(eye).normalize().angleTo(pane.clone().sub(eye)) < 1e-6)
    }
  }
  const submerged = new Ray(new Vector3(1, 2, 4), new Vector3(0.2, 0.5, -1).normalize())
  const saved = submerged.clone()
  throughFront(submerged)
  assert.ok(submerged.equals(saved))
})

test('Snell projection varies over the pane, including at a far corner viewed from the side', () => {
  for (const face of [-1, 0, 1]) {
    const eye = new Vector3(face ? face * 16.7 : -12.3, 18.6, 21.2)
    const middle = new Vector3(face * EDGE, WATER * 0.5, face ? (FRONT + BACK) * 0.5 : FRONT)
    const corner = new Vector3(face * EDGE || EDGE - 0.04, 0.15, face ? BACK + 0.14 : FRONT)
    const gap = virtualDistance(eye, face)
    assert.ok(Math.abs(virtualDistance(eye, face, middle) - gap) < 1e-9)
    assert.ok(virtualDistance(eye, face, corner) > gap + 0.5)
    const r = new Ray(eye.clone(), corner.clone().sub(eye).normalize())
    const normal = new Vector3(-face, 0, face ? 0 : -1)
    const incidence = r.direction.angleTo(normal)
    throughPane(r)
    assert.ok(r.origin.distanceTo(corner) < 1e-5)
    assert.ok(Math.abs(Math.sin(incidence) - 1.333 * Math.sin(r.direction.angleTo(normal))) < 1e-7)
  }
})

test('Fish keep their arc length through braking, gliding and turning. The wake follows the tail', () => {
  const tank = preset('studio')
  const swimmers = speciesList.filter((k) => plans[k])
  assert.equal(swimmers.length, 20)
  tank.counts = Object.fromEntries(swimmers.map((k) => [k, 1]))
  const life = new Life('studio', tank)
  assert.ok(speciesList.every((k) => !!plans[k] === !!makeStroke(k, 1)))
  const rotation = new Euler()
  const tip = new Vector3()
  const joint = 1 / (boneCount - 1)
  for (const a of life.animals) {
    const s = a.stroke
    assert.ok(s.path.every(Number.isFinite))
    for (let i = 0; i < 42; i++) {
      a.phase += 0.23
      a.pitch = 0.38 * Math.cos(i * 0.41)
      a.yaw += 0.062
      a.drive = 0.61 + 0.59 * Math.sin(i * 0.59)
      s.brake = 0.5 + 0.5 * Math.cos(i * 0.56)
      s.front = Math.cos(0.55 * i)
      s.back = Math.cos(0.55 * i - 0.64)
      s.lean = 0.22 * s.front
      s.pitchRate = 0.36 * Math.sin(i * 0.17)
      writeSpine(a, 0.02)
      const p = s.path
      for (let j = 4; j < p.length; j += 4) {
        assert.ok(Math.abs(Math.hypot(p[j] - p[j - 4], p[j + 1] - p[j - 3]) - joint) < 2e-6, a.kind)
        assert.ok(Math.abs(Math.hypot(p[j + 2], p[j + 3]) - 1) < 1e-6)
      }
      rotation.set(s.roll, a.yaw, -a.pitch, 'YZX')
      tip.set(p.at(-4), s.pitchRate * 0.73 * 0.73 * 0.149, p.at(-3)).applyEuler(rotation)
      assert.ok(tip.distanceTo(new Vector3(s.tipX, s.tipY, s.tipZ)) < 1e-6)
      assert.ok(Math.abs(s.flick) <= 1)
      writeSpine(a, 0.02)
      assert.equal(s.flick, 0)
    }
  }
})

test('Discus tail UVs exclude independent angelfish dorsal tips', () => {
  for (const kind of ['red', 'blue']) {
    const geo = fishGeometry(kind)
    const { uv, flex } = geo.attributes
    const [w, h] = atlasSize(kinds[kind].page)
    assert.ok(w > 900)
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(flex.getW(i) - 1.15) < 0.001) assert.ok((1 - uv.getY(i)) * h < 535)
    }
    geo.dispose()
  }
})

test('A schooling fish beats faster than a discus and a coasting fish keeps ventilating', () => {
  const tank = preset('studio')
  tank.counts = { red: 1, tetra: 2 }
  const life = new Life('studio', tank)
  const [disc, small, peer] = ['red', 'tetra', 'tetra'].map(
    (k, i) => life.animals.filter((a) => a.kind === k)[+(i === 2)],
  )
  const d0 = disc.phase,
    s0 = small.phase
  let coast = 0,
    independent = 0,
    maxBrake = 0
  for (let i = 0; i < 480; i++) {
    const breath = disc.breath,
      fin = disc.stroke.fin
    life.update(0.025)
    if (disc.drive < 0.4) {
      coast++
      assert.ok(disc.breath > breath && disc.stroke.fin > fin)
    }
    maxBrake = Math.max(maxBrake, disc.stroke.brake)
    if (small.stroke.active !== peer.stroke.active) independent++
  }
  assert.ok(coast > 20 && independent > 50 && maxBrake > 0.12)
  assert.ok(small.phase - s0 > 2.2 * (disc.phase - d0))
})

test('Clownfish revisit a nearby host, hold station and release it on removal', () => {
  const room = preset('reef')
  const life = new Life('reef', room)
  const fish = life.animals.filter((a) => a.kind === 'clown')
  let settling = 0,
    arrivals = 0
  assert.ok(fish.length >= 2 && fish.every((a) => a.refuge))
  for (let i = 0; i < 820; i++) {
    life.update(0.025)
    for (const a of fish) {
      if (a.stroke.settle > 0.73 && a.pos.distanceToSquared(a.refuge) < 7.5) {
        settling++
        if (a.velocity.length() < 0.25 * kinds.clown.speed) arrivals++
      }
    }
  }
  assert.ok(settling > 60 && arrivals > 10)
  room.items = room.items.filter((it) => it.id !== 'anemone')
  life.refresh()
  assert.ok(fish.every((a) => !a.refuge && !a.stroke.approach))
  for (let i = 0; i < 169; i++) life.update(0.025)
  assert.ok(fish.every((a) => a.stroke.hold === 0))
})

test('Picking through the mean surface obeys Snell at normal and grazing angles', () => {
  const eye = new Vector3(15.2, 12.09, 4.4)
  for (const point of [
    new Vector3(-10, WATER, BACK + 0.4),
    new Vector3(4.7, WATER, FRONT - 0.03),
    new Vector3(12, WATER, 0),
  ]) {
    const ray = new Ray(eye.clone(), point.clone().sub(eye).normalize())
    const tangent = Math.hypot(ray.direction.x, ray.direction.z)
    throughPane(ray)
    assert.ok(ray.origin.distanceTo(point) < 1e-6)
    assert.ok(ray.direction.y < 0 && Math.abs(ray.direction.length() - 1) < 1e-7)
    assert.ok(Math.abs(tangent - 1.333 * Math.hypot(ray.direction.x, ray.direction.z)) < 1e-7)
  }
  const down = new Ray(new Vector3(0.25, WATER + 3, 0), new Vector3(0, -1, 0))
  throughPane(down)
  assert.ok(down.direction.equals(new Vector3(0, -1, 0)))
  assert.equal(down.origin.y, WATER)
})

test('A rotated pebble casts a matching contact shadow, clipped at the bed edges', () => {
  const shadow = new PebbleShade()
  const { width: w, height: h, data } = shadow.texture.image
  const sample = (x, z) =>
    data[Math.floor(((z - BACK) * h) / (FRONT - BACK)) * w + Math.floor(((x + EDGE) * w) / (2 * EDGE))]
  const body = new Matrix4().makeRotationY(Math.PI * 0.25).scale(new Vector3(0.29, 0.12, 0.062))
  shadow.stamp(body)
  assert.ok(sample(0.142, -0.142) < 117)
  assert.equal(sample(-0.142, -0.142), 255)
  body.setPosition(EDGE - 0.01, 0.09, 0)
  shadow.stamp(body)
  assert.equal(sample(0.02 - EDGE, 0), 255)
  assert.ok(sample(EDGE - 0.01, 0) < 100)
  shadow.texture.dispose()
})

test('Slow drags at the back, sides and corners keep the animal in frame without a camera flip', (t) => {
  const life = new Life('forest', preset('forest'))
  const animal = life.animals.find((a) => a.kind === 'red')
  const rotation = new Quaternion()
  const screen = new Vector3()
  const old = { media: globalThis.matchMedia, width: globalThis.innerWidth }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.innerWidth = 1440
  t.after(() => {
    if (old.media === undefined) delete globalThis.matchMedia
    else globalThis.matchMedia = old.media
    if (old.width === undefined) delete globalThis.innerWidth
    else globalThis.innerWidth = old.width
  })
  animal.velocity.setScalar(0)
  for (const [x, y, z] of [
    [EDGE - 0.81, 4.6, 1],
    [0, 4.6, BACK + 0.75],
    [-EDGE + 0.91, 4.7, BACK + 0.85],
    [EDGE - 0.72, 8.8, BACK + 0.87],
  ]) {
    animal.pos.set(x, y, z)
    const rig = new CameraRig()
    const camera = rig.camera
    rig.resize(1440, 810)
    rig.follow(animal)
    for (let i = 0; i < 500; i++) {
      rig.drag(((((i < 191 ? -1 : 1) * Math.PI) / 180) * 1440) / 3.94, 0)
      rig.update(1 / 60, life, 0)
      if (i > 0) assert.ok(rotation.angleTo(camera.quaternion) < 0.036)
      rotation.copy(camera.quaternion)
      assert.ok(camera.position.distanceTo(animal.pos) > animal.length * 1.45)
      assert.ok(Math.abs(camera.position.x) < EDGE && camera.position.z > BACK)
      screen.copy(animal.pos).project(camera)
      assert.ok(Math.hypot(screen.x * 1.78, screen.y) < 0.03)
    }
  }
})

test('All twenty heads meet at the centreline and the median fins start behind the lips', () => {
  let count = 0
  for (const k of speciesList) {
    if (!plans[k]) continue
    const geometry = fishGeometry(k)
    const { position, flex, normal } = geometry.attributes
    const left = [],
      right = []
    for (let i = 0; i < position.count; i++) {
      const start = flex.getX(i)
      const part = flex.getW(i)
      if (part === 0 && start === 0) {
        assert.equal(Math.abs(position.getZ(i)), 0, k)
        assert.equal(Math.abs(normal.getZ(i)), 0, k)
        const v = position.getY(i)
        if (geometry.attributes.anatomy.getY(i) > 1e-7) left.push(v)
        else right.push(v)
      }
      if (part === 1) assert.ok(start > 0.12, k)
    }
    assert.ok(left.length > 10)
    for (const v of left)
      assert.ok(
        right.some((y) => Math.abs(v - y) < 1e-6),
        k,
      )
    geometry.dispose()
    count++
  }
  assert.equal(count, 20)
})

test('The surface shutter keeps matching pairs of slopes and ignores holds, resets and room changes', () => {
  const sheet = new WaterField()
  const sim = new SurfaceWaves()
  const r = { setRenderTarget() {}, render() {} }
  sheet.init({}, true)
  const { relief, pastSurface, slopeSpan } = sheet.uniforms
  const render = (t, dt = 1 / 60, source = sim) => sheet.render(r, source, t, true, false, dt)
  render(0)
  const first = relief.value
  assert.equal(slopeSpan.value, 0)
  render(0.016)
  const second = relief.value
  assert.equal(first, pastSurface.value)
  assert.notEqual(first, second)
  assert.ok(Math.abs(slopeSpan.value - 60 / 104) < 1e-6)
  render(0.016, 0)
  assert.equal(slopeSpan.value, 0)
  assert.equal(relief.value, second)
  render(0.032)
  assert.equal(relief.value, first)
  assert.equal(pastSurface.value, second)
  sheet.reset()
  render(0.048)
  assert.equal(slopeSpan.value, 0)
  render(0.064, 1 / 60, new SurfaceWaves())
  assert.equal(slopeSpan.value, 0)
  render(1)
  assert.equal(slopeSpan.value, 0)
})
