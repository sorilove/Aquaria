import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plans } from '../src/scene/fish.ts'
import { Life } from '../src/world/life.ts'
import { preset } from '../src/world/setups.ts'
import { kinds } from '../src/world/catalog.ts'
import { steerFish, propel, writeSpine } from '../src/world/swimming.ts'

const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x))

// Travel across the wrapped yaw boundary in both directions. Check the
// ordering and duration of the response independently of the camera and
// the spontaneous phase of the regular swimming beat.
function sweep(kind, sign, fps) {
  const setup = preset('studio')
  setup.counts = { [kind]: 1 }
  const a = new Life('studio', setup).animals[0]
  const s = a.stroke
  a.yaw = sign * 2.7
  a.turn = a.pitch = 0
  a.freq = 1
  const limit = kinds[kind].mode === 'school' ? 3.1 : 1.52
  const dt = 1 / fps
  const target = a.yaw + sign * 2.1
  const reached = {}
  const order = ['paddle', 'front', 'trunk', 'back', 'tow']
  let bend = 0,
    unwind = 0,
    brake = 0,
    end
  for (let i = 0; i < 5 * fps; i++) {
    const before = a.yaw,
      phase = a.phase
    const error = wrap(target - before)
    steerFish(a, dt, error, limit, 2.37)
    propel(a, dt, false, 999, error, i * dt)
    writeSpine(a, dt)
    assert.ok(Math.abs(wrap(a.yaw - before)) <= limit * dt + 1e-9, kind)
    assert.ok(a.phase > phase, kind)
    assert.ok(sign * wrap(target - a.yaw) > -0.032, kind)
    for (const key of order) if (s[key] * sign > 0.36) reached[key] ??= (i + 1) * dt
    if (Math.abs(error) < 0.09) end ??= i * dt
    bend = Math.max(bend, -sign * s.recovery)
    unwind = Math.max(unwind, sign * s.recovery)
    brake = Math.max(brake, s.brake)
  }
  for (let i = 1; i < order.length; i++)
    assert.ok(reached[order[i]] > reached[order[i - 1]], kind + ' ' + JSON.stringify(reached))
  assert.ok(reached.tow - reached.paddle > 0.09 && reached.tow < 0.51, kind)
  assert.ok(bend > 0.48 && unwind > 0.19 && unwind < bend && brake > 0.38, kind)
  assert.ok(end < 2.3 && end > 0.9, kind)
  for (const k of order.concat('recovery', 'lean', 'tailVelocity'))
    assert.ok(Math.abs(s[k]) < 0.001, kind + ' ' + k + ' ' + s[k])
  return { reached, end, unwind }
}
test('Left and right turns travel from pectorals to tail, recoil, and settle across the yaw seam', () => {
  for (const kind of Object.keys(plans)) {
    const left = sweep(kind, 1, 90)
    const right = sweep(kind, -1, 90)
    assert.deepEqual(left, right, kind)
    const slower = sweep(kind, 1, 30)
    assert.ok(Math.abs(left.end - slower.end) < 0.06, kind)
    assert.ok(Math.abs(left.reached.tow - slower.reached.tow) < 0.061, kind)
    assert.ok(Math.abs(left.unwind - slower.unwind) < 0.05, kind)
  }
})
