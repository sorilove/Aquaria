import { clamp, kinds, mix } from './catalog.ts'
import type { Kind } from './catalog.ts'
import type { Animal } from './life.ts'

import { bottom, disc, pond, profiles, sail, veil } from './gaits.ts'
import { station } from './station.ts'

const tau = 2 * Math.PI
const smooth = (x: number) => ((x = clamp(x)), x * x * (3 - x))
function noise(seed: number, index: number) {
  // Per-animal sequence. Adding an animal never resets a neighbour's cycle.
  let v = Math.imul(seed + index * 0x9e3779b1, 0x21f0aaad)
  v = Math.imul(v ^ (v >>> 16), 0x735a2d97)
  return ((v ^ (v >>> 15)) >>> 0) / 4294967296
}
export function makeStroke(kind: Kind, uid: number) {
  const profile = profiles[kind]
  if (!profile) return
  return {
    profile,
    active: true,
    timeLeft: profile.action * (0.18 + noise(uid, 0)),
    cycle: 0,
    strength: 1,
    brake: 0,
    fin: tau * noise(uid, 1),
    station: station(profile.gap * (0.32 + 0.71 * noise(uid, 7))),
    slow: 0,
    split: 0.23,
    left: 0.7,
    right: 0.7,
    spread: 0.49,
    work: 0.7,
    trimClock: -profile.period * noise(uid, 11),
    trimCycle: 0,
    trimDuration: 0.57,
    trimPower: 0,
    correction: 0,
    rowForce: 0,
    rowDiff: 0,
    rowLift: 0,
    jetLeft: 0,
    jetRight: 0,
    sinceLeft: 0,
    sinceRight: 0,
    fringe: tau * noise(uid, 15),
    ripple: 0.52,
    tail: 0.84,
    drift: tau * noise(uid, 21),
    flutter: 0.18,
    tipBend: 0,
    tipSpeed: 0,
    leading: noise(uid, 5) < 0.5 ? -1 : 1,
    lean: 0,
    request: 0,
    front: 0,
    trunk: 0,
    back: 0,
    tow: 0,
    tailVelocity: 0,
    recovery: 0,
    paddle: 0,
    pulse: 0,
    pitchRate: 0,
    hold: 0,
    settle: 0,
    wasHolding: false,
    launch: 0,
    respite: 0,
    ease: 0,
    paceBias: 0,
    beatBias: 0,
    approach: false,
    path: new Float32Array(4 * boneCount),
    flick: 0,
    tipX: 0.5,
    tipY: 0,
    tipZ: 0,
    roll: 0,
    scan: 0,
    gaze: 0,
    gazeY: 0,
    target: 0,
    targetY: 0,
    wait: noise(uid, 3),
  }
}
export type Stroke = NonNullable<ReturnType<typeof makeStroke>>

// Turn the centre of mass after the initial pectoral command. A soft
// limit prevents a target crossing +/-pi from snapping the fish around.
// Different response times for power and release allow the fish to coast
// through the last part of a turn without oscillating around its goal.
export function steerFish(a: Animal, dt: number, error: number, limit: number, response: number) {
  const s = a.stroke!
  const p = s.profile
  const pace = clamp(p.hz * 0.23 + 0.52, 0.74, 1.47)
  const push = limit * Math.tanh((error * response) / limit)
  const old = a.turn
  const power = Math.abs(push) > Math.abs(old) && push * old >= 0
  const command = 1 - Math.exp(-dt * pace * (power ? 16 : 23))
  const gain = 1 - Math.exp(-dt * pace * (power ? 8.3 : 10.5))
  s.request = mix(s.request, push, command)
  a.turn = mix(old, s.request, gain)
  // Use the signed change in heading, not the wrapped yaw angle, to
  // transport the travelling bend and the fin loads across the seam.
  const yaw = a.yaw + (old + a.turn) * 0.5 * dt
  a.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
}

/** A distinct tail motor and pectoral rhythm. At the end of a run the
 * fins spread to hold station while forward drag removes momentum. */
export function propel(a: Animal, dt: number, hungry: boolean, range2: number, error: number, t: number) {
  const s = a.stroke!
  const p = s.profile
  const fast = kinds[a.kind].mode === 'school'
  const hover = p === disc || p === sail || a.kind === 'clown' || a.kind === 'copper'
  const turn = Math.tanh(a.turn * (fast ? 0.58 : 0.91))
  const steering = Math.tanh(error * 1.15)
  const turning = Math.abs(turn)
  // The paddling side leads, then the shoulder, middle and tail bend.
  // Longer caudal lobes retain their load after the shoulders are aligned.
  const pace = clamp(0.54 + 0.26 * p.hz, 0.72, 1.53) * (0.83 + 0.17 * a.freq)
  const intent = 0.42 * steering + 0.58 * Math.tanh(s.request * (fast ? 0.59 : 0.99))
  s.paddle = mix(s.paddle, intent, 1 - Math.exp(-dt * 21 * pace))
  s.front = mix(s.front, 0.53 * s.paddle + 0.47 * turn, 1 - Math.exp(-dt * 16 * pace))
  s.trunk = mix(s.trunk, s.front, 1 - Math.exp(-dt * 11.8 * pace))
  s.back = mix(s.back, 0.68 * s.trunk + 0.32 * turn, 1 - Math.exp(-dt * 9.1 * pace))
  // Exact damped oscillator response to a step of load. A finite, small
  // recoil at release replaces an instantaneous change of bend direction.
  const omega = pace * (p === veil ? 10.9 : p === pond ? 12.1 : 14.7)
  const damping = p === veil ? 0.57 : p === pond ? 0.61 : 0.69
  const f = omega * Math.sqrt(1 - damping * damping)
  const decay = Math.exp(-damping * omega * dt)
  const c = Math.cos(f * dt),
    sn = Math.sin(f * dt) / f
  const offset = s.tow - s.back
  const v = s.tailVelocity
  s.tow = s.back + decay * (c * offset + sn * (v + damping * omega * offset))
  s.tailVelocity = decay * (c * v - sn * (damping * omega * v + omega * omega * offset))
  s.recovery = Math.tanh((s.tow - s.front) * 1.32 - v * 0.063)
  const winding = clamp(Math.abs(s.paddle) - 0.74 * Math.abs(s.tow))
  const leaving = clamp(Math.abs(s.tow) - Math.abs(s.paddle))
  const rush = hungry && range2 > (a.length * 0.72) ** 2
  const stop = !hungry && s.hold > 0
  s.launch *= Math.exp(-dt * p.hz * 2.32)
  if (s.wasHolding && !stop) {
    // Do not leave a stationary animal in a passive glide. The first
    // short push loads the fins, then the body gathers speed. Preserve
    // the travelling wave already in the tail at the moment of release.
    s.launch = 1
    s.active = true
    s.strength = 0.92 + 0.16 * noise(a.uid + 71, s.cycle)
    s.timeLeft = (0.85 + 0.59 * noise(a.uid + 103, s.cycle)) / p.hz
  }
  s.wasHolding = stop
  s.timeLeft -= dt * a.freq
  if (s.timeLeft <= 0) {
    s.active = !s.active
    const k = ++s.cycle
    const halfStroke = p === pond && s.active && noise(a.uid + 135, k) < 0.42
    const duration = s.active ? p.action : p.coast
    s.timeLeft += halfStroke ? 0.52 / p.hz : duration * (0.58 + 0.91 * noise(a.uid + 127, k))
    s.strength = s.active ? 0.91 + 0.23 * noise(a.uid + 211, k) : 0.065 + 0.135 * noise(a.uid + 313, k)
    if (!s.active && hover && noise(a.uid + 143, k) > 0.69) s.timeLeft *= 1.54
  }
  // A fish holding station steers with the paired fins. The tail does
  // occasional corrective strokes when a neighbour pushes it off course.
  const water = s.station
  s.settle = mix(s.settle, +stop, 1 - Math.exp(-dt * (stop ? 7 : 4)))
  const goal = rush
    ? 1.21
    : hungry
      ? 0.53
      : stop
        ? 0.016 + 0.24 * turning + 0.087 * water.error + 0.06 * water.pressure
        : Math.max(s.strength, 0.76 * turning + 0.21 * winding, 1.05 * leaving)
  const old = a.drive
  const tauDrive = old < goal ? (fast ? 21 : 10) : fast ? 9.6 : 5.3
  a.drive = mix(old, goal, 1 - Math.exp(-dt * tauDrive))
  const braking = clamp(
    (old - goal) * 1.4 +
      0.63 * turning +
      0.31 * winding +
      (hungry && !rush ? 0.68 : stop ? 0.17 + 0.57 * (1 - s.settle) : 0),
  )
  s.brake = mix(s.brake, braking, 1 - Math.exp(-dt * 9))
  const ratio = clamp(a.velocity.length() / kinds[a.kind].speed, 0, 2.1)
  const effort = clamp((a.drive - 0.06) * 0.99)
  const targetSlow = Math.max(s.settle, 1 - smooth((ratio - 0.23) / 0.65))
  s.slow = mix(s.slow, rush ? 0 : targetSlow, 1 - Math.exp(-dt * (rush ? 12 : 6.4)))
  const press = clamp(0.71 * turning + 0.45 * winding + 0.41 * leaving + +rush)
  const local = s.slow * (1 - press)
  // Intermittent propulsion. While cruising the fish can carry speed
  // with folded rays. At very low speed a tang rows on its paired fins,
  // while a carp still pushes water back with the rear half of its body.
  const coast = smooth((0.4 - a.drive) * 3.3) * (1 - s.settle)
  // At the same motor command a slow approach still uses less excursion
  // than a cruising stroke. Allow full recruitment when accelerating.
  const cruise = 0.77 + 0.19 * smooth((ratio - 0.52) / 1.12)
  const effortTail = mix(mix(cruise, p.slowTail * 0.65, local), 1, press)
  const pulse = a.drive * (effortTail + 0.12 * s.launch) * (1 - coast * 0.87)
  const power = mix(
    pulse,
    Math.max(0.007, 0.027 * water.pressure + 0.18 * turning + 0.12 * water.error),
    s.settle,
  )
  s.tail = mix(s.tail, power, 1 - Math.exp(-dt * (power > s.tail ? 17 : 9) * pace))
  // The oscillators continue through glide, brake and restart. The drive
  // is an envelope, never a jump in phase or a frozen half-stroke.
  const cadence =
    p.hz *
    (0.19 + 0.56 * effort + 0.27 * ratio + +rush * 0.23 + 0.079 * winding + 0.15 * leaving) *
    (1 - local * (p === pond ? 0.42 : 0.11 + 0.18 * (1 - p.slowTail)))
  a.phase += dt * tau * cadence * (0.72 + 0.28 * a.freq) * (1 + 0.042 * Math.sin(t * 3.6))
  s.pulse = Math.sin(2 * (a.phase - (tau * 0.68) / p.wavelength)) * s.tail
  rowFins(a, dt, t, effort, turning, coast)
  a.breath += dt * (4.38 + 1.51 * a.drive + 0.27 * Math.sin(t * 0.73)) * (0.54 + 0.46 * a.freq)
  const bank = p.rudder * (0.184 * turn + 0.076 * s.front - 0.047 * s.recovery) * Math.min(1.1, 0.31 + ratio)
  s.lean = mix(s.lean, bank, 1 - Math.exp(-dt * 6.79))
  // Short fixations are independent of swimming and breathing. Looking at a
  // morsel or into a turn takes precedence over scanning nearby open water.
  s.wait -= dt
  if (s.wait <= 0) {
    const n = ++s.scan
    s.wait += 0.32 + 2.34 * noise(a.uid + 180, n)
    s.target = noise(a.uid + 49, n) * 0.19 - 0.12
    s.targetY = noise(a.uid + 93, n) * 0.13 - 0.065
  }
  const snap = 1 - Math.exp(-dt * 25)
  s.gaze = mix(s.gaze, hungry ? -0.14 : s.target - 0.059 * turning, snap)
  s.gazeY = mix(s.gazeY, hungry ? 0.11 * Math.sign(a.pitch) : s.targetY, snap)
  const glide = fast ? 0.38 + 0.98 * a.drive : hover ? 0.205 + 0.99 * a.drive : 0.295 + 0.95 * a.drive
  const thrust = hungry ? 0.51 + 0.53 * clamp(range2 / (a.length * a.length + 0.4)) : glide
  const release = 1 - 0.09 * winding - 0.134 * s.brake + 0.199 * leaving
  const strokes = (fast ? 0.13 : 0.079) * s.pulse + 0.12 * s.rowForce * s.slow * (1 - p.slowTail)
  return thrust * (1 + strokes) * release * (1 - 0.94 * s.settle)
}

// A single short scull can turn into a larger tail correction when the
// current displaces the fish. A smooth window leaves both endpoints at rest.
function rowFins(a: Animal, dt: number, t: number, effort: number, turning: number, coast: number) {
  const s = a.stroke!,
    p = s.profile,
    water = s.station
  const rest = s.settle
  const slow = s.slow
  const response = 1 - Math.exp(-dt * 10)
  const load = clamp(0.54 * water.pressure + 0.86 * water.error + 0.35 * turning)
  const side = clamp(0.65 * water.side - 0.59 * water.across, -1, 1)
  s.trimClock += dt * a.freq * (1 + slow * 0.48 * load)
  if (s.trimClock >= s.trimDuration) {
    const n = ++s.trimCycle
    s.trimClock -= s.trimDuration + p.period * (0.21 + 0.91 * noise(a.uid + 59, n))
    // Let one scull become lighter between corrections, especially with
    // the fins braced at the substrate. Do not freeze the shoulder joint.
    s.respite = noise(a.uid + 119, n) < 0.39 ? 0.58 - 0.36 * p.scull : 0
    s.paceBias = 0.21 * (noise(a.uid + 121, n) - 0.5)
    s.trimDuration = (0.78 + 0.44 * noise(a.uid + 81, n)) * clamp(0.89 / p.hz, 0.26, 0.77)
    s.trimPower = (noise(a.uid + 113, n) < 0.5 - 0.38 * side ? -1 : 1) * (0.53 + 0.55 * noise(a.uid + 77, n))
  }
  const u = clamp(s.trimClock / s.trimDuration)
  const tap = Math.sin(Math.PI * u) ** 2
  const twitch = s.trimPower * tap * slow
  const lull = smooth(-s.trimClock * 2.8) * s.respite * (1 - load) * slow
  s.ease = mix(s.ease, lull, response)
  s.beatBias = mix(s.beatBias, s.paceBias, 1 - Math.exp(-dt * 3.1))
  s.correction = twitch * p.trim * (0.49 + 0.51 * rest + 0.58 * load) * Math.sin(0.77 + 4.13 * u)
  // Independent left/right phase velocities, weakly coupled through
  // posture. Limit phase drift so neither fin reverses to catch the other.
  const relax = 0.5 + 0.5 * Math.sin(t * 2.23 + 0.78 * Math.sin(t * 1.29))
  const balance = clamp(side * slow + 0.49 * twitch - 0.21 * s.paddle, -1, 1)
  const sync = p.split + 0.63 * Math.sin(t * 1.76 + 0.6 * Math.sin(t * 0.81))
  const target = s.leading * 0.5 * mix(0.33, sync, slow) + balance * 0.44
  const duty = (p === bottom ? 1 - 0.54 * rest : 1) * (1 + s.beatBias - 0.43 * s.ease)
  const phaseStep =
    dt *
    tau *
    p.fanHz *
    a.freq *
    duty *
    (0.86 +
      0.18 * slow -
      0.09 * effort +
      0.11 * s.brake +
      0.13 * load +
      0.097 * tap +
      0.076 * Math.sin(1.91 * t))
  s.fin += phaseStep
  s.split += clamp((target - s.split) * (1 - Math.exp(-dt * 5.3)), -0.27 * phaseStep, 0.27 * phaseStep)
  const paddle = (1 - p.slowTail) * 0.5
  const underway = (0.52 + paddle) * (1 - 0.47 * effort) * (1 - 0.46 * coast)
  const holding = p.scull * (0.76 + 0.27 * relax)
  const working = mix(underway, mix(0.59 + paddle, holding, rest), slow)
  const push = clamp(
    working * (1 - s.ease) + 0.23 * load + 0.16 * s.brake + 0.13 * tap * slow + 0.11 * s.launch,
    0.06,
    1.19,
  )
  const asym = 0.41 * balance + 0.091 * slow * Math.sin(1.49 * t)
  s.left = mix(s.left, clamp(push * (1 + asym), 0.065, 1.24), response)
  s.right = mix(s.right, clamp(push * (1 - asym), 0.065, 1.24), response)
  s.work = (s.left + s.right) * 0.5
  const brace = p === bottom ? 0.42 * rest : p === pond ? 0.16 * rest : 0
  const opening =
    0.279 + 0.33 * slow + 0.29 * s.brake + 0.19 * s.work + brace - 0.107 * effort - 0.18 * s.ease
  s.spread = mix(s.spread, opening, response)
  // Work on the closing half and unload on the return. A difference in
  // effort between the two strokes supplies a slight sideways reaction.
  const l = s.fin + s.split - 0.72 * p.pliancy,
    r = s.fin - s.split - 0.72 * p.pliancy
  const lForce = -Math.cos(l) * s.left,
    rForce = -Math.cos(r) * s.right
  s.rowForce = 0.5 * (lForce + rForce)
  s.rowDiff = 0.5 * (lForce - rForce)
  s.rowLift = 0.5 * (s.left * Math.sin(l) + s.right * Math.sin(r))
  // Integrate the power half of each stroke between updates of the much
  // coarser current grid. Sampling just one instant can invert a fast beat.
  const impulse = 1 - Math.exp(-dt * 11)
  s.jetLeft = mix(s.jetLeft, Math.max(0, lForce) * slow, impulse)
  s.jetRight = mix(s.jetRight, Math.max(0, rForce) * slow, impulse)
  s.fringe +=
    dt * tau * a.freq * (0.6 + 0.21 * p.fanHz + 0.36 * p.fringe + 0.17 * load + 0.083 * Math.sin(t * 1.47))
  s.ripple = mix(s.ripple, p.fringe * (0.42 + 0.48 * slow + 0.31 * load + 0.16 * relax), response)
  // Passive motion of the caudal web has its own phase. A critically
  // damped trailing edge carries a previous impulse into the glide.
  s.drift += dt * tau * a.freq * (0.33 + 0.11 * p.hz + 0.19 * water.pressure + 0.042 * Math.sin(1.84 * t))
  s.flutter = mix(s.flutter, p.pliancy * (0.23 + 0.41 * slow + 0.42 * load + 0.18 * relax), response)
  const drag =
    (p === veil ? 0.121 : 0.059) * s.flutter * Math.sin(s.drift - 0.2) +
    s.correction * 0.39 -
    s.flick * (p === veil ? 0.198 : 0.083)
  const omega = (p === veil ? 6.6 : 10.2) + p.hz
  const delta = s.tipBend - drag,
    rate = s.tipSpeed + omega * delta
  const decay = Math.exp(-dt * omega)
  s.tipBend = drag + (delta + dt * rate) * decay
  s.tipSpeed = (s.tipSpeed - dt * omega * rate) * decay
}

// Each texel contains the XZ centre and tangent at one arc-length station.
// The renderer interpolates those stations, including on the shadow pass.
export const boneCount = 41
export function writeSpine(a: Animal, dt: number) {
  const data = a.stroke!.path
  const end = (boneCount - 1) * 4
  const previousTip = data[end + 1]
  const s = a.stroke!,
    p = s.profile
  const pivot = Math.round(p.pivot * (boneCount - 1))
  const step = 1 / (boneCount - 1)
  const load = clamp(0.8 * Math.abs(s.front) + 0.46 * Math.abs(s.back))
  const kick = p.amplitude * (s.tail + 0.064 * s.brake * (1 - s.slow)) * (1 - 0.38 * load)
  const wash = s.slow * (0.23 * s.station.across - 0.069 * s.station.side)
  const balance = s.slow * s.rowDiff * 0.026
  const trail = s.tipBend
  const phase = a.phase
  const swing = Math.sin(phase + 0.14) * kick * (p === veil ? 0.14 : 0.079)
  const wave = tau / p.wavelength
  let x = 0,
    z = 0,
    prev = 0
  for (let j = 0; j < boneCount; j++) {
    const u = j * step
    const flex = smooth((u - 0.19) / 0.84)
    const tail = smooth((u - 0.57) / 0.42)
    // The snout points into the turn while the rear still follows
    // the previous course. Transport the bend rearwards, then unwind
    // the flexible lobe. Integrate the tangent to preserve arc length.
    const body =
      -(0.243 * s.front + 0.086 * (s.front - s.trunk)) * (1 - smooth((u - 0.14) / 0.38)) +
      (0.27 * s.trunk + 0.097 * s.front) * smooth((u - 0.29) / 0.47) +
      0.327 * s.back * smooth((u - 0.39) / 0.52) +
      (0.229 * s.tow - 0.132 * s.recovery) * tail
    const angle =
      body * p.rudder +
      (balance + 0.65 * s.correction) * (flex - 0.09) +
      (wash + 0.47 * s.correction + trail) * tail +
      swing * (1 - flex) +
      kick * (0.79 * flex + 0.33 * tail) * Math.sin(phase - (Math.max(0.22, u) - 0.22) * wave)
    if (j) {
      x += Math.cos((prev + angle) * 0.5) * step
      z += Math.sin((prev + angle) * 0.5) * step
    }
    const at = j * 4
    data[at] = x
    data[at + 1] = z
    data[at + 2] = Math.cos(angle)
    data[at + 3] = Math.sin(angle)
    prev = angle
  }
  const ox = data[4 * pivot] - (pivot * step - 0.5)
  const oz = data[4 * pivot + 1]
  for (let j = 0; j < boneCount * 4; j += 4) {
    data[j] -= ox
    data[j + 1] -= oz
  }

  // Local motion of the caudal fin relative to the centre gives a signed
  // impulse. A held bend cannot keep generating a vortex of its own.
  if (dt > 0) {
    const lateral = (data[end + 1] - previousTip) / dt
    s.flick = Math.tanh(lateral / (0.35 + 0.32 * p.hz))
  } else s.flick = 0
  // Match the model's YZX rotation. Keep the offsets in body lengths so
  // changing scale or separating a pair never detaches the trailing wake.
  s.roll =
    s.lean +
    0.018 * s.slow * s.rowDiff +
    0.011 * Math.sin(a.phase + 0.39) * a.drive +
    0.006 * Math.sin(a.breath * 0.61)
  const pitch = clamp(s.pitchRate, -1, 1) * 0.73 * 0.73 * 0.149
  const side = Math.cos(s.roll) * data[end + 1] + Math.sin(s.roll) * pitch
  const y = Math.cos(s.roll) * pitch - Math.sin(s.roll) * data[end + 1]
  const fore = Math.cos(a.pitch) * data[end] + Math.sin(a.pitch) * y
  s.tipX = Math.cos(a.yaw) * fore + Math.sin(a.yaw) * side
  s.tipZ = -Math.sin(a.yaw) * fore + Math.cos(a.yaw) * side
  s.tipY = -Math.sin(a.pitch) * data[end] + Math.cos(a.pitch) * y
}
