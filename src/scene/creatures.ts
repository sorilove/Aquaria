import { horsePath } from './coil.ts'
import { moonJelly } from './jelly.ts'
import { Color } from 'three'
import { mix, rng } from '../world/catalog.ts'
import type { Kind } from '../world/catalog.ts'
import { Surface, tau, section } from './geometry.ts'
import type { Four, V3 } from './geometry.ts'

const tint = (value: number) => new Color(value)
const eye = tint(0x171827),
  shine = tint(0xd7fbff)
const ivory = tint(0xe8cf91)
function pixel(
  s: Surface,
  x: number,
  y: number,
  z: number,
  u: number,
  v: number,
  flex: Four = [0, 0, 0, 0],
  c?: Color,
) {
  s.vertex(x, y, z, u / 1254, 1 - v / 1254, c, flex)
}
function eyes(s: Surface, x: number, y: number, z: number, r: number, anim?: Four) {
  for (const side of [-1, 1]) {
    s.sphere([x, y, side * z], [r, r * 0.94, r * 0.64], eye, 12, 8, anim)
    s.sphere(
      [x - r * 0.25, y + r * 0.24, side * (z + r * 0.57)],
      [r * 0.19, r * 0.18, r * 0.13],
      shine,
      6,
      4,
      anim,
    )
  }
}
function turtle(s: Surface) {
  const scutes: Four[] = [
    [0, 308, 320, 0.025],
    [0.08, 205, 419, 0.081],
    [0.29, 94, 535, 0.148],
    [0.5, 63, 565, 0.154],
    [0.73, 108, 515, 0.121],
    [0.91, 203, 416, 0.059],
    [1, 303, 317, 0.005],
  ]
  // Separate the shell's top and underside so the material can change at
  // the rim without interpolating UV values across the entire atlas.
  for (const upper of [true, false])
    s.grid(
      30,
      48,
      (u, t) => {
        const [a, b, height] = section(scutes, t)
        const phi = u * Math.PI
        const x = -0.296 + 0.797 * t,
          z = (b - a) * 0.0005 * Math.cos(phi)
        const y =
          Math.sin(phi) * (upper ? height : -0.076 * Math.sin(Math.PI * t)) +
          0.006 * Math.sin(t * 39) * Math.cos(phi) ** 8
        if (upper) pixel(s, x, y, z, (a + b) * 0.5 + z * 1000, mix(25, 714, t))
        else {
          const seam = Math.min(Math.abs(Math.sin(t * 16.1 + 0.18)), Math.abs(Math.cos(phi)) * 4)
          const shade = ivory
            .clone()
            .multiplyScalar(0.78 + 0.19 * Math.min(1, seam * 3.71) + 0.076 * Math.sin(t * 49))
          s.vertex(x, y, z, 0, 0, shade)
        }
      },
      !upper,
    )
  const head: Four[] = [
    [0, 345, 357, 0.003],
    [0.06, 282, 393, 0.047],
    [0.23, 215, 425, 0.077],
    [0.42, 165, 448, 0.085],
    [0.64, 150, 459, 0.086],
    [0.82, 178, 471, 0.073],
    [1, 238, 529, 0.08],
  ]
  s.grid(24, 28, (u, t) => {
    const [a, b, d] = section(head, t)
    const y = mix(a, b, 0.5 - 0.5 * Math.cos(u * tau))
    pixel(s, -0.527 + 0.292 * t, (379 - y) * 0.00059 - 0.032 * t, Math.sin(u * tau) * d, 643 + 551 * t, y, [
      1 - t,
      0,
      0,
      0,
    ])
  })
  eyes(s, -0.433, 0.052, 0.078, 0.016, [0.68, 0, 0, 0])
  for (const side of [-1, 1])
    for (const back of [false, true]) {
      const span = back ? 0.181 : 0.412
      for (const upper of [true, false])
        s.grid(
          13,
          26,
          (u, t) => {
            const angle = u * Math.PI
            const chord =
              (0.13 + 0.088 * Math.sin(t * 4.61)) * (back ? 0.65 : 1) * Math.min(1, 0.08 + 8 * (1 - t))
            const x = (back ? 0.235 : -0.211) + t * (back ? 0.19 : 0.057) + Math.cos(angle) * chord * 0.53
            const z = side * ((back ? 0.108 : 0.116) + span * t)
            const y =
              -0.024 - 0.17 * t * t * span + (upper ? 1 : -1) * 0.026 * Math.sin(angle) * (1 - t * 0.78)
            const tx = 39 + t * 534,
              ty = 979 + 27 * t + Math.cos(angle) * chord * 343
            const flex: Four = [0, side * t, +back, 0]
            if (upper) pixel(s, x, y, z, tx, ty, flex)
            else s.vertex(x, y, z, 0, 0, ivory.clone().multiplyScalar(0.73 + 0.24 * Math.sin(angle)), flex)
          },
          side > 0 === upper,
        )
    }
  s.tube(
    [
      [0.35, -0.02, 0],
      [0.46, -0.04, 0.01],
      [0.516, -0.088, 0.012],
    ],
    [0.031, 0.019, 0.001],
    tint(0x97885d),
  )
}
function ray(s: Surface) {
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
  for (const upper of [true, false]) {
    s.grid(
      106,
      upper ? 92 : 46,
      (u, t) => {
        const signed = 2 * u - 1
        const across = signed * (0.73 + 0.27 * signed * signed)
        const z = 0.484 * across
        const [start, end] = section(contour, 287 * Math.abs(across))
        const v = mix(start, end, t)
        const x = (v - 239) / 586
        const width = Math.sqrt(Math.max(0, 1 - across * across))
        const depth = Math.sqrt(Math.max(0, t * (1 - t) * 4)) * width
        const ridge = Math.exp(-z * z * 66)
        const rim = depth ** 0.76
        const edge = 0.008 * Math.cos(5 * x) * width + 0.016 * ridge
        if (upper) {
          // Sculpt the orbits and spiracles where they occur on the skin.
          // The atlas already includes the iris and the blue lateral line.
          const offset = Math.abs(287 * across) - 52
          const orbit = spot((v - 90) / 17, offset / 10)
          const socket = spot((v - 95) / 33, offset / 19)
          const vent = spot((v - 114) / 9, offset / 8)
          const eye = 0.027 * orbit + 0.018 * socket - 0.014 * vent
          const y = edge + 0.022 * rim + 0.066 * depth * ridge + eye * rim
          const centre = 937 - 5.5 * t
          pixel(
            s,
            x,
            y,
            z,
            centre + 287 * across,
            v,
            [x, z, 0, 0],
            tint(0xd1d8d5).multiplyScalar(0.83 + 0.21 * orbit),
          )
        } else {
          const y = edge - 0.021 * rim - 0.065 * depth * ridge
          const gill = spot((Math.abs(z) - 0.094) / 0.027, (x + 0.13) / 0.111)
          const mouth = spot((x + 0.285 - 0.54 * z * z) / 0.009, z / 0.065)
          const fold = gill * 0.68 * Math.max(0, Math.cos(163 * x)) ** 3
          s.vertex(x, y, z, 0, 0, tint(0xe5d8c6).multiplyScalar(0.87 - fold - 0.61 * mouth), [x, z, 0, 0])
        }
      },
      !upper,
    )
  }
  // A single tapered tube with two blue side stripes. The markings
  // travel on precisely the same vertices as the body of the tail.
  s.grid(18, 39, (u, t) => {
    const ang = tau * u,
      y = Math.cos(ang),
      z = Math.sin(ang)
    const x = 0.154 + 0.881 * t
    const centre = 0.035 + 0.022 * (1 - t) ** 3 + 0.012 * Math.sin(5.04 * t) + 0.064 * t ** 4
    const radius = 0.0024 + 0.034 * (1 - t) ** 1.4 + 0.0054 * Math.exp(-((t - 0.25) ** 2) * 36)
    const stripe = Math.exp(-((y - 0.053) ** 2) * 15)
    const c = tint(0xa89668).lerp(tint(0x247ece), stripe * 0.92)
    c.multiplyScalar(0.72 + 0.113 * y + 0.12 * Math.sin(t * 50))
    s.vertex(x, centre + y * radius * 0.92, z * radius, 0, 0, c, [centre, radius, t, -1])
  })
  const last = s.points.length / 3 - 19
  for (let i = 1; i < 17; i++) s.faces.push(last, last + i, last + i + 1)
}

function seahorse(s: Surface) {
  // Sweep the snout, crown, belly and prehensile tail on a single curved
  // spine. The section taper rolls through a full turn at its tip.
  const profile = horsePath
  const neck = s.points.length / 3
  s.grid(32, 130, (u, t) => {
    const q = t * (profile.length - 1),
      i = Math.min(profile.length - 2, Math.floor(q))
    const a = profile[i],
      b = profile[i + 1],
      d = profile[Math.max(0, i - 1)],
      e = profile[Math.min(i + 2, profile.length - 1)]
    const v = q - i
    const dx = mix(b[0] - d[0], e[0] - a[0], v),
      dy = mix(b[1] - d[1], e[1] - a[1], v)
    const m = Math.hypot(dx, dy)
    const width = mix(a[2], b[2], v) * (0.95 + 0.056 * Math.cos(u * tau * 9) + 0.067 * Math.cos(260 * t))
    // Integrate the coronet and the little dorsal spines directly in
    // the plated rings. Every peak is supported by the adjacent scales.
    const ridge = Math.max(0, Math.cos(tau * u)) ** 31
    const crests = 0.5 + 0.5 * Math.cos(q * tau)
    const spike = q > 4.5 && q < 13.5 ? 10 * crests ** 2 * ridge : 0
    const x = mix(a[0], b[0], v) + ((width * Math.cos(u * tau) + spike) * dy) / m
    const y = mix(a[1], b[1], v) - ((width * Math.cos(u * tau) + spike) * dx) / m
    pixel(s, (x - 298) / 602, (311 - y) / 602, width * Math.sin(u * tau) * 0.00125, x, y, [
      t,
      (mix(a[0], b[0], v) - 298) / 602,
      (311 - mix(a[1], b[1], v)) / 602,
      0,
    ])
  })
  for (let j = 1; j < 31; j++) {
    const last = neck + 33 * 130
    s.faces.push(neck, neck + j + 1, neck + j, last, last + j, last + j + 1)
  }
  eyes(s, -0.145, 0.34, 0.043, 0.016, [0.154, 0, 0, 0])
  // Anchor the translucent dorsal web inside the curved back. Sample
  // colours from the atlas but use the swept shape for the silhouette.
  const dorsal = s.points.length / 3
  s.grid(32, 38, (around, t) => {
    const u = 0.5 - 0.5 * Math.cos(around * tau)
    const v = t * 2 - 1
    const height = Math.sqrt(Math.max(0, 1 - v * v))
    const along = 231 + 156 * t
    const offset = 57 + 11 * Math.cos(t * 4.3) + 6 * t * t
    const x = 298 + offset + u * (18 + 66 * height + 6 * Math.sin(8 * t))
    const y = along + u * (17 + 5 * Math.sin(Math.PI * t))
    const shell = Math.sin(around * tau)
    pixel(s, (x - 298) / 602, (311 - y) / 602, 0.003 * shell, 371 + 65 * u, 245 + 143 * t, [shell, u, t, 1])
  })
  const lower = dorsal + 38 * 33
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
        const x = 0.072 + span * (0.067 - 0.018 * r * r) + 0.003 * section * rounded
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

function shrimp(s: Surface, krill: boolean) {
  const sections: Four[] = krill
    ? [
        [80, 255, 269, 2],
        [156, 235, 286, 28],
        [236, 232, 307, 42],
        [317, 231, 298, 35],
        [384, 235, 282, 29],
        [466, 257, 301, 24],
        [543, 292, 304, 9],
        [606, 303, 324, 4],
      ]
    : [
        [699, 253, 261, 2],
        [772, 245, 298, 26],
        [818, 237, 317, 45],
        [905, 241, 334, 51],
        [999, 235, 321, 43],
        [1068, 230, 300, 35],
        [1135, 258, 299, 24],
        [1181, 298, 320, 14],
        [1224, 319, 350, 5],
      ]
  const start = sections[0][0],
    mid = start + 264
  const shade = tint(krill ? 0xfab09b : 0xe03217)
  s.grid(16, 42, (u, t) => {
    const x = start + t * 523
    const [top, bottom, d] = section(sections, x)
    const y = mix(top, bottom, 0.5 - 0.5 * Math.cos(u * tau))
    pixel(
      s,
      (x - mid) / 534,
      (292 - y) / 534,
      Math.sin(u * tau) * d * 0.00189 * (0.98 + 0.051 * Math.sin(t * 41)),
      x,
      y,
      [t, 0, 0, 0],
    )
  })
  eyes(s, -0.361, 0.075, 0.048, 0.025, [0.134, 0, 0, 0])
  const random = rng(krill ? 434 : 55)
  const membrane = tint(krill ? 0xc1b3a9 : 0xc24221)
  const light = tint(krill ? 0xc6e4eb : 0xffb08e)
  const claw = tint(krill ? 0xe9cdae : 0xd25832)
  for (const side of [-1, 1]) {
    // Jointed walking legs and a row of lamellar swimmerets have separate
    // stroke phases. In krill the front limbs spread into a feeding basket.
    const count = krill ? 7 : 5
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1),
        x = -0.289 + u * 0.293
      const stride = (u - 0.54) * 0.16 - 0.031
      const z = side * random(0.078, 0.109)
      const heel = krill ? -0.182 + u * 0.039 : -0.14
      const toe = x + stride + random(-0.033, 0.016)
      const path: V3[] = [
        [x, -0.016, z * 0.48],
        [x + 0.02, -0.071, z * 0.72],
        [x + stride * 0.81, -0.094, z],
        [toe, heel + 0.027, z * 1.14],
        [toe - 0.017, heel, z * 1.19],
      ]
      const swim = (t: number): Four => [0, t, side * 0.71 + u * 4.78, -1]
      s.tube(
        path,
        [0.007, 0.01, 0.008, 0.004, 0.006, 0.004, 0.003, 0.0009],
        claw,
        12,
        5,
        1,
        light,
        0.06,
        swim,
      )
      if (i < 2 && !krill) {
        s.tube(
          [path[3], [toe - 0.011, heel + 0.014, z * 1.11], [toe - 0.019, heel + 0.006, z * 1.16]],
          [0.003, 0.003, 0.0007],
          light,
          5,
          4,
          1,
          shade,
          0,
          (t) => swim(0.76 + 0.24 * t),
        )
      }
      if (krill)
        for (let j = 0; j < 4; j++) {
          const f = j / 4
          const k = mix(x + 0.02, x + stride * 0.81, f),
            h = mix(-0.071, -0.094, f)
          s.tube(
            [
              [k, h, z],
              [k - 0.027, h - 0.056, z * 0.69],
              [k - 0.043, h - 0.087, z * 0.36],
            ],
            [0.0023, 0.0014, 0.0001],
            light,
            4,
            3,
            1,
            membrane,
            0,
            (t) => swim(0.36 + 0.42 * t + 0.19 * f),
          )
        }
    }
    for (let i = 0; i < 5; i++) {
      const x = 0.046 + 0.054 * i,
        y = -0.027 + 0.079 * x,
        z = 0.041 * side
      const arm = random(0.06, 0.092) * (1 - 0.1 * i)
      s.grid(4, 7, (u, t) => {
        const half = 0.023 * (0.08 + Math.sin(t * 3.12) ** 0.6)
        const w = half * (u * 2 - 1)
        const pigment = membrane.clone().lerp(light, 0.54 * t + 0.21 * Math.cos(u * 17))
        s.vertex(x + w + t * t * 0.041, y - t * arm, z * (1 + t * 0.36) + w * 0.21, 0, 0, pigment, [
          0,
          t * 0.57,
          i * 1.3,
          -2,
        ])
      })
    }
    for (let j = 0; j < 3; j++) {
      const z = side * (0.1 + 0.03 * j)
      const y = [0.21, -0.164, 0.048][j]
      const d = j === 2 ? 0.197 : 0.413
      s.tube(
        [
          [-0.34, 0.06, 0.016 * side],
          [-0.452, 0.076, z * 0.36],
          [-0.44 - d * 0.49, 0.51 * y + 0.067, z],
          [-0.445 - d, y, z * 1.69],
        ],
        [0.0047, 0.0027, 0.0017, 0.0004],
        shade,
        16,
        4,
        1,
        claw,
        0,
        (t) => [0, t * 0.73, side + j, -3],
      )
    }
    for (let i = 0; i < 3; i++) {
      const off = (i + 0.12) * 0.032 * side
      s.grid(4, 9, (u, t) => {
        const w = (u - 0.5) * 0.061 * (0.07 + Math.sin(t * 3.08) ** 0.54)
        const fade = shade.clone().lerp(light, t * 0.46 + 0.19 * Math.cos(u * 12))
        s.vertex(
          0.347 + t * (0.158 - 0.012 * i),
          -0.02 - t * t * 0.068 + 0.012 * Math.sin(u * 3.14),
          off * t ** 1.5 + w,
          0,
          0,
          fade,
          [0.83 + t * 0.15, 0, 0, -2],
        )
      })
    }
  }
}

function snail(s: Surface) {
  s.grid(32, 24, (u, t) => {
    const a = u * tau,
      b = t * Math.PI
    const x = 0.113 + 0.33 * Math.cos(a) * Math.sin(b),
      y = 0.034 + 0.247 * Math.sin(a) * Math.sin(b)
    const z = 0.238 * Math.cos(b) + 0.011 * Math.cos(12 * a) * Math.sin(b)
    pixel(s, x, y, z, 395 + (x - 0.113) * 565, 888 - (y - 0.034) * 573)
  })
  const profile: Four[] = [
    [-0.447, 1012, 1020, 0.008],
    [-0.396, 989, 1030, 0.073],
    [-0.321, 968, 1044, 0.12],
    [-0.238, 974, 1057, 0.147],
    [-0.124, 997, 1063, 0.161],
    [0.005, 1024, 1066, 0.168],
    [0.159, 1036, 1066, 0.143],
    [0.287, 1044, 1061, 0.093],
    [0.37, 1052, 1056, 0.009],
  ]
  s.grid(26, 37, (u, t) => {
    const x = mix(-0.447, 0.37, t)
    const [a, b, width] = section(profile, x)
    const y = mix(a, b, 0.5 - 0.495 * Math.cos(tau * u))
    const ground = -0.222 + Math.max(0, (0.071 - t) * 0.53)
    const height = ground + (b - y) * 0.00147
    pixel(s, x, height, Math.sin(tau * u) * width, mix(114, 525, t), y, [t, 0, 0, -2])
  })
  for (const side of [-1, 1]) {
    const base: V3 = [-0.345, -0.125, side * 0.067]
    const tail: V3 = [-0.482, 0.139, side * 0.19]
    s.tube(
      [base, [-0.383, -0.052, side * 0.113], [-0.41, 0.052, side * 0.151], tail],
      [0.018, 0.012, 0.006, 0.004],
      tint(0x745438),
      14,
      7,
      1,
      tint(0x302823),
      0.055,
      (t) => [t, side, 0, -1],
    )
    s.sphere(tail, [0.009, 0.009, 0.009], eye, 8, 6, [1, side, 0, -1])
    s.tube(
      [base, [-0.438, -0.177, side * 0.091], [-0.511, -0.21, side * 0.117]],
      [0.009, 0.007, 0.002],
      ivory,
      7,
      5,
      1,
      tint(0x745438),
      0.055,
      (t) => [t, side * 0.19, 0, -1],
    )
  }
}
function star(s: Surface) {
  const col = tint(0xf05e2a)
  s.sphere([0, 0, 0], [0.143, 0.062, 0.143], col, 20, 10)
  const r = rng(202)
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5 + Math.PI
    s.grid(12, 15, (u, t) => {
      const width = 0.135 * (1 - t * 0.91) * Math.min(1, (1 - t) * 15)
      const x = 0.008 + t * 0.472,
        z = Math.cos(u * tau) * width
      const px = x * Math.cos(a) - z * Math.sin(a),
        pz = x * Math.sin(a) + z * Math.cos(a)
      pixel(s, px, Math.sin(tau * u) * width * 0.54, pz, 949 + pz * 553, 935 + px * 548)
    })
    for (let j = 0; j < 15; j++) {
      const t = j / 15,
        p = 0.096 + t * 0.365
      s.sphere(
        [p * Math.cos(a) + r(-0.01, 0.01), 0.056 * (1 - 0.86 * t), p * Math.sin(a) + r(-0.01, 0.01)],
        [0.012, 0.011, 0.012],
        tint(j % 2 ? 0xf8a542 : 0xe44720),
        5,
        4,
      )
    }
  }
}
function crab(s: Surface) {
  const red = tint(0xd44215),
    pale = tint(0xf5a059),
    dark = tint(0x381a12)
  // Project every calcified segment onto a small patch of the carapace.
  // The vertex colour adds banding at each joint and near the tips.
  function plate(start: number, light = 0.85) {
    for (let i = start; i < s.points.length / 3; i++) {
      const x = s.points[3 * i],
        y = s.points[3 * i + 1],
        z = s.points[3 * i + 2]
      s.uv[2 * i] = (310 + 81 * Math.sin(z * 21 + y * 32)) / 1254
      s.uv[2 * i + 1] = 1 - (920 + 70 * Math.sin(x * 33 + y * 26)) / 1254
      s.colors[3 * i] = light * (0.68 + 0.55 * s.colors[3 * i])
      s.colors[3 * i + 1] = light * (0.39 + 0.94 * s.colors[3 * i + 1])
      s.colors[3 * i + 2] = light * (0.34 + 1.53 * s.colors[3 * i + 2])
    }
  }
  s.grid(52, 28, (u, t) => {
    const a = tau * u,
      b = Math.PI * t
    const w = 1 + 0.039 * Math.cos(a * 17) * Math.sin(b) ** 3
    const x = Math.cos(a) * Math.sin(b) * 0.174 * w,
      z = Math.sin(a) * Math.sin(b) * 0.242 * w
    pixel(
      s,
      x,
      0.098 * Math.cos(b) + 0.013 * Math.cos(a * 7) * Math.sin(b) ** 2,
      z,
      313 + z * 536,
      904 + x * 546,
    )
  })
  for (const side of [-1, 1]) {
    s.sphere([-0.146, 0.061, 0.083 * side], [0.025, 0.024, 0.021], red)
    s.sphere([-0.155, 0.074, 0.084 * side], [0.021, 0.018, 0.018], eye)
    s.sphere([-0.167, 0.083, 0.089 * side], [0.004, 0.004, 0.004], shine)
    for (let i = 0; i < 4; i++) {
      const x = i * 0.062 - 0.078
      const pts: V3[] = [
        [x, -0.033, side * (0.15 - 0.014 * i)],
        [x - 0.01, 0.006, side * (0.249 - i * 0.009)],
        [x * 2.26 + 0.073, 0.044, side * (0.385 - i * 0.025)],
        [x * 2.52 + 0.056, -0.035, side * (0.464 - i * 0.041)],
        [x * 2.64 - 0.031, -0.116, side * (0.481 - i * 0.049)],
        [x * 2.68 - 0.102, -0.138, side * (0.469 - i * 0.05)],
      ]
      const radii = [0.029, 0.029, 0.022, 0.015, 0.009, 0.001]
      const start = s.points.length / 3
      for (let j = 0; j < pts.length - 1; j++) {
        const w = radii[j],
          end = radii[j + 1]
        const anim = (t: number): Four => [(j + t) * 0.2, i, side, 0]
        s.tube(
          [pts[j], pts[j + 1]],
          [w * 0.89, w * 1.19, end * 1.27, end * 0.83],
          j % 2 ? pale : red,
          6,
          7,
          1,
          j === 4 ? dark : red,
          0.08,
          anim,
        )
        if (j > 0) s.sphere(pts[j], [w * 1.05, w, w * 0.95], pale, 8, 5, anim(0))
      }
      plate(start, 1.29)
    }
    const start = s.points.length / 3
    s.tube(
      [
        [-0.11, 0.012, side * 0.158],
        [-0.161, 0.02, side * 0.244],
        [-0.186, 0.046, side * 0.303],
      ],
      [0.036, 0.052, 0.039],
      pale,
      12,
      9,
      1,
      red,
      0.11,
    )
    s.tube(
      [
        [-0.186, 0.046, side * 0.303],
        [-0.244, 0.079, side * 0.33],
        [-0.319, 0.096, side * 0.238],
      ],
      [0.038, 0.046, 0.053, 0.042],
      red,
      13,
      9,
      1,
      pale,
      0.094,
    )
    s.sphere([-0.321, 0.099, side * 0.193], [0.068, 0.057, 0.089], red, 16, 9)
    for (let j = 0; j < 14; j++) {
      const y = j * 0.008
      s.sphere(
        [-0.354 + 0.018 * Math.sin(j * 13.89), 0.138, side * (0.141 + y)],
        [0.008, 0.007, 0.005],
        pale,
        6,
        4,
      )
    }
    plate(start, 1.36)
    for (const j of [-1, 1]) {
      const claw: V3[] = [
        [-0.327 + j * 0.022, 0.101, side * 0.166],
        [-0.352 + j * 0.053, 0.108, side * 0.119],
        [-0.364 + j * 0.045, 0.103, side * 0.073],
        [-0.351 + j * 0.016, 0.091, side * 0.035],
      ]
      s.tube(claw, [0.03, 0.029, 0.024, 0.018, 0.01, 0.001], red, 16, 9, 1, dark, 0.079, (t) => [
        t,
        j,
        side,
        -1,
      ])
      for (let i = 1; i <= 4; i++) {
        const t = i / 6
        s.sphere([-0.353 + j * 0.027, 0.101, side * (0.142 - t * 0.11)], [0.008, 0.008, 0.009], ivory, 5, 4, [
          t,
          j,
          side,
          -1,
        ])
      }
    }
  }
}

export function creatureGeometry(k: Kind) {
  const s = new Surface()
  // Only explicit pixel() calls use the animal atlas. Procedural legs and
  // eyes have their own pigment and must not sample neighbouring animals.
  s.primitiveUV = k === 'jelly'
  switch (k) {
    case 'turtle':
      turtle(s)
      break
    case 'seahorse':
      seahorse(s)
      break
    case 'ray':
      ray(s)
      break
    case 'krill':
    case 'shrimp':
      shrimp(s, k === 'krill')
      break
    case 'star':
      star(s)
      break
    case 'crab':
      crab(s)
      break
    case 'snail':
      snail(s)
      break
    case 'jelly':
      moonJelly(s)
      break
  }
  return s.finish()
}
