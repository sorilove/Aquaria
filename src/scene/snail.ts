import { clamp, mix } from '../world/catalog.ts'
import { Surface, tau, section } from './geometry.ts'
import type { Four, V3 } from './geometry.ts'
import { cap, cornea, sides, tint } from './anatomy.ts'

const sole: Four[] = [
  [-0.467, -0.159, -0.196, 0.003],
  [-0.411, -0.116, -0.216, 0.109],
  [-0.319, -0.061, -0.219, 0.146],
  [-0.203, -0.029, -0.219, 0.161],
  [-0.082, -0.027, -0.219, 0.174],
  [0.059, -0.033, -0.219, 0.177],
  [0.189, -0.089, -0.219, 0.148],
  [0.31, -0.155, -0.218, 0.096],
  [0.398, -0.199, -0.211, 0.006],
]
const umber = tint(0x573424),
  buff = tint(0xe3ae6e),
  mantle = tint(0x785544)

// The opening expands with each revolution. The spire grows along an
// oblique axis, so the winding is visible from the rear as well as above.
// Reversing the same curve at the mouth gives an exact fit for the lip.
function whorl(theta: number, a: number): V3 {
  const cs = Math.cos(a),
    sn = Math.sin(a)
  const grow = Math.exp(-0.072 * theta - 0.235 * Math.max(0, theta - 3.96))
  const opening = clamp(1 - theta / 1.56)
  const distance = 0.324 - grow * (0.381 - 0.351 * cs)
  const radius = (0.132 + 0.187 * sn) * grow
  const d = theta + 0.12
  const v = -Math.cos(d) * radius * (1 - 0.323 * opening)
  const w = Math.sin(d) * radius
  return [
    0.084 + 0.935 * distance - 0.078 * v - 0.354 * w,
    0.017 + 0.091 * distance + 1.023 * v,
    -0.021 + 0.365 * distance - 0.04 * v + 0.972 * w,
  ]
}

function shell(s: Surface, close: boolean) {
  const cols = close ? 70 : 34,
    rows = close ? 174 : 66
  const start = s.points.length / 3
  const ochre = tint(0xffc059)
  s.grid(cols, rows, (u, t) => {
    const angle = u * tau
    const theta = 16 * (0.38 * t + 0.62 * t * t)
    const p = whorl(theta, angle)
    s.vertex(...p, 0, 0, ochre, [theta, Math.cos(angle), Math.sin(angle), 0])
  })
  cap(s, start + rows * (cols + 1), cols)
  const lip: V3[] = []
  for (let j = 0; j <= 60; j++) lip.push(whorl(0, (j * tau) / 60))
  s.tube(
    lip,
    [0.007, 0.009, 0.008, 0.006, 0.007],
    tint(0xc4a777),
    close ? 85 : 41,
    close ? 9 : 5,
    1,
    tint(0xd6b787),
    0.036,
    (t) => [t, 0, 0, 1],
  )
  s.grid(cols, close ? 13 : 7, (u, t) => {
    const [x, y, z] = whorl(0, u * tau)
    s.vertex(mix(-0.011, x, t), mix(-0.081, y, t), mix(-0.044, z, t), 0, 0, tint(0x45291c), [t, 0, 0, 1])
  })
}

export function snail(s: Surface, close: boolean) {
  const cols = close ? 42 : 20,
    rows = close ? 74 : 30
  const start = s.points.length / 3
  s.grid(cols, rows, (u, t) => {
    const x = mix(-0.467, 0.398, t)
    const [top, bed, width] = section(sole, x)
    const v = Math.cos(tau * u)
    const soft = 0.5 + 0.5 * v
    const h = soft ** 1.94
    const y = mix(bed, top, h)
    const z = Math.sin(tau * u) * width * (1 - 0.173 * v)
    const shade = mantle.clone().lerp(buff, clamp(0.83 - 2 * h))
    s.vertex(x, y, z, 0, 0, shade, [t, h, v, 2])
  })
  cap(s, start, cols, true)
  cap(s, start + rows * (cols + 1), cols)
  // The operculum is carried just above the trailing edge of the foot.
  s.sphere(
    [0.111, -0.123, 0.023],
    [0.179, 0.042, 0.134],
    umber,
    close ? 30 : 14,
    close ? 18 : 9,
    [0, 0, 0, 3],
  )
  s.sphere([-0.364, -0.133, 0], [0.107, 0.074, 0.119], mantle, close ? 34 : 16, close ? 18 : 9, [0, 0, 0, 4])
  // The muzzle widens and splits into two soft lips as it reaches
  // the sand. Keep its base buried inside the head while grazing.
  s.grid(
    close ? 32 : 16,
    close ? 17 : 9,
    (u, t) => {
      const a = tau * u,
        c = Math.cos(a),
        v = Math.sin(a)
      const notch = Math.exp(-v * v * 14) * t * t
      const r = (1 - t ** 8) ** 0.5
      const x = -0.408 - 0.084 * t + 0.014 * notch
      const y = -0.153 - 0.046 * t + (0.038 - 0.021 * t) * c * r
      const z = (0.071 + 0.02 * Math.sin(Math.PI * t)) * v * r
      s.vertex(x, y, z, 0, 0, mantle, [t, c, v, 5])
    },
    true,
  )
  for (const side of sides) {
    // Nerites have eyes on short peduncles at the outer bases of the
    // tentacles. Only the two sensory whips project far from the head.
    const root: V3 = [-0.393, -0.087, side * 0.081]
    const stem: V3 = [-0.418, -0.079, side * 0.119]
    const eye: V3 = [-0.437, -0.061, side * 0.139]
    s.tube(
      [root, stem, eye],
      [0.027, 0.018, 0.013],
      mantle,
      close ? 15 : 8,
      close ? 12 : 7,
      1,
      umber,
      0.033,
      (t) => [t, 0, side, 6],
    )
    s.sphere(eye, [0.019, 0.018, 0.017], umber, close ? 18 : 10, close ? 11 : 7, [1, 0, side, 6])
    cornea(s, [-0.443, -0.058, side * 0.147], [0.011, 0.011, 0.009], [-0.61, 0.22, side], close, [1, 0, side])
    const antenna: V3[] = [
      root,
      [-0.424, -0.048, side * 0.097],
      [-0.477, 0.038, side * 0.132],
      [-0.518, 0.083, side * 0.143],
      [-0.55, 0.109, side * 0.197],
      [-0.561, 0.118, side * 0.211],
    ]
    s.tube(
      antenna,
      [0.015, 0.008, 0.0054, 0.0035, 0.0022, 0.00148],
      mantle,
      close ? 43 : 21,
      close ? 12 : 8,
      1,
      umber,
      0.029,
      (t) => [t, 0, side, 7],
      true,
    )
    const rim: V3[] = []
    for (let i = 0; i <= 20; i++) {
      const x = mix(-0.445, 0.369, i / 20)
      rim.push([x, -0.207, side * section(sole, x)[2] * 1.012])
    }
    s.tube(
      rim,
      [0.004, 0.008, 0.009, 0.006, 0.003],
      buff,
      close ? 44 : 16,
      close ? 7 : 4,
      1,
      mantle,
      0,
      (t) => [t, 0, side, 8],
    )
  }
  shell(s, close)
}
