import { clamp, mix, rng } from '../world/catalog.ts'
import { Surface, tau } from './geometry.ts'
import type { V3 } from './geometry.ts'
import { pixel, sides, tint } from './anatomy.ts'

const root = 0.13
const half = root * Math.tan(Math.PI / 5)
const width = (t: number) => half * Math.sqrt(Math.max(0, 1 - t)) * (1 - 0.43 * t - 0.21 * t * t)
const rise = (t: number) => 0.062 * (1 - t) ** 0.65 + 0.011 * (1 - t)
const pad = (t: number) => -0.003 - 0.004 * t
const dorsal = (t: number, u: number) => pad(t) + rise(t) * Math.sqrt(Math.max(0, 1 - u * u))

export function star(s: Surface, close: boolean) {
  const random = rng(308)
  const chalk = tint(0xfebc69),
    russet = tint(0xb72309),
    foot = tint(0xf3a560)
  for (let i = 0; i < 5; i++) {
    const angle = Math.PI + (tau * i) / 5
    const c = Math.cos(angle),
      f = Math.sin(angle)
    const length = 0.481 + random(-0.012, 0.02)
    const bend = 0.034 * Math.sin(7.62 * i + 1.7)
    const position = (t: number, u: number, height: number): V3 => {
      const x = mix(root, length, t),
        z = bend * t * t + width(t) * u
      return [x * c - z * f, height, x * f + z * c]
    }
    const cols = close ? 24 : 12
    // The disc and adjacent arms share their boundary curves, including
    // the saddles between them. The oral grooves run out to the eyespots.
    for (const top of [true, false]) {
      const draw = (u: number, t: number, scale: number) => {
        const v = Math.cos(u * Math.PI)
        const h = top
          ? dorsal(t, v)
          : pad(t) +
            (-(0.019 - 0.004 * t) * Math.sin(u * Math.PI) + 0.006 * Math.exp(-v * v * 46)) *
              clamp((1 - t) * 14)
        const [px, , pz] = position(t, v, h)
        const x = px * scale,
          z = pz * scale
        const y = mix(top ? 0.081 : -0.018, h, scale * scale)
        if (top) pixel(s, x, y, z, 946 + z * 541, 939 + x * 553, [t, v, i, 0])
        else s.vertex(x, y, z, 0, 0, chalk, [t, v, i, 1])
      }
      s.grid(cols, close ? 10 : 5, (u, v) => draw(u, 0, v), top)
      s.grid(cols, close ? 40 : 21, (u, t) => draw(u, t, 1), top)
    }

    // The larger calcified bosses follow three irregular rows. Place the
    // bases slightly inside the body, along the same arched cross-section.
    for (let row = -1; row <= 1; row++) {
      const n = row === 0 ? 21 : 16
      for (let j = 0; j < n; j++) {
        const t = clamp((j + 0.4 + random(-0.22, 0.22)) / n, 0, 0.97)
        const u = row * 0.613 + random(-0.145, 0.145)
        const r = random(0.0074, 0.0128) * (1 - t * 0.56) * (row === 0 ? 1 : 0.79)
        const p = position(t, u, dorsal(t, u) - r * 0.24)
        const color = russet.clone().lerp(chalk, random(0.26, 0.87))
        if (close || !row) s.sphere(p, [r, r * 1.02, r], color, close ? 8 : 5, close ? 5 : 3, [t, u, i, 2])
      }
    }
    // Pair the short podia on either side of the ambulacral groove.
    for (const side of sides) {
      const count = close ? 22 : 9
      for (let j = 0; j < count; j++) {
        const t = 0.025 + (j / count) * 0.923
        const p = position(t, 0.41 * side, -0.014)
        const r = (0.0057 - 0.0024 * t) * (close ? 1 : 1.42)
        s.grid(close ? 6 : 4, close ? 5 : 3, (u, v) => {
          const w = r * (0.82 + 0.36 * Math.cos(tau * v))
          s.vertex(p[0] + w * Math.cos(tau * u), p[1] - 0.014 * v, p[2] + w * Math.sin(tau * u), 0, 0, foot, [
            t,
            v,
            i,
            3,
          ])
        })
      }
    }
    s.sphere(position(0.981, 0, -0.005), [0.005, 0.004, 0.005], russet, 8, 5, [1, 0, i, 4])
    if (close) {
      for (let j = 0; j < 6; j++) {
        const t = j / 6
        const p = position(0, t - 0.49, 0.078 - 0.017 * (t - 0.5) ** 2)
        const x = 0.51 * p[0],
          z = 0.51 * p[2]
        s.sphere([x, 0.078, z], [0.007, 0.007, 0.007], tint(j % 2 ? 0xf3782c : 0xbc2c07), 7, 4, [0, 0, i, 2])
      }
    }
  }
  // Single off-centre sieve plate.
  s.sphere(
    [-0.052, 0.082, 0.038],
    [0.014, 0.006, 0.014],
    tint(0xf5bc70),
    close ? 18 : 8,
    close ? 10 : 5,
    [0, 0, 0, 5],
  )
}
