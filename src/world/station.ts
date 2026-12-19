import { Vector3 } from 'three'
import { BACK, EDGE, FRONT, clamp, kinds, mix } from './catalog.ts'
import type { Animal } from './life.ts'

export function station(delay: number) {
  return {
    delay,
    point: new Vector3(),
    heading: 0,
    anchored: false,
    atGoal: false,
    across: 0,
    vertical: 0,
    pressure: 0,
    error: 0,
    side: 0,
  }
}

// Lock a point just ahead of the animal, allowing space for momentum to
// decay. The point and heading stay in world coordinates while it rests.
function anchor(a: Animal) {
  const b = a.stroke!.station
  b.anchored = true
  b.point.copy(a.pos).addScaledVector(a.velocity, kinds[a.kind].mode === 'school' ? 0.13 : 0.22)
  b.heading = a.yaw + clamp(a.turn * 0.11, -0.2, 0.2)
}

export function beginHold(a: Animal, duration: number, atGoal: boolean) {
  const s = a.stroke!
  s.hold = duration
  s.station.atGoal = atGoal
  anchor(a)
}

// A pause en route does not discard the destination or restart the school.
// Followers can rest when neighbours are close and catch up if left behind.
export function canPause(a: Animal, dt: number, atFood: boolean) {
  const s = a.stroke!
  const b = s.station
  if (s.hold > 0 || s.approach || a.refuge) return false
  b.delay -= dt * a.freq
  if (b.delay > 0 || atFood || Math.abs(a.turn) > 0.43 || a.bite > 0 || s.active) return false
  const p = a.pos
  const room = 0.53 * a.length + 0.63
  if (Math.abs(p.x) + room > EDGE || p.z - room < BACK || p.z + room > FRONT) return false
  if (a.leader && p.distanceToSquared(a.leader.pos) > 7.2) return false
  return true
}

// Current is relative to the moving animal. The two terms along the flank
// must cancel during a straight run, even if it is pitching or heading west.
export function senseWater(a: Animal, dt: number, flow: Vector3) {
  const s = a.stroke!
  const b = s.station
  if (s.hold && !b.anchored) anchor(a)
  if (!s.hold) b.anchored = false
  const sin = Math.sin(a.yaw),
    cos = Math.cos(a.yaw)
  const x = flow.x - a.velocity.x,
    y = flow.y - a.velocity.y,
    z = flow.z - a.velocity.z
  const along = cos * x - sin * z
  const scale = 1 / (0.39 + 0.18 * a.length)
  const response = 1 - Math.exp(-dt * 7.6)
  b.across = mix(b.across, Math.tanh((sin * x + cos * z) * scale), response)
  b.vertical = mix(
    b.vertical,
    Math.tanh((Math.cos(a.pitch) * y + Math.sin(a.pitch) * along) * scale),
    response,
  )
  const dx = b.anchored ? b.point.x - a.pos.x : 0
  const dz = b.anchored ? b.point.z - a.pos.z : 0
  const dy = b.anchored && a.kind !== 'cory' ? b.point.y - a.pos.y : 0
  b.error = mix(b.error, clamp((3.2 * Math.hypot(dx, dy, dz)) / a.length), response)
  b.side = mix(b.side, clamp((3.4 * (dx * sin + dz * cos)) / a.length, -1, 1), response)
  b.pressure = mix(b.pressure, Math.tanh(flow.length() * scale), response)
}

export function lookAtStation(a: Animal, desired: Vector3, t: number) {
  const s = a.stroke!
  const b = s.station
  // Face slightly upstream. No accumulated yaw drift when looking down
  // the length of the tank, and no circling around a tiny displacement.
  const micro = (0.027 + 0.18 * s.profile.trim) * Math.sin(t * 1.58 + 0.54 * Math.sin(t * 0.81))
  const yaw = b.heading - 0.28 * b.across + 0.16 * b.side + micro + s.correction * 0.46
  const pitch = (a.kind === 'clown' ? -0.073 : 0.012) + 0.037 * Math.sin(t * 1.92) - 0.101 * b.vertical
  desired.set(-Math.cos(yaw), pitch, Math.sin(yaw))
}

// Counter a fraction of the drift. Recovery is a bounded swimming velocity,
// never a positional snap. A new location is accepted if another animal or
// a solid surface has already pushed this one well away from its station.
export function holdPosition(a: Animal, target: Vector3, flow: Vector3, force: Vector3, drag: number) {
  const s = a.stroke!
  const b = s.station
  const bottom = a.kind === 'cory'
  const speed = kinds[a.kind].speed
  if (b.point.distanceToSquared(a.pos) > (0.61 * a.length) ** 2) anchor(a)
  const limit = speed * (0.14 + 0.17 * s.work + 0.18 * b.error)
  const hold = Math.min(1, s.settle * 1.2)
  const thrust = 0.049 * s.rowForce * speed + 0.14 * Math.abs(s.correction) * speed
  const yaw = a.yaw
  const lateral = speed * (0.052 * s.rowDiff - 0.1 * s.correction)
  const brace = speed * 0.36
  const recovery = 1.64 + 0.83 * s.work
  const counter = drag * (0.64 + 0.25 * s.work)
  const x = (b.point.x - a.pos.x) * recovery - flow.x * counter + force.x * brace
  const z = (b.point.z - a.pos.z) * recovery - flow.z * counter + force.z * brace
  const y = (b.point.y - a.pos.y) * recovery - flow.y * counter + force.y * brace
  target.x = mix(target.x, clamp(x, -limit, limit) - Math.cos(yaw) * thrust + Math.sin(yaw) * lateral, hold)
  target.z = mix(target.z, clamp(z, -limit, limit) + Math.sin(yaw) * thrust + Math.cos(yaw) * lateral, hold)
  if (!bottom) target.y = mix(target.y, clamp(y, -limit, limit) + 0.043 * speed * s.rowLift, hold)
}
