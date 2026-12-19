import * as T from 'three'
import { mix } from '../world/catalog.ts'

export type V3 = [number, number, number]
export type Four = [number, number, number, number]
export const tau = Math.PI * 2
const none: Four = [0, 0, 0, 0]
const white = new T.Color(1, 1, 1)
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)

// Procedural surfaces have densely packed xyz floats with a single index.
// Accumulate the same area-weighted face normals directly in that layout.
// Keep the order of the sums so the two sides of a joined fin agree.
function smoothNormals(p: Float32Array, faces: number[]) {
  const n = new Float32Array(p.length)
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] * 3,
      b = faces[i + 1] * 3,
      c = faces[i + 2] * 3
    const cx = p[c] - p[b],
      cy = p[c + 1] - p[b + 1],
      cz = p[c + 2] - p[b + 2]
    const ax = p[a] - p[b],
      ay = p[a + 1] - p[b + 1],
      az = p[a + 2] - p[b + 2]
    const x = cy * az - cz * ay,
      y = cz * ax - cx * az,
      z = cx * ay - cy * ax
    n[a] += x
    n[a + 1] += y
    n[a + 2] += z
    n[b] += x
    n[b + 1] += y
    n[b + 2] += z
    n[c] += x
    n[c + 1] += y
    n[c + 2] += z
  }
  for (let i = 0; i < n.length; i += 3) {
    const x = n[i],
      y = n[i + 1],
      z = n[i + 2]
    const inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    n[i] = x * inv
    n[i + 1] = y * inv
    n[i + 2] = z * inv
  }
  return new T.BufferAttribute(n, 3)
}

export class Surface {
  primitiveUV = true
  curveSamples?: number
  points: number[] = []
  colors: number[] = []
  uv: number[] = []
  flex: number[] = []
  faces: number[] = []
  vertex(x: number, y: number, z: number, u: number, v: number, tint: T.Color = white, flex: Four = none) {
    this.points.push(x, y, z)
    this.colors.push(tint.r, tint.g, tint.b)
    this.uv.push(u, v)
    this.flex.push(flex[0], flex[1], flex[2], flex[3])
  }
  grid(cols: number, rows: number, emit: (u: number, v: number) => void, flip = false, wrap = false) {
    const start = this.points.length / 3
    const stride = wrap ? cols : cols + 1
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < stride; j++) {
        emit(j / cols, i / rows)
        if (i && (j || wrap)) {
          const b = start + (i - 1) * stride + j,
            a = j ? b - 1 : b + stride - 1,
            c = a + stride,
            d = b + stride
          if (flip) this.faces.push(a, c, b, b, c, d)
          else this.faces.push(a, b, c, b, d, c)
        }
      }
  }
  // Sweep an elliptical section around a spine. Transport the frame along
  // the curve to avoid twisting texture coordinates around tight bends.
  tube(
    path: V3[],
    radii: number[] | number,
    col: T.Color,
    steps = 12,
    sides = 7,
    stretch = 1,
    end?: T.Color,
    wobble = 0,
    anim?: (t: number) => Four,
    sealed = false,
  ) {
    const start = this.points.length / 3
    const spine = new T.CatmullRomCurve3(path.map((p) => v(...p)))
    if (this.curveSamples) spine.arcLengthDivisions = this.curveSamples
    const { normals, binormals } = spine.computeFrenetFrames(steps, false)
    const tint = col.clone()
    const pt = v(),
      centre = v()
    let rad = 0
    this.grid(
      sides,
      steps,
      (u, t) => {
        const j = Math.round(t * steps)
        const angle = u * tau
        // Every vertex around a ring shares its centre, radius and tint.
        if (!u) {
          spine.getPointAt(t, centre)
          const i = Array.isArray(radii) ? t * (radii.length - 1) : 0
          rad = typeof radii === 'number' ? radii : mix(radii[i | 0], radii[Math.ceil(i)], i % 1)
          if (end) tint.copy(col).lerp(end, t)
        }
        const width = rad * (1 + wobble * (Math.sin(angle * 5 + 7 * t) + Math.cos(angle * 8 - 5 * t) * 0.5))
        pt.copy(centre)
          .addScaledVector(normals[j], Math.cos(angle) * width)
          .addScaledVector(binormals[j], Math.sin(angle) * width)
        this.vertex(
          pt.x,
          pt.y,
          pt.z,
          this.primitiveUV ? u : 0,
          this.primitiveUV ? t * stretch : 0,
          tint,
          anim?.(t),
        )
      },
      false,
      sealed,
    )
    // On untextured feelers there is no UV seam. Share the normal across
    // the join so the subpixel width correction cannot pull it apart.
    if (sealed) {
      const tip = start + steps * sides
      for (let i = 1; i < sides - 1; i++) {
        this.faces.push(start, start + i + 1, start + i, tip, tip + i, tip + i + 1)
      }
    }
  }
  sphere(p: V3, r: V3, col: T.Color, cols = 12, rows = 8, anim?: Four) {
    this.grid(
      cols,
      rows,
      (u, t) => {
        const a = u * tau,
          b = (t - 0.5) * Math.PI
        this.vertex(
          p[0] + Math.cos(a) * Math.cos(b) * r[0],
          p[1] + Math.sin(b) * r[1],
          p[2] + Math.sin(a) * Math.cos(b) * r[2],
          this.primitiveUV ? u : 0,
          this.primitiveUV ? t : 0,
          col,
          anim,
        )
      },
      true,
    )
  }
  finish(animated = true) {
    const g = new T.BufferGeometry()
    const xyz = new Float32Array(this.points)
    g.setAttribute('position', new T.BufferAttribute(xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    if (animated) g.setAttribute('flex', new T.Float32BufferAttribute(this.flex, 4))
    g.setIndex(this.faces)
    g.setAttribute('normal', smoothNormals(xyz, this.faces))
    g.computeBoundingSphere()
    return g
  }
}

// Non-uniform cubic Hermite interpolation. Each entry gives a station and
// the top, bottom and half-width of the articulated body at that station.
export function section(lines: Four[], x: number): V3 {
  let i = 0
  while (i < lines.length - 2 && x > lines[i + 1][0]) i++
  const a = lines[Math.max(0, i - 1)],
    b = lines[i],
    c = lines[i + 1],
    d = lines[Math.min(i + 2, lines.length - 1)]
  const span = c[0] - b[0]
  const t = Math.min(1, Math.max(0, (x - b[0]) / span))
  const res: V3 = [0, 0, 0]
  for (let j = 1; j <= 3; j++) {
    const m1 = ((c[j] - a[j]) / (c[0] - a[0])) * span
    const m2 = ((d[j] - b[j]) / (d[0] - b[0])) * span
    res[j - 1] = b[j] + t * (m1 + t * (3 * (c[j] - b[j]) - 2 * m1 - m2 + t * (2 * (b[j] - c[j]) + m1 + m2)))
  }
  return res
}
// Use the same vertex deformation and cutout tests in the light's view.
// Hooks that shade the visible surface are absent from the depth shader.
export function depthFor(surface: T.Material) {
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  depth.customProgramCacheKey = () => surface.customProgramCacheKey()
  depth.onBeforeCompile = surface.onBeforeCompile
  surface.addEventListener('dispose', () => depth.dispose())
  return depth
}

export function removeGroup(group: T.Object3D, materials = true) {
  group.removeFromParent()
  const geometries = new Set<T.BufferGeometry>(),
    mats = new Set<T.Material>()
  group.traverse((child) => {
    if (child instanceof T.Mesh || child instanceof T.Points || child instanceof T.Line) {
      if (!child.geometry.userData.shared) geometries.add(child.geometry)
      for (const mat of [child.material].flat()) if (!mat.userData.shared) mats.add(mat)
      if (child instanceof T.InstancedMesh) child.dispose()
    }
  })
  geometries.forEach((g) => g.dispose())
  if (materials) mats.forEach((m) => m.dispose())
}
