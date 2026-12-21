import * as T from 'three'
import { rng, clamp } from '../world/catalog.ts'
import type { Item } from '../world/catalog.ts'
import type { Assets } from './assets.ts'
import { Surface, tau, v } from './geometry.ts'

const col = (hex: number) => new T.Color(hex)
const plateThickness = (t: number) => 0.054 - 0.034 * t - 0.013 * clamp((t - 0.953) * 22)

// Mineral skeletons retain the specimen's fine relief. A height-dependent
// pigment layer gives the exposed growing tips a paler, translucent appearance.
function specimen(art: Assets, it: Item) {
  const brain = it.id === 'brain',
    r = rng(it.uid * 53)
  const group = new T.Group()
  const idx = it.uid % 5
  const tissue = col(
    (brain
      ? [0x99bf68, 0xeb8049, 0xb0b148, 0x38cfac, 0x9f8ecf]
      : [0xae77e1, 0xe87f6a, 0xffaa54, 0xe05989, 0x80eec5])[idx],
  )
  const growing = col(
    (brain
      ? [0xf6ebaa, 0xffdc77, 0xdbed71, 0x9dfc97, 0xe5bea3]
      : [0xb4ccff, 0xffeed4, 0xf7e79f, 0xffdeca, 0xeddea7])[idx],
  )
  const rock = art.stones.moss[it.uid % art.stones.moss.length].clone()
  rock.scale.set(brain ? 1.45 : 1.67, 0.73, 1.52)
  rock.position.y = 0.084
  rock.rotation.y = r(0, 6.28)
  group.add(rock)
  const model = (brain ? art.stones.brain : art.stones.staghorn)[0].clone()
  model.material = model.material.clone()
  const m = model.material
  m.userData.shared = false
  m.normalScale.setScalar(1.18)
  m.aoMapIntensity = 0.79
  m.roughness = 0.74
  m.onBeforeCompile = (shader) => {
    shader.uniforms.tissue = { value: tissue }
    shader.uniforms.growing = { value: growing }
    shader.uniforms.colony = { value: brain ? 1 : 0 }
    shader.vertexShader =
      'varying vec3 local;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocal=position;')
    shader.fragmentShader =
      'uniform vec3 tissue,growing; uniform float colony;varying vec3 local;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float li=dot(diffuseColor.rgb,vec3(.48,.41,.11));
      float h=local.y+.5;
      float edge=clamp(h*.89+length(local.xz)*.22,0.,1.);
      float sunlit=pow(edge,5.);
      float crest=smoothstep(.27,.69,li);
      vec3 albedo=mix(tissue,growing,mix(sunlit*.71+crest*.24,crest*.69,colony));
      diffuseColor.rgb=albedo*(li*1.89+.026)*(.51+edge*.59);
      `,
      )
  }
  model.scale.set(brain ? 1.98 : 3.15, brain ? 1.32 : 1.94, brain ? 1.79 : 2.71)
  model.rotation.y = brain ? 0.23 : Math.PI + r(-1.32, 1.32)
  model.rotation.z = r(-0.17, 0.12)
  model.position.y = model.scale.y * 0.5 + 0.09
  group.add(model)
  return group
}
export function reefObject(art: Assets, it: Item) {
  const { id, uid } = it
  const r = rng(567 + uid * 223)
  if (id === 'antler' || id === 'brain') return specimen(art, it)
  // Fans sway from their position alone. Only anemones read an
  // individual weight and phase. Neither looks up a surface atlas.
  const soft = id === 'anemone'
  const fan = id === 'fan'
  const g = new Surface({ uv: !soft && !fan, flexSize: soft ? 2 : 0 })
  if (id === 'fan') {
    // The four intervals on each short branch use a length table eight
    // times as fine as its rings. The number of branches and buds is fixed.
    g.curveSamples = 32
    const detail = rng(7245 + uid * 91)
    const buds = col(0xffdda3)
    const blush = col(0xff9e84)
    const color = col([0xdf386a, 0xd73420, 0xe98b49][uid % 3])
    const lip = col(0xffb586)
    const base = color.clone().multiplyScalar(0.31)
    const twig = (start: T.Vector3, up: T.Vector3, w: number, h: number, level: number) => {
      const target = start.clone().addScaledVector(up, h)
      const split = start
        .clone()
        .lerp(target, 0.56)
        .add(v(r(-0.074, 0.074), r(-0.064, 0.04), r(-0.043, 0.043)).multiplyScalar(Math.min(1, h * 3.27)))
      const last = level === 0
      const tint = base.clone().lerp(color, clamp(start.y * 0.66))
      const shade = tint.clone().lerp(last ? lip : color, last ? r(0.65, 0.99) : 0.5)
      g.tube(
        [start.toArray(), split.toArray(), target.toArray()],
        [w, w * 0.85, w * 0.72, last ? 0.001 : w * 0.61],
        tint,
        4,
        5,
        0.43,
        shade,
        0.1,
      )
      // Attach buds and daughter branches to actual rings on the swept
      // stem. A spline's midpoint need not be its control point.
      const startRing = g.points.length - 5 * 6 * 3
      function ring(j: number) {
        const p = v()
        for (let i = 0; i < 5; i++) {
          const at = startRing + 3 * (6 * j + i)
          p.x += g.points[at]
          p.y += g.points[at + 1]
          p.z += g.points[at + 2]
        }
        return p.multiplyScalar(0.2)
      }
      // Tiny calyces on the younger branches form uneven short rows.
      if (level <= 2 && detail() < 0.56) {
        const total = last ? 2 : 4
        for (let k = 0; k < total; k++) {
          const t = (k + 0.18) / total
          const j = Math.floor(4 * t)
          const node = ring(j).lerp(ring(j + 1), 4 * t - j)
          const radius = detail(0.006, 0.014)
          node.z += w * (k % 2 ? 0.59 : -0.51)
          const c = shade.clone().lerp(last ? buds : blush, detail(0.18, 0.68))
          g.sphere(node.toArray(), [radius, radius * 1.21, radius], c, 5, 3)
        }
      }
      if (last) return
      const branches = 2
      for (let j = 0; j < branches; j++) {
        const n = j === 0 ? -1 : 1
        const dir = v(up.x * 0.84 + n * r(0.31, 0.84), up.y * 0.84 + r(-0.27, 0.58), r(-0.31, 0.31))
        dir.normalize()
        twig(j === 0 ? target : ring(2), dir, w * r(0.53, 0.84), h * r(0.57, 0.88), level - 1)
      }
    }
    g.tube(
      [
        [0, -0.18, 0],
        [-0.068, 0.139, 0.025],
        [0.065, 0.42, -0.013],
      ],
      [0.282, 0.144, 0.072],
      base,
      7,
      11,
      0.4,
      color,
      0.158,
    )
    const count = 10 + (uid % 3)
    for (let i = 0; i < count; i++) {
      const angle = (i / (count - 1) - 0.5) * 2.567 + r(-0.12, 0.08)
      twig(
        v(-0.042, 0.227 + r(-0.055, 0.067), 0),
        v(Math.sin(angle), Math.cos(angle), r(-0.15, 0.15)),
        r(0.041, 0.071),
        r(0.71, 1.13),
        6,
      )
    }
  }
  if (id === 'plate') {
    // Foliose Montipora: overlapping scalloped whorls grow outward from
    // a shared mineral base. Each has a thin, brighter, living margin.
    const idx = uid % 5
    const tissue = col([0xb95c3b, 0x9f77d6, 0xabb656, 0xd45467, 0xe8814b][idx])
    const tip = col([0xffc177, 0xf3dbff, 0xd4f8a8, 0xffbb9b, 0xffdb9f][idx])
    const base = tissue.clone().multiplyScalar(0.34)
    const center = r(-0.34, 0.34),
      radius = r(0.96, 1.27),
      height = r(1.19, 1.87)
    g.tube(
      [
        [0, -0.12, 0],
        [center * 0.73, 0.28, 0.04],
        [center * 0.33, height * 0.65, -0.05],
        [center * 0.27, height * 0.94, 0],
      ],
      [0.35, 0.46, 0.28, 0.21, 0.09],
      base,
      17,
      33,
      0.89,
      tissue,
      0.23,
    )
    const n = Math.round(r(6, 9))
    const whorl = uid % 3
    const hand = uid % 2 ? 1 : -1
    const wave = r(0, tau)
    for (let i = 0; i < n; i++) {
      const j = i / (n - 1),
        angle = i * (2.399 + r(-0.42, 0.46)) * hand + uid,
        range = r(1.36, whorl === 1 ? 2.64 : 2.94)
      const w = radius * r(0.76, 1.13) * (1.13 - 0.457 * j * j),
        h = 0.142 + height * (0.811 * j + 0.03 * Math.sin(1.21 * i))
      const pigment = tissue.clone().multiplyScalar(r(0.69, 1.13))
      const grad = r(-0.094, 0.21),
        fold = r(0.056, whorl === 0 ? 0.48 : 0.329),
        turn = r(-0.21, 0.28)
      const sx = center * (0.64 - 0.39 * j) + 0.071 * Math.cos(angle),
        sz = 0.084 * Math.sin(angle)
      const color = new T.Color()
      // Keep the distance along the growing edge roughly constant for
      // narrow and wide fans, with a denser last row for the pale lip.
      const cols = Math.max(86, Math.ceil(range * 54)),
        rows = 15
      // The bottom follows the same folds as the top. Build the ruffled
      // outline once and offset the second skin by the local thickness.
      const first = g.points.length / 3
      g.grid(cols, rows, (p, v) => {
        const u = p - 0.059 * Math.sin(tau * p)
        const t = v * (1.41 - 0.41 * v)
        const a = angle + (u - 0.5) * range * 2 + hand * t * 0.24
        const c = Math.cos(a),
          s = Math.sin(a)
        const roll = Math.sin(Math.PI * u) ** 0.41
        const rim =
          1 +
          0.134 * Math.sin(4 * a + angle) +
          0.033 * Math.cos(19 * a + angle) +
          0.056 * Math.cos(a * 9 - angle) +
          0.007 * Math.sin(a * 25 + 5 * angle)
        const rad = 0.039 + w * t * (0.159 + roll * 0.86) * rim
        const terraces =
          0.008 * Math.sin(38 * t + wave + 2.54 * Math.sin(a * 3.1)) + 0.003 * Math.cos(28 * a + 5 * t)
        const flute = 0.031 * Math.cos(8.6 * a - 4 * t + angle) + 0.049 * Math.sin(a * 5 + wave + 2 * t)
        const shelf = hand * 0.119 * (u - 0.5) + 0.135 * Math.sin(a + wave)
        const crease = Math.sin(a * 6 + t * 4 + angle) * 0.047 + Math.sin(a * 11 + t * 5) * 0.039
        const ruffle = Math.sin(a * 17 + t * 7) * 0.019 + Math.cos(a * 21 + t * 4) * 0.006
        const thickness = plateThickness(t)
        const y =
          h +
          rad * (grad + turn * c + fold * t + crease) +
          t * t * (ruffle + flute + shelf + 0.11 * Math.sin(a * 3 + angle)) +
          t * terraces +
          thickness * 0.5
        const x = sx + rad * c,
          z = sz + rad * s
        color
          .copy(base)
          .lerp(pigment, 0.27 + t * 0.69)
          .lerp(tip, 0.036 + 0.87 * clamp((t - 0.927 + 0.016 * Math.cos(12 * a)) * 17))
        color.multiplyScalar(1.03 + 4.8 * terraces + 0.1 * Math.sin(a * 11) + 0.057 * Math.sin(a * 6 + 5 * t))
        g.vertex(x, y, z, x * 0.47 + j * 0.17, z * 0.47 - j * 0.19, color)
      })
      let idx = first
      g.grid(
        cols,
        rows,
        (_, v) => {
          const t = v * (1.41 - 0.41 * v)
          const thickness = plateThickness(t)
          const at = 3 * idx
          color.fromArray(g.colors, at).multiplyScalar(0.59)
          g.vertex(
            g.points[at],
            g.points[at + 1] - thickness,
            g.points[at + 2],
            g.uv[2 * idx],
            g.uv[2 * idx + 1],
            color,
          )
          idx++
        },
        true,
      )
      // Join the two skins around all four edges of the fan, including
      // the sheltered radial edges below the growing rim.
      const stride = cols + 1,
        total = stride * (rows + 1)
      function rim(a: number, b: number) {
        const c = a + total,
          d = b + total
        g.faces.push(a, c, b, b, c, d)
      }
      for (let k = 0; k < cols; k++) {
        const a = first + k,
          b = a + rows * stride
        rim(a, a + 1)
        rim(b + 1, b)
      }
      for (let k = 0; k < rows; k++) {
        const a = first + k * stride,
          b = a + cols
        rim(a + stride, a)
        rim(b, b + stride)
      }
    }
  }
  if (id === 'sponge') {
    // A colony has a few tall mature tubes plus smaller, still growing buds.
    // Sweep a real lip into the dark interior instead of leaving open ends.
    const n = 8 + (uid % 6)
    const hue = col([0xac62ba, 0x875497, 0xe05c28, 0xd4843b, 0x7e5db2][uid % 5])
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + r(-0.27, 0.27),
        d = Math.sqrt((i + 0.48) / n)
      const x = 0.77 * d * Math.sin(a),
        z = 0.73 * d * Math.cos(a)
      const w = r(0.145, 0.285) * (1.16 - 0.354 * d)
      const h = (i === 0 ? 1.76 : r(0.74, 1.97)) * (1.13 - 0.43 * d)
      const seed = r(0, tau),
        splay = r(0.52, 0.98),
        tilt = r(0.05, 0.39)
      const shade = hue.clone().multiplyScalar(r(0.47, 1.21))
      const tip = col(uid % 5 === 2 ? 0xffbf63 : 0xf6beab)
      g.grid(
        40,
        36,
        (u, j) => {
          const k = Math.round(j * 36)
          const inner = k > 24
          const t =
            k <= 22 ? (k / 22) * 0.957 : k <= 26 ? [0.976, 0.993, 1, 0.99][k - 23] : 1 - (k - 26) * 0.083
          const theta = tau * u
          const ripple =
            0.052 * Math.sin(theta * 6 + seed + t * 4) +
            0.033 * Math.cos(theta * 9 + t * 8) +
            0.019 * Math.cos(14 * theta + seed)
          const core = k < 23 ? 1 : ([1.01, 0.979, 0.846, 0.698, 0.632][k - 23] ?? (k === 36 ? 0.0 : 0.627))
          const wid =
            w * (0.81 + 0.21 * t + 0.116 * Math.sin(seed + t * 5) + 0.048 * Math.cos(16 * t + seed)) * core
          const xx = x * (0.44 + splay * t) + 0.088 * Math.cos(seed + 3 * t)
          const zz = z * (0.484 + (splay + 0.21) * t) + 0.11 * Math.sin(seed - t * 4.27)
          const offset =
            tilt * Math.sin(theta + seed) +
            0.133 * Math.sin(theta * 3 + seed) +
            0.038 * Math.cos(theta * 8 + t * 1.7)
          const rad = wid * (1 + ripple + 0.058 * Math.sin(2 * theta + seed))
          const color = shade
            .clone()
            .multiplyScalar(0.222 + 0.91 * t + 1.42 * ripple + 0.11 * Math.cos(6 * theta - t * 5))
            .lerp(tip, 0.385 * clamp(1 - Math.abs(k - 24.5) / 2.7))
          if (inner) color.multiplyScalar(0.017 + 0.883 * clamp(1 - (k - 25) * 0.187) ** 2)
          g.vertex(
            xx + rad * Math.cos(theta),
            h * t - 0.14 + w * offset,
            zz + rad * Math.sin(theta),
            u + 0.018 * Math.sin(8 * t),
            t,
            color,
          )
        },
        true,
      )
    }
  }
  if (id === 'anemone') {
    const skin = col([0x664082, 0xb35044, 0x747e3b, 0xa3465f][uid % 4])
    const tip = col([0x84efe4, 0xffca70, 0xf984bf, 0xff9689][uid % 4])
    const mid = col([0x959bde, 0xe3805c, 0xafc774, 0xeb806e][uid % 4])
    const hue = skin.clone()
    g.grid(64, 12, (u, t) => {
      const a = tau * u
      const rad =
        (0.427 + 0.228 * t) * (1 + (1 - t) * (0.061 * Math.sin(a * 14 + t * 4) + 0.053 * Math.cos(5 * a)))
      hue.copy(skin).multiplyScalar(0.08 + 0.58 * t + 0.19 * t * Math.sin(a * 18))
      g.vertex(
        rad * Math.cos(a),
        -0.24 + t * (0.656 + 0.061 * Math.sin(4) + 0.029 * Math.cos(9 * a)),
        rad * Math.sin(a),
        u,
        t,
        hue,
      )
    })
    g.grid(64, 15, (u, t) => {
      const a = tau * u,
        d = 0.02 + 0.635 * t
      hue
        .copy(skin)
        .lerp(mid, 0.48 + 0.42 * Math.cos(a * 36 + t * 3))
        .multiplyScalar(0.5 + 0.51 * t)
      g.vertex(
        d * Math.cos(a),
        0.416 + 0.061 * Math.sin(4 * t) + 0.029 * Math.cos(9 * a) * t,
        d * Math.sin(a),
        u,
        t,
        hue,
      )
    })
    const axis = v(),
      across = v(),
      up = v(),
      point = v()
    for (let i = 0; i < 214; i++) {
      const a = i * 2.39996 + r(-0.14, 0.14),
        radius = Math.sqrt((i + 5) / 219)
      const length = r(0.37, 0.74) * (0.72 + 0.53 * radius)
      const c = Math.cos(a),
        s = Math.sin(a),
        ph = r(0, tau)
      const base = 0.59 * radius,
        x = c * base,
        z = s * base
      const w = r(0.018, 0.031) * (0.84 + 0.26 * radius),
        y = 0.397 - 0.199 * radius ** 3
      const lean = r(0.19, 0.45) * radius,
        drift = r(-0.057, 0.17)
      const amp = r(0.033, 0.107),
        sw = r(-0.061, 0.061)
      const color = skin.clone().multiplyScalar(r(0.51, 1.28))
      const span = length * (1 - 0.21 * radius ** 2) - 0.078 * Math.sin(ph)
      const curl = r(1.15, 1.63)
      const cap = Math.min(0.235, (curl * w) / span)
      const crest = 1 - cap
      // The tentacle axis and pigments vary along the stalk. Evaluate
      // them once per ring, including the four rings of the rounded tip.
      const center = v(),
        pigment = new T.Color()
      let t = 0,
        rad = 0
      g.grid(8, 18, (u, l) => {
        if (!u) {
          const ring = l * 18
          const round = (Math.max(0, ring - 14) * Math.PI) / 8
          t = ring <= 14 ? (ring * crest) / 14 : crest + cap * Math.sin(round)
          const bulge = 0.76 + (curl - 0.76) * Math.exp(-(((t - crest) / 0.135) ** 2))
          rad = w * (ring <= 14 ? bulge : curl * Math.cos(round))
          const bow = t * lean + t * t * drift
          const xx = x + c * bow + t * (0.084 + amp * Math.cos(5 * t + ph))
          const zz = z + s * bow + t * (sw + amp * Math.sin(6 * t + ph))
          const yy = y + span * t
          const ax =
            c * (lean + 2 * t * drift) + 0.084 + amp * (Math.cos(5 * t + ph) - 5 * t * Math.sin(5 * t + ph))
          const az =
            s * (lean + 2 * t * drift) + sw + amp * (Math.sin(6 * t + ph) + 6 * t * Math.cos(6 * t + ph))
          axis.set(ax, span, az).normalize()
          across.set(span, -ax, 0).normalize()
          up.crossVectors(axis, across)
          center.set(xx, yy, zz)
          pigment
            .copy(color)
            .lerp(mid, t * 0.88)
            .lerp(tip, clamp((t - 0.66) * 3.2))
        }
        const angle = tau * u
        point
          .copy(center)
          .addScaledVector(across, Math.cos(angle) * rad)
          .addScaledVector(up, Math.sin(angle) * rad)
        hue.copy(pigment)
        hue.multiplyScalar(0.42 + 0.84 * t + 0.12 * Math.sin(angle * 4 + ph))
        g.vertex(point.x, point.y, point.z, u, t, hue, [t * t, ph, length, 0])
      })
    }
  }
  const sponge = id === 'sponge'
  const m = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: soft ? 0.38 : sponge ? 0.74 : 0.62,
    normalMap: soft || fan ? null : art.maps.coral_nor_gl,
  })
  if (!soft && !fan) {
    m.map = art.maps.coral_diff
    m.normalScale.setScalar(sponge ? 0.48 : 0.43)
    m.customProgramCacheKey = () => (sponge ? 'oscula' : 'calices')
    m.onBeforeCompile = (s) => {
      s.fragmentShader =
        (sponge ? '#define TUBE_SPONGE\n' : '') +
        `
        vec3 polypSeed(vec2 p){
          vec3 z=fract(p.xyx*vec3(.1031,.103,.0973));
          z+=dot(z,z.yxz+33.33);
          return fract((z.xxy+z.yzz)*z.zyx);
        }
      ` +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        vec3 mineral=texture2D(map,vMapUv*1.45).rgb;
        #ifdef TUBE_SPONGE
          vec2 xy=vMapUv*vec2(19.,33.);
          float c=.19;
        #else
          vec2 xy=vMapUv*vec2(54.,51.);
          float c=.088;
        #endif
        xy+=vec2(.19*sin(xy.y*.39),.27*cos(xy.x*.29));
        float fade=1.-smoothstep(.26,1.22,max(length(dFdx(xy)),length(dFdy(xy))));
        float d2=5.,size=0.;
        vec2 centre=vec2(.0);
        // The nearest corallite need not belong to the current cell.
        // Search sharing neighbours so the mouth cannot be sliced in half.
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 cell=vec2(float(i),float(j));
          vec3 seed=polypSeed(floor(xy)+cell);
          vec2 d=fract(xy)-.5-cell+(seed.xy-.5)*vec2(.75,.58);
          float dd=dot(d,d);
          if(dd<d2){d2=dd;centre=d;size=seed.z;}
        }
        float dist=sqrt(d2);
        float radius=c*(.42+1.29*size);
        float mouth=1.-smoothstep(radius*.44,radius*1.19,dist);
        float lip=exp(-abs(dist-radius*1.17)*14.3);
        float relief=0.;
        #ifdef TUBE_SPONGE
          float spot=texture2D(map,vMapUv*vec2(7.,12.)).g;
          diffuseColor.rgb*=.49+min(mineral*3.13,vec3(.96))+.72*spot;
          diffuseColor.rgb*=1.+fade*(lip*.51-mouth*.85);
          relief=(lip*.37-mouth*.66)*fade;
        #else
          float spokes=.5+.5*cos(9.*atan(centre.y,centre.x+.00001));
          float rib=spokes*(1.-smoothstep(.124,.32,dist))*(1.-mouth);
          diffuseColor.rgb*=.57+min(mineral*2.96,vec3(.96));
          diffuseColor.rgb*=1.+fade*(lip*.58+.42*rib-mouth*.76);
          relief=(lip*.41+.27*rib-mouth*.52)*fade;
        #endif
      `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
        #include <normal_fragment_maps>
        normal=normalize(normal-vec3(dFdx(relief),dFdy(relief),0.)*1.74);
      `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        float fringe=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        outgoingLight+=reflectedLight.indirectDiffuse*fringe*fringe*.68;
        #include <opaque_fragment>
      `,
          )
    }
  } else {
    m.customProgramCacheKey = () => (fan ? 'gorgonian' : 'soft-coral')
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, art.uniforms)
      s.fragmentShader =
        'varying vec3 pedicle;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float velvet=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float fleck=.5+.5*sin(63.*pedicle.y+3.*sin(29.*pedicle.x))*cos(58.*pedicle.z+7.*pedicle.y);
        outgoingLight*=.81+.31*fleck;
        outgoingLight+=reflectedLight.indirectDiffuse*(velvet*velvet*1.16+.083);
        outgoingLight+=reflectedLight.directDiffuse*velvet*.157;
        #include <opaque_fragment>
      `,
        )
      s.vertexShader =
        (fan ? '#define LACE_FAN\n' : '') +
        `
        uniform float leafPhase,leafStrength;
        uniform highp sampler3D currents,previous;
        uniform float frameMix;
        uniform vec3 bounds,origin;
        #ifndef LACE_FAN
          attribute vec2 flex;
        #endif
        varying vec3 pedicle;
      ` +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        pedicle=position;
        vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
        vec3 q=(wp-origin)/bounds;
        vec3 flow=(mix(texture(previous,q),texture(currents,q),frameMix).xyz*255.-128.)/42.;
        float sway=leafPhase*2.16+wp.x*1.88-wp.y*2.12+wp.z*.956;
        vec3 pull=transpose(mat3(modelMatrix))*flow/max(.21,dot(modelMatrix[0].xyz,modelMatrix[0].xyz));
        #ifdef LACE_FAN
          float h=clamp(position.y*.333,.0,1.);
          float weight=h*h+.21*h;
          transformed+=weight*(pull*.228+leafStrength*vec3(.027*sin(sway),.0,.092*cos(.672*sway)));
        #else
          vec3 push=vec3(.113*sin(sway)+.032*cos(flex.y+sway),.0,.069*cos(sway+flex.y*.45));
          vec3 offset=flex.x*(push*leafStrength+.419*pull);
          transformed+=offset*inversesqrt(1.+dot(offset,offset)*4.2);
          transformed.y-=min(.16,.31*dot(offset.xz,offset.xz));
        #endif
      `,
        )
    }
  }
  return new T.Mesh(g.finish(), m)
}
