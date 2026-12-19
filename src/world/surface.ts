import { BACK, EDGE, FRONT, WATER, clamp } from './catalog.ts'
import type { Outlet } from './flow.ts'
import type { Animal } from './life.ts'

// Heights in tank units, +Z towards the front pane. Equal cell spacing in
// X and Z keeps the wavefront circular at every canvas aspect ratio.
export const cols = 320,
  rows = 144
const step = 1 / 72,
  dx = (2 * EDGE) / (cols - 1),
  dz = (FRONT - BACK) / (rows - 1)
const c = 3.31
const kx = ((step * c) / dx) ** 2,
  kz = ((step * c) / dz) ** 2
const cells = cols * rows

export class SurfaceWaves {
  height = new Float32Array(cells)
  private speed = new Float32Array(cells)
  private debt = 0
  private time = 0
  revision = 0
  private awake = false
  /** A small depression with a displaced rim. Zero net impulse prevents
   * the mean water level from drifting when a diffuser runs for hours. */
  disturb(x: number, z: number, strength: number, radius = 0.24) {
    if (!Number.isFinite(x + z + strength + radius) || !strength || radius <= 0) return
    const u = (x + EDGE) / dx,
      v = (z - BACK) / dz
    const i0 = Math.max(0, Math.floor(u - radius / dx)),
      i1 = Math.min(cols - 1, Math.ceil(u + radius / dx))
    const j0 = Math.max(0, Math.floor(v - radius / dz)),
      j1 = Math.min(rows - 1, Math.ceil(v + radius / dz))
    const rr = 1 / (radius * radius)
    let displaced = 0,
      rim = 0,
      compression = 0
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = ((i - u) ** 2 * dx * dx + (j - v) ** 2 * dz * dz) * rr
        if (d >= 1) continue
        // Repeated presses at the same spot cannot keep compressing
        // the same parcel. Scale the complete impulse, including its rim.
        const b = j * cols + i
        compression = Math.max(compression, Math.abs(this.height[b]) + 1.5 * Math.abs(this.speed[b]))
        displaced += (1 - d) ** 4
        rim += d * (1 - d) ** 2
      }
    if (rim < 1e-6) return
    const impulse = (strength * 0.045) / (1 + (compression / 0.119) ** 2)
    const scale = displaced / rim
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = ((i - u) ** 2 * dx * dx + (j - v) ** 2 * dz * dz) * rr
        if (d < 1) this.speed[j * cols + i] += impulse * (1 - d) ** 2 * (d * scale - (1 - d) ** 2)
      }
    this.awake = true
  }

  advance(dt: number, jets: Outlet[] = [], animals: Animal[] = [], power = 1) {
    this.debt += dt
    while (this.debt + 1e-10 >= step) {
      this.debt -= step
      this.time += step
      const t = this.time
      // Pressure from submerged outlets and rising bubble columns.
      if (power > 0)
        for (let n = 0; n < jets.length; n++) {
          const jet = jets[n]
          const air = jet.id === 'bio' || jet.id === 'air'
          const gap = Math.max(0, WATER - jet.pos.y)
          const gain = air ? 0.33 : Math.exp(-gap * 0.58)
          if (gain < 0.036) continue
          const u = jet.pos.x + jet.dir.x * gap * 0.89 + 0.16 * Math.sin(2.7 * t + n)
          const v = jet.pos.z + jet.dir.z * gap * 0.89 + 0.11 * Math.cos(3.15 * t + n * 1.56)
          const beat =
            Math.sin(23.1 * t + n) + 0.64 * Math.sin(17 * t - n * 2) + 0.41 * Math.cos(31 * t + n * 7)
          this.disturb(u, v, beat * jet.power * gain * power * 0.073, air ? 0.59 : 0.43)
        }
      // A near-surface body displaces water at the snout and sheds a
      // travelling pair of ripples as the tail beats from side to side.
      for (const a of animals) {
        const { pos: p, length: l, yaw, velocity, phase } = a
        const depth = WATER - p.y - l * 0.24
        if (depth > 1.3 || l < 0.42) continue
        const speed = Math.min(2, velocity.length())
        const force = Math.exp(-Math.max(0, depth) * 3.2) * speed * l * 0.069
        if (force < 0.001) continue
        const tx = Math.cos(yaw),
          tz = -Math.sin(yaw)
        const tail = a.stroke
        const wiggle = tail ? 0 : 0.12 * Math.sin(phase - 3.9)
        const near = Math.exp(clamp((tail?.tipY ?? 0) * l * 2.7, -1.8, 0.78))
        this.disturb(p.x - tx * l * 0.31, p.z - tz * l * 0.31, -force * 0.43, 0.25 + 0.12 * l)
        this.disturb(
          p.x + (tail?.tipX ?? tx * 0.4 - tz * wiggle) * l,
          p.z + (tail?.tipZ ?? tz * 0.4 + tx * wiggle) * l,
          force * near * (tail?.flick ?? Math.sin(phase)),
          0.22 + 0.093 * l,
        )
      }
      if (!this.awake) continue
      const h = this.height,
        v = this.speed
      // Damped wave equation. Zero normal derivative at the glass, so
      // wave energy reflects back instead of vanishing at the boundary.
      for (let j = 0; j < rows; j++) {
        const first = j * cols
        const up = j ? -cols : 0,
          down = j === rows - 1 ? 0 : cols
        for (let i = 0; i < cols; i++) {
          const b = first + i
          const x = h[i ? b - 1 : b] + h[i === cols - 1 ? b : b + 1] - 2 * h[b]
          const y = h[b + up] + h[b + down] - 2 * h[b]
          v[b] = (v[b] + kx * x + kz * y) * 0.977
        }
      }
      for (let i = 0; i < cells; i++) h[i] = (h[i] + v[i]) * 0.996
      this.revision++
    }
  }
  // Pack slopes as well as height. Linear filtering is available on
  // regular RGBA8 textures even on phones without float render targets.
  encode(data: Uint8Array) {
    const h = this.height
    for (let j = 0; j < rows; j++) {
      const up = j ? -cols : 0,
        down = j === rows - 1 ? 0 : cols
      for (let i = 0; i < cols; i++) {
        const b = j * cols + i
        const x = (h[i === cols - 1 ? b : b + 1] - h[i ? b - 1 : b]) / (2 * dx)
        const z = (h[b + down] - h[b + up]) / (2 * dz)
        data[4 * b] = clamp(Math.round(128 + x * 256), 0, 255)
        data[4 * b + 1] = clamp(Math.round(128 + z * 256), 0, 255)
        data[4 * b + 2] = clamp(Math.round(128 + h[b] * 1024), 0, 255)
        data[4 * b + 3] = clamp(Math.round(Math.abs(this.speed[b]) * 4100), 0, 255)
      }
    }
  }
}
