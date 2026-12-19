import * as T from 'three'
import type { Assets } from './assets.ts'
import type { Item } from '../world/catalog.ts'
import { Kit } from './kit.ts'
import type { V3 } from './geometry.ts'
import { tau } from './geometry.ts'

const face: V3 = [Math.PI / 2, 0, 0],
  across: V3 = [0, 0, Math.PI / 2]
const black = 0x0c1419
const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']

function display(art: Assets) {
  const group = new T.Group()
  for (let n = 0; n < 2; n++)
    for (let i = 0; i < 7; i++) {
      const kit = new Kit(art)
      const m = kit.material(0x94ffe9)
      m.emissive.setHex(0x74ffcd)
      const x = (n - 0.5) * 0.14
      const [dx, dy] = [
        [0, 0.092],
        [0.05, 0.046],
        [0.05, -0.046],
        [0, -0.092],
        [-0.05, -0.046],
        [-0.05, 0.046],
        [0, 0],
      ][i]
      kit.box(m, [x + dx, dy, 0], dx === 0 ? [0.097, 0.017, 0.008] : [0.015, 0.084, 0.008], 0.003)
      group.add(kit.finish())
    }
  group.name = 'temperature'
  group.position.set(-0.024, 1.18, 0.283)
  return group
}

export function equipmentModel(art: Assets, it: Item) {
  const kit = new Kit(art)
  const rubber = kit.material(0x171e21, 0.77, 0.1)
  const caseMat = kit.material(0x1b2b32, 0.31, 0.19)
  const seam = kit.material(black, 0.72, 0.1)
  const rim = kit.material(0x69777c, 0.3, 0.59)
  const steel = kit.material(0xacc1ca, 0.26, 0.71)
  const teal = kit.material(0x188080, 0.4)
  const glass = kit.material(0x567482, 0.25, 0.38)
  const blackHole = kit.material(0x010506)
  const diode = kit.material(0x4aeab2)
  diode.name = 'led'
  const wire = (x: number, y: number) =>
    kit.cord(
      rubber,
      [
        [x, y, 0.11],
        [x - 0.073, y + 1.31, 0.114],
        [x + 0.044, y + 3.26, 0.08],
        [x - 0.04, 14, 0.03],
      ],
      0.035,
    )
  const cups = (y: number) => {
    kit.cyl(seam, [0, y, -0.17], 0.26, 0.14, 0.105, face)
    kit.cyl(rubber, [0, y, -0.246], 0.277, 0.028, 0.268, face)
    kit.cyl(caseMat, [0, y, -0.047], 0.114, 0.169, 0.114, face)
  }
  const pivot = new Kit(art)
  if (it.id === 'filter') {
    cups(-0.95)
    cups(1.03)
    kit.box(caseMat, [0, 0, 0.44], [1.025, 3.37, 0.89], 0.148)
    kit.box(seam, [0, -0.46, 0.47], [1.047, 1.94, 0.88], 0.136)
    kit.box(caseMat, [0, -0.46, 0.49], [1.062, 1.83, 0.869], 0.133)
    for (let j = 0; j < 13; j++) {
      const y = -1.163 + j * 0.111
      kit.box(blackHole, [0, y, 0.923], [0.824, 0.067, 0.014], 0.006)
      kit.box(rubber, [0, y + 0.035, 0.925], [0.82, 0.022, 0.022], 0.005)
      for (const side of [-1, 1]) kit.box(blackHole, [0.533 * side, y, 0.48], [0.014, 0.067, 0.57], 0.004)
    }
    kit.box(caseMat, [0, -0.47, 0.942], [0.066, 1.55, 0.044])
    kit.box(rim, [0, 0.57, 0.89], [0.76, 0.025, 0.01])
    kit.sphere(diode, [-0.334, 1.421, 0.872], [0.039, 0.04, 0.031])
    kit.box(teal, [0, -1.413, 0.896], [0.64, 0.041, 0.023])
    kit.cyl(rubber, [0, 1.059, 0.917], 0.275, 0.159, 0.243, face)
    pivot.cyl(caseMat, [0, 0, 0.139], 0.211, 0.347, 0.19, face)
    pivot.cyl(rim, [0, 0, 0.281], 0.204, 0.036, 0.207, face)
    pivot.cyl(blackHole, [0, 0, 0.32], 0.161, 0.012, 0.161, face)
    pivot.torus(teal, [0, 0, 0.337], 0.185, 0.016)
    pivot.group.position.set(0, 1.06, 0.93)
    wire(0.37, 1.61)
  } else if (it.id === 'air') {
    const m = kit.texture('lava', 0xabbdc0, 1.4)
    kit.cyl(rubber, [0, 0.03, 0], 0.413, 0.127)
    kit.torus(caseMat, [0, 0.088, 0], 0.382, 0.031, face)
    kit.cyl(m, [0, 0.107, 0], 0.372, 0.084)
    kit.cord(
      glass,
      [
        [0, 0.039, -0.22],
        [0, 0.073, -0.61],
        [0.35, 0.07, -1.02],
        [0.68, 0.05, -1.67],
        [1.35, -0.29, -2.9],
      ],
      0.039,
    )
    kit.cyl(teal, [0, 0.07, -0.424], 0.086, 0.23, 0.066, face)
  } else if (it.id === 'bio') {
    const foam = kit.texture('lava', 0x323e43, 1.47)
    kit.cyl(caseMat, [0, 0.059, 0], 0.654, 0.18)
    kit.cyl(glass, [0, 1.16, 0], 0.18, 1.84)
    for (let i = 0; i < 7; i++) {
      const y = 0.247 + i * 0.169
      kit.cyl(rubber, [0, y, 0], 0.52, 0.16)
      kit.cyl(foam, [0, y, 0], 0.637, 0.132)
      kit.torus(foam, [0, y + 0.05, 0], 0.622, 0.031, face)
    }
    kit.cyl(caseMat, [0, 1.35, 0], 0.354, 0.27, 0.193)
    kit.cyl(teal, [0, 1.46, 0], 0.221, 0.041)
    kit.torus(rim, [0, 2.086, 0], 0.17, 0.018, face)
    kit.cyl(blackHole, [0, 2.092, 0], 0.152, 0.017)
    kit.cord(
      rubber,
      [
        [0, 1.61, 0],
        [0.13, 1.62, -0.42],
        [0.13, 0.75, -0.78],
        [0.49, -0.076, -1.88],
      ],
      0.038,
    )
  } else if (it.id === 'pump') {
    cups(0)
    kit.cyl(caseMat, [0, 0, 0.17], 0.361, 0.4, 0.328, face)
    kit.sphere(rubber, [0, 0, 0.33], [0.29, 0.29, 0.28])
    pivot.group.position.set(0, 0, 0.42)
    pivot.cyl(caseMat, [0, 0, 0.163], 0.34, 0.399, 0.52, face)
    pivot.cyl(seam, [0, 0, 0.422], 0.46, 0.094, 0.471, face)
    pivot.cyl(blackHole, [0, 0, 0.483], 0.429, 0.043, 0.424, face)
    pivot.torus(teal, [0, 0, 0.329], 0.51, 0.033)
    for (let j = 0; j < 23; j++) {
      const a = (j * tau) / 23,
        x = Math.cos(a),
        y = Math.sin(a)
      pivot.cord(
        caseMat,
        [
          [x * 0.454, y * 0.454, 0.39],
          [x * 0.52, y * 0.52, 0.61],
          [x * 0.479, y * 0.479, 0.789],
          [x * 0.374, y * 0.374, 0.912],
        ],
        0.022,
        6,
        5,
      )
    }
    pivot.torus(caseMat, [0, 0, 0.905], 0.368, 0.043)
    pivot.torus(rim, [0, 0, 0.919], 0.385, 0.016)
    for (let i = 0; i < 3; i++)
      pivot.box(rubber, [0, 0, 0.886], [0.048, 0.766, 0.048], 0.009, [0, 0, (i * Math.PI) / 3])
    const blades = new Kit(art)
    blades.cyl(steel, [0, 0, 0.732], 0.113, 0.22, 0.074, face)
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5
      blades.box(rim, [0.232 * Math.cos(a), 0.232 * Math.sin(a), 0.699], [0.331, 0.113, 0.03], 0.014, [0, 0, a])
    }
    const rotor = blades.finish()
    rotor.name = 'rotor'
    pivot.group.add(rotor)
    wire(-0.258, 0)
  } else if (it.id === 'spray') {
    kit.cyl(glass, [0, 0, 0.333], 0.117, 4.87, 0.117, across)
    kit.cord(
      caseMat,
      [
        [-2.38, 0, 0.331],
        [-2.68, 0, 0.331],
        [-2.84, 0.205, 0.32],
        [-2.84, 2.11, 0.32],
      ],
      0.148,
      14,
    )
    for (const s of [-1, 1]) {
      kit.cyl(rubber, [s * 2.33, 0, 0.331], 0.146, 0.23, 0.145, across)
      kit.torus(teal, [s * 2.16, 0, 0.331], 0.117, 0.019, [0, Math.PI / 2, 0])
    }
    for (let i = -3; i <= 3; i++) {
      const jet = new Kit(art)
      jet.cyl(seam, [0, -0.046, 0.122], 0.054, 0.111, 0.062, [1.92, 0, 0])
      jet.cyl(blackHole, [0, -0.074, 0.175], 0.046, 0.019, 0.046, [1.92, 0, 0])
      const outlet = jet.finish()
      outlet.position.set(0.62 * i, 0, 0.331)
      outlet.name = 'outlet'
      kit.group.add(outlet)
    }
  } else if (it.id === 'heater') {
    cups(0.78)
    cups(-1.23)
    kit.cyl(steel, [0, -0.477, 0.184], 0.137, 2.88)
    kit.cyl(caseMat, [0, -1.94, 0.184], 0.128, 0.441, 0.185)
    kit.cyl(caseMat, [0, 0.97, 0.184], 0.177, 1.045, 0.174)
    for (let i = 0; i < 16; i++) kit.torus(rubber, [0, -1.63 + i * 0.129, 0.184], 0.145, 0.02, face)
    kit.box(rubber, [0, 1.18, 0.229], [0.49, 0.439, 0.1], 0.049)
    kit.box(blackHole, [0, 1.18, 0.273], [0.412, 0.337, 0.015])
    kit.torus(diode, [0.133, 1.25, 0.286], 0.024, 0.005)
    kit.sphere(diode, [0, 0.711, 0.357], [0.038, 0.038, 0.03])
    kit.cyl(teal, [0, 1.555, 0.184], 0.14, 0.133)
    kit.group.add(display(art))
    wire(0.02, 1.5)
  } else if (it.id === 'lamp') {
    kit.cyl(rubber, [0, 0.079, 0], 0.526, 0.179, 0.497)
    kit.cyl(rim, [0, 0.227, 0], 0.378, 0.178, 0.416)
    kit.torus(caseMat, [0, 0.326, 0], 0.376, 0.065, face)
    kit.cyl(diode, [0, 0.342, 0], 0.346, 0.019)
    for (let i = 0; i < 7; i++)
      kit.torus(steel, [0.191 * Math.cos((tau * i) / 7), 0.36, 0.191 * Math.sin((tau * i) / 7)], 0.052, 0.01, face)
    const spot = new T.SpotLight(0x94eaff, 0, 9, 0.59, 0.58, 1.61)
    spot.position.set(0, 0.43, 0)
    spot.target.position.set(0, 5, 1.11)
    spot.name = 'spot'
    kit.group.add(spot, spot.target)
  }
  const nozzle = pivot.finish()
  nozzle.name = 'nozzle'
  kit.group.add(nozzle)
  const group = kit.finish()
  if (it.id === 'lamp') group.userData.emitter = diode
  group.userData.update = (i: Item) => {
    const turned = i.id === 'pump' || i.id === 'filter'
    nozzle.rotation.y = turned ? T.MathUtils.degToRad(i.angle) : 0
    if (turned || i.id === 'spray') group.rotation.y = 0
    if (i.id === 'spray')
      for (const child of group.children)
        if (child.name === 'outlet') child.rotation.y = T.MathUtils.degToRad(i.angle)
    diode.emissive.setHex(i.id === 'heater' ? 0xff8e48 : 0x69fff7)
    diode.color.setHex(i.enabled ? 0x49c9b8 : 0x284042)
    diode.emissiveIntensity = i.enabled ? 0.4 + i.power * 0.014 : 0
    const spot = group.getObjectByName('spot') as T.SpotLight
    if (spot) spot.intensity = i.enabled ? i.power * 0.77 : 0
    const screen = group.getObjectByName('temperature')
    if (screen) {
      const text = String(16 + Math.round(i.power * 0.1))
      screen.children.forEach((seg, j) => {
        seg.visible = i.enabled && digits[+text[Math.floor(j / 7)]].includes('abcdefg'[j % 7])
      })
    }
  }
  return group
}
