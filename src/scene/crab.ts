import { mix, rng } from '../world/catalog.ts'
import { Surface, section } from './geometry.ts'
import type { Four, V3 } from './geometry.ts'
import { cornea, pixel, sides, tint } from './anatomy.ts'

const vermilion = tint(0xd6411e),
  paprika = tint(0x952513),
  amber = tint(0xe57a39),
  ivory = tint(0xfbd598),
  horn = tint(0x311912),
  joint = tint(0x4c2219)
const outline: Four[] = [
  [-0.183, 0.012, 0.012, 0.001],
  [-0.159, 0.052, -0.029, 0.114],
  [-0.112, 0.084, -0.048, 0.204],
  [-0.046, 0.106, -0.068, 0.242],
  [0.018, 0.109, -0.075, 0.246],
  [0.092, 0.086, -0.067, 0.201],
  [0.151, 0.051, -0.047, 0.124],
  [0.176, 0.033, -0.01, 0.074],
  [0.183, 0.012, 0.012, 0.001],
]
const score = (x: number, z: number) => Math.exp(-x * x - z * z)
function plate(x: number, z: number) {
  const [high, , width] = section(outline, x)
  const edge = Math.sqrt(Math.max(0, 1 - (z / width) ** 2))
  const seam = score((x + 0.044) / 0.036, (Math.abs(z) - 0.051) / 0.016)
  const cheek = score((x + 0.071) / 0.045, (Math.abs(z) - 0.129) / 0.038)
  return (
    0.012 +
    (high -
      0.012 -
      0.014 * seam +
      0.014 * cheek +
      0.004 * Math.cos(87 * x + 23 * z) * Math.max(0, 1 - (x / 0.183) ** 6)) *
      edge ** 0.78
  )
}
function back(s: Surface, close: boolean) {
  const r = rng(516)
  for (const top of [true, false]) {
    s.grid(
      close ? 52 : 24,
      close ? 52 : 24,
      (u, t) => {
        const x = mix(-0.183, 0.183, 0.5 - 0.5 * Math.cos(Math.PI * t))
        const [, bottom, width] = section(outline, x)
        const edge = Math.cos(Math.PI * u)
        const z = width * edge
        if (top) pixel(s, x, plate(x, z), z, 313 + z * 552, 901 + x * 538, [t, edge, 0, 0])
        else s.vertex(x, 0.012 + (bottom - 0.012) * Math.sin(Math.PI * u), z, 0, 0, amber, [t, edge, 0, 1])
      },
      top,
    )
  }
  for (const side of sides) {
    for (let i = 0; i < 8; i++) {
      const x = -0.126 + 0.03 * i
      const width = section(outline, x)[2]
      const path: V3[] = [
        [x, 0.037, side * width * 0.77],
        [x - 0.006, 0.027, side * width * 0.959],
        [x - 0.023, 0.013, side * (width + 0.013 + 0.006 * Math.cos(i))],
      ]
      s.tube(
        path,
        [0.019, 0.017, 0.011, 0.002],
        paprika,
        close ? 10 : 5,
        close ? 9 : 5,
        1,
        amber,
        0.031,
        () => [0, 0, side, 2],
      )
    }
    if (close)
      for (let i = 0; i < 114; i++) {
        const x = r(-0.151, 0.119)
        const z = section(outline, x)[2] * r(0.074, 0.913) * side
        const a = r(0.0021, 0.0068)
        s.sphere(
          [x, plate(x, z) - a * 0.139, z],
          [a, a * 0.91, a],
          vermilion.clone().lerp(amber, r(0.06, 0.84)),
          6,
          4,
          [0, 0, side, 2],
        )
      }
  }
}

// Resting toe positions in the local frame. The same points project
// individual contact shadows at the sand surface.
export const crabToes: V3[] = [
  [-0.227, -0.13, 0.487],
  [-0.025, -0.13, 0.537],
  [0.214, -0.13, 0.492],
  [0.384, -0.13, 0.346],
]
function walk(s: Surface, side: number, close: boolean) {
  for (let i = 0; i < 4; i++) {
    const toe = crabToes[i]
    const x = -0.098 + i * 0.075
    const path: V3[] = [
      [x, -0.034, side * 0.134],
      [x * 1.25, -0.027, side * (0.205 - i * 0.004)],
      [toe[0] * 0.666, 0.067 + 0.017 * Math.sin(i * 1.5), side * (toe[2] * 0.74)],
      [toe[0] * 0.896, 0.036, side * (toe[2] * 0.954)],
      [toe[0] * 1.045, -0.059, side * (toe[2] + 0.017)],
      [toe[0], toe[1], side * toe[2]],
    ]
    const radii = [0.026, 0.03, 0.024, 0.017, 0.011, 0.0014]
    const tag = (t: number): Four => [t, i, side, 3]
    for (let j = 0; j < 5; j++) {
      const p = path[j],
        q = path[j + 1]
      const w = radii[j]
      const mid: V3 = [
        (p[0] + q[0]) * 0.5 + 0.009 * (i - 1.2),
        (p[1] + q[1]) * 0.5 + 0.008,
        (p[2] + q[2]) * 0.5 + side * 0.009,
      ]
      s.sphere(p, [w * 0.866, w * 0.94, w * 0.917], joint, close ? 11 : 6, close ? 7 : 4, tag(j))
      s.tube(
        [p, mid, q],
        [w * 0.753, w * 0.95, w * 1.06, w * 0.784, radii[j + 1] * 0.74],
        j === 0 ? amber : vermilion,
        close ? 12 : 6,
        close ? 10 : 6,
        1,
        j === 4 ? horn : paprika,
        0.087,
        (t) => tag(j + t),
      )
      if (close && j > 1) {
        for (let n = 1; n < 5; n++) {
          const f = n * 0.166
          const midWeight = 4 * f * (1 - f)
          const base: V3 = [
            mix(p[0], q[0], f) + 0.009 * (i - 1.2) * midWeight,
            mix(p[1], q[1], f) + 0.008 * midWeight,
            mix(p[2], q[2], f) + side * 0.009 * midWeight,
          ]
          const tip: V3 = [base[0] + 0.009, base[1] - 0.007, base[2] + side * (w + 0.01)]
          s.tube([base, tip], [0.0026, 0.0018, 0.00053], amber, 6, 7, 1, ivory, 0, (t) => [
            j + f + 0.051 * t,
            i + 0.25 * t,
            side,
            10,
          ])
        }
      }
    }
  }
}
function pincer(s: Surface, side: number, close: boolean) {
  const tag = (t: number, j = 0): Four => [t, j, side, 4]
  const shoulder: V3 = [-0.079, -0.024, side * 0.121]
  const elbow: V3 = [-0.161, -0.006, side * 0.283]
  const wrist: V3 = [-0.274, 0.049, side * 0.249]
  s.tube(
    [shoulder, [-0.111, 0.006, side * 0.208], elbow],
    [0.026, 0.042, 0.044, 0.031],
    vermilion,
    close ? 16 : 8,
    close ? 13 : 7,
    1,
    amber,
    0.041,
    (t) => tag(t),
  )
  s.tube(
    [elbow, [-0.212, 0.029, side * 0.316], wrist],
    [0.033, 0.046, 0.049, 0.032],
    paprika,
    close ? 18 : 8,
    close ? 13 : 7,
    1,
    vermilion,
    0.086,
    (t) => tag(1 + t),
  )
  const size = side > 0 ? 1.03 : 0.917
  const palm: V3 = [-0.308, 0.049, side * 0.198]
  const hand = (a: number, t: number): V3 => {
    const radial =
      (1 + 0.054 * Math.cos(a * 6) + 0.023 * Math.cos(a * 9 + t * 3.1)) * Math.sin(Math.PI * t) ** 0.7
    const x = palm[0] + 0.057 * radial * size * Math.cos(a) + 0.097 * (t - 0.5)
    const y = palm[1] + 0.071 * radial * size * Math.sin(a) + 0.021 * (t - 0.5)
    const z = side * (0.121 + 0.154 * t)
    return [x, y, z]
  }
  s.grid(
    close ? 40 : 18,
    close ? 23 : 12,
    (u, t) => {
      s.vertex(...hand(u * Math.PI * 2, t), 0, 0, vermilion, tag(2))
    },
    side > 0,
  )
  // One finger continues the palm. The opposing finger and each tooth
  // share a pivot, rather than opening two disconnected hooks.
  for (const j of [-1, 1]) {
    const path: V3[] = [
      [-0.335, 0.046 + j * 0.019, side * 0.169],
      [-0.359, 0.042 + j * 0.038, side * 0.126],
      [-0.371, 0.038 + j * 0.032, side * 0.079],
      [-0.365, 0.036 + j * 0.008, side * 0.033],
    ]
    s.tube(
      path,
      [0.03, 0.024, 0.022, 0.016, 0.012, 0.006, 0.0018],
      vermilion,
      close ? 21 : 11,
      close ? 14 : 8,
      1,
      horn,
      0.053,
      (t) => tag(2 + t, j),
    )
    if (close) {
      for (let k = 0; k < 5; k++) {
        const t = 0.198 + 0.121 * k
        const i = Math.floor(3 * t),
          alpha = 3 * t - i
        const a = path[i],
          b = path[i + 1]
        const x = mix(a[0], b[0], alpha),
          z = mix(a[2], b[2], alpha)
        const y = mix(a[1], b[1], alpha)
        const base: V3 = [x, y, z],
          tip: V3 = [x - 0.002, y - j * (0.032 - 0.017 * t), z]
        s.tube([base, tip], [0.0083, 0.0076, 0.004], ivory, 5, 7, 1, amber, 0, () => tag(2 + t, j))
      }
    }
  }
  if (close) {
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 10; i++) {
        const a = 1.45 + j * 0.798,
          t = 0.159 + i * 0.0754
        s.sphere(hand(a, t), [0.005, 0.006, 0.006], i % 3 ? amber : vermilion, 6, 4, tag(2))
      }
  }
}
function face(s: Surface, side: number, close: boolean) {
  const socket: V3 = [-0.137, 0.024, side * 0.095]
  const end: V3 = [-0.176, 0.082, side * 0.115]
  s.tube(
    [socket, [-0.159, 0.053, side * 0.112], end],
    [0.022, 0.019, 0.014, 0.015],
    paprika,
    close ? 12 : 6,
    close ? 12 : 7,
    1,
    amber,
    0.041,
    (t) => [t, 0, side, 5],
  )
  s.sphere(end, [0.019, 0.019, 0.019], horn, close ? 18 : 12, close ? 12 : 6, [1, 0, side, 5])
  cornea(s, [-0.182, 0.085, side * 0.117], [0.018, 0.017, 0.016], [-0.84, 0.26, side * 0.45], close, [
    1,
    0,
    side,
  ])
  for (const j of [0, 1]) {
    const path: V3[] = [
      [-0.149, 0.016, side * 0.025],
      [-0.184, 0.031, side * 0.029],
      [-0.199, 0.061, side * 0.036],
      [-0.221 - 0.024 * j, 0.069 + 0.013 * j, side * (0.028 + 0.04 * j)],
    ]
    s.tube(
      path,
      [0.0072, 0.0056, 0.0044, 0.0021, 0.0007],
      amber,
      close ? 17 : 8,
      close ? 7 : 4,
      1,
      ivory,
      0.04,
      (t) => [t, j, side, 6],
    )
  }
  for (let j = 0; j < 3; j++) {
    const z = 0.049 + 0.013 * j
    s.tube(
      [
        [-0.138, -0.027, side * z],
        [-0.177, -0.021, side * (z - 0.016)],
        [-0.185, -0.003 + 0.006 * j, side * (0.009 + 0.015 * j)],
      ],
      [0.017, 0.018, 0.014, 0.007],
      j === 0 ? paprika : amber,
      close ? 14 : 6,
      close ? 9 : 5,
      1,
      ivory,
      0.06,
      (t) => [t, j, side, 7],
    )
  }
}

export function crab(s: Surface, close: boolean) {
  back(s, close)
  for (const side of sides) {
    walk(s, side, close)
    pincer(s, side, close)
    face(s, side, close)
  }
}
