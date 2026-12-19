import { Color, Vector3 } from 'three'
import { Surface, tau } from './geometry.ts'
import type { Four, V3 } from './geometry.ts'

export const tint = (value: number) => new Color(value)
export const sides = [-1, 1]

// All three 1254 px plates share the same top-left origin. A zero UV is
// reserved for appendages coloured in the mesh itself.
export function pixel(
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

// A domed, oriented cornea. Store Cartesian iris coordinates so the pupil
// has no texture seam and turns along with the lens. The rear half remains
// embedded in the orbit through each blink or movement of the stalk.
export function cornea(s: Surface, centre: V3, size: V3, look: V3, detail: boolean, joint: V3 = [0, 0, 0]) {
  const forward = new Vector3(...look).normalize()
  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), forward).normalize()
  const up = new Vector3().crossVectors(forward, right)
  const p = new Vector3(),
    start = new Vector3(...centre)
  const tag: Four = [...joint, -9]
  s.grid(
    detail ? 28 : 12,
    detail ? 15 : 7,
    (u, t) => {
      const x = Math.cos(tau * u) * Math.sin(t * Math.PI)
      const y = Math.sin(tau * u) * Math.sin(t * Math.PI)
      p.copy(start)
        .addScaledVector(right, x * size[0])
        .addScaledVector(up, y * size[1])
        .addScaledVector(forward, Math.cos(t * Math.PI) * size[2])
      s.vertex(p.x, p.y, p.z, 0.5 + 0.5 * x, 0.5 + 0.5 * y, undefined, tag)
    },
    true,
  )
}

// Round profiles retain a little width at their poles. Seal each endpoint
// with the same joint weights and UVs as the last circular section.
export function cap(s: Surface, start: number, stride: number, reverse = false) {
  for (let j = 1; j < stride - 1; j++) {
    if (reverse) s.faces.push(start, start + j + 1, start + j)
    else s.faces.push(start, start + j, start + j + 1)
  }
}
