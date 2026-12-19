import { clamp, mix } from '../world/catalog.ts'
import { Surface, tau, section } from './geometry.ts'
import type { Four, V3 } from './geometry.ts'
import { cap, cornea, pixel, sides, tint } from './anatomy.ts'

// Longitudinal sections: dome height, plastron depth, half width. The
// broad, round end of the carapace plate faces the shoulders.
const shell: Four[] = [
  [0, 0.014, 0.012, 0.021],
  [0.037, 0.043, 0.048, 0.107],
  [0.13, 0.099, 0.074, 0.184],
  [0.29, 0.15, 0.091, 0.236],
  [0.46, 0.166, 0.096, 0.25],
  [0.63, 0.149, 0.082, 0.235],
  [0.79, 0.1, 0.052, 0.183],
  [0.913, 0.043, 0.026, 0.101],
  [1, 0.003, 0.003, 0.006],
]
const boundary: Four[] = [
  [0, 33, 0, 0],
  [0.05, 96, 0, 0],
  [0.1, 139, 0, 0],
  [0.15, 163, 0, 0],
  [0.25, 209, 0, 0],
  [0.32, 233, 0, 0],
  [0.41, 248, 0, 0],
  [0.52, 251, 0, 0],
  [0.62, 243, 0, 0],
  [0.7, 219, 0, 0],
  [0.8, 173, 0, 0],
  [0.9, 102, 0, 0],
  [0.95, 61, 0, 0],
  [1, 11, 0, 0],
]
const head: Four[] = [
  [0, 0.013, 0.005, 0.008],
  [0.024, 0.038, -0.007, 0.024],
  [0.107, 0.068, -0.021, 0.045],
  [0.215, 0.093, -0.036, 0.063],
  [0.345, 0.106, -0.043, 0.074],
  [0.48, 0.106, -0.053, 0.076],
  [0.59, 0.094, -0.06, 0.07],
  [0.71, 0.071, -0.071, 0.063],
  [0.858, 0.058, -0.08, 0.077],
  [1, 0.067, -0.084, 0.096],
]

function armour(s: Surface, close: boolean) {
  const rows = close ? 100 : 37,
    cols = close ? 52 : 23
  for (const top of [true, false]) {
    const start = s.points.length / 3
    s.grid(
      cols,
      rows,
      (u, t) => {
        const [dome, keel, width] = section(shell, t)
        const ct = Math.cos(u * Math.PI),
          st = Math.sin(u * Math.PI)
        const scallop = 1 + 0.004 * Math.sin(78 * t) * ct ** 8
        const z = ct * width * scallop
        const x = -0.324 + 0.81 * t
        const edge = 0.002 + 0.007 * Math.sin(t * 5.8) + 0.007 * t ** 8
        if (top) {
          const ridge = Math.exp(-z * z * 1500) * 0.004 * st * Math.sin(t * Math.PI)
          const rim = 0.005 * Math.exp(-((st - 0.199) ** 2) * 86) * Math.sin(t * Math.PI)
          const y = edge + dome * st ** 1.19 + ridge + rim
          pixel(s, x, y, z, 310 + ct * section(boundary, t)[0], 723 - 702 * t, [t, ct, st, 0])
        } else {
          const y = edge - keel * st ** 0.79 - 0.004 * Math.sin(t * Math.PI) * st
          s.vertex(x, y, z, 0, 0, tint(0xe6c585), [t, ct, st, 1])
        }
      },
      !top,
    )
    // Both skins share their perimeter. Close the short openings above
    // the nape and where the tail projects beyond the last marginal.
    cap(s, start, cols, top)
    cap(s, start + (cols + 1) * rows, cols, !top)
  }
  for (const side of sides) {
    const points: V3[] = [],
      radii: number[] = []
    for (let i = 0; i <= 32; i++) {
      const t = i / 32
      points.push([
        -0.324 + t * 0.81,
        0.002 + 0.007 * Math.sin(t * 5.8) + 0.007 * t ** 8,
        side * section(shell, t)[2],
      ])
      radii.push(0.002 + 0.0046 * Math.sin(t * Math.PI) ** 0.48)
    }
    s.tube(points, radii, tint(0xc5a568), close ? 82 : 37, close ? 9 : 5, 1, tint(0x795631), 0.071, (t) => [
      t,
      side,
      0,
      2,
    ])
  }
}

function face(s: Surface, close: boolean) {
  const cols = close ? 56 : 22,
    rows = close ? 67 : 29,
    base = s.points.length / 3
  const skull = (t: number, level: number) => {
    const [top, low, width] = section(head, t)
    const y = mix(low, top, 0.5 + 0.5 * level)
    const socket = Math.exp(-((t - 0.31) ** 2) * 155 - (y - 0.062) ** 2 * 1350)
    const fold = Math.cos(128 * t + level * 2) * clamp((t - 0.56) * 6) * 0.0022
    const cheek = width * (1 - 0.064 * socket) + fold
    const beak = -0.005 - 0.012 * Math.exp(-t * t * 131) - 0.005 * clamp((t - 0.18) * 8)
    const cut = 0.006 * Math.exp(-((y - beak) ** 2) * 29000) * clamp((0.455 - t) * 14)
    return [y + level * fold, cheek * Math.sqrt(Math.max(0, 1 - level ** 2)) - cut]
  }
  s.grid(cols, rows, (u, t) => {
    const level = Math.cos(u * tau),
      side = Math.sign(Math.sin(u * tau))
    const [y, width] = skull(t, level)
    const ty = 388 - y * 1688 - 35 * Math.exp(-((t - 0.31) ** 2) * 48 - (y - 0.062) ** 2 * 574)
    const x = -0.549 + 0.332 * t
    pixel(s, x, y, side * Math.max(0, width), 643 + 559 * t, Math.max(153, ty), [t, level, 0, 3])
  })
  cap(s, base, cols, true)
  for (const side of sides) {
    const orbit: V3 = [-0.446, 0.066, side * 0.0584]
    const eye: V3 = [-0.37, 0.23, side * 0.906]
    s.sphere(orbit, [0.026, 0.022, 0.013], tint(0x523c24), close ? 24 : 12, close ? 14 : 7, [
      0.31,
      0,
      side,
      4,
    ])
    cornea(s, [-0.447, 0.066, side * 0.063], [0.021, 0.019, 0.0145], eye, close, [0.31, 0, side])
    if (close) {
      for (const upper of [-1, 1]) {
        const color = tint(upper === 1 ? 0x89714d : 0xbea876)
        s.grid(
          28,
          8,
          (t, v) => {
            const a = t * Math.PI,
              dx = 0.0224 * Math.cos(a)
            const dy = 0.0174 * upper * Math.sin(a) * (1 + 0.35 * (1 - v)) + dx * 0.31
            const depth = 0.069 + 0.223 * dx - 0.399 * dy - 0.004 * (1 - v)
            s.vertex(
              orbit[0] + dx,
              orbit[1] + dy,
              side * depth,
              0,
              0,
              color.clone().multiplyScalar(0.83 + 0.21 * v),
              [t, upper * v, side, 10],
            )
          },
          upper * side < 0,
        )
        const lid: V3[] = []
        for (let i = 0; i <= 12; i++) {
          const a = (i * Math.PI) / 12,
            dx = 0.0224 * Math.cos(a),
            dy = 0.0174 * upper * Math.sin(a) + dx * 0.31
          lid.push([orbit[0] + dx, orbit[1] + dy, side * (0.069 + 0.223 * dx - 0.399 * dy)])
        }
        s.tube(lid, [0.0023, 0.0041, 0.0047, 0.0041, 0.0021], color, 20, 8, 1, tint(0x473624), 0.054, (t) => [
          t,
          upper,
          side,
          5,
        ])
      }
      const groove: V3[] = []
      for (let i = 0; i <= 26; i++) {
        const t = 0.008 + i * 0.016,
          y = 0.004 - 0.004 * Math.cos(t * 17) - 0.017 * t
        const [top, bottom] = section(head, t)
        const w = skull(t, (2 * (y - bottom)) / (top - bottom) - 1)[1]
        groove.push([-0.549 + 0.332 * t, y, side * w])
      }
      s.tube(
        groove,
        [0.0018, 0.0017, 0.0015, 0.0016, 0.0005],
        tint(0x40291a),
        36,
        6,
        1,
        tint(0x694c2b),
        0,
        () => [0, 0, side, 4],
      )
    }
    s.sphere(
      [-0.54, 0.032, side * 0.012],
      [0.003, 0.0045, 0.0036],
      tint(0x392a1e),
      close ? 14 : 8,
      close ? 10 : 5,
      [0, 0, side, 4],
    )
  }
}

const bladeUV: Four[] = [
  [0, 990, 44, 0],
  [0.08, 996, 78, 0],
  [0.21, 981, 90, 0],
  [0.31, 979, 92, 0],
  [0.49, 988, 84, 0],
  [0.65, 996, 66, 0],
  [0.8, 1011, 45, 0],
  [0.94, 1014, 32, 0],
  [1, 1012, 21, 0],
]
const front: Four[] = [
  [0, -0.27, -0.104, 0.046],
  [0.13, -0.307, -0.103, 0.041],
  [0.31, -0.337, -0.112, 0.032],
  [0.56, -0.34, -0.148, 0.022],
  [0.78, -0.308, -0.184, 0.013],
  [0.94, -0.258, -0.201, 0.008],
  [0.987, -0.234, -0.206, 0.0042],
  [1, -0.22, -0.219, 0.001],
]
const rear: Four[] = [
  [0, 0.121, 0.291, 0.034],
  [0.27, 0.152, 0.39, 0.03],
  [0.57, 0.231, 0.452, 0.022],
  [0.77, 0.297, 0.445, 0.015],
  [0.948, 0.361, 0.421, 0.009],
  [1, 0.396, 0.398, 0.001],
]
function paddle(s: Surface, side: number, back: boolean, close: boolean) {
  const cols = close ? 32 : 16,
    rows = close ? 46 : 20
  const start = s.points.length / 3
  s.grid(
    cols,
    rows,
    (u, t) => {
      const [lead, trail, height] = section(back ? rear : front, t)
      const chord = Math.cos(u * tau),
        face = Math.sin(u * tau)
      const x = mix(lead, trail, 0.5 + 0.5 * chord)
      const z = side * ((back ? 0.086 : 0.111) + t * (back ? 0.209 : 0.456))
      const y = -0.036 - 0.018 * t + face * height * (1 - 0.29 * chord) + 0.009 * (1 - chord * chord) * t
      const tx = 27 + 560 * t
      const [mid, extent] = section(bladeUV, t)
      const ty = mid + chord * extent
      pixel(s, x, y, z, tx, ty, [t, side, chord, back ? 7 : 6])
    },
    side > 0,
  )
  cap(s, start + rows * (cols + 1), cols, side > 0)
  if (!back && close) {
    const claw: V3[] = [
      [-0.325, -0.041, 0.231 * side],
      [-0.344, -0.042, 0.239 * side],
      [-0.353, -0.051, 0.245 * side],
    ]
    s.tube(claw, [0.006, 0.005, 0.0011], tint(0xbfa682), 11, 8, 1, tint(0x554933), 0, (t) => [
      0.263 + 0.031 * t,
      side,
      -1,
      9,
    ])
  }
}

export function turtle(s: Surface, close: boolean) {
  armour(s, close)
  face(s, close)
  for (const side of sides) for (const back of [false, true]) paddle(s, side, back, close)
  s.tube(
    [
      [0.316, -0.026, 0],
      [0.424, -0.035, 0],
      [0.486, -0.057, 0.009],
      [0.512, -0.071, 0.014],
    ],
    [0.037, 0.027, 0.013, 0.0017],
    tint(0xaf9c66),
    close ? 26 : 12,
    close ? 14 : 7,
    1,
    tint(0x766440),
    0.018,
    (t) => [t, 0, 0, 8],
  )
}
