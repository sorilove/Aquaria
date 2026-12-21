import { BACK, EDGE, FRONT, clamp, mix, type Item } from './catalog.ts'
import { Vector3 } from 'three'
import { Footprints } from './footprints.ts'

export interface OxygenSite {
  point: Vector3
  axis: Vector3
  phase: number
  radius: number
  bend: number
  sway: number
  gain: number
}

// Midrib sites have no edge roll. Evaluate just their centre at release,
// using the same field, clock and length constraint as the leaf shader.
export function liftedPearl(
  site: OxygenSite,
  velocity: Vector3,
  clock: number,
  strength: number,
  seconds: number,
) {
  const { point, axis, bend, sway } = site
  const phase = clock - point.y * 0.53 + point.x * 0.56 + point.z * 0.42
  const d = velocity.clone().multiplyScalar(0.81)
  d.x +=
    strength *
    (Math.sin(phase) * 0.38 +
      Math.sin(phase * 1.6708 + sway) * 0.137 +
      0.076 * Math.sin(point.z + seconds * 0.31))
  d.z += strength * (Math.cos(phase * 0.73) * 0.26 + 0.068 * Math.sin(phase * 1.49 + sway))
  d.multiplyScalar(bend / Math.sqrt(1 + d.lengthSq() * 0.38))
  d.y = d.y * 0.147 - (d.x * d.x + d.z * d.z) * 0.098
  const flutter = strength * 0.12 * Math.sin(phase * 2.23 + sway) * bend * 0.21
  d.x += flutter
  d.z += flutter * 0.68
  const bent = axis.clone().add(d)
  const length = Math.sqrt((axis.lengthSq() + 0.0001) / (bent.lengthSq() + 0.0001))
  d.addScaledVector(bent, (length - 1) * 0.66)
  return point.clone().addScaledVector(d, site.gain)
}

// Mean height of the intertwined runners, in the planting's own space.
// A scalloped, feathered margin lets neighbouring patches grow into one
// another. Use the same crown for the leaves, contact shade and grazers.
export function cubaHeight(x: number, z: number, uid: number) {
  const p = uid * 2.399963
  const edge =
    1 -
    0.93 * x * x -
    2.18 * z * z +
    0.15 * Math.sin(6 * x + p) * Math.cos(9 * z - p) +
    0.072 * Math.sin(13 * x - 12 * z + p)
  const t = clamp((edge + 0.16) / 0.86)
  const swell = 0.021 * Math.sin(6.3 * x - 3.7 * z + p) + 0.014 * Math.cos(11 * z + 4.3 * x - p)
  return t * t * (3 - 2 * t) * (0.138 + swell)
}

// Cache the inverse transform on an edit, never in the per-animal loop.
export function cubaBed(item: Item) {
  const { x, z, scale, angle, uid, y } = item
  const a = (angle * Math.PI) / 180
  const c = Math.cos(a) / scale,
    s = Math.sin(a) / scale
  const radius = 1.27 * scale
  return (worldX: number, worldZ: number) => {
    const dx = worldX - x,
      dz = worldZ - z
    if (Math.abs(dx) > radius || Math.abs(dz) > radius) return 0
    const h = cubaHeight(c * dx - s * dz, s * dx + c * dz, uid)
    return (h + 0.028 * clamp(h / 0.04)) * scale * (1 - clamp(y / 0.12))
  }
}

// One height sample per few millimetres. Movement, individual feet and
// shadows all use this field. Overlapping mats share the higher surface.
export const carpetRange = 0.5
export class Carpet {
  readonly width = 640
  readonly height = 286
  readonly heights = new Uint8Array(this.width * this.height)
  private sx = this.width / (EDGE * 2)
  private sz = this.height / (FRONT - BACK)
  private patches = new Footprints()
  private active = false
  revision = 0

  build(items: Item[]) {
    const mats = items.filter((it) => it.id === 'cuba' && it.y < 0.12)
    const area = this.patches.changed(mats, (it) => it.scale * 1.27)
    if (!area) return false
    this.active = mats.length > 0
    const left = Math.max(0, Math.floor((area.left + EDGE) * this.sx))
    const back = Math.max(0, Math.floor((area.back - BACK) * this.sz))
    const right = Math.min(this.width, Math.ceil((area.right + EDGE) * this.sx))
    const front = Math.min(this.height, Math.ceil((area.front - BACK) * this.sz))
    for (let j = back; j < front; j++) this.heights.fill(0, j * this.width + left, j * this.width + right)
    for (const it of mats) {
      const r = 1.27 * it.scale
      const x0 = Math.max(left, Math.floor((it.x - r + EDGE) * this.sx))
      const z0 = Math.max(back, Math.floor((it.z - r - BACK) * this.sz))
      const x1 = Math.min(right, Math.ceil((it.x + r + EDGE) * this.sx))
      const z1 = Math.min(front, Math.ceil((it.z + r - BACK) * this.sz))
      if (x1 <= x0 || z1 <= z0) continue
      const sample = cubaBed(it)
      for (let j = z0; j < z1; j++)
        for (let i = x0; i < x1; i++) {
          const k = j * this.width + i
          const h = sample((i + 0.5) / this.sx - EDGE, (j + 0.5) / this.sz + BACK)
          this.heights[k] = Math.max(this.heights[k], Math.round((h * 255) / carpetRange))
        }
    }
    this.revision++
    return true
  }

  at(x: number, z: number) {
    if (!this.active) return 0
    // Match linear texture filtering, including clamp-to-edge at the glass.
    const u = clamp((x + EDGE) * this.sx - 0.5, 0, this.width - 1)
    const v = clamp((z - BACK) * this.sz - 0.5, 0, this.height - 1)
    const l = Math.floor(u),
      t = Math.floor(v)
    const a = t * this.width + l,
      b = t * this.width + Math.ceil(u)
    const dz = (Math.ceil(v) - t) * this.width
    const h = this.heights
    return (mix(mix(h[a], h[b], u - l), mix(h[a + dz], h[b + dz], u - l), v - t) * carpetRange) / 255
  }
}
