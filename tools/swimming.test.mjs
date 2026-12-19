import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Texture, Vector3 } from 'three'
import { Animals } from '../src/scene/animals.ts'
import { plans } from '../src/scene/fish.ts'
import { horsePath, putCoil } from '../src/scene/coil.ts'
import { poseWidth, putPose } from '../src/scene/finPose.ts'
import { kinds } from '../src/world/catalog.ts'
import { Current } from '../src/world/flow.ts'
import { Life } from '../src/world/life.ts'
import { preset } from '../src/world/setups.ts'
import { beginHold, senseWater } from '../src/world/station.ts'
import { boneCount, makeStroke, propel, writeSpine } from '../src/world/swimming.ts'
import { advanceUndulation, trimUndulation } from '../src/world/undulation.ts'

const species = Object.keys(plans)
const still = new Vector3()
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x))

function tank(kind) {
  const setup = preset('studio')
  setup.counts = { [kind]: 1 }
  setup.settings.current = 0
  setup.settings.bubbles = 0
  const life = new Life('studio', setup)
  const a = life.animals[0]
  a.yaw = a.pitch = a.turn = 0
  a.pos.set(0, 5, 0)
  a.goal.set(-11, 5, 0)
  a.velocity.set(0, 0, 0)
  a.freq = 1
  a.timer = 30
  return { life, a }
}

// Hold the virtual flume at the same speed, course, and pressure for each
// species. This isolates articulation from random routes and steering.
function flume(kind, ratio, flow = still, fps = 60, uid = 7) {
  const a = tank(kind).a
  a.uid = uid
  a.stroke = makeStroke(kind, uid)
  a.phase = 0
  a.cruise = ratio
  a.velocity.x = -ratio * kinds[kind].speed
  const s = a.stroke
  if (!ratio) beginHold(a, 12, false)
  writeSpine(a, 0)
  const dt = 1 / fps
  let tail = 0,
    paddle = 0,
    balance = 0,
    amp = 0,
    split = 0,
    maxCorrection = 0,
    maxStep = 0
  let small = 0,
    large = 0
  for (let i = 0; i < 10 * fps; i++) {
    const phase = a.phase,
      fin = s.fin,
      other = s.split,
      fringe = s.fringe,
      drift = s.drift
    const tip = s.path.at(-3)
    senseWater(a, dt, flow)
    propel(a, dt, false, 999, 0, i * dt)
    writeSpine(a, dt)
    assert.ok(s.fin - fin > Math.abs(s.split - other), kind)
    assert.ok(a.phase > phase && s.fringe > fringe && s.drift > drift, kind)
    if (i < 2 * fps) continue
    tail += s.tail
    paddle += s.work
    balance += s.left - s.right
    amp += Math.abs(s.left - s.right)
    split += Math.abs(s.split)
    maxCorrection = Math.max(maxCorrection, Math.abs(s.correction))
    maxStep = Math.max(maxStep, Math.abs(s.path.at(-3) - tip))
    small += +(s.tail < 0.028)
    large += +(s.tail > 0.18)
  }
  const n = fps * 8
  return {
    a,
    tail: tail / n,
    paddle: paddle / n,
    balance: balance / n,
    amp: amp / n,
    split: split / n,
    maxCorrection,
    maxStep,
    small: small / n,
    large: large / n,
  }
}

test('All twenty fish keep rowing and trimming through a hold, slow swim and cruise', () => {
  assert.equal(species.length, 20)
  for (const k of species) {
    const rest = flume(k, 0)
    const creep = flume(k, 0.36)
    const fast = flume(k, 1)
    assert.ok(rest.maxCorrection > 0.01 && rest.maxStep < 0.051, k)
    assert.ok(rest.tail < creep.tail && creep.tail < fast.tail, k)
    assert.ok(rest.amp > 0.005 && rest.split > 0.05, k)
    assert.ok(creep.paddle > fast.paddle, k)
    assert.ok(rest.a.stroke.path.every(Number.isFinite), k)
  }
})

test('A tang rows, a clownfish trims with the tail, a cory braces, and a carp coasts', () => {
  const tang = flume('yellow', 0)
  const clown = flume('clown', 0)
  const cory = flume('cory', 0)
  const carp = flume('kohaku', 1)
  const angel = flume('angel', 0)
  assert.ok(tang.paddle > cory.paddle * 3)
  assert.ok(clown.maxCorrection > tang.maxCorrection * 2.8)
  assert.ok(angel.split > tang.split * 1.8)
  assert.ok(carp.small > 0.12 && carp.large > 0.21)
  assert.ok(flume('kohaku', 0.36).tail > flume('yellow', 0.36).tail * 2)
  const g = flume('gold', 0),
    other = flume('gold', 0, still, 60, 23)
  assert.ok(Math.abs(wrap(g.a.stroke.fin - other.a.stroke.fin)) > 0.05)
  assert.ok(g.a.stroke.profile.pliancy > carp.a.stroke.profile.pliancy)
})

test('Current reversal swaps the loaded fin, and a still fish displaces water on the power stroke', () => {
  for (const k of ['gold', 'clown', 'blue', 'yellow', 'cory', 'tetra']) {
    const right = flume(k, 0, new Vector3(0, 0, 0.39))
    const left = flume(k, 0, new Vector3(0, 0, -0.39))
    assert.ok(left.balance > 0 && right.balance < 0, k)
    assert.ok(left.a.stroke.station.across < 0 && right.a.stroke.station.across > 0, k)
  }
  const { life, a } = tank('yellow')
  const setup = life.setup
  const reference = new Current()
  setup.settings.current = 100
  reference.build(setup, 'studio', 0)
  life.current.build(setup, 'studio', 0)
  a.stroke.jetLeft = 0.73
  reference.calculate(setup, 0.4)
  life.current.calculate(setup, 0.4, false, [a])
  const sample = a.pos.clone().add(new Vector3(0, -0.1, 0.37))
  assert.ok(life.current.at(sample, new Vector3()).distanceTo(reference.at(sample, new Vector3())) > 0.004)
  setup.settings.current = 0
  life.current.calculate(setup, 0.8, false, [a])
  assert.equal(life.current.at(sample, new Vector3()).length(), 0)
})

test('Hovering keeps an oblique heading and position, then resumes along the original route', () => {
  for (const [kind, yaw] of [
    ['gold', -0.32],
    ['yellow', 0.71],
    ['blue', 2.88],
    ['clown', -1.2],
    ['tetra', -0.34],
  ]) {
    const { life, a } = tank(kind)
    const s = a.stroke
    a.yaw = yaw
    const forward = new Vector3(-Math.cos(yaw), 0, Math.sin(yaw))
    a.goal.copy(a.pos).addScaledVector(forward, 5)
    const goal = a.goal.clone()
    a.velocity.copy(forward).multiplyScalar(kinds[kind].speed * 0.63)
    beginHold(a, 4, false)
    const start = s.station.point.clone()
    let far = 0,
      turn = 0,
      maxLaunch = 0
    for (let i = 0; i < 240; i++) {
      life.update(1 / 60)
      turn = Math.max(turn, Math.abs(wrap(a.yaw - yaw)))
      if (i > 51) far = Math.max(far, a.pos.distanceTo(start) / a.length)
    }
    assert.ok(turn < 0.24, kind + ' ' + turn)
    assert.ok(far < 0.09, kind + ' ' + far)
    assert.ok(s.settle > 0.95)
    const p0 = a.phase
    for (let j = 0; j < 51; j++) {
      life.update(1 / 60)
      maxLaunch = Math.max(maxLaunch, s.launch)
    }
    assert.ok(maxLaunch > 0.91 && a.phase > p0 && s.settle < 0.07)
    assert.ok(a.goal.equals(goal))
    assert.ok(a.velocity.dot(forward) > 0.18 * kinds[kind].speed, kind)
  }
})

test('Food interrupts a hold immediately without rewinding either fin', () => {
  const { a, life } = tank('gold')
  beginHold(a, 6, false)
  for (let i = 0; i < 62; i++) life.update(1 / 60)
  const s = a.stroke
  assert.ok(s.settle > 0.93)
  life.feed()
  const food = life.pellets[0]
  life.pellets = [food]
  food.age = 2.4
  food.vel.set(0, 0, 0)
  food.pos.copy(a.pos).x -= 1.58 * a.length
  const phases = [s.fin + s.split, s.fin - s.split, a.phase]
  life.update(1 / 60)
  assert.equal(s.hold, 0)
  assert.equal(s.station.anchored, false)
  assert.ok(s.fin + s.split > phases[0] && s.fin - s.split > phases[1] && a.phase > phases[2])
  for (let i = 0; i < 31; i++) life.update(1 / 60)
  assert.ok(s.settle < 0.15 && a.drive > 0.87)
})

test('Fin and tail poses remain close across 30, 60 and 120 updates per second', () => {
  for (const k of ['red', 'angel', 'gold', 'showa', 'clown', 'tetra', 'cory', 'regal']) {
    const flow = new Vector3(0.09, -0.04, -0.21)
    const ref = flume(k, 0, flow, 120)
    for (const speed of [30, 60]) {
      const probe = flume(k, 0, flow, speed)
      const a = probe.a.stroke,
        b = ref.a.stroke
      assert.ok(Math.abs(probe.paddle - ref.paddle) < 0.018, k)
      assert.ok(Math.abs(a.fin - b.fin) < 0.22, k + ' ' + (a.fin - b.fin))
      assert.ok(Math.abs(a.fringe - b.fringe) < 0.07)
      assert.ok(Math.abs(a.path.at(-3) - b.path.at(-3)) < 0.012, k)
    }
  }
})

test('Live and previous exposures carry separate, complete spine and fin poses', () => {
  const s = flume('angel', 0).a.stroke
  const atlas = new Float32Array(2 * poseWidth * 4).fill(NaN)
  putPose(atlas, 0, s)
  const first = atlas.slice(0, poseWidth * 4)
  atlas.copyWithin(poseWidth * 4, 0, poseWidth * 4)
  const s2 = flume('cap', 0.38).a.stroke
  putPose(atlas, 0, s2)
  assert.deepEqual(atlas.slice(poseWidth * 4), first)
  assert.deepEqual(atlas.slice(0, 4 * boneCount), s2.path)
  assert.deepEqual(
    atlas.slice(4 * boneCount, 4 * boneCount + 4),
    Float32Array.of(s2.split, s2.left, s2.right, s2.spread),
  )
  assert.equal(atlas[4 * poseWidth - 4], Math.fround(s2.tail))
  assert.ok(atlas.every(Number.isFinite))
})

test('Each link keeps its length and its neighbour when the seahorse uncurls', () => {
  const { a } = tank('seahorse')
  const buf = new Float32Array(3 * poseWidth * 4).fill(77)
  const root = 13
  const first = poseWidth * 4
  const extents = []
  for (let n = 0; n <= 60; n++) {
    a.undulation.stretch = n / 60
    a.undulation.clock = n * 0.11
    putCoil(buf, 1, a)
    for (let i = root; i < horsePath.length; i++) {
      const j = first + 4 * (i - root)
      const [x, y] = horsePath[i]
      if (i === root) {
        assert.ok(Math.abs(buf[j] - (x - 298) / 602) < 1e-7 && Math.abs(buf[j + 1] - (311 - y) / 602) < 1e-7)
      } else {
        const [xp, yp] = horsePath[i - 1]
        assert.ok(
          Math.abs(
            Math.hypot(buf[j] - buf[j - 4], buf[j + 1] - buf[j - 3]) - Math.hypot(x - xp, y - yp) / 602,
          ) < 1e-7,
        )
      }
      assert.ok(Math.abs(Math.hypot(buf[j + 2], buf[j + 3]) - 1) < 1e-7)
      if (i === horsePath.length - 1)
        extents.push(Math.hypot(buf[j] - buf[first], buf[j + 1] - buf[first + 1]))
    }
  }
  assert.ok(extents.at(-1) > extents[0] * 2)
  assert.ok(buf.slice(0, first).every((x) => x === 77) && buf.slice(2 * first).every((x) => x === 77))
})

test('Seahorse and ray pause while their propulsion fins continue, then return to the route', () => {
  for (const kind of ['seahorse', 'ray']) {
    const { a, life } = tank(kind)
    const w = a.undulation
    const target = a.goal.clone()
    w.wait = 0.2
    a.velocity.x = -kinds[kind].speed
    for (let i = 0; i < 86; i++) life.update(1 / 60)
    const p = a.pos.clone()
    const first = w.pair
    assert.ok(w.hold > 0 && w.settle > 0.93, kind)
    for (let i = 0; i < 26; i++) life.update(1 / 60)
    assert.ok(w.rate > 0 && a.drive > 0 && p.distanceTo(a.pos) < a.length * 0.1, kind)
    if (kind === 'seahorse') assert.ok(w.stretch < 0.19 && w.pair > first && w.rate > 29)
    else assert.ok(w.rate < 1.23 && a.drive < 0.52)
    for (let i = 0; i < 303; i++) life.update(1 / 60)
    assert.ok(!w.hold && w.settle < 0.08 && a.goal.equals(target) && a.velocity.x < 0, kind)
  }
})

test('When a ray initiates a bank, the shoulder leads the whip. The dorsal fin has a different cadence', () => {
  for (const kind of ['ray', 'seahorse']) {
    const { a } = tank(kind)
    const w = a.undulation
    w.wait = 12
    for (let i = 0; i < 60; i++) {
      trimUndulation(a, still, 1 / 60, false, 0)
      advanceUndulation(a, 1 / 60)
    }
    const idle = w.rate
    a.velocity.x = -kinds[kind].speed
    for (let i = 0; i < 120; i++) {
      trimUndulation(a, still, 1 / 60, false, 0)
      advanceUndulation(a, 1 / 60)
    }
    assert.ok(w.rate > idle)
    if (kind === 'ray') assert.ok(w.rate > 1.9 && w.rate < 2.7)
    else assert.ok(w.rate >= 35 && w.rate < 42 && w.stretch > 0.71)
    a.turn = 0.82
    for (let i = 0; i < 16; i++) advanceUndulation(a, 1 / 60)
    assert.ok(w.bank > w.lag && w.lag > w.follow && w.follow > 0)
    a.turn = -1.1
    for (let i = 0; i < 12; i++) advanceUndulation(a, 1 / 60)
    assert.ok(w.bank < 0 && w.follow > 0)
    w.hold = 4
    assert.equal(trimUndulation(a, still, 1 / 60, true, 0), false)
    assert.equal(w.hold, 0)
  }
})

test('Taking a still or moving the camera while paused preserves the exposed seahorse fin', () => {
  const { life } = tank('seahorse')
  const skin = new Texture()
  const animals = new Animals(life, { [kinds.seahorse.page]: skin })
  try {
    const { steering, motion } = animals.batches[0]
    for (const fps of [30, 40, 50, 60, 120, 240]) {
      const before = motion.getX(0)
      life.update(1 / fps)
      animals.update(1)
      const phase = motion.getX(0)
      const fin = steering.array.slice()
      assert.notEqual(phase, before)
      assert.ok(fin[1] > 0 && fin[1] < 1)
      for (const light of [0.2, 0.75, 1]) {
        animals.update(light)
        assert.equal(motion.getX(0), phase)
        assert.deepEqual(steering.array, fin)
      }
    }
  } finally {
    animals.dispose()
    skin.dispose()
  }
})
