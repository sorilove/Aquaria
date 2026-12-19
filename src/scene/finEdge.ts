import type { Texture } from 'three'
import { kinds, mix } from '../world/catalog.ts'
import type { Kind } from '../world/catalog.ts'
import type { Surface } from './geometry.ts'

// Only pigment and transmission depend on the atlas at render time. Trace
// the half-coverage contour once at full resolution. A change in viewing
// angle, mip level, or illumination can no longer punch a hole in a ray.
export type FinMask = (u: number, v: number) => boolean
const masks = new WeakMap<Texture, Map<Kind, FinMask>>()
export function finMask(texture: Texture, kind: Kind) {
  let pool = masks.get(texture)
  if (!pool) masks.set(texture, (pool = new Map()))
  const known = pool.get(kind)
  if (known) return known
  const [left, top, width, height] = kinds[kind].crop
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('지느러미 윤곽을 읽을 수 없습니다.')
  const image = texture.image as HTMLImageElement
  const w = image.width,
    h = image.height
  ctx.drawImage(image, -left, -top)
  const { data } = ctx.getImageData(0, 0, width, height)
  // Pad by the filter radius. Smoothly varying alpha is needed at the
  // shallow angles of the last few rays on a fork or a sail.
  const stride = width + 6
  const alpha = new Uint8Array(stride * (height + 6))
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) alpha[(y + 3) * stride + 3 + x] = data[4 * (y * width + x) + 3]
  canvas.width = canvas.height = 1
  // Band-limit source speckles and sub-texel notches before finding the
  // contour. The atlas itself retains the original scale and ray detail.
  const tmp = new Uint8Array(alpha.length)
  function filter(from: Uint8Array, to: Uint8Array, step: number) {
    for (let i = step * 3; i < from.length - step * 3; i++) {
      to[i] =
        ((6 * from[i] +
          4 * (from[i - step] + from[i + step]) +
          3 * (from[i - 2 * step] + from[i + 2 * step]) +
          (from[i - 3 * step] + from[i + 3 * step]) +
          11) /
          22) |
        0
    }
  }
  filter(alpha, tmp, 1)
  filter(tmp, alpha, stride)
  const mask: FinMask = (u, v) => {
    const x = u * w - left + 2.5,
      y = (1 - v) * h - top + 2.5
    if (x < 2 || y < 2 || x >= width + 3 || y >= height + 3) return false
    const xi = Math.floor(x),
      yi = Math.floor(y),
      p = yi * stride + xi
    const a = mix(alpha[p], alpha[p + 1], x - xi)
    const b = mix(alpha[p + stride], alpha[p + stride + 1], x - xi)
    return mix(a, b, y - yi) >= 115
  }
  pool.set(kind, mask)
  return mask
}

// Build a pair of continuous faces and sew the perimeter to BOTH of them.
// A free strip drawn over a thin sheet can float when the sheet is seen
// nearly edge on. Here every wall vertex belongs to the adjacent face.
// The two lobes of a double tail share the fork, an intentional 3-way edge.
function shell(body: Surface, frames: number[], first: number, triangles: number[], fanSide: number) {
  const { points, uv, flex, faces, colors } = body
  const n = points.length / 3
  const pair = new Int32Array(n).fill(-1)
  const walls = new Map<number, number>()
  let next = first
  for (const i of triangles) pair[i] = 0
  for (let i = first; i < n; i++) if (pair[i] === 0) pair[i] = next++
  // Compact away the transparent part of the original rectangular grid.
  const data = [points, uv, flex, frames, colors]
  const stride = [3, 2, 4, 4, 3]
  for (let k = 0; k < data.length; k++) {
    const a = data[k],
      m = stride[k]
    for (let i = first; i < n; i++) {
      if (pair[i] < 0 || pair[i] === i) continue
      for (let j = 0; j < m; j++) a[pair[i] * m + j] = a[i * m + j]
    }
    a.length = next * m
    for (let j = m * next - 1; j >= first * m; j -= m) {
      const out = first * m + 2 * (j + 1 - first * m)
      for (let l = 0; l < m; l++) {
        const val = a[j - l]
        a[out - l - 1] = a[out - l - 1 - m] = val
      }
    }
  }
  const support: number[] = Array((next - first) * 6).fill(0)
  for (let i = first; i < n; i++) {
    if (pair[i] < 0) continue
    const j = (pair[i] = first + 2 * (pair[i] - first))
    const free = fanSide ? frames[j * 4 + 3] : Math.min(1, Math.abs(flex[4 * j + 1]) * 5 + frames[j * 4])
    const base = Math.max(0, 1 - free / 0.43)
    const radius = fanSide ? 0.0024 - 0.00078 * free + 0.0056 * base * base : 0.00255 - 0.00082 * free
    support[(j - first) * 3 + 2] = radius
    support[(j - first) * 3 + 5] = -radius
    points[3 * j + 2] += radius
    points[3 * (j + 1) + 2] -= radius
  }
  const count = next * 2 - first
  function edge(a: number, b: number) {
    const key = Math.min(a, b) * count + Math.max(a, b)
    if (!walls.has(key)) walls.set(key, a * count + b)
    else walls.set(key, -1)
  }
  for (let i = 0; i < triangles.length; i += 3) {
    const a = pair[triangles[i]]
    const b = pair[triangles[i + (fanSide < 0 ? 2 : 1)]]
    const c = pair[triangles[i + (fanSide < 0 ? 1 : 2)]]
    faces.push(a, b, c, a + 1, c + 1, b + 1)
    edge(a, b)
    edge(b, c)
    edge(c, a)
  }
  for (const key of walls.values()) {
    if (key < 0) continue
    const a = Math.floor(key / count),
      b = key % count
    // Accumulate the outward direction of the boundary in the undeformed
    // fin plane. It also supports a narrow ray when the entire fish is far
    // enough away to occupy only a few dozen samples.
    const x = points[3 * b + 1] - points[3 * a + 1],
      y = points[3 * a] - points[3 * b]
    for (const j of [a, b]) {
      const p = (j - first) * 3
      support[p] += x
      support[p + 1] += y
    }
  }
  for (let i = 0; i < support.length; i += 6) {
    const d = Math.hypot(support[i], support[i + 1])
    if (d < 1e-8) continue
    support[i + 3] = support[i] /= d
    support[i + 4] = support[i + 1] /= d
  }
  // Roll a double tail's outer edge through a semicircle. Each section
  // reuses the original ray's atlas coordinates and all animation weights.
  // Share the bevel at adjacent faces, including ends of a partial strip.
  const rounded = new Map<number, number[]>()
  function perimeter(i: number) {
    if (fanSide || frames[i * 4] < 0.47 || !frames[i * 4 + 2]) return [i, i + 1]
    const prev = rounded.get(i)
    if (prev) return prev
    const arc = [i],
      s = (i - first) * 3
    for (let step = 1; step <= 2; step++) {
      const at = points.length / 3
      arc.splice(step, 0, at, at + 1)
      const r = support[s + 2] * Math.cos((step * Math.PI) / 5)
      for (const sign of [1, -1]) {
        points.push(points[3 * i], points[3 * i + 1], points[3 * i + 2] - support[s + 2] + sign * r)
        colors.push(colors[3 * i], colors[3 * i + 1], colors[3 * i + 2])
        uv.push(uv[2 * i], uv[2 * i + 1])
        for (const a of [flex, frames]) for (let j = 0; j < 4; j++) a.push(a[4 * i + j])
        support.push((step + 1) * support[s], (step + 1) * support[s + 1], sign * r)
      }
    }
    arc.push(i + 1)
    rounded.set(i, arc)
    return arc
  }
  for (const key of walls.values())
    if (key >= 0) {
      const a = perimeter(Math.floor(key / count)),
        b = perimeter(key % count)
      let i = 0,
        j = 0
      while (i + 1 < a.length || j + 1 < b.length) {
        if ((i + 1) * (b.length - 1) <= (j + 1) * (a.length - 1) && i + 1 < a.length) {
          faces.push(a[i], a[i + 1], b[j])
          i++
        } else {
          faces.push(a[i], b[j + 1], b[j])
          j++
        }
      }
    }
  return { first, support: new Float32Array(support) }
}

export function edgeOfFin(body: Surface, frames: number[], first: number, mask: FinMask) {
  const { faces, points, uv, flex, colors } = body
  const start = faces[first]
  const grid = faces.splice(first)
  const n = points.length / 3
  const inside: boolean[] = []
  const anchor = (i: number) => flex[i * 4 + 1] === 0 && flex[i * 4 + 2] === 0
  const at = (i: number) => mask(uv[i * 2], uv[i * 2 + 1])
  for (let i = start; i < n; i++) inside[i] = anchor(i) || at(i)
  function combine(a: number, b: number, t: number, tex = t) {
    const index = points.length / 3
    function add(data: number[], m: number, q = t) {
      for (let c = 0; c < m; c++) data.push(mix(data[a * m + c], data[b * m + c], q))
    }
    add(points, 3)
    add(colors, 3)
    add(frames, 4)
    add(flex, 4)
    add(uv, 2, tex)
    return index
  }
  // Subdivide only where the outline crosses the grid. Split an edge
  // identically on both incident triangles, including at the caudal hinge.
  function refine(triangles: number[]) {
    const count = points.length / 3,
      splits = new Map<number, number>()
    const key = (a: number, b: number) => Math.min(a, b) * count + Math.max(a, b)
    function crosses(a: number, b: number) {
      if (inside[a] !== inside[b]) return true
      if (anchor(a) && anchor(b)) return false
      return inside[a] !== mask((uv[2 * a] + uv[2 * b]) * 0.5, (uv[2 * a + 1] + uv[2 * b + 1]) * 0.5)
    }
    function divide(a: number, b: number) {
      const id = key(a, b)
      if (splits.has(id)) return
      const d = (points[3 * a] - points[3 * b]) ** 2 + (points[3 * a + 1] - points[3 * b + 1]) ** 2
      if (d < 0.0053 ** 2) return
      const mid = combine(a, b, 0.5)
      inside[mid] = anchor(mid) || at(mid)
      splits.set(id, mid)
    }
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i],
        b = triangles[i + 1],
        c = triangles[i + 2]
      if (crosses(a, b) || crosses(b, c) || crosses(c, a)) {
        divide(a, b)
        divide(b, c)
        divide(c, a)
      }
    }
    const refined: number[] = []
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i],
        b = triangles[i + 1],
        c = triangles[i + 2]
      const ab = splits.get(key(a, b)),
        bc = splits.get(key(b, c)),
        ca = splits.get(key(c, a))
      if (ab && bc && ca) refined.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
      else if (ab && bc) refined.push(a, ab, c, ab, b, bc, ab, bc, c)
      else if (bc && ca) refined.push(b, bc, a, bc, c, ca, bc, ca, a)
      else if (ca && ab) refined.push(c, ca, b, ca, a, ab, ca, ab, b)
      else if (ab) refined.push(a, ab, c, ab, b, c)
      else if (bc) refined.push(b, bc, a, bc, c, a)
      else if (ca) refined.push(c, ca, b, ca, a, b)
      else refined.push(a, b, c)
    }
    return refined
  }
  const contourGrid = refine(refine(grid))
  const scale = points.length / 3
  const out: number[] = []
  const contour = new Map<number, number>()
  function rim(a: number, b: number) {
    // From inside to outside. Keep the UV a little way into the coloured
    // region; the coordinate on the actual mesh stays at the exact crossing.
    const key = a * scale + b
    const found = contour.get(key)
    if (found !== undefined) return found
    const u = uv[2 * a],
      v = uv[2 * a + 1]
    const du = uv[2 * b] - u,
      dv = uv[2 * b + 1] - v
    let s = 0,
      t = 1
    for (let j = 0; j < 8; j++) {
      const q = (s + t) / 2
      if (mask(u + du * q, v + dv * q)) s = q
      else t = q
    }
    const i = combine(a, b, (s + t) * 0.5, Math.max(0, s - 0.19))
    contour.set(key, i)
    return i
  }
  function cut(a: number, b: number, c: number) {
    if (inside[a] && inside[b] && inside[c]) {
      out.push(a, b, c)
      return
    }
    if (!inside[a] && !inside[b] && !inside[c]) return
    // Rotate the triangle until a is inside and b is outside.
    if (inside[b] && !inside[c]) [a, b, c] = [b, c, a]
    else if (inside[c] && !inside[a]) [a, b, c] = [c, a, b]
    const u = rim(a, b)
    if (inside[c]) {
      const v = rim(c, b)
      out.push(a, u, c, c, u, v)
    } else out.push(a, u, rim(a, c))
  }
  for (let i = 0; i < contourGrid.length; i += 3) cut(contourGrid[i], contourGrid[i + 1], contourGrid[i + 2])
  // Pigment cutouts can contain single specks from neighbouring silhouettes.
  // Each membrane must have a physical path back to the flesh.
  const parent = Int32Array.from({ length: points.length / 3 }, (_, i) => i)
  function root(i: number) {
    while (i !== parent[i]) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (let i = 0; i < out.length; i += 3) {
    const a = root(out[i])
    parent[root(out[i + 1])] = a
    parent[root(out[i + 2])] = a
  }
  const attached = new Set<number>()
  for (let i = start; i < n; i++) if (anchor(i)) attached.add(root(i))
  let count = 0
  for (let i = 0; i < out.length; i += 3)
    if (attached.has(root(out[i]))) {
      out[count++] = out[i]
      out[count++] = out[i + 1]
      out[count++] = out[i + 2]
    }
  out.length = count
  return shell(body, frames, start, out, 0)
}

export function edgeOfFan(body: Surface, frames: number[], first: number, cols: number, rows: number) {
  const triangles = body.faces.splice(body.faces.length - 6 * rows * cols)
  return shell(body, frames, first, triangles, Math.sign(body.flex[first * 4 + 1]))
}
