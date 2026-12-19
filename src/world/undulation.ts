import { Vector3 } from 'three'
import { BACK, EDGE, FRONT, clamp, kinds, mix, type Kind } from './catalog.ts'
import type { Animal } from './life.ts'

// A seahorse drives the small dorsal membrane. A ray drives the two
// margins of the disc. Neither uses a caudal fin for propulsion.
export function makeUndulation(k: Kind, id: number) {
  if (k !== 'ray' && k !== 'seahorse') return
  const horse = k === 'seahorse'
  return {
    point: new Vector3(),
    heading: 0,
    hold: 0,
    settle: 0,
    wait: (horse ? 4 : 6) + ((id * 2.362) % 4),
    cycle: 0,
    load: 0,
    bank: 0,
    lag: 0,
    follow: 0,
    drift: 0,
    clearance: 1,
    rate: 0,
    clock: 0,
    pair: 0,
    stretch: horse ? 0.27 : 0,
  }
}

// Set the direction independently of the velocity needed to stay near
// the observation point. The animal can drift a little without spinning.
export function trimUndulation(a: Animal, flow: Vector3, dt: number, hungry: boolean, floor: number) {
  const w = a.undulation!
  const horse = a.kind === 'seahorse'
  const p = a.pos
  const advance = dt * a.freq
  w.clock += advance
  if (hungry) {
    w.hold = 0
    w.wait = horse ? 3 : 5
  } else if (w.hold > 0) {
    w.hold = Math.max(0, w.hold - advance)
    if (p.distanceToSquared(w.point) > 0.37 * a.length * a.length) w.point.copy(p)
  } else {
    w.wait -= advance
    const room = Math.min(EDGE - Math.abs(p.x), FRONT - p.z, p.z - BACK)
    if (w.wait <= 0 && room > 0.75 * a.length && Math.abs(a.turn) < 0.57) {
      const cycle = Math.sin(a.uid * 17.21 + 4.73 * ++w.cycle)
      w.hold = horse ? 3.5 + 1.28 * cycle : 2.81 + 0.94 * cycle
      w.wait = horse ? 7.31 - 1.98 * cycle : 12.5 - 3.04 * cycle
      w.point.copy(p).addScaledVector(a.velocity, horse ? 0.23 : 0.44)
      w.heading = a.yaw + a.turn * 0.13
    }
  }
  w.settle = mix(w.settle, Number(w.hold > 0), 1 - Math.exp(-dt * (horse ? 3.8 : 2.67)))
  const cos = Math.cos(a.yaw),
    sin = Math.sin(a.yaw)
  const across = sin * (flow.x - a.velocity.x) + cos * (flow.z - a.velocity.z)
  const through = cos * (flow.x - a.velocity.x) - sin * (flow.z - a.velocity.z)
  const speed = kinds[a.kind].speed
  w.drift = mix(w.drift, Math.tanh(across / speed), 1 - Math.exp(-dt * 5.4))
  w.clearance = clamp((p.y - floor) / a.length)
  const pressure = Math.hypot(through, 0.73 * across, a.velocity.y - flow.y)
  const load = clamp(pressure / (1.12 * speed) + 0.18 * Math.abs(a.turn))
  w.load = mix(w.load, load, 1 - Math.exp(-dt * 4.4))
  return w.hold > 0
}

export function steadyUndulation(a: Animal, target: Vector3, flow: Vector3, force: Vector3, drag: number) {
  const w = a.undulation!
  const horse = a.kind === 'seahorse'
  const offset = 0.036 * Math.sin(1.71 * w.clock) + 0.021 * Math.sin(3.24 * w.clock + 1.52)
  const gain = horse ? 1.82 : 1.24
  const brace = horse ? 0.14 : 0.38
  const along = horse ? 0.0 : -0.036
  const f = w.settle
  // Accelerate against the wash and let the existing collision and drag
  // integrator take over. A start never teleports to the old anchor.
  target.x = mix(
    target.x,
    (w.point.x - a.pos.x) * gain - flow.x * drag * 0.89 + brace * force.x + along * Math.cos(a.yaw),
    f,
  )
  target.z = mix(
    target.z,
    (w.point.z - a.pos.z) * gain - flow.z * drag * 0.89 + brace * force.z - along * Math.sin(a.yaw),
    f,
  )
  target.y = mix(target.y, (w.point.y - a.pos.y) * gain - flow.y * drag * 0.89 + brace * force.y + offset, f)
}

export function advanceUndulation(a: Animal, dt: number) {
  const w = a.undulation!
  const horse = a.kind === 'seahorse'
  const turn = Math.tanh(a.turn * (horse ? 1.78 : 0.87))
  w.bank = mix(w.bank, turn, 1 - Math.exp(-dt * 6.3))
  w.lag = mix(w.lag, w.bank, 1 - Math.exp(-dt * 3.7))
  w.follow = mix(w.follow, w.lag, 1 - Math.exp(-dt * 2.17))
  const demand = w.load * (1 - 0.48 * w.settle)
  const f = Math.sin(w.clock * 2.03 + a.uid)
  const variety = 1 + (a.freq - 1) * (horse ? 0.23 : 0.52)
  if (horse) {
    // Keep the dorsal beat fast but short in a hover. The steering pair
    // and the much slower prehensile tail have independent clocks.
    w.rate = (32.2 + 5.9 * demand + 0.96 * f) * variety
    w.pair += dt * Math.PI * 2 * (8.14 + 3.4 * demand + 1.2 * Math.abs(w.bank)) * variety
    const stretch = clamp(0.08 + 0.81 * demand + 0.051 * f - 0.21 * w.settle) * clamp(w.clearance * 2.34)
    w.stretch = mix(w.stretch, stretch, 1 - Math.exp(-dt * 2.19))
    a.drive = 0.22 + 0.77 * demand
  } else {
    // A travelling wave speeds up and becomes longer in a fast pass.
    // Its height drops appreciably only as the animal comes to rest.
    w.rate = (0.64 + 1.79 * demand + 0.11 * f + 0.21 * Math.abs(w.bank)) * variety
    a.drive = (0.29 + 0.66 * clamp(3.4 * demand) + 0.045 * f) * (1 - 0.52 * w.settle)
  }
  a.phase = (a.phase + dt * 2 * Math.PI * w.rate) % (2 * Math.PI)
}
