import * as T from 'three'
import { clamp, rng } from '../world/catalog.ts'
import type { Item, Tank } from '../world/catalog.ts'
import type { Assets } from './assets.ts'
import { Surface, tau, v } from './geometry.ts'

type Source = {
  surface: T.Mesh
  geometry: T.BufferGeometry
  frame: T.Matrix4
  area: Float32Array
  limit: number
}
const areas = new WeakMap<T.BufferGeometry, Float32Array>()

// Reuse a cumulative triangle-area table across all copies of each scan.
// Even the underside of an overhang can support a holdfast. No projection
// onto a bounding box, and no texture slides when the object is moved.
function distribution(g: T.BufferGeometry) {
  const saved = areas.get(g)
  if (saved) return saved
  const p = g.attributes.position,
    idx = g.index
  const total = (idx ? idx.count : p.count) / 3
  const weights = new Float32Array(total)
  const a = v(),
    b = v(),
    c = v()
  let sum = 0
  for (let i = 0; i < total; i++) {
    const j = 3 * i
    a.fromBufferAttribute(p, idx ? idx.getX(j) : j)
    b.fromBufferAttribute(p, idx ? idx.getX(j + 1) : j + 1)
    c.fromBufferAttribute(p, idx ? idx.getX(j + 2) : j + 2)
    sum += b.sub(a).cross(c.sub(a)).length() * 0.5
    weights[i] = sum
  }
  areas.set(g, weights)
  return weights
}

function patch(pos: T.Vector3, up: number, seed: number) {
  return (
    0.34 +
    0.235 * up +
    0.234 * Math.sin(pos.x * 3.04 - pos.z * 1.94 + seed) * Math.cos(3.27 * pos.y + pos.x * 1.7) +
    0.158 * Math.sin(8.73 * pos.z + 2.82 * pos.y + seed) * Math.cos(4.61 * pos.x - 6.12 * pos.y)
  )
}

function scanFilm(
  art: Assets,
  m: T.MeshStandardMaterial,
  frame: T.Matrix4,
  seed: number,
  level: T.Uniform<number>,
  sea: boolean,
  wood: boolean,
) {
  const up = new T.Matrix3().getNormalMatrix(frame)
  m.customProgramCacheKey = () => 'rooted-film'
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      filmFrame: { value: frame },
      filmNormal: { value: up },
      filmSeed: { value: seed },
      lichenMap: { value: art.maps.lichen_diff },
      filmLevel: level,
      filmTint: { value: sea ? v(1.12, 0.78, 0.76) : wood ? v(0.37, 0.811, 0.12) : v(0.51, 0.797, 0.21) },
    })
    s.vertexShader =
      `
      uniform mat4 filmFrame;
      uniform mat3 filmNormal;
      varying vec4 bedPoint;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      bedPoint=vec4((filmFrame*vec4(position,1.)).xyz,normalize(filmNormal*normal).y);
    `,
      )
    s.fragmentShader =
      `
      varying vec4 bedPoint;
      uniform sampler2D lichenMap;
      uniform vec3 filmTint;
      uniform float filmLevel,filmSeed;
    ` +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 qFilm=bedPoint.xyz;
      float amount=.34+.235*bedPoint.w+
        .234*sin(3.04*qFilm.x-1.94*qFilm.z+filmSeed)*cos(3.27*qFilm.y+1.7*qFilm.x)+
        .158*sin(8.73*qFilm.z+2.82*qFilm.y+filmSeed)*cos(4.61*qFilm.x-6.12*qFilm.y);
      vec2 grainUV=vec2(qFilm.x+.26*qFilm.y-.28*qFilm.z,qFilm.z+.82*qFilm.y+.16*qFilm.x);
      vec3 mossGrain=texture2D(lichenMap,grainUV*.53+.07*filmSeed).rgb;
      float patches=filmLevel*smoothstep(.464,.823,amount+.91*mossGrain.g+.25*filmLevel-.189);
      float ambient=clamp(dot(diffuseColor.rgb,vec3(2.15,3.42,1.8)),.16,1.2);
      vec3 matFilm=filmTint*(mossGrain.g*1.42+.026)*(.33+.67*ambient);
      diffuseColor.rgb=mix(diffuseColor.rgb,matFilm,patches);
      diffuseColor.rgb*=.64+.36*smoothstep(.019,.583,qFilm.y);
    `,
      )
  }
}

type Random = ReturnType<typeof rng>
function colonize(g: Surface, p: T.Vector3, n: T.Vector3, r: Random, sea: boolean, stone: boolean) {
  const u = v()
    .crossVectors(n, Math.abs(n.y) > 0.85 ? v(0, 0, 1) : v(0, 1, 0))
    .normalize()
  const w = v().crossVectors(n, u)
  const a = v(),
    b = v(),
    pt = v(),
    tint = new T.Color()
  const radius = r(0.043, 0.116) * (stone ? 0.81 : 1)
  if (sea && r() < 0.64) {
    // The shell wall rises from a broad foot to a ribbed, open aperture.
    const count = Math.floor(r(2, 6))
    for (let i = 0; i < count; i++) {
      const angle = (tau * i) / count
      const d = i === 0 ? 0 : radius * 0.66
      a.copy(p)
        .addScaledVector(u, d * Math.cos(angle))
        .addScaledVector(w, d * Math.sin(angle))
      const size = radius * (i === 0 ? 0.45 : r(0.153, 0.32)),
        h = size * r(0.78, 1.48)
      const ivory = new T.Color(r() < 0.35 ? 0xccb4a1 : 0xddd2bb).multiplyScalar(r(0.65, 0.88))
      g.grid(12, 4, (s, t) => {
        const row = Math.round(t * 4)
        const flute = 0.081 * Math.cos(6 * tau * s)
        const drift = 0.084 * Math.sin(3 * tau * s + i)
        const z = h * [-0.39, 0.24, 0.83 + drift, 0.9 + drift, 0.17][row]
        const broad = size * [1.16, 0.97, 0.64, 0.37, 0.01][row] * (1 + flute)
        pt.copy(a)
          .addScaledVector(u, broad * Math.cos(s * tau))
          .addScaledVector(w, broad * Math.sin(s * tau))
          .addScaledVector(n, z)
        tint.copy(ivory).multiplyScalar([0.16, 0.49, 0.89, 1.14, 0.03][row] * (1 + flute))
        g.vertex(pt.x, pt.y, pt.z, s, t, tint)
      })
    }
    return
  }
  const fern = !sea && r() < 0.093 && n.y > -0.14
  const hue = sea
    ? [0xa38751, 0x944455, 0x717d46, 0xb99a53]
    : fern
      ? [0x65a630, 0x499222, 0x659127, 0x598c2d]
      : [0x7ba038, 0x9da52b, 0x3a8c24, 0x58962a]
  const base = new T.Color(hue[Math.floor(r(0, hue.length))])
  const count = Math.round(r(8, 17))
  for (let j = 0; j < count; j++) {
    const angle = j * 2.39996 + r(-0.29, 0.29)
    const spread = r(0.12, 1.05)
    a.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(w, Math.sin(angle))
    b.copy(u).multiplyScalar(-Math.sin(angle)).addScaledVector(w, Math.cos(angle))
    const size = radius * r(0.67, 1.69) * (fern ? 3.28 : sea ? 1.28 : 1)
    const width = size * r(0.052, fern ? 0.163 : 0.107)
    const sway = r(0, tau)
    const height = size * (1.19 - 0.49 * spread)
    const strength = r(0.35, 1.41)
    const twist = r(-1.14, 1.51)
    g.grid(fern ? 2 : 1, fern ? 8 : 3, (f, t) => {
      const side = 2 * f - 1
      const span = width * side * (fern ? Math.sin(t ** 2.3 * Math.PI) ** 0.69 + 0.043 : (1.026 - t) ** 0.61)
      const lift = height * (t - 0.12) - 0.21 * size * spread * t * t * t
      pt.copy(p)
        .addScaledVector(n, lift + 0.14 * span * Math.sin(t * twist))
        .addScaledVector(a, (t * spread * (1.29 - 0.26 * t) + 0.017) * size + Math.sin(t * twist) * span)
        .addScaledVector(b, Math.cos(t * twist) * span + 0.089 * size * Math.sin(4 * t) * t)
      pt.y += 0.16 * size * t * t
      tint
        .copy(base)
        .multiplyScalar(
          strength * (0.052 + 0.34 * t + 0.92 * t * t) * (fern ? 1.21 - 0.31 * Math.abs(side) : 1),
        )
      g.vertex(pt.x, pt.y, pt.z, f, t, tint, [t * t * size, sway, 0, 0])
    })
  }
}

const coverage: Record<string, number> = {
  wood: 346,
  stone: 45,
  peak: 154,
  cliff: 192,
  pot: 17,
  bridge: 77,
  toro: 51,
  gate: 33,
  chest: 27,
  anchor: 26,
  arch: 113,
  column: 64,
}

export function overgrowth(root: T.Object3D, art: Assets, item: Item, tank: Tank, level: T.Uniform<number>) {
  const id = item.id,
    quantity = coverage[id]
  if (!quantity) return
  const sea = tank === 'reef' || tank === 'ruin' || tank === 'moon' || id === 'anchor' || id === 'chest'
  const r = rng(item.uid * 113 + 263),
    seed = r(0, tau)
  const sources: Source[] = []
  root.updateMatrixWorld(true)
  const inverse = new T.Matrix4().copy(root.matrixWorld).invert()
  let total = 0
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh) return
    const m = o.material
    if (!(m instanceof T.MeshStandardMaterial) || m.emissive.getHex() || m.userData.shared || !m.map) return
    const g = o.geometry,
      frame = new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld)
    const scan = ['wood', 'stone', 'peak', 'cliff', 'pot'].includes(id)
    if (scan) scanFilm(art, m, frame, seed, level, sea, id === 'wood')
    const area = distribution(g),
      scale = v().setFromMatrixScale(frame)
    const size = (area[area.length - 1] * (scale.x * scale.y + scale.x * scale.z + scale.z * scale.y)) / 3
    if (!size) return
    total += size
    sources.push({ geometry: g, area, frame, limit: total, surface: o })
  })
  if (!total) return
  const a = v(),
    b = v(),
    c = v(),
    n = v(),
    p = v()
  const g = new Surface({ uv: false, flexSize: 2 }),
    ends: number[] = [0]
  const moves = id === 'stone' || id === 'peak' || id === 'cliff'
  const patches: { source: Source; start: number; end: number }[] = []
  const max = Math.round(quantity * (sea ? 0.71 : 1))
  const stone = id !== 'wood' && id !== 'peak' && id !== 'cliff'
  for (let k = 0; k < max * 20 && ends.length <= max; k++) {
    const hit = r(0, total)
    const source = sources.find((x) => x.limit > hit)!
    const { geometry, frame, area } = source
    const target = r(0, area[area.length - 1])
    let lo = 0,
      hi = area.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (area[mid] < target) lo = mid + 1
      else hi = mid
    }
    const q = lo * 3,
      idx = geometry.index,
      position = geometry.attributes.position
    a.fromBufferAttribute(position, idx ? idx.getX(q) : q).applyMatrix4(frame)
    b.fromBufferAttribute(position, idx ? idx.getX(q + 1) : q + 1)
      .applyMatrix4(frame)
      .sub(a)
    c.fromBufferAttribute(position, idx ? idx.getX(q + 2) : q + 2)
      .applyMatrix4(frame)
      .sub(a)
    n.crossVectors(b, c).normalize()
    if (n.y < (sea ? -0.46 : -0.136) || n.lengthSq() < 0.88) continue
    const u = Math.sqrt(r()),
      s = r()
    p.copy(a)
      .addScaledVector(b, u * (1 - s))
      .addScaledVector(c, u * s)
    if (p.y < 0.033 || patch(p, n.y, seed) < r(sea ? 0.17 : 0.409, 0.824)) continue
    const start = g.points.length / 3
    colonize(g, p, n, r, sea, stone)
    if (moves) patches.push({ source, start, end: g.points.length / 3 })
    ends.push(g.faces.length)
  }
  if (!g.faces.length) return
  const mat = new T.MeshPhongMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    specular: 0x100d08,
    shininess: 15,
  })
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, art.uniforms)
    s.vertexShader =
      `
      attribute vec2 flex;
      uniform float frameMix,leafPhase,leafStrength;
      uniform vec3 origin,bounds;
      uniform highp sampler3D currents,previous;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      if(flex.x>.0){
        vec3 site=(modelMatrix*vec4(position,1.)).xyz;
        vec3 uvw=(site-origin)/bounds;
        vec3 flow=(mix(texture(previous,uvw),texture(currents,uvw),frameMix).xyz*255.-128.)/42.;
        float wind=.073*sin(leafPhase*2.46+site.z*1.45-site.y+.55*flex.y)*leafStrength;
        transformed+=flex.x*(transpose(mat3(modelMatrix))*(.14*flow+vec3(wind,0.,wind*.47)))/
          max(.15,dot(modelMatrix[0].xyz,modelMatrix[0].xyz));
      }
    `,
      )
  }
  const mesh = new T.Mesh(g.finish(), mat)
  mesh.name = 'epiphytes'
  root.add(mesh)
  if (moves) {
    // Keep one draw call while allowing each host rock to settle independently.
    const settle = root.userData.update
    const pos = mesh.geometry.getAttribute('position')
    const original = pos.array.slice()
    root.userData.update = (item: Item) => {
      settle?.(item)
      for (const { source, start, end } of patches) {
        const p = source.surface.position,
          m = source.frame.elements
        const dx = p.x - m[12],
          dy = p.y - m[13],
          dz = p.z - m[14]
        for (let i = start; i < end; i++)
          pos.setXYZ(i, original[i * 3] + dx, original[i * 3 + 1] + dy, original[i * 3 + 2] + dz)
      }
      pos.needsUpdate = true
      mesh.geometry.computeBoundingSphere()
    }
  }
  root.userData.cover = () => {
    const count = ends[Math.round(clamp(level.value) * (ends.length - 1))]
    mesh.geometry.setDrawRange(0, count)
    mesh.visible = count > 0
  }
  root.userData.cover()
}
