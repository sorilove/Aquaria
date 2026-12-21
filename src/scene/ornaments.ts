import * as T from 'three'
import { rng } from '../world/catalog.ts'
import type { Tank, Item } from '../world/catalog.ts'
import type { Assets } from './assets.ts'
import { anchor, chest, drums } from './relics.ts'
import { pearlShell } from './nacre.ts'
import { Kit } from './kit.ts'
import { aged } from './patina.ts'
import { tau } from './geometry.ts'
import type { V3 } from './geometry.ts'

export function ornament(art: Assets, item: Item, tank: Tank = 'studio') {
  if (item.id === 'shell') return pearlShell(item.uid)
  if (item.id === 'anchor') return anchor(art, item, tank)
  if (item.id === 'chest') return chest(art, item, tank)
  const kit = new Kit(art)
  const id = item.id
  if (id === 'pot') {
    const pot = art.stones.pot[0].clone()
    pot.material = pot.material.clone()
    pot.material.userData.shared = false
    pot.scale.set(1.43, 1.27, 1.43)
    pot.position.set(0, 0.46, 0)
    pot.rotation.set(1.19, -0.27, -0.49, 'ZXY')
    kit.group.add(pot)
    return kit.finish()
  }
  const rock = aged(art, 'granite', item.uid)
  const r = rng(item.uid * 436)
  if (id === 'toro') {
    const bronze = aged(art, 'brass', item.uid)
    kit.lathe(
      rock,
      [0, 0, 0],
      [
        [0, -0.22],
        [0.68, -0.22],
        [0.73, 0.12],
        [0.67, 0.22],
        [0.61, 0.23],
        [0.56, 0.34],
        [0.33, 0.48],
        [0.28, 0.51],
        [0.237, 0.81],
        [0.237, 1.53],
        [0.32, 1.55],
        [0.38, 1.73],
        [0.74, 1.93],
        [0.75, 2.03],
        [0, 2.03],
      ],
      undefined,
      8,
    )
    kit.cyl(rock, [0, 2.07, 0], 0.65, 0.105, 0.61, undefined, 6)
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6
      const x = 0.492 * Math.sin(a),
        z = 0.492 * Math.cos(a)
      kit.box(rock, [x, 2.415, z], [0.135, 0.623, 0.123], 0.013, [0, a, 0])
      const b = a + Math.PI / 6
      const sx = 0.414 * Math.sin(b),
        sz = 0.414 * Math.cos(b)
      for (const y of [2.219, 2.598]) kit.box(rock, [sx, y, sz], [0.403, 0.042, 0.064], 0.007, [0, b, 0])
      for (const sign of [-1, 1])
        kit.box(
          bronze,
          [sx + sign * 0.08 * Math.cos(b), 2.421, sz - sign * 0.08 * Math.sin(b)],
          [0.013, 0.568, 0.027],
          0.003,
          [0, b, 0],
        )
      kit.cyl(rock, [x, 2.143, z], 0.106, 0.086, 0.077, undefined, 6)
      kit.cyl(rock, [x, 2.669, z], 0.074, 0.087, 0.103, undefined, 6)
    }
    const lantern = kit.material(0xffcb75, 0.9)
    lantern.emissive.setHex(0xefa75e)
    lantern.emissiveMap = art.maps.plaster
    lantern.emissiveIntensity = 0.68
    lantern.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec3 localLamp;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalLamp=position;')
      s.fragmentShader =
        'varying vec3 localLamp;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        float radial=1.-smoothstep(.027,.336,abs(localLamp.y-2.414));
        float slats=sin(localLamp.y*314.);
        float wick=exp(-21.*length(localLamp.xz)*abs(localLamp.y-2.42));
        diffuseColor.rgb*=.41+.41*radial-.097*slats;
        totalEmissiveRadiance*=(.71+radial+1.23*wick-.162*slats);
      `,
        )
    }
    kit.cyl(lantern, [0, 2.414, 0], 0.423, 0.594, 0.42, undefined, 6)
    kit.lathe(
      rock,
      [0, 2.68, 0],
      [
        [0, 0],
        [0.47, 0],
        [0.59, 0.083],
        [0.97, 0.079],
        [1.01, 0.16],
        [0.82, 0.166],
        [0.51, 0.276],
        [0.31, 0.46],
        [0.23, 0.548],
        [0, 0.55],
      ],
      undefined,
      6,
    )
    kit.cyl(rock, [0, 3.23, 0], 0.256, 0.071, 0.251)
    kit.lathe(
      rock,
      [0, 3.23, 0],
      [
        [0, 0],
        [0.153, 0.012],
        [0.189, 0.126],
        [0.151, 0.249],
        [0.066, 0.324],
        [0.001, 0.44],
      ],
    )
  }
  if (id === 'gate') {
    const bronze = aged(art, 'brass', item.uid)
    const dark = aged(art, 'iron', item.uid)
    const copper = aged(art, 'lacquer', item.uid)
    const rope = aged(art, 'rope', item.uid)
    for (const side of [-1, 1]) {
      const x = side * 1.692
      kit.cyl(copper, [x, 2.28, 0], 0.212, 4.99, 0.161, [0, 0, side * 0.027])
      kit.cyl(dark, [x, 0.33, 0], 0.275, 1.11, 0.264)
      kit.cyl(bronze, [x, 0.86, 0], 0.277, 0.071)
      kit.cyl(dark, [x * 0.965, 4.63, 0], 0.264, 0.066)
      kit.box(rock, [x, 0.027, 0], [0.838, 0.489, 0.747], 0.048)
      kit.cyl(rock, [x, 0.29, 0], 0.363, 0.146, 0.317, undefined, 8)
      for (const y of [0.415, 0.782]) kit.torus(bronze, [x, y, 0], 0.266, 0.014, [Math.PI * 0.5, 0, 0])
      for (let j = 0; j < 3; j++)
        kit.torus(rope, [x * 0.977, 3.63 + 0.065 * j, 0], 0.198, 0.043, [Math.PI * 0.5, 0, 0])
      kit.cyl(bronze, [x * 0.972, 3.888, 0.18], 0.058, 0.044, 0.051, [Math.PI * 0.5, 0, 0], 8)
      kit.box(bronze, [x * 0.965, 4.563, 0], [0.371, 0.093, 0.341], 0.018)
      kit.box(dark, [side * 2.41, 3.89, 0], [0.08, 0.238, 0.219], 0.012)
    }
    kit.box(copper, [0, 3.89, 0], [4.9, 0.228, 0.206])
    for (let j = 0; j < 15; j++) {
      const f = (j - 7) / 7
      const y = 4.965 + 0.18 * f * f
      kit.box(copper, [f * 2.65, y - 0.231, 0], [0.404, 0.292, 0.379], 0.026, [0, 0, 0.128 * f])
      kit.box(bronze, [f * 2.763, y - 0.091, 0], [0.405, 0.044, 0.495], 0.006, [0, 0, 0.127 * f])
      kit.box(dark, [f * 2.81, y + 0.032, 0], [0.408, 0.187, 0.532], 0.023, [0, 0, 0.128 * f])
    }
    kit.box(bronze, [0, 4.32, 0.19], [0.47, 0.711, 0.081])
    kit.box(dark, [0, 4.32, 0.236], [0.371, 0.602, 0.039])
    kit.torus(bronze, [0, 4.37, 0.266], 0.108, 0.014)
    // Three plies follow one catenary from post to post.
    const cord = (t: number): V3 => [t * 1.655, 3.383 + 0.341 * t * t, 0.051 + 0.092 * (1 - t * t)]
    for (let p = 0; p < 3; p++) {
      const pts: V3[] = []
      for (let j = 0; j <= 96; j++) {
        const t = j / 48 - 1,
          [x, y, z] = cord(t),
          a = t * tau * 6 + (p * tau) / 3
        pts.push([x, y + 0.025 * Math.cos(a), z + 0.024 * Math.sin(a)])
      }
      kit.cord(rope, pts, 0.024, 5, 132)
    }
    for (let j = -2; j <= 2; j++) {
      const [x, y, z] = cord(j * 0.343)
      kit.cyl(rope, [x, y - 0.048, z], 0.032, 0.128, 0.024)
      kit.cyl(rope, [x, y - 0.184, z], 0.072, 0.197, 0.023, undefined, 10)
      kit.torus(bronze, [x, y - 0.148, z], 0.036, 0.009, [Math.PI * 0.5, 0, 0])
      for (let i = 0; i < 7; i++) {
        const a = (tau * i) / 7
        kit.cyl(
          rope,
          [x + 0.044 * Math.cos(a), y - 0.255, z + 0.044 * Math.sin(a)],
          0.009,
          r(0.103, 0.146),
          0.014,
          [0, a, 0],
        )
      }
    }
  }
  if (id === 'bridge') {
    const limestone = aged(art, 'stone', item.uid)
    for (let i = 0; i < 21; i++) {
      const t = (i - 10) / 10
      const y = 1.22 - 1.11 * t * t
      const slope = -Math.atan(0.781 * t)
      kit.box(rock, [t * 2.83, y, 0], [0.292 / Math.cos(slope), 0.352, 1.52], 0.027, [0, 0, slope])
      kit.box(limestone, [t * 2.83, y + 0.147, 0], [0.282 / Math.cos(slope), 0.093, 1.561], 0.014, [
        0,
        0,
        slope,
      ])
      if (i % 2 === 0)
        for (const side of [-1, 1]) {
          kit.box(rock, [t * 2.84, y + 0.44, 0.729 * side], [0.103, 0.61, 0.102])
          const h = t * 2.84,
            z = 0.729 * side
          kit.cyl(rock, [h, y + 0.216, z], 0.124, 0.112, 0.095, undefined, 8)
          kit.cyl(rock, [h, y + 0.726, z], 0.116, 0.071, 0.102, undefined, 8)
          kit.cyl(limestone, [h, y + 0.783, z], 0.084, 0.076, 0.061, undefined, 8)
          kit.sphere(rock, [h, y + 0.848, z], [0.085, 0.095, 0.085])
        }
    }
    for (const s of [-1, 1]) {
      const z = 0.729 * s
      kit.cord(
        rock,
        [
          [-2.86, 0.76, z],
          [-1.42, 1.615, z],
          [0, 1.91, z],
          [1.42, 1.615, z],
          [2.86, 0.76, z],
        ],
        0.064,
        8,
        24,
      )
      kit.box(rock, [s * 2.48, 0.03, 0], [0.65, 0.82, 1.44], 0.029)
      kit.box(rock, [s * 2.59, 0.027, 0], [0.908, 0.398, 1.79], 0.04)
      for (const side of [-1, 1]) kit.box(rock, [s * 2.88, 0.247, 0.717 * side], [0.276, 0.272, 0.27], 0.029)
    }
  }
  if (id === 'arch' || id === 'column') {
    const limestone = aged(art, 'stone', item.uid)
    const column = (x: number, h: number, k: number) => {
      kit.box(rock, [x, 0.129, 0], [1.346, 0.416, 1.337], 0.068)
      kit.lathe(
        limestone,
        [x, 0.342, 0],
        [
          [0, 0],
          [0.637, 0],
          [0.64, 0.146],
          [0.522, 0.203],
          [0.528, 0.283],
          [0.479, 0.351],
          [0.441, 0.371],
          [0.412, 0.462],
          [0, 0.464],
        ],
      )
      const broken = id === 'column' && (item.uid % 3 === 0 || item.uid % 8 === 0)
      drums(kit, limestone, x, h, 0.48 * k, item.uid + x, broken)
      if (!broken) {
        kit.cyl(rock, [x, h + 0.107, 0], 0.54, 0.072, 0.566)
        kit.box(limestone, [x, h + 0.206, 0], [1.22, 0.169, 1.19], 0.033)
      }
      for (let i = 0; i < 6; i++) {
        const stone = art.stones.slab[0].clone()
        const size = r(0.18, 0.52)
        stone.scale.set(size, 0.7 * size, size)
        stone.position.set(x + r(-0.74, 0.74), size * 0.18, r(-0.52, 0.85))
        stone.rotation.y = r(0, tau)
        kit.group.add(stone)
      }
    }
    if (id === 'column') column(0, 4.07, 0.93)
    else {
      column(-1.89, 2.99, 0.94)
      column(1.89, 2.99, 0.94)
      for (let i = 0; i < 17; i++) {
        const a = ((i + 0.5) * Math.PI) / 17,
          x = Math.cos(a),
          y = Math.sin(a)
        const key = i === 8
        const h = key ? 1.073 : r(0.791, 0.931)
        const inside = (1.887 - h / 2) * Math.tan(Math.PI / 34) - 0.02
        const outside = (1.887 + h / 2) * Math.tan(Math.PI / 34) - 0.02
        const depth = key ? 1.03 : r(0.831, 0.904)
        const shape = new T.Shape()
        shape.moveTo(-h / 2, -inside)
        shape.lineTo(-h / 2, inside)
        shape.lineTo(h / 2, outside)
        shape.lineTo(h / 2, -outside)
        shape.closePath()
        const geo = new T.ExtrudeGeometry(shape, {
          depth,
          bevelThickness: 0.021,
          bevelSize: 0.018,
          bevelSegments: 2,
        })
        const m = i % 5 === 0 ? rock : limestone
        kit.piece(m, geo, [x * 1.887, 3.23 + y * 1.887, -0.5 * depth], [0, 0, a])
        for (const side of [-1, 1]) {
          const inset = 1.887 + h * (side * 0.407)
          kit.box(
            m,
            [x * inset, 3.23 + y * inset, 0.5 * depth + 0.011],
            [0.064, inset * 0.169, 0.065],
            0.018,
            [0, 0, a],
          )
        }
        if (key) {
          kit.torus(rock, [0, 5.157, 0.536], 0.128, 0.022)
          kit.cyl(limestone, [0, 5.157, 0.538], 0.106, 0.063, 0.085, [Math.PI * 0.5, 0, 0], 8)
        }
      }
    }
  }
  return kit.finish()
}
