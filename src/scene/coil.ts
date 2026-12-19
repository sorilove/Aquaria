import { clamp, mix } from '../world/catalog.ts'
import type { Animal } from '../world/life.ts'
import type { V3 } from './geometry.ts'
import { poseWidth } from './finPose.ts'

export const horsePath: V3[] = [
  [115, 167, 12],
  [144, 159, 18],
  [185, 136, 15],
  [214, 103, 40],
  [256, 77, 49],
  [301, 67, 46],
  [344, 96, 47],
  [357, 138, 46],
  [332, 181, 61],
  [307, 219, 73],
  [302, 261, 78],
  [307, 310, 76],
  [312, 351, 56],
  [332, 392, 43],
  [352, 442, 36],
  [362, 491, 30],
  [351, 543, 29],
  [317, 577, 24],
  [267, 584, 22],
  [235, 556, 22],
  [236, 518, 18],
  [257, 489, 16],
  [286, 485, 14],
  [300, 504, 12],
  [292, 524, 10],
  [278, 525, 7],
  [275, 512, 3],
]

// Measured along the model's centreline. Unwrap the tangent so the final
// curl makes a full turn instead of changing direction at +/-pi.
const root = 13
const links: { x: number; y: number; angle: number; length: number }[] = []
let last = 1.3
for (let j = root; j < horsePath.length; j++) {
  const a = horsePath[j],
    b = horsePath[Math.min(horsePath.length - 1, j + 1)]
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  if (dx || dy) {
    const delta = Math.atan2(dy, dx) - last
    last += Math.atan2(Math.sin(delta), Math.cos(delta))
  }
  links.push({ x: (a[0] - 298) / 602, y: (311 - a[1]) / 602, angle: last, length: Math.hypot(dx, dy) / 602 })
}

// Every section of the tail is a rotated ring. Put the centre and
// rotation in the same per-animal atlas as the rest of the aquarium.
// Successive links keep their length while uncoiling and curling up.
export function putCoil(data: Float32Array, row: number, a: Animal) {
  const w = a.undulation!
  let x = links[0].x,
    y = links[0].y,
    prev = 0
  let j = row * poseWidth * 4
  for (let i = 0; i < links.length; i++) {
    const link = links[i]
    const t = i / (links.length - 1)
    const curl = clamp((w.stretch - 0.019 * t) * (1.28 - 0.31 * t))
    const drift = 0.081 * Math.sin(2.38 * w.clock - 4.01 * t) + 0.18 * w.drift - 0.12 * w.bank
    const extension = 0.78 + 0.28 * Math.sin(t * 3.69 - 1.13) + 0.14 * t + 0.4 * (1 - t) ** 6
    const angle = mix(link.angle, extension, curl) + drift * Math.sin(2.18 * t)
    const delta = link.angle - angle
    const twist = i ? (prev + delta) / 2 : 0
    data[j++] = x
    data[j++] = y
    data[j++] = Math.cos(twist)
    data[j++] = Math.sin(twist)
    x += link.length * Math.cos(angle)
    y -= link.length * Math.sin(angle)
    prev = delta
  }
}
