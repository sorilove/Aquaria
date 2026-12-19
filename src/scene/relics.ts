import * as T from 'three'
import { clamp, floorY, rng } from '../world/catalog.ts'
import type { Item, Tank } from '../world/catalog.ts'
import { Kit } from './kit.ts'
import { v, tau } from './geometry.ts'
import type { V3 } from './geometry.ts'
import type { Assets } from './assets.ts'
import { aged } from './patina.ts'

// Sample the bank in the frame of a placed object, including editor changes.
// Lifting the prop clear of the bottom restores its unburied shape.
function localBank(tank: Tank, it: Item) {
  const a = (it.angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  const centre = floorY(it.x, it.z, tank)
  return (x: number, z: number) =>
    ((floorY(it.x + (c * x + s * z) * it.scale, it.z + (c * z - s * x) * it.scale, tank) - centre) /
      it.scale) *
    (1 - clamp(it.y / 0.55))
}

class Link extends T.Curve<T.Vector3> {
  constructor() {
    super()
  }
  override getPoint(t: number, target = v()) {
    return target.set(0.089 * Math.cos(tau * t), 0.137 * Math.sin(tau * t), 0)
  }
}

export function anchor(art: Assets, it: Item, tank: Tank) {
  const root = new T.Group()
  const kit = new Kit(art)
  const iron = aged(art, 'iron', it.uid)
  const ring: V3 = [0, 2.51, 0]
  const horizontal: V3 = [0, 0, Math.PI / 2]
  kit.torus(iron, ring, 0.213, 0.057)
  kit.cyl(iron, [0, 1.36, 0], 0.134, 2.014, 0.098)
  kit.cyl(iron, [0, 2.13, 0], 0.085, 1.692, 0.085, horizontal)
  kit.box(iron, [0, 2.135, 0], [0.272, 0.218, 0.248], 0.044)
  for (const y of [0.427, 1.971, 2.288]) kit.cyl(iron, [0, y, 0], y > 1 ? 0.127 : 0.162, 0.067)
  // A forged crown and broad triangular palms grow out of the curved arms.
  kit.sphere(iron, [0, 0.318, 0], [0.217, 0.19, 0.14])
  for (const s of [-1, 1]) {
    kit.sphere(iron, [s * 0.86, 2.13, 0], [0.107, 0.107, 0.107])
    for (const x of [0.192, 0.75]) kit.cyl(iron, [s * x, 2.13, 0], 0.113, 0.046, 0.111, horizontal)
    kit.cord(
      iron,
      [
        [0, 0.256, 0],
        [s * 0.43, 0.324, 0],
        [s * 0.776, 0.511, 0],
        [s * 1.07, 0.968, 0],
      ],
      0.102,
      11,
    )
    const palm = new T.Shape()
    palm.moveTo(-0.244, -0.055)
    palm.quadraticCurveTo(-0.152, 0.062, 0.04, 0.399)
    palm.quadraticCurveTo(0.161, 0.11, 0.274, -0.108)
    palm.lineTo(0.013, -0.027)
    palm.closePath()
    const plate = new T.ExtrudeGeometry(palm, {
      depth: 0.058,
      bevelThickness: 0.029,
      bevelSize: 0.016,
      bevelSegments: 3,
    })
    kit.piece(iron, plate, [s * 1.017, 0.844, -0.029], [0, s * 0.34, s * 0.384])
    kit.cyl(iron, [s * 0.997, 0.799, 0], 0.116, 0.299, 0.078, [0, 0, -s * 0.37], 8)
  }
  const body = kit.finish()
  body.rotation.z = -0.12
  body.position.y = -0.178
  body.updateMatrix()
  root.add(body)
  // Adjacent links pass through each other's eye. Space their centres by
  // arc length, not by height. Parallel transport avoids flipping a link
  // when the chain goes from hanging to lying flat across the substrate.
  const link = new T.TubeGeometry(new Link(), 28, 0.026, 8, true)
  const links = new T.InstancedMesh(link, iron, 18)
  links.name = 'chain'
  root.add(links)
  root.userData.update = (item: Item) => {
    const h = localBank(tank, item)
    const entry = v(0.213, 2.51, 0).applyMatrix4(body.matrix)
    const foot = 0.102 + 0.5 * (h(0.94, 0.4) + h(1.145, 0.505))
    const path = new T.CatmullRomCurve3([
      entry,
      v(0.67, 2.254, 0.055),
      v(0.764, 2.084, 0.132),
      v(0.798, 1.884, 0.21),
      v(0.818, 1.27 + foot * 0.28, 0.247),
      v(0.822, 0.639 + foot * 0.76, 0.25),
      v(0.87, 0.159 + foot, 0.311),
      v(1.037, 0.012 + foot, 0.454),
      v(1.38, 0.094 + h(1.38, 0.612), 0.612),
      v(1.91, 0.088 + h(1.91, 0.49), 0.49),
      v(2.34, 0.085 + h(2.34, 0.144), 0.144),
    ])
    const length = path.getLength()
    const pitch = Math.min(0.217, (length - 0.072) / (links.count - 1))
    const axis = v(0, 0, 1),
      m = new T.Matrix4(),
      binormal = v()
    for (let i = 0; i < links.count; i++) {
      const t = (0.069 + i * pitch) / length
      const centre = path.getPointAt(t)
      // A rigid link follows a chord across the bend, not the instantaneous
      // tangent at a single point on the bank.
      const arc = (pitch * 0.927) / length
      const tangent = path
        .getPointAt(Math.min(1, t + arc))
        .sub(path.getPointAt(Math.max(0, t - arc)))
        .normalize()
      axis.addScaledVector(tangent, -axis.dot(tangent)).normalize()
      binormal.crossVectors(axis, tangent)
      m.makeBasis(axis, tangent, binormal)
      m.multiply(new T.Matrix4().makeRotationY(((i % 2) * Math.PI) / 2 + 0.17 * Math.sin(i * 0.65)))
      m.setPosition(centre)
      links.setMatrixAt(i, m)
    }
    links.instanceMatrix.needsUpdate = true
    links.computeBoundingSphere()
  }
  root.userData.update(it)
  return root
}

function coins() {
  // Raised rims, a struck centre, small eccentricities along the milled edge.
  const profile = [
    [0, -0.012],
    [0.074, -0.012],
    [0.091, -0.014],
    [0.102, -0.009],
    [0.1035, 0.008],
    [0.097, 0.014],
    [0.09, 0.015],
    [0.084, 0.01],
    [0.074, 0.01],
    [0.071, 0.012],
    [0.063, 0.011],
    [0.034, 0.014],
    [0, 0.014],
  ]
  const g = new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    32,
  )
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      a = Math.atan2(z, x)
    const ripple = 1 + 0.015 * Math.sin(4 * a + 0.52) + 0.011 * Math.cos(9 * a)
    p.setXYZ(i, x * ripple, p.getY(i), z * ripple)
  }
  g.computeVertexNormals()
  return g
}

export function chest(art: Assets, it: Item, tank: Tank) {
  const kit = new Kit(art),
    lid = new Kit(art)
  const r = rng(it.uid * 382 + 91)
  const wood = aged(art, 'oak', it.uid)
  const band = aged(art, 'brass', it.uid)
  const dark = aged(art, 'iron', it.uid + 47)
  const keyhole = kit.material(0x0c0805, 0.83)
  const face: V3 = [Math.PI * 0.5, 0, 0],
    across: V3 = [0, 0, Math.PI * 0.5]
  kit.box(wood, [0, 0.348, 0], [1.929, 0.977, 1.149], 0.044)
  for (let k = 0; k < 5; k++) {
    kit.box(wood, [r(-0.012, 0.012), k * 0.176 + 0.037, 0], [1.986, 0.172, 1.205 + r(0, 0.024)], 0.012, [
      0,
      r(-0.009, 0.009),
      r(-0.005, 0.005),
    ])
  }
  for (const y of [0.129, 0.851]) kit.box(band, [0, y, 0], [2.048, 0.115, 1.274], 0.019)
  kit.box(wood, [0, 0.892, 0], [1.91, 0.027, 1.15], 0.015)
  for (const side of [-1, 1]) {
    const x = side * 0.714
    kit.box(band, [x, 0.473, 0], [0.158, 0.917, 1.3], 0.012)
    kit.box(band, [side * 0.96, 0.45, 0], [0.11, 0.88, 0.234], 0.008)
    for (const z of [-0.609, 0.609]) kit.box(band, [side * 0.95, 0.465, z], [0.117, 0.87, 0.059], 0.016)
    for (const y of [0.122, 0.32, 0.64, 0.847]) {
      kit.sphere(dark, [x, y, 0.65], [0.029, 0.029, 0.021])
      kit.sphere(dark, [side * 0.96, y, 0.64], [0.023, 0.024, 0.016])
    }
    kit.box(dark, [x, 0.812, -0.637], [0.134, 0.238, 0.077])
    kit.cyl(band, [x, 0.945, -0.655], 0.05, 0.24, 0.05, across, 14)
    kit.cyl(band, [side * 1.023, 0.547, 0], 0.073, 0.098, 0.075, across)
    kit.torus(band, [side * 1.075, 0.442, 0], 0.13, 0.022, [0, Math.PI * 0.5, 0])
    for (const y of [0.127, 0.841])
      for (const k of [0.208, 0.52]) {
        kit.sphere(dark, [side * k, y, 0.638], [0.024, 0.024, 0.021])
      }
  }
  // Escutcheon, bevel, recess and a dark tapered key slot.
  kit.box(band, [0, 0.67, 0.65], [0.342, 0.416, 0.081], 0.033)
  kit.box(dark, [0, 0.687, 0.698], [0.261, 0.32, 0.044], 0.021)
  kit.cyl(band, [0, 0.675, 0.718], 0.121, 0.024, 0.114, face)
  kit.torus(band, [0, 0.675, 0.73], 0.113, 0.01)
  kit.cyl(keyhole, [0, 0.711, 0.729], 0.038, 0.016, 0.038, face, 14)
  kit.cyl(keyhole, [0, 0.651, 0.725], 0.039, 0.097, 0.016, [0, Math.PI * 0.25, 0], 4)
  for (const side of [-1, 1])
    for (const y of [0.508, 0.831]) kit.sphere(band, [side * 0.121, y, 0.695], [0.015, 0.015, 0.012])

  // Hollow barrel lid. Individual staves show from both sides, the arches
  // and copper straps follow the same circular section all the way around.
  const arc = (t: number): [number, number] => [0.789 * Math.cos(t) - 0.484, 0.614 + 0.789 * Math.sin(t)]
  const segments = 11
  const span = 1.844
  const staveWidth = 2 * 0.789 * Math.tan((span * 0.5) / segments)
  for (let k = 0; k < segments; k++) {
    const t = ((k + 0.5) / segments - 0.5) * span
    const [y, z] = arc(t)
    // +Z follows the arc tangent (-sin t,cos t) in the YZ plane.
    lid.box(wood, [0, y, z], [1.961, 0.108, staveWidth + 0.004], 0.008, [t, 0, 0])
    for (const x of [-0.944, -0.712, 0.712, 0.944]) {
      const w = Math.abs(x) > 0.8 ? 0.081 : 0.143
      lid.box(band, [x, y, z], [w, 0.15, 0.147], 0.009, [t, 0, 0])
      if (k % 2 === 0 && w > 0.13)
        for (const side of [-1, 1])
          lid.sphere(
            dark,
            [x, y + side * 0.076 * Math.cos(t), z + side * 0.076 * Math.sin(t)],
            [0.025, 0.021, 0.022],
          )
    }
  }
  const end = new T.Shape()
  end.moveTo(0, -0.027)
  for (let j = 0; j <= segments; j++) {
    const [y, z] = arc((j / segments - 0.5) * span)
    end.lineTo(z, y)
  }
  end.closePath()
  for (const side of [-1, 1])
    lid.piece(
      wood,
      new T.ExtrudeGeometry(end, { depth: 0.088, bevelThickness: 0.009, bevelSize: 0.005, bevelSegments: 2 }),
      [side * 0.91 + 0.044, 0, 0],
      [0, -Math.PI * 0.5, 0],
    )
  for (const z of [0.011, 1.217]) lid.box(band, [0, 0.002, z], [2.012, 0.171, 0.083], 0.014)
  lid.box(band, [0, -0.039, 1.282], [0.232, 0.069, 0.199], 0.012)
  lid.cyl(dark, [0, -0.037, 1.333], 0.036, 0.075)
  lid.group.position.set(0, 0.939, -0.628)
  lid.group.rotation.x = -1.706
  lid.group.name = 'barrel-lid'
  kit.group.add(lid.finish())
  const faceMetal = aged(art, 'gold', it.uid)
  const pile: T.Matrix4[] = []
  const coin = new T.Object3D()
  for (let layer = 0; layer < 7; layer++) {
    const nx = 9 - layer,
      nz = 5 - Math.floor(0.64 * layer)
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const x = (i - (nx - 1) * 0.5) * 0.195 + r(-0.026, 0.026) + 0.015 * layer
        const z = (j - (nz - 1) * 0.5) * 0.19 + r(-0.017, 0.017)
        const slope = r(-0.24, 0.24)
        coin.position.set(x, 0.923 + layer * 0.027 + r(-0.007, 0.01), z)
        coin.rotation.set(z * -0.59 + r(-0.18, 0.17), r(0, tau), x * -0.41 + slope, 'YXZ')
        coin.scale.setScalar(r(0.84, 1.057))
        coin.updateMatrix()
        pile.push(coin.matrix.clone())
      }
  }
  const spill: number[][] = []
  for (let tryNo = 0; tryNo < 88 && spill.length < 14; tryNo++) {
    const x = r(-1.15, 1.13),
      z = r(0.685, 1.292)
    if (spill.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 0.202)) continue
    spill.push([x, z, r(0.006, 0.023), r(-0.093, 0.095), r(0, tau), r(-0.17, 0.17), r(0.82, 1.089)])
  }
  const money = new T.InstancedMesh(coins(), faceMetal, pile.length + spill.length)
  money.name = 'coins'
  pile.forEach((m, i) => money.setMatrixAt(i, m))
  kit.group.add(money)
  const group = kit.finish()
  group.userData.update = (item: Item) => {
    const h = localBank(tank, item)
    for (const [i, [x, z, y, rx, ry, rz, size]] of spill.entries()) {
      const H = h(x, z)
      coin.position.set(x, y + H, z)
      coin.rotation.set(
        rx - Math.atan2(h(x, z + 0.044) - H, 0.044),
        ry,
        rz + Math.atan2(h(x + 0.044, z) - H, 0.044),
        'XZY',
      )
      coin.scale.setScalar(size)
      coin.updateMatrix()
      money.setMatrixAt(i + pile.length, coin.matrix)
    }
    money.instanceMatrix.needsUpdate = true
    money.computeBoundingSphere()
  }
  group.userData.update(it)
  return group
}

// A drum is a single carved piece. The fluting, shadowed joints, inset
// bearing faces and broken top all follow one continuous radial profile.
export function drums(
  kit: Kit,
  material: T.Material,
  x: number,
  h: number,
  radius: number,
  seed: number,
  broken: boolean,
) {
  const height = h - 0.785
  const count = Math.ceil(height / 1.13)
  const phase = seed * 4.17
  const level = (i: number, a: number) => {
    const base = (i * height) / count
    if (i === 0) return 0
    if (i === count) {
      if (!broken) return height
      const edge =
        0.391 +
        0.261 * Math.sin(a + phase) +
        0.155 * Math.cos(3 * a + phase) +
        0.091 * Math.sin(7 * a) +
        0.06 * Math.sin(a * 17.0 + phase)
      return height - edge - 0.033 * Math.sin(35 * a + phase)
    }
    return base + 0.024 * Math.sin(a * 3 + phase + i) + 0.013 * Math.cos(a * 7 + 2 * i)
  }
  const rows = [-2, -1, 0, 0.023, 0.069, 0.17, 0.29, 0.41, 0.55, 0.67, 0.8, 0.94, 0.983, 1, 2, 3]
  const detail = 18 * 6
  for (let i = 0; i < count; i++) {
    const basal = broken && i === count - 1
    const mesh = new T.BufferGeometry(),
      pos: number[] = [],
      uv: number[] = [],
      tri: number[] = []
    const width = detail + 1
    for (let row = 0; row < rows.length; row++)
      for (let j = 0; j < width; j++) {
        const a = (tau * j) / detail,
          t = clamp(rows[row])
        const y0 = level(i, a),
          y1 = level(i + 1, a)
        let y = y0 + (y1 - y0) * t
        const dist = y / height
        const weather = 0.004 * (Math.cos(5.13 * y + 7 * a) + Math.sin(9.61 * y - 13 * a + phase))
        const groove = Math.pow(Math.max(0, 0.54 - 0.589 * Math.cos(a * 18)), 0.64)
        const chip = Math.max(0, Math.sin(4.71 * y + 5 * a + phase) * Math.sin(7.56 * y - 2 * a) - 0.672)
        let span =
          radius * (1.021 - 0.123 * dist + 0.037 * Math.sin(dist * Math.PI)) -
          0.042 * groove +
          weather -
          0.169 * chip
        if (t === 0 || t === 1) {
          span -= 0.017
          y += t === 0 ? 0.004 : -0.004
        }
        if (rows[row] === -1) {
          span *= 0.82
          y -= 0.015
        }
        if (rows[row] === 2) {
          span *= 0.82
          y += 0.015
        }
        if (row === 0) {
          span = 0
          y = (i * height) / count - 0.012
        }
        if (row === rows.length - 1) {
          span = 0
          y = basal ? height - 0.425 : ((i + 1) * height) / count + 0.012
        }
        pos.push(Math.sin(a) * span, y, Math.cos(a) * span)
        uv.push(j / detail, t)
        if (j && row) {
          const d = row * width + j,
            b = d - width
          tri.push(b - 1, b, d - 1, b, d, d - 1)
        }
      }
    mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    mesh.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    mesh.setIndex(tri)
    mesh.computeVertexNormals()
    kit.piece(material, mesh, [x, 0.785, 0])
  }
  for (const y of [0.797, 0.867, ...(broken ? [] : [h - 0.122, h - 0.051])]) {
    const rt = y > 1 ? 0.897 : 1.046
    kit.torus(material, [x, y, 0], radius * rt, 0.025, [Math.PI * 0.5, 0, 0])
  }
  if (broken) return
  kit.lathe(
    material,
    [x, h - 0.074, 0],
    [
      [0, 0],
      [radius * 0.891, 0],
      [radius * 0.912, 0.034],
      [0.454, 0.083],
      [0.531, 0.124],
      [0.525, 0.168],
      [0, 0.168],
    ],
  )
  for (let j = 0; j < 20; j++) {
    const a = (tau * j) / 20
    kit.cyl(
      material,
      [x + 0.476 * Math.sin(a), h + 0.028, 0.476 * Math.cos(a)],
      0.034,
      0.069,
      0.051,
      [0, a, 0],
      6,
    )
  }
}
