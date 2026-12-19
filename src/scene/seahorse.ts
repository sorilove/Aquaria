import { clamp, mix } from '../world/catalog.ts'
import { Surface, tau, section } from './geometry.ts'
import type { V3, Four } from './geometry.ts'
import { horsePath } from './coil.ts'
import { cap, cornea, pixel, sides, tint } from './anatomy.ts'

const spine: Four[] = horsePath.map(([x, y, r], i) => [i, x, y, r])
const honey = tint(0xf4b33f),
  bone = tint(0xffdb81),
  rust = tint(0xb44411)
const tag: Four = [0, 0, 0, -2]

function skull(s: Surface, close: boolean) {
  // Turned lip with a recessed opening, continuous with the tubular snout.
  s.grid(close ? 34 : 16, close ? 16 : 7, (u, t) => {
    const r = 0.0205 * Math.sin(Math.PI * t * 0.72)
    const v = r * Math.cos(tau * u)
    const z = r * Math.sin(tau * u) * 0.84
    const x = -0.302 - 0.006 * Math.sin(t * Math.PI) - 0.272 * v
    const y = 0.24 + 0.936 * v - 0.004 * Math.sin(t * Math.PI)
    const c = tint(0x532207).lerp(bone, clamp((t - 0.232) * 4.3))
    s.vertex(x, y, z, 0, 0, c, [t, 0, 0, -4])
  })
  // The coronet is fluted, with a shallow hollow inside its dentate rim.
  const base = s.points.length / 3
  s.grid(
    close ? 40 : 20,
    close ? 18 : 8,
    (u, t) => {
      const a = tau * u
      const teeth = 0.5 + 0.5 * Math.cos(5 * a + 0.46)
      const taper = 1 - 0.93 * clamp((t - 0.69) / 0.31)
      const r = (0.049 - 0.014 * Math.sin(3.662 * t)) * (0.94 + 0.092 * teeth) * taper
      const x = -0.074 + 0.018 * t + r * Math.cos(a)
      const y = 0.426 + 0.076 * Math.sin(t * 1.96) + teeth * 0.009 * t - 0.014 * (1 - taper)
      const c = rust
        .clone()
        .lerp(honey, clamp(0.28 + 0.49 * t + 0.29 * teeth))
        .lerp(bone, 0.42 * teeth * t)
      s.vertex(x, y, r * 0.797 * Math.sin(a), 0, 0, c, tag)
    },
    true,
  )
  cap(s, base + (close ? 41 * 18 : 21 * 8), close ? 40 : 20)
  for (const side of sides) {
    const xyz: V3 = [-0.14, 0.349, side * 0.041]
    s.sphere(xyz, [0.032, 0.032, 0.021], rust, close ? 22 : 12, close ? 13 : 7, tag)
    const rim: V3[] = []
    for (let i = 0; i <= 20; i++) {
      const a = (tau * i) / 20
      rim.push([
        xyz[0] + 0.025 * Math.cos(a),
        xyz[1] + 0.026 * Math.sin(a),
        side * (0.054 - 0.006 * Math.cos(a)),
      ])
    }
    s.tube(
      rim,
      [0.0034, 0.0046, 0.004, 0.0034],
      honey,
      close ? 33 : 17,
      close ? 8 : 5,
      1,
      bone,
      0.06,
      () => tag,
    )
    cornea(s, [-0.142, 0.349, side * 0.054], [0.024, 0.024, 0.018], [-0.24, 0.11, side], close, [0, 0, side])
    // Raised cheek plate, opercular seam and the small spine above the eye.
    const spine: V3[] = [
      [-0.149, 0.367, side * 0.041],
      [-0.148, 0.389, side * 0.043],
      [-0.143, 0.408, side * 0.05],
    ]
    s.tube(spine, [0.012, 0.009, 0.001], honey, close ? 10 : 6, close ? 9 : 6, 1, bone, 0.05, () => tag)
    s.sphere(
      [-0.068, 0.372, side * 0.043],
      [0.044, 0.039, 0.019],
      tint(0xdd9437),
      close ? 24 : 13,
      close ? 13 : 8,
      [0, 0, side, -3],
    )
    if (close) {
      for (let i = 0; i < 6; i++) {
        const line: V3[] = []
        const d = 0.87 * (i / 5 - 0.5)
        for (let j = 0; j <= 5; j++) {
          const a = (j / 5 - 0.5) * 1.79
          const x = 0.027 * Math.sin(a),
            y = 0.014 * Math.cos(a) + d * 0.054 - 0.011
          line.push([
            -0.067 + x,
            0.372 + y,
            side * (0.042 + 0.021 * Math.sqrt(Math.max(0.0, 1 - (x / 0.044) ** 2 - (y / 0.039) ** 2))),
          ])
        }
        s.tube(line, [0.001, 0.0016, 0.001], i % 2 ? rust : bone, 11, 5, 1, honey, 0.04, () => [
          0,
          0,
          side,
          -3,
        ])
      }
    }
  }
}
export function seahorse(s: Surface, close: boolean) {
  const rows = close ? 338 : 130,
    cols = close ? 48 : 24
  const start = s.points.length / 3
  // Sweep a continuous bony trunk, including the raised bosses. The tail
  // reads its centre and rotation from the same chain as the attachment.
  s.grid(cols, rows, (u, t) => {
    const q = 26 * t,
      [cx, cy, r] = section(spine, q)
    const a = section(spine, q - 0.08),
      b = section(spine, q + 0.08)
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const m = Math.max(0.0001, Math.hypot(dx, dy))
    const angle = tau * u
    const crest = Math.cos(angle),
      across = Math.sin(angle)
    const trunk = clamp((q - 4.88) * 1.36),
      tail = clamp((q - 12.6) * 1.1)
    const plate = tau * (Math.min(q - 5, 8) * 1.39 + Math.max(q - 13, 0) * 2.29)
    const ring = (0.5 + 0.5 * Math.cos(plate + 0.29 * Math.sin(3 * angle + 0.83 * q))) ** 1.62
    const ridge = mix((0.5 + 0.5 * Math.cos(angle * 6)) ** 3, (0.5 + 0.5 * Math.cos(angle * 4)) ** 3, tail)
    const seam = ring * ridge
    const raised = trunk * (0.042 * ring + 0.061 * ridge + 0.068 * seam - 0.037)
    const pores = clamp(1 - Math.abs(q - 1.33)) * (0.5 + 0.5 * Math.cos(q * tau * 3.8)) ** 3
    const width = r * (1 + raised + 0.076 * pores * Math.abs(across) ** 6)
    const tip = trunk * (1 - tail) * clamp((10.2 - q) * 0.5) * Math.max(0, crest) ** 9 * ring
    const off = width * crest + tip * 5.85
    const x = (cx - 298 + (off * dy) / m) / 602
    const y = (311 - cy + (off * dx) / m) / 602
    const z = width * across * (0.00121 + 0.00019 * tail)
    // Pull printed pigment away from the transparent plate edge. The
    // high points protrude beyond the silhouette of that flat reference.
    const tex = r * crest * (0.76 - 0.18 * tail)
    const c = tint(0xffffff).multiplyScalar(0.951 + 0.25 * seam - 0.087 * trunk * (1 - ring))
    pixel(s, x, y, z, cx + (tex * dy) / m, cy - (tex * dx) / m, [t, (cx - 298) / 602, (311 - cy) / 602, 0], c)
  })
  cap(s, start, cols, true)
  cap(s, start + (cols + 1) * rows, cols)
  skull(s, close)
  // Anchor the translucent dorsal web inside the curved back. Sample
  // colours from the atlas but use the swept shape for the silhouette.
  const dorsal = s.points.length / 3
  s.grid(32, 44, (around, t) => {
    const u = 0.5 - 0.5 * Math.cos(around * tau)
    const v = t * 2 - 1
    const height = Math.sqrt(Math.max(0, 1 - v * v))
    const along = 231 + 156 * t
    const offset = 57 + 11 * Math.cos(t * 4.3) + 6 * t * t
    const x = 298 + offset + u * (15 + 59 * height + 4 * Math.sin(8 * t) + 1.6 * Math.cos(18 * t * tau))
    const y = along + u * (17 + 5 * Math.sin(Math.PI * t))
    const shell = Math.sin(around * tau)
    pixel(s, (x - 298) / 602, (311 - y) / 602, 0.003 * shell, 371 + 65 * u, 245 + 143 * t, [shell, u, t, 1])
  })
  const lower = dorsal + 44 * 33
  for (let j = 1; j < 31; j++) {
    s.faces.push(dorsal, dorsal + j + 1, dorsal + j, lower, lower + j, lower + j + 1)
  }
  // A closed section at the neck and two faces that meet along a
  // rounded edge. A single plane vanishes when the fan turns edge-on.
  for (const side of [-1, 1])
    s.grid(
      30,
      13,
      (around, u) => {
        const r = Math.cos(tau * around)
        const section = Math.sin(tau * around)
        const span = Math.sin(Math.PI * u * 0.5)
        const rounded = Math.sqrt(1 - span * span)
        const x = 0.067 + span * (0.067 - 0.018 * r * r) + 0.003 * section * rounded
        const y = 0.271 - 0.022 * span - r * (0.017 + 0.061 * span) * rounded
        const z = side * (0.021 + span * 0.089)
        s.vertex(x, y, z, 0, 0, tint(0xf5cb79), [
          section * rounded,
          span,
          0.5 + 0.5 * r * rounded,
          side > 0 ? 2 : 3,
        ])
      },
      side < 0,
    )
}
