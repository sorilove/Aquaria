import { makeStroke, propel, steerFish, writeSpine } from './swimming.ts'
import { beginHold, canPause, holdPosition, lookAtStation, senseWater } from './station.ts'
import { advanceUndulation, makeUndulation, steadyUndulation, trimUndulation } from './undulation.ts'
import type { Stroke } from './swimming.ts'
import { Vector3 } from 'three'
import { BACK, FRONT, EDGE, WATER, clamp, mix, rng, speciesList, kinds, floorY } from './catalog.ts'
import type { Kind, Setup, Tank } from './catalog.ts'
import { objectY } from './setups.ts'
import { Current, outside } from './flow.ts'
import { SurfaceWaves } from './surface.ts'
import { Carpet, liftedPearl, type OxygenSite } from './cuba.ts'

export interface Animal {
  uid: number
  kind: Kind
  pos: Vector3
  goal: Vector3
  velocity: Vector3
  length: number
  variant: number
  stroke?: Stroke
  undulation?: ReturnType<typeof makeUndulation>
  refuge?: Vector3
  phase: number
  drive: number
  breath: number
  antennaDrift?: number
  yaw: number
  pitch: number
  turn: number
  index: number
  timer: number
  cruise: number
  freq: number
  bite: number
  group: number
  leader?: Animal
}
export interface Food {
  pos: Vector3
  vel: Vector3
  age: number
  size: number
  plankton: boolean
  seed: number
}
export interface Bubble {
  pos: Vector3
  vel: Vector3
  size: number
  noise: number
  age: number
  cap: number
}
export interface Ripple {
  x: number
  z: number
  strength: number
  at: number
}
const vec = () => new Vector3()
const delta = vec(),
  desired = vec(),
  force = vec(),
  flow = vec(),
  peers = vec(),
  mouth = vec()
const tau = Math.PI * 2
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const initial: Partial<Record<Kind, number[][]>> = {
  red: [
    [-2.37, 5.38, 2.69, 1],
    [5.89, 3.45, 1.08, -1],
  ],
  blue: [
    [3.82, 4.28, 2.24, -1],
    [-5.79, 3.26, 0.81, 1],
  ],
  angel: [
    [0.92, 6.34, 1.85, 1],
    [-10.66, 5.72, 2.84, -1],
  ],
  koiAngel: [[-0.11, 2.96, 1.61, -1]],
  tetra: [
    [-4.87, 3.5, 2.25, -1],
    [4.33, 2.27, 2.51, 1],
    [10.72, 4.61, 3.1, -1],
    [-10.1, 2.14, 3.68, 1],
  ],
  rasbora: [
    [7.68, 7.39, 0.69, 1],
    [-5.1, 7.5, -0.18, -1],
    [1.4, 6.18, -2.48, 1],
  ],
  rainbow: [
    [-3.18, 2.21, 2.57, 1],
    [9.81, 3.31, 3.18, -1],
  ],
  cory: [
    [-10.91, 0, 4.16, 1],
    [8.91, 0, 4.25, 1],
    [0.4, 0, 1.42, -1],
    [4.3, 0, 2.78, 1],
  ],
  chromis: [
    [-9.23, 6.58, 1.25, -1],
    [9.25, 4.28, 3.05, 1],
  ],
  anthias: [
    [4.05, 7.43, -1.54, 1],
    [-3.23, 6.27, 1.22, -1],
  ],
  gramma: [
    [-11.72, 3.15, 3.81, 1],
    [10.43, 2.65, 3.56, -1],
    [0.66, 3.31, 1.21, -1],
  ],
  clown: [
    [-2.9, 4.74, 2.84, 1],
    [-3.94, 3.76, 2.32, 1],
    [4.16, 2.68, 2.19, -1],
    [2.85, 2.35, 1.31, -1],
  ],
  yellow: [
    [4.63, 5.23, 1.82, -1],
    [-5.57, 6.04, 0.25, 1],
  ],
  regal: [
    [1.97, 4.41, 2.65, -1],
    [-10.91, 4.27, 3.31, -1],
  ],
  turtle: [[-0.63, 6.6, 0.28, 1]],
  ray: [
    [0.03, 1.29, 1.39, -1],
    [5.47, 2.78, 1, -1],
  ],
  copper: [
    [10.76, 6.81, 1.61, 1],
    [-9.45, 5.24, 2.4, -1],
  ],
  seahorse: [
    [2.22, 2.48, 2.1, -1],
    [-1.73, 2.27, 1.98, 1],
    [-4.41, 4.92, 2.05, 1],
    [3.14, 5.09, 2.22, -1],
  ],
  kohaku: [
    [-3.25, 5.55, 2.21, 1],
    [10.85, 4.1, 2.91, -1],
    [1.16, 7.51, 0.71, -1],
  ],
  showa: [
    [3.51, 6.24, 1.5, -1],
    [-10.68, 3.58, 3.21, 1],
  ],
  gold: [
    [-0.42, 3.91, 2.16, 1],
    [-8.48, 6.77, 0.54, -1],
    [1.8, 2.14, 0.22, 1],
    [8.29, 6.85, 0.83, 1],
  ],
  cap: [
    [2.14, 4.48, 1, -1],
    [-3.18, 2.27, 1.13, 1],
    [-0.92, 6.78, -0.9, 1],
  ],
  jelly: [
    [-10.58, 6.36, -0.49, 1],
    [-8.54, 3.21, 1.11, -1],
    [-3.64, 2.28, -1.18, 1],
    [-2.69, 4.53, 1.97, -1],
    [-1.1, 6.96, -1.6, 1],
    [-0.29, 2.15, 0.68, -1],
    [0.36, 5.28, 2.96, 1],
    [1.78, 7.06, 0.43, 1],
    [2.71, 3.28, 1.49, 1],
    [4.1, 5.55, -2.01, 1],
    [10.69, 3.83, 2.9, 1],
    [8.32, 6.57, -0.57, -1],
    [0.05, 3.73, -2.03, 1],
  ],
  snail: [
    [0.45, 0, 1.62, -1],
    [1.94, 0, 2.19, 1],
    [-2.04, 0, 1.37, 1],
  ],
  shrimp: [
    [-1.28, 0, 2.34, 1],
    [2.01, 0, 1.43, -1],
    [-2.51, 0, 1.61, -1],
  ],
  star: [
    [-0.36, 0, 2.69, -1],
    [2.46, 0, 1.87, 1],
    [-1.62, 0, 1.34, 1],
  ],
  crab: [
    [1.23, 0, 2.17, -1],
    [-1.17, 0, 0.05, 1],
  ],
  emperor: [
    [-2.1, 5.61, 2.41, 1],
    [4.2, 4.43, 1.7, -1],
  ],
}
// Preferred roaming heights in this exhibit, with some overlap between
// shoals. Hunger and avoidance take precedence over these soft preferences.
const zones: Partial<Record<Kind, [number, number]>> = {
  tetra: [1.36, 4.57],
  rainbow: [2.12, 6.19],
  rasbora: [4.68, 7.72],
  blue: [2.26, 5.64],
  red: [3.36, 6.38],
  angel: [3.83, 7.58],
  koiAngel: [1.96, 5.28],
  clown: [1.46, 4.58],
  seahorse: [1.38, 3.72],
  gramma: [1.62, 4.15],
  chromis: [3.58, 6.86],
  anthias: [5.38, 7.86],
  regal: [2.48, 6.23],
  yellow: [3.34, 7.04],
  krill: [1.74, 7.21],
  ray: [0.81, 2.54],
}
const isGround = (k: Kind) => ['crawler', 'bottom'].includes(kinds[k].mode)
function clearance(k: Kind, size: number) {
  if (k === 'star') return 0.028 * size
  if (k === 'snail') return 0.218 * size
  if (k === 'crab') return 0.13 * size
  if (k === 'shrimp') return 0.181 * size
  if (k === 'cory') return 0.23 * size
  if (k === 'ray') return 0.28 * size
  return (
    (k === 'jelly' ? 0.78 : k === 'angel' || k === 'koiAngel' ? 0.66 : k === 'turtle' ? 0.28 : 0.51) * size
  )
}

// Body axes omit the transparent tips of fins. A support radius along
// the line between two centres keeps sideways passes closer than head-on ones.
function bodyRadius(a: Animal, n: Vector3) {
  const k = a.kind
  if (k === 'jelly') return 0.367 * a.length
  const cos = Math.cos(a.yaw),
    sin = Math.sin(a.yaw),
    cp = Math.cos(a.pitch),
    sp = Math.sin(a.pitch)
  const local = cos * n.x - sin * n.z
  const forward = local * cp - n.y * sp,
    up = local * sp + n.y * cp,
    side = n.x * sin + n.z * cos
  const long = k === 'seahorse' ? 0.146 : k === 'star' ? 0.34 : k === 'crab' ? 0.24 : 0.364
  const high =
    k === 'red' || k === 'blue' || k === 'angel' || k === 'koiAngel'
      ? 0.334
      : k === 'seahorse'
        ? 0.44
        : k === 'ray' || k === 'star'
          ? 0.084
          : kinds[k].mode === 'school'
            ? 0.133
            : 0.202
  const broad =
    k === 'turtle'
      ? 0.269
      : k === 'ray'
        ? 0.42
        : k === 'star'
          ? 0.34
          : k === 'crab'
            ? 0.307
            : k === 'gold' || k === 'cap'
              ? 0.151
              : 0.115
  return a.length / Math.sqrt((forward / long) ** 2 + (up / high) ** 2 + (side / broad) ** 2)
}

export type WaterEvent = 'release' | 'pop' | 'feed' | 'touch'

export class Life {
  onWater?: (kind: WaterEvent, x: number, y: number, z: number, strength: number) => void
  tank: Tank
  setup: Setup
  current = new Current()
  carpet = new Carpet()
  oxygen = 0
  pearls: OxygenSite[] = []
  leafMotion?: { leafPhase: { value: number }; leafStrength: { value: number } }
  surface = new SurfaceWaves()
  animals: Animal[] = []
  pellets: Food[] = []
  bubbles: Bubble[] = []
  ripples: Ripple[] = []
  time = 0
  observer?: Vector3
  observing?: Animal
  foodTaken = 0
  private refuges: Vector3[] = []
  private next = 1
  private r = rng(63290)
  private debt: number[] = []
  constructor(tank: Tank, setup: Setup) {
    this.tank = tank
    this.setup = setup
    this.refresh()
    this.populate()
    // Seed aeration so that a tank opens in its steady state.
    for (let i = 0; i < 126; i++) this.aerate(0.08, false)
  }

  groundAt(x: number, z: number) {
    return floorY(x, z, this.tank) + this.carpet.at(x, z)
  }

  settleCarpet() {
    if (this.carpet.build(this.setup.items)) {
      // Settle grazers on the edited surface even with the clock paused.
      for (const a of this.animals)
        if (isGround(a.kind)) a.pos.y = this.groundAt(a.pos.x, a.pos.z) + clearance(a.kind, a.length)
    }
  }

  refresh() {
    this.current.build(this.setup, this.tank, this.time)
    this.settleCarpet()
    this.refuges = this.setup.items
      .filter((it) => it.id === 'anemone')
      .map((it) => new Vector3(it.x, objectY(it, this.tank) + it.scale * 0.91, it.z))
    for (const a of this.animals) {
      if (a.kind !== 'clown') continue
      a.refuge = this.homeFor(a)
      if (a.stroke) {
        a.stroke.approach = false
        if (!a.refuge && a.stroke.station.atGoal) {
          a.stroke.hold = 0
          a.stroke.station.delay = a.stroke.profile.gap
        }
      }
      a.timer = Math.min(a.timer, 1.2 + a.index * 0.26)
    }
    this.debt = []
  }

  private homeFor(a: Animal) {
    // Stay with one host between excursions. Re-evaluate it if the
    // aquascape changes, including when the last anemone is removed.
    let best = Infinity,
      home: Vector3 | undefined
    for (const site of this.refuges) {
      const d = a.pos.distanceToSquared(site)
      if (d < best) {
        best = d
        home = site
      }
    }
    return home
  }

  populate() {
    const animals: Animal[] = []
    for (const k of speciesList) {
      const count = this.setup.counts[k] || 0
      const old = this.animals.filter((a) => a.kind === k)
      let leader: Animal | undefined
      for (let n = 0; n < count; n++) {
        const animal = old[n] || this.create(k, n)
        animal.index = n
        animal.length = (kinds[k].length * animal.variant * (this.setup.sizes[k] || 100)) / 100
        if (!leader || leader.group !== animal.group) leader = animal
        else {
          animal.leader = leader
          // A school added to an existing tank starts near its own leader.
          if (!old[n] && !initial[k]?.[animal.group]) {
            animal.pos
              .copy(leader.pos)
              .add(vec().set(this.r(-1.55, 1.55), this.r(-0.51, 0.51), this.r(-0.84, 0.84)))
            animal.yaw = leader.yaw + this.r(-0.31, 0.31)
            animal.velocity.copy(leader.velocity)
          }
        }
        if (animal.stroke) writeSpine(animal, 0)
        if (!old[n] && k === 'clown') {
          animal.refuge = this.homeFor(animal)
          if (animal.refuge) animal.timer = 0.83 + ((n * 1.618) % 1) * 2.3
        }
        animals.push(animal)
      }
    }
    this.animals = animals
    for (const a of animals) outside(a.pos, this.current.obs, a.length * (a.kind === 'ray' ? 0.42 : 0.23))
    for (let n = 0; n < 5; n++) this.space(1)
  }
  private space(limit: number) {
    const all = this.animals
    for (let i = 0; i < all.length; i++) {
      const a = all[i]
      for (let j = 0; j < i; j++) {
        const b = all[j],
          range = (a.length + b.length) * 0.49
        if (Math.abs(a.pos.x - b.pos.x) > range || Math.abs(a.pos.z - b.pos.z) > range) continue
        delta.subVectors(a.pos, b.pos)
        const d2 = delta.lengthSq()
        if (d2 >= range * range) continue
        const d = Math.sqrt(d2)
        if (d > 0.0001) delta.multiplyScalar(1 / d)
        else delta.set(1, 0, 0)
        const fixedA = isGround(a.kind),
          fixedB = isGround(b.kind)
        if (fixedA && fixedB) {
          delta.setY(0)
          if (delta.lengthSq() < 0.00001) delta.set(1, 0, 0)
          delta.normalize()
        }
        const gap = bodyRadius(a, delta) + bodyRadius(b, delta) + 0.031 - d
        if (gap <= 0) continue
        const share =
          fixedA !== fixedB ? (fixedA ? 0.05 : 0.95) : clamp(b.length / (a.length + b.length), 0.15, 0.85)
        const adjust = Math.min(gap, limit)
        a.pos.addScaledVector(delta, adjust * share)
        b.pos.addScaledVector(delta, -adjust * (1 - share))
        const closing = force.subVectors(a.velocity, b.velocity).dot(delta)
        if (closing < 0) {
          a.velocity.addScaledVector(delta, -closing * share * 0.79)
          b.velocity.addScaledVector(delta, closing * (1 - share) * 0.79)
        }
      }
    }
    for (const a of all) {
      const p = a.pos,
        k = a.kind
      const pad = clearance(k, a.length)
      if (isGround(k)) {
        // Top-down contact for animals that cannot swim over a solid. A
        // vertical projection alone can push a snail under the same rock.
        for (const o of this.current.obs) {
          const w = o.rx + 0.29 * a.length,
            d = o.rz + 0.29 * a.length
          if (Math.abs(p.x - o.x) > w || Math.abs(p.z - o.z) > d) continue
          const mx = (p.x - o.x) / w,
            mz = (p.z - o.z) / d
          const radial = mx * mx + mz * mz
          const ring = 1 - ((p.y - o.y) / (o.ry + pad)) ** 2
          if (radial >= ring) continue
          const scale = Math.sqrt(ring / Math.max(0.0001, radial))
          p.x += clamp((radial ? mx * (scale - 1) : 1) * w, -limit, limit)
          p.z += clamp(mz * (scale - 1) * d, -limit, limit)
        }
      }
      const span = Math.max(pad, 0.48 * a.length)
      p.x = clamp(p.x, -EDGE + span, EDGE - span)
      p.z = clamp(p.z, BACK + span, FRONT - span)
      const bottom = this.groundAt(p.x, p.z) + pad
      p.y = isGround(k)
        ? clamp(p.y, bottom, bottom + (k === 'cory' ? 0.096 : 0))
        : clamp(p.y, bottom, WATER - pad * 0.79)
    }
  }
  private create(k: Kind, n: number): Animal {
    const r = this.r
    const def = kinds[k],
      school = def.mode === 'school' || def.mode === 'krill'
    const group = school ? Math.floor(n / 6) : n
    const variant = k === 'jelly' ? (n === 6 ? 1.51 : r(0.53, 1.19)) : r(0.84, 1.09)
    const length = def.length * variant
    const start = initial[k]?.[group]
    const s = start?.[3] ?? (r() > 0.5 ? 1 : -1)
    const pos = vec()
    if (start) {
      pos.set(start[0], start[1], start[2])
      if (school) pos.add(new Vector3(r(-1.62, 1.62), r(-0.57, 0.57), r(-0.81, 0.81)))
    } else {
      for (let it = 0; it < 16; it++) {
        pos.set(r(-11.96, 11.96), r(1.96, 8.68), r(-4.91, 4.63))
        if (k === 'jelly') pos.set(r(-11.59, 11.59), r(2.35, 7.63), r(-2.34, 3.01))
        if (k === 'krill')
          pos.set(
            r(-2.34, 2.34) + [-2.31, 3.81, -9.84, 9.67, 0][group % 5],
            r(3.01, 5.4) + (group % 2) * 1.64,
            r(-0.67, 0.87),
          )
        if (isGround(k)) pos.set(r(-12.05, 12.05), 0, r(-1.92, 4.64))
        if (k === 'ray') pos.y = r(1, 2.47)
        if (
          !this.current.obs.some(
            (o) =>
              Math.abs(pos.x - o.x) < o.rx + 0.49 &&
              Math.abs(pos.z - o.z) < o.rz + 0.49 &&
              pos.y < o.y + o.ry + 0.4,
          )
        )
          break
      }
    }
    if (isGround(k)) pos.y = this.groundAt(pos.x, pos.z) + clearance(k, length)
    const yaw = (s === 1 ? Math.PI : 0) + r(-0.4, 0.4)
    const extent = EDGE - Math.max(0.51, length * 0.57)
    const goal = new Vector3(s * r(extent - 1.4, extent), pos.y + r(-1.58, 1.58), pos.z + r(-1.26, 1.21))
    if (isGround(k)) goal.set(s * r(7.6, extent), 0.1, r(2.85, 4.96))
    if (k === 'red' || k === 'blue') goal.z = r(2.95, 4.31)
    // Stagger the first turn too. Otherwise every school makes for the
    // far glass together and the swimmers reverse in a conspicuous wave.
    const trip = (this.next * 0.61803399) % 1
    if ((school || def.mode === 'glide') && trip < 0.51) {
      goal.x = clamp(pos.x + s * (4.31 + 10.33 * trip), -extent, extent)
      goal.z = clamp(
        pos.z + (trip < 0.21 ? -1 : 0.42) * (1.89 + pos.y * 0.35),
        BACK + length * 0.56,
        FRONT - length * 0.56,
      )
    }
    return {
      stroke: makeStroke(k, this.next),
      undulation: makeUndulation(k, this.next),
      uid: this.next++,
      kind: k,
      group,
      pos,
      goal,
      length,
      variant,
      velocity: new Vector3(-Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(def.speed),
      yaw,
      pitch: r(-0.1, 0.09),
      turn: 0,
      index: n,
      drive: 0.84,
      breath: k === 'jelly' ? yaw * 0.37 : (this.next * 2.39996) % tau,
      phase: r(0, tau),
      timer: Math.min(34, r(5, 9) + (1.51 * pos.distanceTo(goal)) / def.speed),
      cruise: r(0.83, 1.23),
      freq: r(0.79, 1.26),
      bite: 0,
    }
  }

  feed(x = 0, z = -0.31) {
    const r = this.r
    const fine = this.animals.some((f) => ['jelly', 'krill', 'horse'].includes(kinds[f.kind].mode))
    const flakes = this.animals.some((f) =>
      ['school', 'glide', 'turtle', 'ray', 'bottom'].includes(kinds[f.kind].mode),
    )
    const total = fine ? 76 : 26
    this.pellets.splice(0, Math.max(0, this.pellets.length + total - 114))
    for (let i = 0; i < total; i++) {
      const plankton = fine && (!flakes || i > 18)
      const spread = plankton ? 2.82 : 2.27
      this.pellets.push({
        age: 0,
        seed: i,
        plankton,
        pos: new Vector3(x + r(-1.08, 1.08) * spread, WATER - r(0, 0.29), z + r(-0.61, 0.56) * spread),
        vel: new Vector3(r(-0.32, 0.32), -(plankton ? r(0.33, 0.57) : r(0.49, 0.88)), r(-0.29, 0.21)),
        size: plankton ? r(0.014, 0.031) : r(0.026, 0.059),
      })
    }
    for (let i = 0; i < 5; i++) {
      const p = this.pellets[this.pellets.length - i - 1].pos
      this.addRipple(p.x, p.z, i ? 0.43 : 0.99, 'feed')
    }
    return fine && !flakes
  }
  addRipple(x: number, z: number, strength: number, source?: 'feed' | 'touch') {
    this.surface.disturb(x, z, strength * 0.85, 0.19 + 0.13 * strength)
    if (source) this.onWater?.(source, x, WATER, z, strength)
    this.ripples.push({ x, z, strength, at: this.time })
    if (this.ripples.length > 12) this.ripples.shift()
  }
  update(dt: number) {
    this.time += dt
    while (this.ripples.length && this.time - this.ripples[0].at > 1.95) this.ripples.shift()
    // Accelerated thermostat demonstration with heat loss to a 23°C room.
    const water = this.current
    let target = 23,
      heat = 0
    for (const heater of water.heaters) {
      const t = 16 + Math.round(heater.power * 0.1)
      target = Math.max(target, t)
      if (t > water.temperature) heat += heater.scale
    }
    water.temperature = mix(
      water.temperature,
      target,
      1 - Math.exp(-dt * (heat > 0 ? 0.058 * Math.min(heat, 3) : 0.012)),
    )
    this.current.calculate(this.setup, this.time, false, this.animals)
    this.aerate(dt, true)
    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const f = this.pellets[i]
      this.current.at(f.pos, flow)
      f.pos.addScaledVector(f.vel, dt).addScaledVector(flow, dt)
      const flutter = f.age * 4.63 + f.seed * 1.39
      f.pos.x += f.vel.y * 0.24 * Math.sin(flutter) * dt
      f.pos.z += f.vel.y * 0.21 * Math.cos(flutter * 0.7) * dt
      outside(f.pos, this.current.obs, 0.03)
      const g = this.groundAt(f.pos.x, f.pos.z) + 0.036
      if (f.pos.y < g) {
        f.pos.y = g
        f.vel.multiplyScalar(0.4)
      }
      f.age += dt
      if (f.age > 24 || Math.abs(f.pos.x) > EDGE || f.pos.z > FRONT || f.pos.z < BACK)
        this.pellets.splice(i, 1)
    }
    for (const a of this.animals) this.swim(a, dt)
    this.space(dt * 1.24)
    this.surface.advance(dt, water.jets, this.animals, this.setup.settings.current / 100)
  }
  /** Pick open water, with a bias for sections not already occupied or
   * targeted. Fish can follow the side pane as well as cross the exhibit.
   * Larger fish leave room for their tail and turning circle. */
  private route(a: Animal, bottom: number) {
    const { kind: k, pos: p, goal, length: size } = a
    const r = this.r,
      def = kinds[k],
      band = zones[k]
    const ground = isGround(k)
    const radius = Math.max(0.36, size * 0.57)
    const edge = EDGE - radius,
      near = FRONT - radius,
      far = BACK + radius
    const home = a.refuge
    if (a.stroke) a.stroke.approach = false
    if (home && a.stroke && (p.distanceToSquared(home) > 18 || r() < 0.84)) {
      a.stroke.approach = true
      const angle = r(-1.52, 1.52)
      const radius = r(0.73, 1.61) * Math.sqrt(size)
      goal.set(
        clamp(home.x + Math.sin(angle) * radius, -edge, edge),
        clamp(home.y + r(0.41, 1.54) + 0.11 * size, 1.04, 8.6),
        clamp(home.z + Math.cos(angle) * radius, far, near),
      )
    } else if (def.mode === 'crawler' || def.mode === 'jelly' || def.mode === 'horse') {
      goal.set(
        clamp(p.x + r(-7.8, 7.8), -edge, edge),
        ground ? bottom : band ? r(...band) : r(2.1, 7.9),
        r(far, near),
      )
    } else {
      let best = -Infinity
      const pad = clearance(k, size)
      // Check the depth of the shoal as well as its distribution along
      // the glass. Above a tall reef the open corridor can be quite high.
      let rear = 0
      if (!ground && a.stroke) {
        for (const b of this.animals) {
          if (b === a || b.leader || !b.stroke || isGround(b.kind)) continue
          rear += clamp((-b.goal.z - 1.5) * 0.65) + 0.45 * clamp((-b.pos.z - 1.8) * 0.65)
        }
      }
      const explore = !ground && a.stroke ? 1.8 / (1 + rear * 1.5) : 0
      for (let i = 0; i < 14; i++) {
        const side = r() < 0.5 ? 1 : -1
        const x = i < 7 ? side * (edge - r(0.15, 2.28)) : r(-edge, edge)
        const high = WATER - pad * 0.79 - 0.23
        const level = band ? r(band[0] - 0.45, band[1] + 0.47) : r(0.82, high)
        // Occasionally forage nearer the surface or further below the shoal.
        let y = ground ? bottom : clamp(r() < 0.2 && k !== 'ray' ? r(1.08, high) : level, pad + 0.31, high)
        let z = r(far, near)
        if (i % 4 === 0 || (y < 4.8 && Math.abs(x) > 3.1 && i % 3 !== 0)) z = near - r(0, 1.85)
        if (i % 4 === 1 && (y > 4.8 || explore > 0)) {
          z = far + r(0.13, 1.54)
          if (explore > 0 && (i === 5 || i === 13)) y = r(6.56, high)
        }
        const floor = this.groundAt(x, z) + pad
        y = ground ? floor : Math.max(y, floor + 0.23)
        const d = Math.hypot(x - p.x, z - p.z)
        let score = r(0, 1.55) - 1.6 * Math.max(0, 4.2 - d) - 0.08 * Math.max(0, d - 14)
        if (Math.abs(x) > edge - 2.5) score += 0.25
        // Stopping to observe a plant should not confine a slower fish to
        // that end of the tank. Gradually favour a shore not seen recently
        // without overruling obstacles or drawing a clownfish off its host.
        if (a.stroke && !home) {
          const since = x < 0 ? a.stroke.sinceLeft : a.stroke.sinceRight
          score += 2.72 * clamp((since - 47) / 75) * clamp((Math.abs(x) - 6.8) / 3.6)
        }
        score += explore * clamp((-z - 2.44) * 0.85)
        for (const o of this.current.obs) {
          if (Math.abs(x - o.x) > o.rx + radius + 0.9) continue
          const dist =
            ((x - o.x) / (o.rx + radius)) ** 2 +
            ((y - o.y) / (o.ry + pad)) ** 2 +
            ((z - o.z) / (o.rz + radius)) ** 2
          if (dist < 1.45) score -= 5 * (1.45 - dist)
        }
        for (const b of this.animals) {
          if (b === a || b.leader || isGround(b.kind) !== ground) continue
          const dx = Math.hypot(b.goal.x - x, 0.56 * (b.goal.z - z))
          if (dx < 5) score -= (5 - dx) * (0.12 + 0.23 * clamp(1 - Math.abs(b.goal.y - y) * 0.21))
          score -= 0.11 * Math.max(0, 4.6 - Math.abs(b.pos.x - x))
        }
        if (score > best) {
          best = score
          goal.set(x, y, z)
        }
      }
    }
    a.cruise = a.stroke?.approach ? r(1.11, 1.49) : r(0.82, 1.26)
    const progress = goal.distanceTo(p) / (def.speed * a.cruise)
    a.timer = Math.min(ground ? 52 : 42, r(3.6, 6.4) + progress * (def.mode === 'school' ? 1.42 : 1.75))
  }

  private swim(a: Animal, dt: number) {
    const { kind: k, pos: p, goal, length: size, velocity: vel, uid } = a
    const def = kinds[k],
      mode = def.mode
    const ground = isGround(k),
      school = mode === 'school' || mode === 'krill',
      floater = mode === 'jelly' || mode === 'horse'
    const t = this.time * a.freq + uid * 23.475
    const zone = zones[k]
    const pad = clearance(k, size),
      bottom = this.groundAt(p.x, p.z) + pad
    const s = a.stroke
    if (s && !a.leader && !a.refuge) {
      s.sinceLeft = p.x < -EDGE * 0.67 ? 0 : s.sinceLeft + dt
      s.sinceRight = p.x > EDGE * 0.67 ? 0 : s.sinceRight + dt
    }
    const w = a.undulation
    const paused = (!!s && s.hold > 0) || (!!w && w.hold > 0)
    if (s && paused) {
      s.hold = Math.max(0, s.hold - dt)
      if (!s.hold) {
        if (s.station.atGoal && !a.leader) this.route(a, bottom)
        s.station.atGoal = false
      }
    }
    if (a.leader) {
      const l = a.leader
      // Cohesion is local, but a shared destination also brings back
      // stragglers after a feeding or a detour round a stone.
      goal.set(
        l.goal.x + 0.82 * Math.cos(uid * 2.4),
        l.goal.y + 0.48 * Math.sin(uid * 3.7),
        l.goal.z + 0.55 * Math.sin(uid * 2.4),
      )
      a.cruise = l.cruise * (0.98 + 0.055 * Math.sin(t * 0.34))
    } else if (!paused) {
      a.timer -= dt
      const close = (goal.x - p.x) ** 2 + (goal.z - p.z) ** 2 < (s?.approach ? 0.35 : school ? 1.52 : 0.83)
      if (a.timer < 0 || close) {
        if (
          s &&
          close &&
          (s.approach ||
            k === 'cory' ||
            ((k === 'red' || k === 'blue' || k === 'angel' || k === 'koiAngel') && this.r() < 0.46))
        ) {
          beginHold(a, this.r(1.16, s.approach ? 3.32 : s.profile.stay * 1.18), true)
          s.station.delay = s.profile.gap
        } else this.route(a, bottom)
      }
    }
    if (mode === 'turtle') goal.y = 5.49 + 3.86 * Math.sin(t * 0.18)
    if (ground) goal.y = bottom
    if (mode === 'jelly') goal.y = 4.94 + 2.16 * Math.sin(t * 0.23)
    let nearest = 999,
      hungry = false
    const filterFeeder = floater || mode === 'krill'
    const fish = mode === 'glide' || mode === 'school' || mode === 'bottom'
    // Stagger the response. A nearby flake can be noticed sooner, while
    // individual animals farther away keep cruising for another few beats.
    if (this.pellets.length && k !== 'star' && k !== 'snail' && a.bite <= 0) {
      const interest = (uid * 0.61803399) % 1
      const notice = interest ** 1.32 * (school ? 3.37 : 5.26)
      if (fish) {
        mouth.set(
          -Math.cos(a.yaw) * Math.cos(a.pitch),
          Math.sin(a.pitch),
          Math.sin(a.yaw) * Math.cos(a.pitch),
        )
        mouth.multiplyScalar(size * 0.455).add(p)
      }
      for (let i = this.pellets.length - 1; i >= 0; i--) {
        const f = this.pellets[i]
        if (filterFeeder && !f.plankton) continue
        if (ground && f.pos.y > bottom + 1.16) continue
        if (fish && !ground) {
          // Leave sunken flakes to the benthic animals and avoid chasing
          // the last inaccessible piece behind a rock as a single shoal.
          if (f.pos.y < pad * 0.8 || f.age > 13.8 - interest * 6.4 || (f.plankton && !school)) continue
        }
        const dist = f.pos.distanceToSquared(fish ? mouth : p)
        if (dist >= nearest || (mode === 'ray' && f.pos.y > 4.8)) continue
        if (fish && f.age < 0.11 + notice * clamp(dist / 18, 0.17, 1)) continue
        if (fish && f.age > 6.5 && dist > (f.plankton ? 1.2 : 9)) continue
        if (mode === 'jelly') {
          if (a.bite === 0 && dist < (size * 0.55) ** 2 && f.pos.y <= p.y + size * 0.2) {
            a.bite = 0.51
            this.foodTaken++
            this.pellets.splice(i, 1)
            break
          }
          continue
        }
        if (filterFeeder && dist > 5.7) continue
        nearest = dist
        desired.subVectors(f.pos, p)
        hungry = true
        const reach = fish ? size * 0.122 + 0.085 : size * 0.51 + 0.09
        // The jaw can intercept a flake while the fish is drifting backwards.
        if (dist < reach * reach && (fish || desired.dot(vel) > -0.1)) {
          this.pellets.splice(i, 1)
          a.bite = 0.48
          this.foodTaken++
          break
        }
      }
    }
    this.current.at(p, flow)
    if (s) {
      if (hungry && s.hold > 0) {
        s.hold = 0
        s.station.atGoal = false
        s.station.delay = s.profile.gap * 0.56
      }
      if (canPause(a, dt, hungry)) {
        beginHold(a, (s.profile.stay * this.r(0.81, 1.26)) / Math.sqrt(a.freq), false)
        s.station.delay = s.profile.gap * this.r(0.72, 1.35)
      }
      senseWater(a, dt, flow)
    }
    const hovering = w && trimUndulation(a, flow, dt, hungry, bottom - pad)
    const holding = (!!s && s.hold > 0 && !hungry) || !!hovering
    if (hovering) {
      const yaw = w.heading - w.drift * 0.16 + 0.038 * Math.sin(w.clock * 1.53)
      desired.set(-Math.cos(yaw), 0.016 * Math.sin(w.clock * 1.07), Math.sin(yaw))
    } else if (holding) lookAtStation(a, desired, t)
    else if (!hungry) {
      desired.subVectors(goal, p)
      desired.y *= school ? 1.6 : 1.93
      desired.z *= 1.62
    }
    desired.normalize()
    const f = a.phase
    const surge = 0.5 + 0.5 * Math.sin(t * 1.01 + Math.sin(t * 0.64))
    if (!ground && !hungry && !holding) {
      if (zone) {
        const lo = Math.min(goal.y, zone[0]),
          hi = Math.max(goal.y, zone[1])
        desired.y += clamp(lo - p.y, 0, 1.5) * 0.44 - clamp(p.y - hi, 0, 1.5) * 0.44
      }
      desired.y += 0.124 * Math.sin(t * 0.52)
      desired.z += 0.18 * Math.cos(t * 0.39)
    }
    a.bite = Math.max(0, a.bite - dt)
    force.set(0, 0, 0)
    peers.set(0, 0, 0)
    let neighbors = 0
    for (const b of this.animals) {
      if (a === b || Math.abs(b.pos.x - p.x) > 4.12) continue
      delta.subVectors(b.pos, p)
      const d2 = delta.lengthSq()
      if (d2 < 1e-8) continue
      const sep = (size + b.length) * (school ? 0.415 : 0.425)
      if (!ground && !hungry && d2 < 12 && !school && !floater && b.length > 1.24) {
        const screenD = Math.hypot(delta.x, delta.y)
        if (screenD < sep * 1.16) {
          const dy = delta.y || 0.05
          force.y -= Math.sign(dy) * (1.16 - screenD / sep) * 0.88
        }
      }
      if (d2 < sep * sep) {
        force.addScaledVector(delta, -(1 / Math.sqrt(d2) - 1 / sep) * (hungry ? 1.35 : 2.42))
      }
      if (school && !hungry && b.kind === k && a.group === b.group && d2 < 16) {
        peers.addScaledVector(delta, 0.62)
        peers.addScaledVector(b.velocity, 1.27 / def.speed)
        neighbors++
      }
    }
    if (neighbors && !holding) desired.addScaledVector(peers, (a.leader ? 0.79 : 0.29) / neighbors)
    if (this.observer && this.observing !== a) {
      delta.subVectors(p, this.observer)
      const d = delta.length(),
        reach = 0.85 + 0.73 * size
      if (d < reach && d > 0.001) force.addScaledVector(delta, (3.18 * (1 - d / reach)) / d)
    }
    desired.add(force)
    const margin = k === 'ray' ? size * 0.42 : size * 0.23
    for (const o of this.current.obs) {
      if (Math.abs(p.x - o.x) > o.rx + size + 1.12) continue
      delta.set(
        (p.x + 0.76 * vel.x - o.x) / (o.rx + margin),
        (p.y + 0.76 * vel.y - o.y) / (o.ry + margin),
        (p.z + 0.76 * vel.z - o.z) / (o.rz + margin),
      )
      const d = delta.lengthSq()
      if (d < 2.05) {
        if (ground) delta.y = 0
        desired.addScaledVector(delta.normalize(), (2.05 - d) * 1.78)
      }
    }
    // Start a turn relative to the real glass, not the centre of the
    // front camera. Anticipate forward momentum instead of bouncing.
    const span = Math.max(pad, size * 0.49)
    const aheadX = p.x + vel.x * (school ? 0.49 : 0.82)
    const aheadZ = p.z + vel.z * (school ? 0.49 : 0.82)
    const reach = span + 0.64
    desired.x += 3.8 * (clamp(-EDGE + reach - aheadX) - clamp(aheadX - EDGE + reach))
    desired.z += 3.8 * (clamp(BACK + reach - aheadZ) - clamp(aheadZ - FRONT + reach))
    const top = WATER - pad * 0.79
    if (!ground) desired.y += clamp(bottom + 0.59 - p.y) * 1.4 - clamp(p.y - top + 0.68) * 1.72
    else desired.y = 0
    desired.normalize()
    // At a nearly head-on reversal keep committing to the chosen side.
    // Tiny corrections from a neighbouring shoal must not alternate the rudder.
    let error = wrap(Math.atan2(desired.z, -desired.x) - a.yaw)
    if (a.stroke && Math.abs(error) > 2.64 && Math.abs(a.turn) > 0.32 && error * a.turn < 0) error = -error
    const accel = hungry ? 2.55 : 1
    const agile = k === 'clown' || k === 'gramma'
    const rot =
      (school
        ? 2.99
        : agile
          ? 2.25
          : floater
            ? 0.67
            : k === 'star'
              ? 0.14
              : k === 'snail'
                ? 0.37
                : ground
                  ? 1.52
                  : 1.34) * accel
    if (a.stroke) steerFish(a, dt, error, rot * 1.083, agile || school ? 3.81 : 2.33)
    else {
      const rate = clamp(error * (agile || school ? 3.46 : 2.1), -rot, rot)
      a.turn = mix(a.turn, rate, 1 - Math.exp(-dt * (agile || school ? 9.9 : 6)))
      a.yaw = wrap(a.yaw + a.turn * dt)
    }
    let angle = floater
      ? 0.065 * Math.sin(t)
      : clamp(Math.asin(clamp(desired.y, -1, 1)), hungry ? -0.74 : -0.36, hungry ? 1.14 : 0.38)
    if (mode === 'crawler') {
      const d = size * 0.26,
        x = -d * Math.cos(a.yaw),
        z = d * Math.sin(a.yaw)
      const front = this.groundAt(p.x + x, p.z + z)
      const back = this.groundAt(p.x - x, p.z - z)
      angle = Math.atan2(front - back, 2 * d) - (k === 'shrimp' ? 0.037 : 0)
    }
    const oldPitch = a.pitch
    a.pitch = mix(a.pitch, angle, 1 - Math.exp(-dt * (hungry ? 3.7 : 1.95)))
    const glide = a.stroke ? propel(a, dt, hungry, nearest, error, t) : 0.96
    if (a.stroke) {
      if (mode === 'bottom' && !hungry) {
        a.pitch -= (1 - a.drive) * (0.27 + 0.16 * Math.sin(5.7 * t)) * (1 - Math.exp(-dt * 2.23))
      }
      const pitchRate = (a.pitch - oldPitch) / Math.max(dt, 1e-5)
      a.stroke.pitchRate = mix(a.stroke.pitchRate, pitchRate, 1 - Math.exp(-dt * 7))
    }
    const speed =
      def.speed *
      a.cruise *
      glide *
      (0.74 + 0.39 * surge) *
      (hungry ? 2.24 : 1) *
      (1 - 0.31 * clamp(Math.abs(a.turn) * 0.67))
    if (floater) {
      delta.copy(desired).multiplyScalar(speed)
      delta.y +=
        mode === 'jelly'
          ? 0.44 * (0.5 + 0.5 * Math.sin(f + 0.36)) ** 2.4 - 0.153 + 0.13 * Math.sin(t * 0.38)
          : 0.06 * Math.cos(t * 0.87)
    } else {
      delta
        .set(-Math.cos(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), Math.sin(a.yaw) * Math.cos(a.pitch))
        .multiplyScalar(speed)
      if (ground) delta.multiplyScalar(0.16 + 0.96 * clamp(surge * 1.51))
      if (k === 'shrimp' && !hungry) delta.multiplyScalar(clamp(4.5 * surge - 0.27))
      // A green turtle accelerates through the downstroke and coasts as
      // its flippers turn edge-on. A crab pauses between sideways runs.
      if (k === 'turtle') delta.multiplyScalar(1 - 0.18 * Math.cos(f - 0.62))
      if (k === 'crab' && !hungry) delta.multiplyScalar(clamp(surge * 5 - 0.47))
    }
    if (a.stroke && !ground) {
      // Pectorals counter the lateral drift for a fraction of a second
      // before a change of heading. At low speeds they also trim pitch.
      const brace =
        size * (0.111 * a.stroke.paddle + 0.083 * a.stroke.brake * a.stroke.front - 0.042 * a.stroke.recovery)
      delta.x += Math.sin(a.yaw) * brace
      delta.z += Math.cos(a.yaw) * brace
      const paddle = size * 0.036 * a.stroke.slow
      delta.x -= paddle * a.stroke.rowDiff * Math.sin(a.yaw)
      delta.z -= paddle * a.stroke.rowDiff * Math.cos(a.yaw)
      delta.y += paddle * a.stroke.rowLift
    }
    const drag = ground ? 0.04 : floater ? 0.8 : mode === 'krill' ? 0.94 : 0.27
    if (w) steadyUndulation(a, delta, flow, force, drag)
    else if (holding) holdPosition(a, delta, flow, force, drag)
    delta.addScaledVector(flow, drag)
    const rate = holding ? (school ? 8.1 : 4.74) : school || hungry ? 5 : 2.97
    vel.lerp(delta, 1 - Math.exp(-dt * rate))
    p.addScaledVector(vel, dt)
    outside(p, this.current.obs, margin)
    p.x = clamp(p.x, -EDGE + pad, EDGE - pad)
    p.z = clamp(p.z, BACK + pad, FRONT - pad)
    p.y = ground
      ? this.groundAt(p.x, p.z) + pad + (mode === 'bottom' ? 0.09 * surge * (1 - 0.8 * (s?.settle ?? 0)) : 0)
      : clamp(p.y, bottom, top)
    if (a.stroke) {
      writeSpine(a, dt)
      return
    }
    if (w) {
      advanceUndulation(a, dt)
      return
    }
    if (k === 'shrimp' || k === 'krill') {
      // Separate the feelers and feeding brushes from locomotion. A
      // walking cycle advances in body lengths, a swimming cycle in
      // radians according to speed relative to the surrounding water.
      const walking = k === 'shrimp'
      const speed = walking ? Math.hypot(vel.x, vel.z) : delta.subVectors(vel, flow).length()
      const effort = clamp((speed / def.speed) * 0.78 + Math.abs(a.turn) * 0.086)
      a.drive = mix(a.drive, effort, 1 - Math.exp(-dt * 5.3))
      const cycle = walking
        ? (speed / size + 0.085 * Math.abs(a.turn)) / 0.176
        : tau * (2.72 + 1.46 * a.drive) * (0.89 + 0.11 * a.freq)
      const crossFlow = (Math.sin(a.yaw) * flow.x + Math.cos(a.yaw) * flow.z) / size
      a.antennaDrift = mix(a.antennaDrift ?? 0, clamp(crossFlow, -1, 1), 1 - Math.exp(-dt * 3.9))
      a.breath += dt * cycle
      a.phase += dt * (walking ? 4.14 : 4.86) * a.freq * (1 + 0.24 * a.bite)
      return
    }
    // Keep the stride proportional to travel. Eyes and sensory organs
    // continue moving between steps, even when the animal stops to feed.
    const speedAlong = Math.hypot(vel.x, vel.z) / size
    const effort = clamp((0.83 * speedAlong * size) / def.speed + 0.14 * Math.abs(a.turn))
    a.drive = mix(a.drive, effort, 1 - Math.exp(-dt * 4.46))
    const crossFlow = (Math.sin(a.yaw) * flow.x + Math.cos(a.yaw) * flow.z) / size
    a.antennaDrift = mix(a.antennaDrift ?? 0, clamp(crossFlow, -1, 1), 1 - Math.exp(-dt * 3.17))
    if (ground) {
      const stride = k === 'crab' ? 0.174 : k === 'snail' ? 0.093 : 0.047
      a.breath += (dt * (speedAlong + 0.178 * Math.abs(a.turn))) / stride
      a.phase += dt * a.freq * (k === 'crab' ? 3.54 : k === 'snail' ? 1.73 : 0.92)
      return
    }
    // Integrate the bell orientation. Multiplying a wrapped yaw by a
    // fractional rate makes the oral arms jump at the +/-pi seam.
    a.breath += dt * (k === 'jelly' ? 0.37 * a.turn + 0.044 * a.antennaDrift : a.freq)
    const beat = mode === 'turtle' ? 1.91 + 0.67 * a.drive : 1.71
    // Fin and limb harmonics have independent periods. Keep their phase continuous.
    a.phase += dt * beat * a.freq * (0.76 + 0.32 * surge) * (hungry ? 1.47 : 1)
  }

  // One shared photosynthesis clock, with an independent starting phase
  // for each leaf. Changing light or flow never jumps a bead to a new size.
  private pearl(dt: number) {
    const s = this.setup.settings
    if (!this.pearls.length || !s.lights || !s.brightness || !s.bubbles) return
    const rate = (s.brightness / 100) * (s.lighting === 'moon' ? 0.12 : 1) * clamp(s.bubbles / 75)
    const advance = (dt * rate) / 64
    this.oxygen = (this.oxygen + advance) % 1
    for (const site of this.pearls) {
      if (this.bubbles.length >= 960) break
      if ((site.phase + this.oxygen) % 1 >= advance) continue
      const size = site.radius
      const strength = this.leafMotion?.leafStrength.value ?? s.current / 100
      const clock = this.leafMotion?.leafPhase.value ?? this.time * (0.52 + 0.61 * strength)
      const pos = liftedPearl(site, this.current.at(site.point, flow), clock, strength, this.time)
      if (Math.abs(pos.x) >= EDGE || pos.z <= BACK || pos.z >= FRONT || pos.y + size >= WATER) continue
      this.bubbles.push({
        pos,
        vel: new Vector3(0, 0.29, 0),
        size,
        // The air renderer fades newborn bubbles in over an eighth of a
        // second. These are fully formed while still touching the leaf.
        age: 0.125,
        cap: 0,
        noise: site.phase * tau,
      })
    }
  }
  private aerate(dt: number, ripples: boolean) {
    const amount = this.setup.settings.bubbles / 100
    const r = this.r
    const jets = this.current.jets
    for (let j = 0; j < jets.length; j++) {
      const o = jets[j]
      const air = o.id === 'air' || o.id === 'bio'
      const freq = air ? 54 : o.id === 'filter' ? 10 : o.id === 'spray' ? 3 : 2.15
      let debt =
        (this.debt[j] || 0) + freq * amount * o.power * dt * (1 + 0.23 * Math.sin(this.time * 2.7 + j))
      while (debt >= 1 && this.bubbles.length < 960) {
        const size = (air ? 0.014 : 0.009) + (air ? 0.069 : 0.038) * r() ** 2.21
        const area = air ? (o.id === 'bio' ? 0.69 : 1.37) : o.id === 'spray' ? 0.21 : 0.57
        const pos = o.pos
          .clone()
          .add(new Vector3(r(-0.18, 0.18) * area, r(-0.029, 0.066) * area, r(-0.12, 0.12) * area))
        const vel = o.dir.clone().multiplyScalar(air ? 0.28 : 2.41 * o.power)
        this.bubbles.push({ pos, vel, noise: r(0, tau), age: 0, size, cap: 0 })
        if (ripples) this.onWater?.('release', pos.x, pos.y, pos.z, size)
        debt--
      }
      this.debt[j] = debt % 1
    }
    if (ripples) this.pearl(dt)
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i],
        p = b.pos
      this.current.at(p, flow)
      b.age += dt
      const freq = b.noise + b.age * (4.15 + b.size * 30)
      flow.x += 0.32 * Math.cos(freq) + 0.097 * Math.sin(b.noise) + 0.076 * Math.sin(b.noise + p.y * 0.71)
      flow.z += 0.21 * Math.sin(freq * 1.46) + 0.075 * Math.cos(b.noise)
      flow.y += 0.61 + b.size * 15.6
      b.vel.lerp(flow, 1 - Math.exp(-dt * 4.4))
      p.addScaledVector(b.vel, dt)
      outside(p, this.current.obs, 0)
      // A thin film persists briefly at the interface. As the cap drains
      // it drifts horizontally, then pops and injects a circular impulse.
      if (p.y >= WATER - b.size * 0.46 || b.cap > 0) {
        b.cap += dt
        p.y = WATER - b.size * 0.46
        b.vel.y = 0
      }
      if (
        b.cap > 0.093 + 0.34 * (0.5 + 0.5 * Math.sin(7.32 * b.noise)) ||
        b.age > 17 ||
        Math.abs(p.x) > EDGE ||
        p.z < BACK ||
        p.z > FRONT
      ) {
        if (ripples && b.cap > 0) this.onWater?.('pop', p.x, p.y, p.z, b.size)
        if (ripples && p.y > WATER - 0.18 && b.size > 0.044) this.addRipple(p.x, p.z, b.size * 6)
        this.bubbles.splice(i, 1)
      }
    }
  }
}
