import { Color, BufferGeometry } from 'three'
import { mix } from '../world/catalog.ts'
import { schoolGeometry, section, Surface, tau } from './geometry.ts'
import type { Four, V3 } from './geometry.ts'

// Each component carries its anatomical attachment in flex.xyz. flex.w
// selects both the type of tissue and how it follows the animal's motion.
export const tissue = {
  core: 0,
  shell: 1,
  joint: 2,
  horn: 3,
  eye: 4,
  feeler: 5,
  walk: 6,
  claw: 7,
  mouth: 8,
  basket: 9,
  comb: 10,
  stem: 11,
  blade: 12,
  fan: 13,
} as const
const c = (rgb: number) => new Color(rgb)
const milk = c(0xe3e0ca),
  wine = c(0x932010),
  coral = c(0xed4421),
  rose = c(0xffb584)
const pearl = c(0xf3f3e4),
  honey = c(0xde9962),
  ivory = c(0xe9d2b0)
const sides = [-1, 1]
const arch = (u: number) => Math.sin(Math.PI * u)
const bell = (u: number) => Math.exp(-u * u)

// Dorsum, ventral line and half breadth along the centreline, in body
// lengths. The clear muscle core continues inside all six overlapping plates.
const cherry: Four[] = [
  [-0.369, 0.054, 0.034, 0.009],
  [-0.345, 0.084, -0.005, 0.042],
  [-0.29, 0.107, -0.044, 0.064],
  [-0.204, 0.12, -0.069, 0.079],
  [-0.121, 0.113, -0.073, 0.08],
  [-0.054, 0.108, -0.065, 0.074],
  [0.013, 0.116, -0.061, 0.071],
  [0.083, 0.136, -0.037, 0.069],
  [0.137, 0.143, -0.011, 0.06],
  [0.19, 0.132, 0.006, 0.048],
  [0.255, 0.098, 0.004, 0.037],
  [0.314, 0.052, -0.014, 0.029],
  [0.368, -0.002, -0.041, 0.021],
  [0.411, -0.041, -0.055, 0.008],
]
const pelagic: Four[] = [
  [-0.363, 0.042, 0.008, 0.013],
  [-0.316, 0.077, -0.012, 0.036],
  [-0.243, 0.093, -0.049, 0.052],
  [-0.147, 0.092, -0.065, 0.061],
  [-0.061, 0.081, -0.072, 0.06],
  [0.011, 0.077, -0.066, 0.054],
  [0.084, 0.073, -0.048, 0.048],
  [0.166, 0.069, -0.035, 0.043],
  [0.239, 0.06, -0.023, 0.034],
  [0.323, 0.047, -0.014, 0.027],
  [0.383, 0.032, -0.006, 0.017],
  [0.419, 0.022, 0.004, 0.009],
]
const seams = [-0.065, 0.002, 0.08, 0.151, 0.216, 0.277, 0.366]

function mantle(s: Surface, k: boolean, close: boolean, profile: Four[]) {
  const core = k ? c(0xf4cb97) : c(0xb11b0b)
  // Retain a complete underside beneath the open edges of the pleura.
  s.grid(
    close ? 42 : 16,
    close ? 18 : 9,
    (u, v) => {
      const x = mix(-0.36, 0.402, u)
      const [top, low, w] = section(profile, x)
      const a = (v - 0.5) * tau
      const y = mix(low, top, 0.52 + 0.429 * Math.cos(a))
      s.vertex(x, y, 0.86 * w * Math.sin(a), u, v, core, [0, 0, 0, tissue.core])
    },
    true,
  )
  for (let i = 0; i <= 6; i++) {
    const head = i === 0
    const start = head ? -0.355 : seams[i - 1],
      end = seams[i]
    const shade = k ? c(0xf5dac8) : c(0xe12910)
    const steps = head ? (close ? 28 : 9) : close ? 10 : 5
    s.grid(
      steps,
      close ? 28 : 12,
      (u, v) => {
        const a = (v - 0.5) * (head ? 5.62 : 5.16)
        const side = Math.abs(2 * v - 1)
        const flank = bell((side - 0.765) / 0.32)
        const left = head
          ? 0.02 * bell((side - 0.42) / 0.23) + 0.031 * side ** 3
          : (i === 2 && !k ? -0.023 : -0.003) * flank
        const right = head ? -0.012 * side + 0.017 * flank : (i === 6 ? 0.009 : 0.016) * flank
        // The second caridean plate reaches forward over the first one.
        const under = !k && i === 1
        const sweep = flank * (i === 2 && !k ? -0.004 : 0.013)
        const x = mix(start + left - 0.006, end + right, u) + sweep + 0.012 * side ** 5 * (1 - 2 * u)
        const [top, low, w] = section(profile, x)
        const rim = bell((u - 0.9) / 0.115)
        const relief =
          (head ? 0.004 : 0.0038) * Math.sin(Math.PI * u) +
          0.0018 * rim -
          0.0038 * bell((u - (under ? 1 : 0)) / 0.14)
        const tuck = flank * ((i === 2 && !k ? 0.005 : 0) - (under ? 0.007 : 0) * u)
        const pleura = head ? 0.009 : i === 6 ? 0.004 : i === 2 && !k ? 0.025 : 0.016
        const skirt = (k ? 0.72 : 1) * pleura * flank * (0.34 + 0.66 * arch(u)) * (head ? 0.64 : 1)
        const y = (top + low) * 0.5 + ((top - low) * 0.5 + relief) * Math.cos(a) - skirt
        const z = (w + relief + tuck) * Math.sin(a) * (1 + side * side * 0.185)
        const ao = 1 - 0.27 * bell(u / 0.146) - 0.11 * bell((u - 1) / 0.038) + 0.092 * rim
        s.vertex(x, y, z, u, v, shade.clone().multiplyScalar(ao), [i, side, 0, tissue.shell])
      },
      true,
    )
  }
}

// A true hinged segment. Each end of the taper and the intervening joint
// share the exact same displacement, including the root of a fork or claw.
function limb(
  s: Surface,
  path: V3[],
  r: number[],
  col: Color,
  tip: Color,
  steps: number,
  sides: number,
  attachment: Four,
) {
  const [start, index, side, part] = attachment
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i],
      b = path[i + 1]
    const paint = col.clone().lerp(tip, Math.pow(i / (path.length - 1), 1.5))
    const end = col.clone().lerp(tip, Math.pow((i + 1) / (path.length - 1), 1.5))
    const anim = (t: number): Four => [start + i + t, index, side, part]
    const ra = r[i],
      rb = r[i + 1]
    const arc: V3 = [
      (a[0] + b[0]) * 0.5,
      (a[1] + b[1]) * 0.5 + ra * 0.21,
      (a[2] + b[2]) * 0.5 + side * rb * 0.18,
    ]
    s.tube(
      steps > 2 ? [a, arc, b] : [a, b],
      steps > 2 ? [ra * 0.81, ra, (ra + rb) * 0.54, rb * 0.78, rb] : [ra, rb],
      paint,
      steps,
      sides,
      1,
      end,
      0,
      anim,
    )
    if (sides >= 5 && i !== path.length - 2) {
      const bead = rb * 1.09
      s.sphere(b, [bead, bead, bead], end.clone().lerp(tip, 0.16), 6, 4, anim(1))
    }
  }
}

function face(s: Surface, k: boolean, close: boolean) {
  // A compressed, lightly toothed rostrum above the antennules.
  const base: Four = [0, 0, 0, tissue.horn]
  const tint = k ? ivory : coral
  const line = (t: number): V3 => [
    mix(-0.269, k ? -0.407 : -0.461, t),
    (k ? 0.072 : 0.094) - (k ? 0.036 : 0.03) * t - 0.005 * arch(t),
    0,
  ]
  const w = k ? 0.64 : 0.74
  s.grid(close ? 16 : 7, close ? 10 : 6, (u, v) => {
    const [x, y] = line(u)
    const a = v * tau
    const d = w * (1 - u) ** 0.74
    s.vertex(x, y + (0.001 + d * 0.023) * Math.cos(a), (0.0007 + 0.016 * d) * Math.sin(a), u, v, tint, base)
  })
  if (close)
    for (let i = 1; i < 9; i++) {
      const t = 0.19 + i * 0.085
      const [x, y] = line(t)
      const h = y + w * (1 - t) ** 0.74 * 0.022
      s.tube(
        [
          [x + 0.007, h - 0.003, 0],
          [x - 0.007, h + 0.005, 0],
        ],
        [0.003, 0.0003],
        tint,
        2,
        4,
        1,
        k ? pearl : rose,
        0,
        () => base,
      )
    }
  for (const side of sides) {
    const eye: V3 = k ? [-0.348, 0.066, side * 0.055] : [-0.346, 0.072, side * 0.057]
    const e = k ? 0.027 : 0.0208
    const stalk: V3 = [-0.301, 0.048, side * 0.028]
    const root: V3 = [-0.33, 0.035, side * 0.024]
    s.tube(
      [stalk, [-0.324, 0.051, side * 0.037], eye],
      [e * 1.12, e * 0.77, e * 0.62],
      k ? honey : wine,
      close ? 6 : 3,
      close ? 12 : 6,
      1,
      k ? ivory : coral,
      0,
      () => base,
    )
    s.sphere(eye, [e, e * 0.987, e * 0.972], c(k ? 0x281513 : 0x180c0d), close ? 28 : 9, close ? 18 : 6, [
      0,
      0,
      side,
      tissue.eye,
    ])
    // Flattened antenna scale below the stalk. It enwraps the larger of
    // the two peduncles and tapers to a fine point in front of the face.
    s.grid(
      close ? 14 : 5,
      close ? 8 : 4,
      (t, v) => {
        const a = v * tau
        const f = (0.13 + Math.sin(t * Math.PI) ** 0.67) * (1 - 0.32 * t)
        s.vertex(
          -0.31 - 0.162 * t,
          0.012 + 0.018 * t + 0.0107 * f * Math.cos(a),
          side * (0.023 + 0.038 * t + 0.011 * f * Math.sin(a)),
          t,
          v,
          tint,
          base,
        )
      },
      side > 0,
    )
    for (let j = 0; j < 2; j++) {
      const end: V3 = j ? [-0.484, 0.054, side * 0.039] : [-0.459, 0.019, side * 0.064]
      const mid: V3 = j ? [-0.402, 0.042, side * 0.035] : [-0.38, 0.011, side * 0.052]
      limb(
        s,
        [root, mid, end],
        [0.011, j ? 0.0093 : 0.007, j ? 0.0055 : 0.004],
        tint,
        k ? milk : rose,
        close ? 5 : 2,
        close ? 8 : 4,
        [0, j, side, tissue.joint],
      )
      for (let n = 0; n <= (j && close ? 1 : 0); n++) {
        const [x, y, z] = end
        const points: V3[] = j
          ? n
            ? [
                end,
                [x - 0.048, y + 0.01, z],
                [x - 0.12, y + 0.036, z + side * 0.018],
                [x - 0.225, y + 0.045, z + side * 0.073],
              ]
            : [
                end,
                [x - 0.062, y + 0.031, z + side * 0.006],
                [x - 0.206, y + 0.114, z + side * 0.028],
                [x - 0.384, y + 0.202, z + side * 0.103],
                [x - 0.51, y + 0.235, z + side * 0.226],
              ]
          : [
              end,
              [x - 0.14, y + 0.038, z + side * 0.076],
              [x - 0.288, y + 0.04, z + side * 0.17],
              [x - 0.493, y + 0.002, z + side * 0.263],
              [x - 0.68, y - 0.085, z + side * 0.363],
            ]
        s.tube(
          points,
          [0.0022, 0.00132, 0.00089, 0.00061, 0.00029],
          k ? ivory : coral,
          close ? 28 : 9,
          close ? 5 : 3,
          1,
          pearl,
          0,
          (t) => [t, j + n, side, tissue.feeler],
        )
      }
    }
    // Short maxillipeds and the brushes around the mouth.
    for (let i = 0; i < (close ? 4 : 2); i++) {
      const f = 0.008 * i
      const path: V3[] = [
        [-0.293 + f, -0.01, side * 0.02],
        [-0.318 - f, -0.031 - f, side * (0.031 + f)],
        [-0.378 + f, -0.052 - 2 * f, side * (0.041 + f)],
        [-0.41 + f, -0.08 - 1.8 * f, side * (0.045 + f)],
      ]
      if (k) path[3] = [-0.395 + f, -0.045 - 0.8 * f, side * (0.062 + f)]
      s.tube(
        path,
        [0.008, 0.006, 0.003, 0.0007],
        k ? milk : wine,
        close ? 9 : 4,
        close ? 5 : 3,
        1,
        k ? pearl : rose,
        0,
        (t) => [t, i, side, tissue.mouth],
      )
    }
  }
}

// Body-relative toe positions, also used by the contact-shadow shader.
export const toePositions: V3[] = [
  [-0.303, -0.181, 0.176],
  [-0.113, -0.181, 0.159],
  [0.107, -0.181, 0.176],
]

function feet(s: Surface, close: boolean) {
  for (const side of sides) {
    const at = (x: number, y: number, z: number): V3 => [x, y, side * z]
    // Two small pairs of grooming chelae, then three load-bearing pairs.
    // The leading pair folds all the way up to the mandibles when feeding.
    for (let i = 0; i < 2; i++) {
      const x = -0.269 + i * 0.047
      const wrist = at(x - 0.08, -0.132 - i * 0.015, 0.078 + i * 0.023)
      const leg: V3[] = [
        at(x, -0.027, 0.023),
        at(x + 0.018, -0.075, 0.054),
        at(x - 0.044, -0.098, 0.076 + i * 0.023),
        wrist,
      ]
      const tag: Four = [0, i, side, tissue.claw]
      limb(s, leg, [0.012, 0.0086, 0.0075, 0.006], wine, coral, close ? 4 : 1, close ? 7 : 4, tag)
      const [a, b, d] = wrist
      const hand: V3 = [a - 0.022, b - 0.013, d]
      s.tube([wrist, hand], [0.006, 0.011, 0.005], coral, close ? 5 : 2, close ? 7 : 4, 1, rose, 0, (t) => [
        3 + t,
        i,
        side,
        tissue.claw,
      ])
      for (const fork of sides) {
        const tip: V3 = [a - 0.045, b - 0.026 + fork * 0.002, d + side * fork * 0.002]
        s.tube(
          [hand, [a - 0.034, b - 0.019 + fork * 0.005, d + fork * 0.004], tip],
          [0.004, 0.0023, 0.0007],
          coral,
          close ? 5 : 2,
          close ? 5 : 3,
          1,
          ivory,
          0,
          (t) => [4 + t, i, side * (1 + 0.2 * fork), tissue.claw],
        )
        if (close)
          for (let j = -2; j <= 2; j++) {
            const [x, y, z] = tip
            s.tube(
              [tip, [x - 0.009, y + 0.0018 * j, z + 0.0024 * fork]],
              [0.00085, 0.00007],
              rose,
              1,
              3,
              1,
              pearl,
              0,
              () => [5, i, side * (1 + 0.2 * fork), tissue.claw],
            )
          }
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = -0.182 + i * 0.064
      const reach = [-0.109, 0.012, 0.163][i]
      const stride = i === 1 ? 0.017 : 0
      const path: V3[] = [
        at(x, -0.032, 0.028),
        at(x + 0.021, -0.091, 0.064),
        at(x - 0.045 + i * 0.05, -0.071 + stride, 0.113),
        at(x + reach * 0.95, -0.106 + stride * 0.6, 0.141),
        at(x + reach, -0.161, 0.17 - stride),
        at(...toePositions[i]),
      ]
      limb(
        s,
        path,
        [0.0104, 0.0083, 0.0073, 0.0054, 0.00284, 0.00055],
        wine,
        rose,
        close ? 5 : 1,
        close ? 7 : 4,
        [0, i, side, tissue.walk],
      )
      if (close) {
        for (let j = 1; j < 7; j++) {
          const t = j / 8
          const [a, b, d] = path[3].map((v, n) => mix(v, path[4][n], t))
          s.tube(
            [
              [a, b, d],
              [a + 0.01, b - 0.008, d + side * 0.004],
            ],
            [0.0009, 0.00008],
            rose,
            1,
            3,
            1,
            milk,
            0,
            () => [3 + t, i, side, tissue.walk],
          )
        }
      }
    }
  }
}

function filterBasket(s: Surface, close: boolean) {
  for (const side of sides) {
    for (let i = 0; i < 7; i++) {
      const f = i / 6
      const x = -0.273 + f * 0.251
      const y = section(pelagic, x)[1] + 0.021
      const z = side * (0.035 + 0.045 * arch(f))
      const limbAt = (t: number): V3 => [
        x - 0.068 * t - 0.097 * t * t + 0.067 * f * t,
        y - 0.149 * t * (1 - 0.45 * f) + 0.058 * t ** 3,
        side * 0.018 + (z - side * 0.018) * Math.sin(t * 2.15),
      ]
      const tag: Four = [0, x, side, tissue.basket]
      // The comb is made of successive bent shafts. Fine setae sit on the
      // sides of each shaft and open out below it when the basket expands.
      const arc = [0, 0.32, 0.62, 0.85, 1].map(limbAt)
      s.tube(
        arc,
        [0.009, 0.0076, 0.0047, 0.0031, 0.00072],
        honey,
        close ? 11 : 5,
        close ? 6 : 3,
        1,
        pearl,
        0,
        () => tag,
      )
      if (close)
        for (const t of [0.32, 0.62]) {
          const r = (1 - t) * 0.011
          s.sphere(limbAt(t), [r, r, r], ivory, 6, 4, tag)
        }
      s.grid(close ? 13 : 5, close ? 6 : 2, (u, v) => {
        const t = 0.17 + u * 0.82
        const [a, b, d] = limbAt(t)
        const spread = v * (0.29 + 0.71 * arch(u) ** 0.42) * (1 - f * 0.38)
        s.vertex(
          a + spread * (0.008 - 0.065 * u - 0.024 * v),
          b - spread * (0.068 - 0.024 * u - 0.015 * v),
          d - side * 0.028 * spread,
          u,
          v,
          pearl,
          [0, x, side, tissue.comb],
        )
      })
      if (close)
        for (let j = 0; j < 10; j++) {
          const t = 0.63 + j * 0.039
          const [a, b, d] = limbAt(t)
          const length = 0.084 - 0.04 * f + 0.005 * Math.sin(i * 4 + j * 6.2)
          s.tube(
            [
              [a, b, d],
              [a - length * 0.54, b - 0.018, d - side * 0.017],
              [a - length, b - 0.048 + 0.002 * j, d - side * 0.033],
            ],
            [0.0011, 0.00074, 0.00009],
            milk,
            5,
            3,
            1,
            pearl,
            0,
            () => [0, x, side, tissue.basket],
          )
        }
    }
  }
}

function swimmerets(s: Surface, k: boolean, close: boolean, profile: Four[]) {
  for (const side of sides)
    for (let i = 0; i < 5; i++) {
      const x = mix(seams[i], seams[i + 1], 0.65)
      const [, low, w] = section(profile, x)
      const y = low + 0.017
      const z = w * 0.46 * side
      const h = k ? 0.078 - 0.003 * i : 0.032
      const hinge: V3 = [x + (k ? -0.009 : 0.023), y - h, z + side * (k ? 0.014 : 0.004)]
      const anchor = (part: number, lobe = 0): Four => [x, y, (i + 1 + 0.2 * lobe) * side, part]
      s.tube(
        [[x, y, z], [x + 0.009, y - 0.54 * h, z + side * 0.007], hinge],
        [0.014, k ? 0.0125 : 0.013, 0.0073],
        k ? c(0xd87542) : wine,
        close ? 7 : 3,
        close ? 7 : 4,
        1,
        k ? ivory : coral,
        0,
        () => anchor(tissue.stem),
      )
      if (close) s.sphere(hinge, [0.009, 0.008, 0.009], k ? honey : coral, 8, 5, anchor(tissue.stem))
      const [a, b, d] = hinge
      for (const lobe of sides) {
        if (!close && !k && lobe < 0) continue
        const length = (k ? 0.103 : 0.04) * (1 - 0.046 * i) * (1 + 0.12 * lobe)
        const width = k ? 0.009 : 0.012
        const blade = (u: number, v: number): V3 => {
          const f = 0.14 * (1 - u) + arch(u) ** 0.74
          return [
            a +
              u * (k ? 0.012 * lobe + 0.004 - 0.025 * arch(0.65 * u) : 0.055 + 0.009 * lobe) +
              width * v * f,
            b - length * u + (k ? 0.0 : 0.022 * u * u) + width * v * f * 0.31,
            d + side * (lobe * length * 0.167 * u + 0.004 * f * (1 - v * v)),
          ]
        }
        s.grid(close ? 10 : 5, close ? 5 : 2, (u, v) => {
          s.vertex(...blade(u, v * 2 - 1), u, v, k ? pearl : coral, anchor(tissue.blade, lobe))
        })
        if (close)
          for (const edge of sides) {
            for (let j = 0; j < (k ? 13 : 6); j++) {
              const t = 0.19 + j * (k ? 0.059 : 0.121)
              const [x0, y0, z0] = blade(t, edge)
              const span = (k ? 0.009 : 0.005) * arch(t) ** 0.4
              const fin: V3 = [x0 + span * edge, y0 - 0.014, z0 + 0.005 * side]
              s.tube([[x0, y0, z0], fin], [0.00065, 0.00005], k ? pearl : rose, 1, 3, 1, pearl, 0, () =>
                anchor(tissue.blade, lobe),
              )
            }
          }
      }
    }
}

function tail(s: Surface, k: boolean, close: boolean) {
  // A central tapered telson and two uropods on each side. The margins
  // carry a separate fringe and a midrib instead of a single flat paddle.
  for (const i of [-2, 2, -1, 1, 0]) {
    const n = Math.abs(i)
    const span = k ? [0.169, 0.157, 0.148][n] : [0.161, 0.155, 0.144][n]
    const width = k ? [0.011, 0.016, 0.019][n] : [0.013, 0.023, 0.027][n]
    const reach = i * (k ? 0.029 : 0.039)
    const base = 0.349 + n * 0.003
    const point = (t: number, v: number): V3 => {
      const envelope = 0.27 * (1 - t) + (n ? 1 : 0.63) * arch(t) ** (n ? 0.51 : 0.94)
      const curve = width * v * envelope
      const x = base + t * span - Math.abs(reach) * 0.44 * t - curve * i * 0.23
      const y =
        (k ? 0.017 : -0.007) -
        (k ? 0.005 : 0.094) * t +
        (k ? 0.006 : -0.009) * arch(t) +
        n * (k ? 0.012 : -0.006) * t +
        0.008 * envelope * (1 - v * v)
      const z = reach * (0.19 + 0.81 * t) + curve
      return [x, y, z]
    }
    s.grid(
      close ? 15 : 6,
      close ? 8 : 3,
      (t, u) => {
        s.vertex(...point(t, u * 2 - 1), t, u, k ? milk : coral, [i, 0, 0, tissue.fan])
      },
      true,
    )
    const tag: Four = [i, 0, 0, tissue.fan]
    s.tube(
      [point(0, 0), point(0.33, 0), point(0.7, 0), point(1, 0)],
      [n ? 0.006 : 0.013, 0.0046, 0.002, 0.0006],
      k ? honey : wine,
      close ? 14 : 4,
      close ? 5 : 3,
      1,
      k ? milk : rose,
      0,
      () => tag,
    )
    if (close)
      for (const edge of sides)
        for (let j = 0; j < 18; j++) {
          const t = 0.32 + 0.038 * j
          const [x, y, z] = point(t, edge)
          const hair: V3 = [x + 0.011, y - (k ? 0.001 : 0.005), z + 0.005 * edge + 0.003 * i]
          s.tube([[x, y, z], hair], [0.00077, 0.00011], k ? pearl : rose, 1, 3, 1, milk, 0, () => tag)
        }
  }
}

const cache = new Map<string, BufferGeometry>()
export function shrimpGeometry(krill: boolean, close = true) {
  const key = String(krill) + String(close)
  let source = cache.get(key)
  if (!source) {
    const s = new Surface()
    s.curveSamples = 24
    const profile = krill ? pelagic : cherry
    if (krill) filterBasket(s, close)
    else feet(s, close)
    swimmerets(s, krill, close, profile)
    tail(s, krill, close)
    mantle(s, krill, close, profile)
    face(s, krill, close)
    source = s.finish()
    cache.set(key, source)
  }
  return schoolGeometry(source)
}
