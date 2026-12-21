import { Vector3 } from 'three'
import { BACK, EDGE, FRONT, WATER, clamp, floorY, isWall } from './catalog.ts'
import type { Tank, Setup, Item } from './catalog.ts'
import { objectY } from './setups.ts'

// Velocity, in tank units per second. The CPU and vertex shaders read the same
// grid. The shader copy is 8-bit, the advection and pressure solve are float32.
export const NX = 40,
  NY = 16,
  NZ = 20,
  PLANE = NX * NY,
  N = PLANE * NZ
const dx = (2 * EDGE) / NX,
  dy = WATER / NY,
  dz = (FRONT - BACK) / NZ
const X = (i: number) => ((i % NX) + 0.5) * dx - EDGE
const Y = (i: number) => ((Math.floor(i / NX) % NY) + 0.5) * dy
const Z = (i: number) => (Math.floor(i / PLANE) + 0.5) * dz + BACK
const cell = (x: number, y: number, z: number) => x + NX * y + PLANE * z

export interface Obstacle {
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
}
// Ellipsoids also serve as broad phase for animal and camera separation.
export function obstacles(setup: Setup, tank: Tank): Obstacle[] {
  const obs: Obstacle[] = []
  for (const it of setup.items) {
    const { x, z, id, scale: s } = it
    const y = objectY(it, tank)
    const add = (w: number, h: number, d: number, lift: number, off = 0) => {
      const angle = (it.angle * Math.PI) / 180
      obs.push({
        x: x + off * s * Math.cos(angle),
        y: y + lift * s,
        z: z - off * s * Math.sin(angle),
        rx: w * s,
        ry: h * s,
        rz: d * s,
      })
    }
    switch (id) {
      case 'cliff':
        add(2.05, 2.3, 1.7, 1.22)
        break
      case 'peak':
        add(1.52, 1.87, 1.24, 1.22)
        break
      case 'stone':
        add(1.12, 1, 0.85, 0.43)
        break
      case 'wood':
        add(1, 1.7, 0.74, 1.1)
        break
      case 'column':
        add(0.57, 3.27, 0.57, 2.04)
        break
      case 'arch':
        add(0.61, 3.46, 0.65, 2, -1.86)
        add(0.61, 3.46, 0.65, 2, 1.86)
        add(2.6, 0.82, 0.6, 4.93)
        break
      case 'gate':
        add(0.29, 2.93, 0.29, 2, -1.7)
        add(0.29, 2.93, 0.29, 2, 1.7)
        add(3, 0.54, 0.42, 4.82)
        break
      case 'bridge':
        add(2.8, 1.29, 0.91, 0.45)
        break
      case 'pot':
      case 'chest':
      case 'shell':
      case 'bio':
        add(0.85, 1, 0.66, 0.61)
        break
      case 'toro':
        add(0.9, 1.73, 0.82, 1.57)
        break
      case 'brain':
        add(0.92, 0.71, 0.85, 0.51)
        break
      case 'plate':
      case 'sponge':
      case 'antler':
        add(1.21, 1.1, 0.91, 0.75)
        break
      case 'pump':
      case 'filter':
      case 'heater':
        add(0.55, id === 'pump' ? 0.72 : 1.66, 0.85, 0)
        break
    }
  }
  return obs
}
export function outside(p: Vector3, obs: Obstacle[], pad: number) {
  for (const o of obs) {
    const x = (p.x - o.x) / (o.rx + pad)
    if (Math.abs(x) > 1) continue
    const y = (p.y - o.y) / (o.ry + pad),
      z = (p.z - o.z) / (o.rz + pad)
    const dist = x * x + y * y + z * z
    if (dist < 1) {
      const k = 1 / Math.sqrt(dist || 1)
      p.set(o.x + (dist ? x : 1) * k * (o.rx + pad), o.y + y * k * (o.ry + pad), o.z + z * k * (o.rz + pad))
    }
  }
  return p
}

export interface Outlet {
  id: Item['id']
  pos: Vector3
  dir: Vector3
  power: number
}
export function outlets(setup: Setup, tank: Tank): Outlet[] {
  const jets: Outlet[] = []
  for (const i of setup.items) {
    const { id, angle, enabled, scale, power } = i
    if (!enabled || !power || (!isWall(id) && id !== 'air' && id !== 'bio') || id === 'heater') continue
    const a = (angle * Math.PI) / 180
    const pos = new Vector3(i.x, objectY(i, tank), i.z)
    const dir = new Vector3(Math.sin(a), 0, Math.cos(a))
    if (id === 'air' || id === 'bio') {
      pos.y += (id === 'air' ? 0.14 : 2.06) * scale
      jets.push({ id, pos, dir: new Vector3(0, 1, 0), power: power / 100 })
    } else if (id === 'spray') {
      for (let k = -3; k <= 3; k++) {
        const p = pos
          .clone()
          .add(
            new Vector3(
              (k * 0.62 + Math.sin(a) * 0.176) * scale,
              -0.074 * scale,
              (0.331 + 0.176 * Math.cos(a)) * scale,
            ),
          )
        jets.push({ id, pos: p, dir: dir.clone().setY(-0.38).normalize(), power: (power / 100) * 0.52 })
      }
    } else {
      pos.z += (id === 'filter' ? 0.93 : 0.42) * scale
      if (id === 'filter') pos.y += 1.06 * scale
      pos.addScaledVector(dir, (id === 'filter' ? 0.344 : 0.913) * scale)
      dir.y = id === 'pump' ? -0.08 : 0.21
      jets.push({ id, pos, dir: dir.normalize(), power: (power / 100) * (id === 'pump' ? 1.33 : 0.93) })
    }
  }
  return jets
}
interface Swimmer {
  stroke?: Pick<import('./swimming.ts').Stroke, 'tipX' | 'tipY' | 'tipZ' | 'flick' | 'jetLeft' | 'jetRight'>
  pos: Vector3
  velocity: Vector3
  phase: number
  drive?: number
  length: number
  yaw: number
}
export const flowInterval = 0.12

export class Current {
  vx = new Float32Array(N)
  vy = new Float32Array(N)
  vz = new Float32Array(N)
  blocked = new Uint8Array(N)
  private walls = new Uint8Array(N)
  pressure = new Float32Array(N)
  private delta = new Float32Array(N)
  data = new Uint8Array(N * 4)
  jets: Outlet[] = []
  obs: Obstacle[] = []
  clock = -1
  revision = 0
  temperature = 23
  heaters: Item[] = []

  build(setup: Setup, tank: Tank, time: number) {
    this.heaters = setup.items.filter((i) => i.id === 'heater' && i.enabled)
    this.jets = outlets(setup, tank)
    this.obs = obstacles(setup, tank)
    const { blocked, walls } = this
    // Visit only the cells inside each solid's bounding box. Test their
    // centres against the same ellipsoid, including at the glass.
    blocked.fill(0)
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const bottom = floorY(X(x), Z(z * PLANE), tank)
        for (let y = 0; y < NY && Y(y * NX) < bottom; y++) blocked[cell(x, y, z)] = 1
      }
    for (const o of this.obs) {
      const x0 = Math.max(0, Math.floor((o.x + EDGE - o.rx) / dx)),
        x1 = Math.min(NX, Math.ceil((o.x + EDGE + o.rx) / dx))
      const y0 = Math.max(0, Math.floor((o.y - o.ry) / dy)),
        y1 = Math.min(NY, Math.ceil((o.y + o.ry) / dy))
      const z0 = Math.max(0, Math.floor((o.z - BACK - o.rz) / dz)),
        z1 = Math.min(NZ, Math.ceil((o.z - BACK + o.rz) / dz))
      for (let z = z0; z < z1; z++)
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            const k = cell(x, y, z)
            if (((X(k) - o.x) / o.rx) ** 2 + ((Y(k) - o.y) / o.ry) ** 2 + ((Z(k) - o.z) / o.rz) ** 2 < 0.94)
              blocked[k] = 1
          }
    }
    // The tank and obstacle boundaries only change on an edit. Mark the
    // closed faces once so each pressure iteration reads just one byte.
    for (let k = 0; k < N; k++) {
      const x = k % NX,
        y = Math.floor(k / NX) % NY
      walls[k] =
        (!x || blocked[k - 1] ? 1 : 0) |
        (x === NX - 1 || blocked[k + 1] ? 2 : 0) |
        (!y || blocked[k - NX] ? 4 : 0) |
        (y === NY - 1 || blocked[k + NX] ? 8 : 0) |
        (k < PLANE || blocked[k - PLANE] ? 16 : 0) |
        (k >= N - PLANE || blocked[k + PLANE] ? 32 : 0)
    }
    this.pressure.fill(0)
    this.calculate(setup, time, true)
  }

  // The tail can be still while the shoulders move water. Deposit the
  // two weak, diverging jets locally before pressure projection. Their
  // strength is already averaged over the closing and recovery strokes.
  private rowWake(fish: Swimmer, side: number, jet: number, base: number, fx: number, fz: number) {
    if (jet < 0.036) return
    const size = fish.length
    const radius = 0.39 + 0.24 * size
    const outward = side * 0.225 * size
    const x = fish.pos.x + 0.033 * size * fx - outward * fz
    const z = fish.pos.z + 0.033 * size * fz + outward * fx
    const y = fish.pos.y - 0.057 * size
    const kick = 0.132 * base * jet * clamp(size * 0.81)
    const x0 = Math.max(0, Math.floor((x + EDGE - radius) / dx)),
      x1 = Math.min(NX, Math.ceil((x + EDGE + radius) / dx))
    const y0 = Math.max(0, Math.floor((y - radius) / dy)),
      y1 = Math.min(NY, Math.ceil((y + radius) / dy))
    const z0 = Math.max(0, Math.floor((z - BACK - radius) / dz)),
      z1 = Math.min(NZ, Math.ceil((z - BACK + radius) / dz))
    for (let iz = z0; iz < z1; iz++)
      for (let iy = y0; iy < y1; iy++)
        for (let ix = x0; ix < x1; ix++) {
          const k = cell(ix, iy, iz)
          if (this.blocked[k]) continue
          const d = ((X(k) - x) ** 2 + (Y(k) - y) ** 2 + (Z(k) - z) ** 2) / (radius * radius)
          if (d >= 1) continue
          const force = kick * (1 - d) ** 2
          this.vx[k] += force * (fx - 0.48 * side * fz)
          this.vz[k] += force * (fz + 0.48 * side * fx)
          this.vy[k] -= 0.31 * force
        }
  }

  // A counter-rotating pair is shed just behind a tail stroke. Splat only
  // nearby grid cells, then project it with the jets and background current.
  private wakes(swimmers: Swimmer[], base: number) {
    for (const fish of swimmers) {
      const { length: size, phase, pos, velocity, yaw } = fish
      if (size < 0.52) continue
      const dirZ = -Math.sin(yaw),
        dirX = Math.cos(yaw)
      const drive = fish.drive ?? 1
      const tail = fish.stroke
      if (tail) {
        this.rowWake(fish, 1, tail.jetLeft, base, dirX, dirZ)
        this.rowWake(fish, -1, tail.jetRight, base, dirX, dirZ)
      }
      if (velocity.lengthSq() < 0.05) continue
      const wave = tail?.flick ?? Math.sin(phase - 3.9) * drive
      const x = pos.x + size * (tail ? tail.tipX + dirX * 0.054 : dirX * 0.54 - dirZ * wave * 0.12)
      const y = pos.y + size * (tail?.tipY ?? 0)
      const z = pos.z + size * (tail ? tail.tipZ + dirZ * 0.054 : dirZ * 0.54 + dirX * wave * 0.12)
      const reach = 0.41 + 0.52 * size
      const radiusSq = reach * reach
      const magnitude = Math.min(1.2, velocity.length()) * base * 0.62 * (0.23 + 0.77 * drive)
      const a = Math.max(0, Math.floor((x + EDGE - reach) / dx))
      const b = Math.min(NX, Math.ceil((x + EDGE + reach) / dx))
      const c = Math.max(0, Math.floor((y - reach) / dy))
      const d = Math.min(NY, Math.ceil((y + reach) / dy))
      const e = Math.max(0, Math.floor((z - BACK - reach) / dz))
      const f = Math.min(NZ, Math.ceil((z - BACK + reach) / dz))
      for (let iz = e; iz < f; iz++)
        for (let iy = c; iy < d; iy++)
          for (let ix = a; ix < b; ix++) {
            const k = cell(ix, iy, iz)
            if (this.blocked[k]) continue
            const u = X(k) - x,
              v = Y(k) - y,
              w = Z(k) - z
            const k2 = (u * u + v * v + w * w) / radiusSq
            if (k2 >= 1) continue
            const envelope = (1 - k2) * (1 - k2) * magnitude
            const across = dirX * w - dirZ * u,
              along = dirX * u + dirZ * w
            const spin = wave * 1.41
            const wake = 0.71 - across * spin
            const side = spin * (along + 0.38)
            this.vx[k] += (dirX * wake - dirZ * side) * envelope
            this.vz[k] += (dirZ * wake + dirX * side) * envelope
            this.vy[k] += v * envelope * 0.36
          }
    }
  }
  // A row spans the tank along X. Its 40 cells share the same ambient
  // drift and the same Y/Z jet offsets. Keep double precision until the
  // last jet and heater have contributed, just like the scalar solver.
  private rowX = new Float64Array(NX)
  private rowY = new Float64Array(NX)
  private rowZ = new Float64Array(NX)
  private ambientY = new Float64Array(PLANE)
  private ambientZ = new Float64Array(PLANE)

  private circulation(base: number, swell: number) {
    const { rowX, rowY, rowZ, ambientY, ambientZ, blocked, vx, vy, vz } = this
    for (let k = 0; k < PLANE; k++) {
      const x = X(k),
        y = Y(k)
      ambientY[k] = 0.06 * Math.sin(x * 0.58 - swell) * Math.sin(y * 0.32)
      ambientZ[k] = 0.16 * Math.cos(x * 0.62 + swell * 0.4 + y * 0.3)
    }
    for (let start = 0; start < N; start += NX) {
      const y = Y(start),
        z = Z(start),
        row = start % PLANE
      const rise = 0.025 * Math.cos(z * 0.82 - swell)
      rowX.fill(
        0.28 * Math.sin(y * 0.54 + z * 0.42 + swell * 0.36) + 0.12 * Math.cos(z * 1.34 + swell + y * 0.79),
      )
      for (let i = 0; i < NX; i++) {
        rowY[i] = ambientY[row + i] + rise
        rowZ[i] = ambientZ[row + i]
      }
      for (const { id, pos, dir, power } of this.jets) {
        const intake = id === 'filter' || id === 'pump' || id === 'bio'
        const amount = (id === 'air' || id === 'bio' ? 1.6 : 3.7) * power
        const b0 = y - pos.y,
          c = z - pos.z
        const ax = 0.15 * Math.cos(swell * 2.9 + b0 * 0.68)
        const by = 0.1 * Math.sin(swell * 2.31 + c)
        const behind = c + 0.64
        for (let i = 0; i < NX; i++) {
          if (blocked[start + i]) continue
          let a = X(i) - pos.x,
            b = b0
          const along = a * dir.x + b * dir.y + c * dir.z
          if (along > -0.7 && along < 18) {
            a += ax
            b += by
            const dist = Math.max(0, a * a + b * b + c * c - along * along)
            const radius = 0.5 + Math.max(along, 0) * 0.155
            if (dist < radius * radius * 7) {
              const mag = (amount * Math.exp(-dist / (radius * radius))) / (1 + 0.18 * Math.max(0, along))
              rowX[i] += dir.x * mag
              rowY[i] += dir.y * mag
              rowZ[i] += dir.z * mag
            }
          }
          if (intake) {
            const lower = b + (id === 'pump' ? 0 : 1.7)
            const d = 1 + a * a + lower * lower + behind * behind
            const mag = (power * 0.94) / (d * Math.sqrt(d))
            rowX[i] -= a * mag
            rowY[i] -= lower * mag
            rowZ[i] -= behind * mag
          }
        }
      }
      for (const heater of this.heaters) {
        const diff = 16 + Math.round(heater.power * 0.1) - this.temperature
        const height = y - heater.y
        if (diff <= 0 || height < -1.62) continue
        for (let i = 0; i < NX; i++) {
          const dx = X(i) - heater.x
          if (Math.abs(dx) > 2.4) continue
          const r2 = dx ** 2 + (z - heater.z - 0.48) ** 2
          rowY[i] += 0.27 * clamp(diff) * Math.exp(-r2 / (0.42 + 0.064 * height)) * heater.scale
        }
      }
      for (let i = 0; i < NX; i++) {
        const k = start + i
        if (blocked[k]) {
          vx[k] = vy[k] = vz[k] = 0
          continue
        }
        vx[k] = rowX[i] * base
        vy[k] = rowY[i] * base
        vz[k] = rowZ[i] * base
      }
    }
  }

  calculate(setup: Setup, time: number, fast = false, swimmers: Swimmer[] = []) {
    if (!fast && time - this.clock < flowInterval) return
    this.clock = time
    const { blocked, walls, vx, vy, vz, delta, pressure, data } = this
    const base = setup.settings.current / 100
    if (!base) {
      // Keep the clock running so bent leaves still settle in still water.
      vx.fill(0)
      vy.fill(0)
      vz.fill(0)
      pressure.fill(0)
      data.fill(128)
      for (let i = 3; i < data.length; i += 4) data[i] = 255
      this.revision++
      return
    }
    this.circulation(base, time * 0.63)
    this.wakes(swimmers, base)
    // Pressure projection with no-through-flow tank and obstacle boundaries.
    for (let k = 0; k < N; k++) {
      if (blocked[k]) continue
      const w = walls[k]
      delta[k] =
        -0.5 *
        ((w & 2 ? 0 : vx[k + 1]) -
          (w & 1 ? 0 : vx[k - 1]) +
          (w & 8 ? 0 : vy[k + NX]) -
          (w & 4 ? 0 : vy[k - NX]) +
          (w & 32 ? 0 : vz[k + PLANE]) -
          (w & 16 ? 0 : vz[k - PLANE]))
    }
    for (let iter = 0; iter < (fast ? 13 : 5); iter++) {
      for (let k = 0; k < N; k++) {
        if (blocked[k]) continue
        const w = walls[k],
          p = pressure[k]
        pressure[k] =
          (delta[k] +
            (w & 1 ? p : pressure[k - 1]) +
            (w & 2 ? p : pressure[k + 1]) +
            (w & 4 ? p : pressure[k - NX]) +
            (w & 8 ? p : pressure[k + NX]) +
            (w & 16 ? p : pressure[k - PLANE]) +
            (w & 32 ? p : pressure[k + PLANE])) /
          6
      }
    }
    for (let k = 0; k < N; k++) {
      const w = walls[k]
      if (!blocked[k]) {
        vx[k] = w & 3 ? 0 : vx[k] - 0.5 * (pressure[k + 1] - pressure[k - 1])
        vy[k] = w & 12 ? 0 : vy[k] - 0.5 * (pressure[k + NX] - pressure[k - NX])
        vz[k] = w & 48 ? 0 : vz[k] - 0.5 * (pressure[k + PLANE] - pressure[k - PLANE])
      }
      data[4 * k] = clamp(Math.round(vx[k] * 42 + 128), 0, 255)
      data[4 * k + 1] = clamp(Math.round(vy[k] * 42 + 128), 0, 255)
      data[4 * k + 2] = clamp(Math.round(vz[k] * 42 + 128), 0, 255)
      data[4 * k + 3] = 255
    }
    this.revision++
  }

  at(p: Vector3, out: Vector3) {
    const x = clamp((p.x + EDGE) / dx - 0.5, 0, NX - 1.001),
      y = clamp(p.y / dy - 0.5, 0, NY - 1.001),
      z = clamp((p.z - BACK) / dz - 0.5, 0, NZ - 1.001)
    const i = x | 0,
      j = y | 0,
      k = z | 0
    const s = x - i,
      t = y - j,
      r = z - k
    const n = cell(i, j, k)
    let a = 0,
      b = 0,
      c = 0
    for (let m = 0; m < 8; m++) {
      const idx = n + (m & 1) + (m & 2 ? NX : 0) + (m & 4 ? PLANE : 0)
      const w = (m & 1 ? s : 1 - s) * (m & 2 ? t : 1 - t) * (m & 4 ? r : 1 - r)
      a += this.vx[idx] * w
      b += this.vy[idx] * w
      c += this.vz[idx] * w
    }
    return out.set(a, b, c)
  }
}
