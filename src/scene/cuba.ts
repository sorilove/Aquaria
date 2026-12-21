import * as T from 'three'
import { cubaHeight } from '../world/cuba.ts'
import { clamp, type Rand } from '../world/catalog.ts'
import { tau, v, type Four, type Surface } from './geometry.ts'

// Estimate how much sky reaches each blade through the layers above it.
// Stamp the centres into a temporary canopy when the patch is created.
// In particular, a new shoot can shade one end of an older leaf beneath it.
const stride = 192
function cell(x: number, z: number) {
  return Math.floor(x * 64 + 96) + stride * Math.floor(z * 64 + 80)
}
function canopyShade(g: Surface, top: Float32Array) {
  const p = g.points,
    c = g.colors
  for (let i = 0; i < p.length; i += 3) {
    const centre = cell(p[i], p[i + 2]),
      y = p[i + 1]
    let cover = 0
    for (let dz = -2; dz <= 2; dz += 2)
      for (let dx = -2; dx <= 2; dx += 2) cover += clamp((top[centre + dz * stride + dx] - y - 0.004) * 18)
    const visibility = 1 / (1 + 0.29 * cover)
    c[i] *= visibility * (0.8 + 0.2 * visibility)
    c[i + 1] *= visibility
    c[i + 2] *= 0.74 * visibility + 0.26
  }
}

// Micranthemum callitrichoides 'Cuba'. The trailing stem roots at its
// nodes. Adjacent pairs turn through nearly a right angle, with smaller,
// more upright blades on the newest growth.
export function cuba(
  g: Surface,
  uid: number,
  r: Rand,
  anchor: (...data: Four) => void,
  tag: (...data: Four) => void,
  bead: (vertex: number, radius: number, offset: number) => void,
) {
  const color = new T.Color(),
    green = new T.Color()
  const axis = v(),
    across = v(),
    up = v(),
    point = v()
  const top = new Float32Array(stride * 160)
  const shoots = 207
  for (let i = 0; i < shoots; i++) {
    // Distribute the crowns first and trace each winding stem back to its
    // buried end. Leave a few isolated outrunners beyond the dense centre.
    const a = i * 2.399963 + r(-0.058, 0.058)
    const d = Math.sqrt((i + r()) / shoots)
    const x = 1.04 * d * Math.cos(a) + r(-0.037, 0.037)
    const z = 0.66 * d * Math.sin(a) + r(-0.039, 0.039)
    const direction = d > 0.76 ? a + r(-0.96, 0.96) : r(0, tau)
    const dx = Math.cos(direction),
      dz = Math.sin(direction)
    const phase = r(0, tau),
      phyllotaxis = r(0, Math.PI)
    const spacing = r(0.023, 0.047),
      count = Math.floor(r(5, 8))
    const rise = r(0.74, 1.17),
      hue = r(0.249, 0.297),
      size = r(0.85, 1.12)
    const nodes: { site: T.Vector3; bend: number; h: number }[] = []
    for (let j = 0; j <= count; j++) {
      const t = j / count,
        back = (count - j) * spacing
      const curl = 0.033 * Math.sin(6.3 * t + phase)
      const px = x - back * dx + curl * dz,
        pz = z - back * dz - curl * dx
      const h = cubaHeight(px, pz, uid)
      const y = j === 0 ? -0.032 : 0.011 + (0.012 + h * rise) * t ** 1.36
      const bend = clamp(y - 0.023) * 0.181
      nodes.push({ site: v(px, y, pz), bend, h })
    }

    // A separate sand sample per ring keeps even the ground-hugging
    // internodes attached when the whole patch moves over a bank.
    g.grid(5, count, (u, t) => {
      const j = Math.round(t * count)
      const { site, bend } = nodes[j]
      if (u === 0) {
        axis.subVectors(nodes[Math.min(count, j + 1)].site, nodes[Math.max(0, j - 1)].site).normalize()
        across.set(-dz, 0, dx)
        up.crossVectors(axis, across).normalize()
        across.crossVectors(up, axis)
      }
      const rad = 0.0043 * size * (1 - 0.39 * t)
      point
        .copy(site)
        .addScaledVector(across, rad * Math.cos(tau * u))
        .addScaledVector(up, rad * Math.sin(tau * u))
      color.setRGB(0.093, 0.217, 0.046).multiplyScalar(0.22 + 0.76 * t)
      g.vertex(point.x, point.y, point.z, 0, 0, color, [bend, phase, 0.81, 0.12])
      if (u === 1) anchor(site.x, 0, site.z, 0.66)
    })

    for (let j = 1; j <= count; j++) {
      const { site, h, bend } = nodes[j]
      const t = j / count
      const bud = j === count
      const facing = phyllotaxis + j * 1.56 + r(-0.28, 0.28)
      const light = clamp((site.y + 0.043) / (h + 0.062))
      const leafLength = r(0.058, 0.083) * size * (bud ? 0.71 : 1)
      for (let side = 0; side < 2; side++) {
        const heading = facing + side * Math.PI + r(-0.19, 0.19)
        const tilt = r(0.09, 0.62) + (bud ? 0.44 : 0) - 0.16 * (1 - t)
        const len = leafLength * r(0.87, 1.09)
        const half = len * r(0.36, 0.466)
        const roll = r(-0.42, 0.42),
          cup = r(0.065, 0.215),
          arch = r(0.046, 0.167)
        const seed = r(),
          skew = r(-0.082, 0.082)
        axis.set(Math.cos(heading) * Math.cos(tilt), Math.sin(tilt), Math.sin(heading) * Math.cos(tilt))
        across.set(-Math.sin(heading), 0, Math.cos(heading)).applyAxisAngle(axis, roll)
        up.crossVectors(across, axis)
        green.setHSL(
          hue + r(-0.016, 0.012) - 0.01 * t,
          r(0.49, 0.72),
          r(0.319, 0.428) + (bud ? 0.033 : 0),
          T.SRGBColorSpace,
        )
        green.multiplyScalar(0.28 + 0.8 * light * light)
        const first = g.points.length / 3
        g.grid(2, 4, (u, row) => {
          const s = 2 * u - 1
          // A curved envelope just outside the oval. The analytic edge is
          // shared with the picker, including in very close dive views.
          const f = 0.5 - 0.5 * Math.cos(row * Math.PI)
          const radius = s * (row === 0.5 ? 1.048 : row === 0 || row === 1 ? 0.305 : 0.92)
          const w = radius * (0.716 + 0.534 * f)
          const bow = 4 * f * (1 - f)
          point
            .copy(site)
            .addScaledVector(axis, len * f)
            .addScaledVector(across, half * (w + skew * bow))
            .addScaledVector(up, len * arch * bow + half * (w * w * cup + w * skew * f))
          color.copy(green).multiplyScalar(0.39 + 0.62 * f + 0.21 * bow + 0.071 * w)
          g.vertex(point.x, point.y, point.z, -5 + radius, f, color, [
            bend + len * 0.16 * f * f,
            phase,
            0.81,
            0.12,
          ])
          tag(radius, f, seed, 5)
          if (!s && row === 0.5) {
            const k = cell(point.x, point.z)
            for (let dz = -1; dz <= 1; dz++)
              for (let dx = -1; dx <= 1; dx++) {
                const n = k + dz * stride + dx
                top[n] = Math.max(top[n], point.y)
              }
          }
        })
        if (t > 0.65 && r() < 0.038) bead(first + (r() < 0.5 ? 7 : 10), len * r(0.048, 0.175), 0.76)
      }
      anchor(site.x, 0, site.z, 0.66)
    }
  }
  canopyShade(g, top)
}
