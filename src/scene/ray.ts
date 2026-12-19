import { clamp, mix } from '../world/catalog.ts'
import { Surface, tau, section } from './geometry.ts'
import type { Four, V3 } from './geometry.ts'
import { cap, cornea, pixel, sides, tint } from './anatomy.ts'

// Front and rear disc margins measured across the marine atlas. Follow
// the notch either side of the whip. Both skins end on these same lines.
const contour: Four[] = [
  [0, 6, 391, 0],
  [21, 13, 412, 0],
  [35, 17, 444, 0],
  [61, 25, 471, 0],
  [91, 36, 478, 0],
  [124, 51, 471, 0],
  [158, 70, 455, 0],
  [194, 94, 429, 0],
  [224, 123, 397, 0],
  [248, 148, 365, 0],
  [268, 181, 329, 0],
  [280, 212, 297, 0],
  [287, 256, 256, 0],
]
const spot = (x: number, z: number) => Math.exp(-x * x - z * z)

function surface(x: number, z: number, top: boolean) {
  const across = Math.abs(z) / 0.484
  const [start, end] = section(contour, 287 * across)
  const v = x * 586 + 239
  const t = clamp((v - start) / Math.max(0.00001, end - start))
  const width = Math.sqrt(Math.max(0, 1 - across * across))
  const depth = Math.sqrt(Math.max(0, t * (1 - t) * 4)) * width
  const ridge = Math.exp(-z * z * 66)
  const rim = depth ** 0.76
  const edge = 0.008 * Math.cos(5 * x) * width + 0.016 * ridge
  if (top) {
    const offset = 287 * across - 52
    const orbit = spot((v - 90) / 16, offset / 11)
    const socket = spot((v - 95) / 31, offset / 19)
    const vent = spot((v - 117) / 9, offset / 7)
    const crest = 0.0047 * spot((x - 0.034) / 0.251, z / 0.019)
    return (
      edge +
      0.022 * rim +
      0.066 * depth * ridge +
      (0.012 * orbit + 0.019 * socket - 0.009 * vent + crest) * rim
    )
  }
  return edge - 0.021 * rim - 0.065 * depth * ridge - 0.006 * spot((x + 0.256) / 0.061, z / 0.053)
}

function face(s: Surface, close: boolean) {
  const golden = tint(0xb28a41),
    ivory = tint(0xf2dcc1),
    pale = tint(0xc18660),
    dark = tint(0x44251e)
  for (const side of sides) {
    const x = -0.251,
      z = side * 0.088
    const y = surface(x, z, true)
    s.sphere([x, y - 0.006, z], [0.035, 0.017, 0.022], golden, close ? 22 : 13, close ? 13 : 8, [
      0,
      0,
      side,
      3,
    ])
    cornea(
      s,
      [x - 0.003, y + 0.003, z + side * 0.008],
      [0.022, 0.016, 0.017],
      [-0.36, 0.73, 0.594 * side],
      close,
      [0, 0, side],
    )
    // A recessed spiracle behind the orbit. All three sections of the
    // valve use the same centre and close around the opening together.
    const vent = -0.205
    s.grid(
      close ? 30 : 14,
      close ? 10 : 6,
      (u, t) => {
        const a = tau * u,
          r = 0.02 * t
        const dx = 1.09 * r * Math.cos(a),
          dz = side * r * 0.78 * Math.sin(a)
        const h = surface(vent + dx, z + dz, true)
        const rise = 0.0012 + 0.0049 * Math.exp(-((t - 0.71) ** 2) * 19) - 0.0046 * t ** 6
        const color = dark.clone().lerp(golden, clamp((t - 0.62) * 8))
        s.vertex(vent + dx, h + rise, z + dz, 0, 0, color, [t, dx, side, 4])
      },
      side < 0,
    )
    for (let g = 0; g < 5; g++) {
      const curve: V3[] = [],
        lip: V3[] = []
      for (let j = 0; j <= 9; j++) {
        const t = j / 9
        const x = -0.205 + g * 0.036 + 0.009 * Math.cos(t * Math.PI) + 0.006 * Math.sin(Math.PI * t)
        const z = side * (0.057 + 0.058 * t + 0.004 * Math.sin(0.71 * g) - 0.002 * g)
        curve.push([x, surface(x, z, false) - 0.0008, z])
        lip.push([x - 0.005, surface(x - 0.005, z, false) - 0.0009, z])
      }
      s.tube(
        curve,
        [0.0004, 0.0036, 0.0043, 0.0035, 0.0004],
        dark,
        close ? 16 : 8,
        close ? 7 : 5,
        1,
        pale,
        0,
        (t) => [t, g, side, 5],
      )
      s.tube(
        lip,
        [0.0004, 0.0037, 0.0047, 0.0037, 0.0005],
        ivory,
        close ? 16 : 8,
        close ? 8 : 5,
        1,
        ivory,
        0,
        (t) => [t, g, side, 6],
      )
    }
    const nx = -0.305,
      nz = side * 0.041
    s.sphere([nx, surface(nx, nz, false) + 0.001, nz], [0.013, 0.0063, 0.008], dark, 14, 8, [0, 0, side, 7])
    const fold: V3[] = [
      [-0.319, 0, 0.036 * side],
      [-0.311, 0, 0.026 * side],
      [-0.299, 0, 0.029 * side],
      [-0.27, 0, 0.049 * side],
    ]
    for (const p of fold) p[1] = surface(p[0], p[2], false) - 0.002
    s.tube(fold, [0.001, 0.007, 0.008, 0.002], ivory, close ? 19 : 8, 8, 1, ivory, 0.06, (t) => [
      t,
      0,
      side,
      7,
    ])
  }
  for (const line of [-1, 0, 1]) {
    const path: V3[] = []
    for (let j = 0; j <= 16; j++) {
      const z = (j / 8 - 1) * 0.055
      const x = -0.272 + z * z * 4.7 + 0.0063 * line
      path.push([x, surface(x, z, false) - 0.002, z])
    }
    s.tube(
      path,
      [0.0004, 0.004, 0.0056, 0.004, 0.0004],
      line ? pale.clone().lerp(ivory, 0.71) : dark,
      close ? 32 : 15,
      9,
      1,
      undefined,
      0.026,
      (t) => [t, line, 0, 8],
    )
  }
}

function tail(s: Surface, close: boolean) {
  const frame = (t: number) => {
    const x = 0.154 + 0.881 * t
    const centre = 0.035 + 0.022 * (1 - t) ** 3 + 0.012 * Math.sin(5.04 * t) + 0.064 * t ** 4
    const radius = 0.0024 + 0.034 * (1 - t) ** 1.4 + 0.0054 * Math.exp(-((t - 0.25) ** 2) * 36)
    return { x, centre, radius }
  }
  const cols = close ? 30 : 16,
    rows = close ? 69 : 40
  const start = s.points.length / 3
  s.grid(cols, rows, (u, t) => {
    const theta = tau * u,
      y = Math.cos(theta),
      z = Math.sin(theta)
    const { x, centre, radius } = frame(t)
    const stripe = Math.exp(-((y - 0.049) ** 2) * 12)
    const c = tint(0x96895e).lerp(tint(0x087ccf), stripe)
    c.multiplyScalar(0.81 + 0.127 * y + 0.074 * Math.sin(56 * t))
    s.vertex(x, centre + y * radius * 0.92, z * radius, 0, 0, c, [centre, radius, t, -1])
  })
  cap(s, start + rows * (cols + 1), cols)
  // A thin ventral fold lies along the whip, and two short stings
  // lie almost flush with the upper surface.
  s.grid(8, close ? 57 : 26, (u, t) => {
    const { x, centre, radius } = frame(0.184 + 0.75 * t)
    const span = Math.sin(Math.PI * t) ** 0.8
    const y = centre - radius * (0.82 + 0.707 * span * (1 - Math.cos(tau * u)))
    s.vertex(x, y, 0.0024 * span * Math.sin(tau * u), 0, 0, tint(0x84a7b3), [centre, radius, t, -1])
  })
  if (close)
    for (const j of [0, 1]) {
      const path: V3[] = []
      for (let i = 0; i <= 9; i++) {
        const t = i / 9
        const { x, centre, radius } = frame(0.276 + j * 0.047 + t * 0.162)
        path.push([
          x,
          centre + radius * (0.69 + 0.191 * t + 0.09 * Math.sin(t * Math.PI)),
          0.0038 * (j * 2 - 1),
        ])
      }
      s.tube(
        path,
        [0.0058, 0.0054, 0.0043, 0.0034, 0.0016],
        tint(0x755635),
        19,
        7,
        1,
        tint(0xdfc794),
        0.036,
        (t) => [t, 0, 0, 9],
      )
    }
}

export function ray(s: Surface, close: boolean) {
  const cols = close ? 124 : 62
  for (const upper of [true, false]) {
    s.grid(
      cols,
      upper ? (close ? 104 : 54) : close ? 74 : 39,
      (u, t) => {
        const signed = 2 * u - 1
        const across = signed * (0.73 + 0.27 * signed * signed)
        const z = 0.484 * across
        const [start, end] = section(contour, 287 * Math.abs(across))
        const v = mix(start, end, t)
        const x = (v - 239) / 586
        const y = surface(x, z, upper)
        if (upper) pixel(s, x, y, z, 937 - 5.5 * t + 287 * across, v, [t, across, 0, 0], tint(0xbecbc8))
        else s.vertex(x, y, z, 0, 0, tint(0xeee3d4), [t, across, 0, 2])
      },
      !upper,
    )
  }
  face(s, close)
  tail(s, close)
}
