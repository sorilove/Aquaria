import { PebbleShade, sedimentMaterial } from './bed.ts'
import { waterBounds } from './planeLens.ts'
import { grit, deposits } from './shoalBed.ts'
import * as T from 'three'
import { BACK, EDGE, FRONT, WATER, clamp, floorY, isDevice, isPlant, rng } from '../world/catalog.ts'
import type { Setup, Tank, Item } from '../world/catalog.ts'
import { cubaBed, type OxygenSite } from '../world/cuba.ts'
import { Footprints } from '../world/footprints.ts'
import { reefObject } from './reef.ts'
import { overgrowth } from './growth.ts'
import { ornament } from './ornaments.ts'
import { equipmentModel } from './equipment.ts'
import { objectY } from '../world/setups.ts'
import { removeGroup, tau, v, Surface, depthFor } from './geometry.ts'
import type { V3 } from './geometry.ts'
import { foliage, frondMaterial } from './plants.ts'
import type { Assets } from './assets.ts'

// Clip only the underwater collection. The gallery lights, cabinet and glass
// seams are dry objects and remain visible outside these five planes.
const panes = [
  new T.Plane(v(-1, 0, 0), EDGE),
  new T.Plane(v(1, 0, 0), EDGE),
  new T.Plane(v(0, 0, -1), FRONT),
  new T.Plane(v(0, 0, 1), -BACK),
  new T.Plane(v(0, -1, 0), WATER + 0.02),
]

function wood(art: Assets, seed: number) {
  const group = new T.Group()
  const r = rng(seed * 31 + 14)
  // The long axis of the trunk is -X, that of the scanned roots is -Z.
  const branch = (a: V3, b: V3, radius: number, kind = -1, roll = 0) => {
    const start = v(...a),
      end = v(...b),
      axis = v().subVectors(end, start)
    const log = kind === -1
    const twig = (log ? art.stones.log[0] : art.stones.twigs[kind]).clone()
    const length = axis.length()
    if (log) twig.scale.set(length, radius, radius * 0.92)
    else twig.scale.set(radius, radius * 0.73, length)
    const along = log ? v(-1, 0, 0) : v(0, 0, -1)
    twig.quaternion.setFromUnitVectors(along, axis.normalize())
    twig.rotateOnAxis(along, roll)
    twig.position.lerpVectors(start, end, 0.5)
    twig.material = twig.material.clone()
    twig.material.userData.shared = false
    twig.material.color.setHex(log ? 0xa28c78 : 0xcaac91)
    group.add(twig)
  }
  branch([-0.76, -0.31, 0], [1.08, 3.87, -0.28], 2.24, -1, 0.39)
  branch([-0.24, 0.71, -0.23], [-1.9, 4.81, -1.13], 1.32, -1, -0.61)
  branch([0.03, 1.24, 0.08], [3.08, 2.21, 0.23], 1.22, -1, 1.84)
  branch([0.21, 1.74, 0.38], [3.76, 5.12, -0.54], 1.23, 0, 0.37)
  branch([0.37, 2.48, -0.18], [1.09, 6.69, -0.62], 1.26, 0, -1.37)
  branch([1.68, 1.88, 0.51], [3.96, 3.89, 0.18], 0.76, 0, 0.13)
  branch([-0.93, 2.88, -0.85], [-1.46, 6.66, -1.19], 1.19, 0, 0.81)
  branch([0.56, 2.81, 0.03], [2.42, 4.57, 0.78], 0.37, 1, 0.71)
  branch([0.3, 2.04, 0.52], [-0.41, 4.52, 0.28], 0.39, 2, 1.87)
  for (let j = 0; j < 11; j++) {
    const a = (j * tau) / 11,
      d = r(1.7, 3.13)
    branch(
      [0.05, r(0.83, 1.76), 0.02],
      [Math.cos(a) * d, -0.42, Math.sin(a) * d * 0.81],
      r(0.48, 1.14),
      j % 3,
      r(-3, 3),
    )
  }
  return group
}
// A scan is centred and then tilted. Its lowest actual vertex is rarely
// under the centre of its box. Store that foot once, in cluster coordinates.
function rockFoot(mesh: T.Mesh) {
  mesh.updateMatrix()
  const attr = mesh.geometry.attributes.position
  const pt = v(),
    low = v(0, Infinity, 0)
  let high = -Infinity
  for (let i = 0; i < attr.count; i++) {
    pt.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrix)
    if (pt.y < low.y) low.copy(pt)
    high = Math.max(high, pt.y)
  }
  return { mesh, low, base: mesh.position.clone(), depth: 0.134 * (high - low.y) }
}

export function stones(art: Assets, it: Item, tank: Tank) {
  const group = new T.Group()
  const feet: ReturnType<typeof rockFoot>[] = []
  const random = rng(it.uid * 327)
  const big = it.id === 'peak' || it.id === 'cliff'
  const type = big ? 'lichen' : 'moss'
  const list = art.stones[type]
  const count = big ? 9 : it.id === 'pile' ? 11 : 3
  for (let i = 0; i < count; i++) {
    const mesh = (big && i < 4 ? art.stones.slab[0] : list[Math.floor(random(0, list.length))]).clone()
    const s = big ? 1 : it.id === 'pile' ? random(0.081, 0.44) : i ? random(0.41, 0.72) : 1
    const cliff = it.id === 'cliff'
    mesh.scale.set(
      (cliff ? 3.96 : big ? 2.85 : 2.1) * s,
      (cliff ? 4.78 : big ? 3.57 : random(1.08, 1.83)) * s,
      (big ? 2.57 : 1.58) * s,
    )
    mesh.position.set(
      i ? random(-1.16, 1.16) : 0,
      mesh.scale.y * (big ? 0.32 : 0.236) - 0.074,
      i ? random(-0.99, 0.99) : 0,
    )
    mesh.rotation.set(random(-0.18, 0.12), i ? random(0, 6.28) : 0, random(-0.3, 0.17))
    if (big) {
      const sign = it.uid % 3 === 2 ? -1 : 1
      const height = cliff ? 4.87 : 3.79
      if (i < 4) {
        const lean = sign * (cliff ? -0.18 : 0.33)
        const k = i === 0 ? 1 : random(0.34, 0.81)
        mesh.scale.set((cliff ? 3.09 : 2.18) * k, (cliff ? 2.69 : 1.96) * k, height * k)
        mesh.rotation.set(1.38 + random(-0.13, 0.22), random(-0.37, 0.22), lean + random(-0.17, 0.17), 'ZXY')
        mesh.position.set(
          i ? sign * (i - 1.83) * 0.921 : 0,
          (0.37 * height - 0.08) * k,
          i ? random(-1.08, 1.08) : 0,
        )
      } else {
        const size = cliff ? 1.39 : 1
        const k = random(0.87, 1.37) * size
        const a = i * tau * 0.2
        mesh.scale.set(
          random(1.16, 1.79) * k,
          i === 6 ? height * 0.57 : random(0.81, 1.68) * k,
          random(1.17, 1.65) * k,
        )
        mesh.rotation.set(random(-0.27, 0.23), random(-3, 3), random(-0.68, 0.4))
        mesh.position.set(Math.sin(a) * 1.3 * size, 0.29 * mesh.scale.y, Math.cos(a) * 0.79 * size)
      }
    }
    mesh.material = mesh.material.clone()
    mesh.material.userData.shared = false
    mesh.material.color.setHex(big ? (cliff ? 0x8e9ea3 : 0xc0d1d4) : 0xb6baa6)
    group.add(mesh)
    feet.push(rockFoot(mesh))
  }
  group.userData.update = (item: Item) => {
    const yaw = T.MathUtils.degToRad(item.angle)
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      k = item.scale
    const origin = floorY(item.x, item.z, tank)
    for (const { low, base, mesh, depth } of feet) {
      const x = item.x + k * (low.x * c + low.z * s)
      const z = item.z + k * (low.z * c - low.x * s)
      // Pull a support point just inside the glass when the user places
      // a cluster at the very edge. Never bake item.y into this correction.
      const u = clamp(x, -EDGE + 0.05, EDGE - 0.05),
        w = clamp(z, BACK + 0.05, FRONT - 0.05)
      const dx = (u - x) / k,
        dz = (w - z) / k
      const ground = (floorY(u, w, tank) - origin) / k
      const cx = item.x + k * (base.x * c + base.z * s + dx)
      const cz = item.z + k * (base.z * c - base.x * s + dz)
      const centre = (floorY(cx, cz, tank) - origin) / k
      const dy = Math.min((centre + ground) * 0.5, ground - low.y - depth)
      mesh.position.set(base.x + c * dx - s * dz, base.y + dy, base.z + s * dx + c * dz)
    }
  }
  group.userData.update(it)
  return group
}
const sx = 292,
  sz = 152,
  groundWidth = EDGE * 2 + 0.001,
  groundDepth = FRONT - BACK + 0.001
function shadeRadius(item: Item) {
  if (item.y > 0.87 || isDevice(item.id)) return 0
  if (item.id === 'cuba') return item.scale * 1.27
  if (isPlant(item.id)) return item.scale * 0.76
  return item.scale * (['peak', 'cliff', 'wood'].includes(item.id) ? 2.29 : 1.38)
}
// Rebuild only the changed patch of sand. Accumulate all overlaps in the
// original placement order so repeated edits cannot leave a dark trail.
function contactShade(mesh: T.Mesh, setup: Setup) {
  const changes: Footprints = mesh.userData.shadeChanges
  const area = changes.changed(setup.items, shadeRadius)
  if (!area) return
  const { color, position } = mesh.geometry.attributes
  const base = mesh.userData.dry as Float32Array
  const dx = groundWidth / sx,
    dz = groundDepth / sz
  const left = Math.max(0, Math.floor((area.left + groundWidth / 2) / dx) - 1)
  const right = Math.min(sx, Math.ceil((area.right + groundWidth / 2) / dx) + 1)
  const back = Math.max(0, Math.floor((area.back - BACK) / dz) - 1)
  const front = Math.min(sz, Math.ceil((area.front - BACK) / dz) + 1)
  const width = right - left + 1
  const dim = new Float32Array(width * (front - back + 1))
  for (const item of setup.items) {
    const rad = shadeRadius(item)
    if (!rad) continue
    const mx = (item.x + groundWidth / 2) / dx,
      mz = (item.z - BACK) / dz
    const x0 = Math.max(left, Math.floor(mx - rad / dx)),
      x1 = Math.min(right, Math.ceil(mx + rad / dx))
    const z0 = Math.max(back, Math.floor(mz - rad / dz)),
      z1 = Math.min(front, Math.ceil(mz + rad / dz))
    if (x0 > x1 || z0 > z1) continue
    const mat = item.id === 'cuba' ? cubaBed(item) : null
    const amount = (isPlant(item.id) ? 0.71 : 1.25) * Math.max(0, 1 - item.y)
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const n = i + j * (sx + 1),
          k = i - left + (j - back) * width,
          x = position.getX(n) - item.x,
          z = position.getZ(n) - item.z
        if (mat) {
          dim[k] += 2.14 * Math.sqrt(mat(position.getX(n), position.getZ(n)) / item.scale / 0.17)
        } else {
          const falloff = Math.max(0, 1 - (x * x + z * z) / (rad * rad))
          dim[k] += falloff * falloff * amount
        }
      }
    }
  }
  for (let j = back; j <= front; j++)
    for (let i = left; i <= right; i++) {
      const n = i + j * (sx + 1)
      const d = dim[i - left + (j - back) * width]
      const s = base[n] / (1 + d * 1.37)
      color.setXYZ(n, s * (1 - 0.09 * Math.min(1, d)), s, s * 0.96)
    }
  color.needsUpdate = true
}
function substrate(art: Assets, tank: Tank, setup: Setup) {
  const floor = setup.settings.floor
  const g = new T.PlaneGeometry(groundWidth, groundDepth, sx, sz)
  g.rotateX(-Math.PI * 0.5)
  g.translate(0, 0, (FRONT + BACK) / 2)
  const { position, uv } = g.attributes
  const scale = floor === 'pebbles' ? 2.54 : floor === 'gravel' ? 1.68 : floor === 'coral' ? 1.68 : 2.03
  const gain = { sand: 2.98, gravel: 2.02, pebbles: 2.5, coral: 4.02 }[floor]
  const dry = new Float32Array(position.count)
  const color = new Float32Array(3 * position.count)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i)
    const y = floorY(x, z, tank)
    position.setY(i, y)
    uv.setXY(i, x / scale + 0.019 * Math.sin(1.5 * z) + 0.013 * Math.sin(x), z / scale + 0.027 * Math.cos(x))
    const shade =
      gain *
      (0.93 -
        0.31 * Math.min(1, y * 0.91) +
        0.085 * Math.sin(2.16 * x + z) +
        0.052 * Math.sin(3.3 * z + x * 1.2))
    dry[i] = shade
    color[3 * i] = color[3 * i + 1] = dry[i]
    color[3 * i + 2] = dry[i] * 0.96
  }
  g.setAttribute('color', new T.BufferAttribute(color, 3))
  g.computeVertexNormals()
  const contact = new PebbleShade()
  const material = sedimentMaterial(art.maps, floor, contact)
  const base = new T.Mesh(g, material)
  base.receiveShadow = true
  base.userData.dry = dry
  base.userData.shadeChanges = new Footprints()
  contactShade(base, setup)
  const skirt = new Surface()
  for (const side of [-1, 1])
    for (const front of [true, false]) {
      skirt.grid(front ? sx : sz, 3, (u, t) => {
        const x = front ? (2 * u - 1) * EDGE : side * EDGE
        const z = front ? (side > 0 ? FRONT : BACK) : BACK + (FRONT - BACK) * u
        const y = floorY(x, z, tank) * (1 - t) - t * 0.51
        const gradient = (1.28 - 0.93 * t) * gain
        skirt.vertex(
          x,
          y,
          z,
          (front ? x : z) / scale,
          y / scale,
          new T.Color(gradient, gradient * 0.87, gradient * 0.68),
        )
      })
    }
  const strata = new T.Mesh(skirt.finish(false), material)
  strata.receiveShadow = true
  // Skip the expensive sediment shader behind foreground leaves and stones.
  base.renderOrder = strata.renderOrder = 5
  material.depthFunc = T.LessDepth
  base.add(strata)
  const n = 4600
  const marine = ['reef', 'ruin', 'moon'].includes(tank) || floor === 'coral'
  // Rounded river chips. Give each instance a different cut, flecks of
  // calcite and a shaded underside where the grain sits in the bed.
  const chips = new T.MeshStandardMaterial({
    map: art.maps.coral_diff,
    normalMap: art.maps.coral_nor_gl,
    roughness: 0.71,
    normalScale: new T.Vector2(0.72, 0.72),
  })
  chips.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 mineral;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float seed=dot(instanceMatrix[3].xz,vec2(12.32,19.63));
      transformed*=.97+.156*sin(position.y*5.9+position.x*2.3+seed)*cos(position.z*4.22-seed*.72);
      transformed.y+=.091*position.x*sin(seed)+.11*position.x*position.z;
      mineral=vec3(position.xz*.21+vec2(seed*.079,seed*.023)+position.y*vec2(.17,-.1),
        smoothstep(-.36,.62,position.y+.13*position.x));
    `,
      )
    shader.fragmentShader =
      'varying vec3 mineral;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 a=texture2D(map,mineral.xy).rgb;
      float li=dot(a,vec3(.41,.43,.16));
      float vein=smoothstep(.29,.49,li);
      diffuseColor.rgb*=mix(vec3(.5+1.81*li),a*2.37+.31,.37);
      vec2 seam=mineral.xy*2.;
      float mottle=texture2D(map,seam*.638+vec2(.122,.348)).g;
      float band=abs(sin(6.2*seam.x+1.68*seam.y+mottle*.58));
      diffuseColor.rgb+=.071*vein+.156*(1.-smoothstep(.012,.118,band))*smoothstep(.21,.42,li);
      diffuseColor.rgb*=mix(.32,1.16,mineral.z);
    `,
      )
  }
  const peb = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), chips, n)
  const r = rng(46124)
  const obj = new T.Object3D()
  const tint = new T.Color()
  for (let i = 0; i < n; i++) {
    let x = r(-13.33, 13.33),
      z = r(-5.94, 5.53)
    if (i % 3) {
      const a = i % 17,
        side = a % 2 ? 1 : -1,
        d = r() ** 1.46
      x = side * (1.11 + a * 0.464) + Math.sin(a * 2.37) * 0.77 + d * Math.sin(i * 0.618) * 1.36
      z = 1.4 * Math.sin(a * 1.28) + 0.76 + Math.cos(i * 1.82) * d
    }
    const radius = 0.013 + r() ** 5 * (i % 3 ? 0.145 : 0.073)
    obj.position.set(x, floorY(x, z, tank) + 0.004, z)
    obj.scale.set(radius * r(0.65, 1.84), radius * r(0.34, 0.92), radius)
    obj.rotation.set(r(-0.45, 0.44), r(0, tau), r(-0.38, 0.31))
    obj.updateMatrix()
    peb.setMatrixAt(i, obj.matrix)
    peb.setColorAt(
      i,
      tint.setHSL(r(0.021, 0.117), r(0.01, 0.27), marine ? r(0.41, 0.84) : r(0.179, 0.68), T.SRGBColorSpace),
    )
  }
  peb.castShadow = peb.receiveShadow = true
  peb.name = 'pebbles'
  const grains = grit(tank, peb, chips, marine)
  const details = deposits(art, tank, marine)
  base.add(peb, grains, details.mesh)
  // The usual bounding sphere extends above the waterline, even for
  // pebbles. Use the bank's actual vertical range with room for the
  // skirt, displaced chips and the full litter layer at every density.
  g.computeBoundingBox()
  const bed = g.boundingBox!.clone().expandByScalar(0.76)
  for (const mesh of [base, strata, peb, grains, details.mesh])
    waterBounds(mesh, (frustum) => frustum.intersectsBox(bed))
  // The bounds must include the full pool, even when first shown empty.
  for (const batch of [peb, grains]) batch.computeBoundingSphere()
  const update = (settings: Setup['settings']) => {
    contact.clear()
    for (const batch of [peb, grains]) {
      batch.count = Math.round((batch.instanceMatrix.count * settings.pebbles) / 100)
      batch.visible = batch.count > 0
      for (let i = 0; i < batch.count; i++) {
        batch.getMatrixAt(i, obj.matrix)
        contact.stamp(obj.matrix)
      }
    }
    details.show(settings.litter, contact)
  }
  update(setup.settings)
  base.userData.scatter = update
  return base
}

export class Scenery {
  group = new T.Group()
  private growth = new T.Uniform(0)
  objects = new Map<number, T.Object3D>()
  private leaf?: T.Material
  private leafDepth?: T.MeshDepthMaterial
  base: T.Mesh
  tank: Tank
  art: Assets
  constructor(art: Assets, tank: Tank, setup: Setup) {
    this.art = art
    this.tank = tank
    this.growth.value = setup.settings.growth / 100
    this.base = substrate(art, tank, setup)
    this.group.add(this.base)
    for (const item of setup.items) this.add(item)
  }
  shade(setup: Setup) {
    contactShade(this.base, setup)
  }
  get pearls(): OxygenSite[] {
    const sites: OxygenSite[] = []
    for (const model of this.objects.values()) {
      if (model.userData.pearls) sites.push(...model.userData.pearls)
    }
    return sites
  }
  scatter(setup: Setup) {
    this.base.userData.scatter(setup.settings)
  }
  cover(percent: number) {
    this.growth.value = percent / 100
    for (const model of this.objects.values()) model.userData.cover?.()
  }
  newFloor(setup: Setup) {
    removeGroup(this.base)
    this.base = substrate(this.art, this.tank, setup)
    this.group.add(this.base)
  }
  add(it: Item) {
    const id = it.id
    if (isPlant(id) && !this.leaf) {
      this.leaf = frondMaterial(this.art)
      this.leafDepth = depthFor(this.leaf)
    }
    const model = isPlant(id)
      ? foliage(it, this.leaf!, this.tank)
      : id === 'wood'
        ? wood(this.art, it.uid)
        : ['peak', 'stone', 'cliff', 'pile'].includes(id)
          ? stones(this.art, it, this.tank)
          : isDevice(id)
            ? equipmentModel(this.art, it)
            : ['fan', 'plate', 'anemone', 'antler', 'sponge', 'brain'].includes(id)
              ? reefObject(this.art, it)
              : ornament(this.art, it, this.tank)
    overgrowth(model, this.art, it, this.tank, this.growth)
    model.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      if (isPlant(id)) o.customDepthMaterial = this.leafDepth
      else {
        o.receiveShadow = true
        o.castShadow = o.name !== 'epiphytes'
        if (id === 'anemone' || id === 'fan') o.customDepthMaterial = depthFor(o.material)
      }
      for (const m of [o.material].flat()) m.clippingPlanes = panes
    })
    this.group.add(model)
    model.userData.uid = it.uid
    model.name = it.id
    this.objects.set(it.uid, model)
    this.move(it)
    return model
  }
  move(it: Item) {
    const model = this.objects.get(it.uid)!
    model.position.set(it.x, objectY(it, this.tank), it.z)
    model.scale.setScalar(it.scale)
    model.rotation.y = T.MathUtils.degToRad(it.angle)
    model.userData.update?.(it)
  }
  update(setup: Setup, dt: number) {
    let lamp = 0
    for (const i of setup.items) {
      if (i.id === 'lamp') {
        const fixture = this.objects.get(i.uid)!
        const spot = fixture.getObjectByName('spot') as T.SpotLight
        // Keep the active WebGL light set bounded when many lamps are placed.
        spot.visible =
          i.enabled && i.power > 0 && setup.settings.lights && setup.settings.brightness > 0 && lamp++ < 6
        spot.intensity = spot.visible ? (i.power * 0.71 * setup.settings.brightness) / 100 : 0
        fixture.userData.emitter.emissiveIntensity = spot.intensity * 0.028
      }
      if (i.id !== 'pump' || !i.enabled) continue
      const rotor = this.objects.get(i.uid)?.getObjectByName('rotor')
      if (rotor) rotor.rotation.z += dt * i.power * 0.183
    }
  }
  remove(uid: number) {
    const obj = this.objects.get(uid)
    if (obj) removeGroup(obj)
    this.objects.delete(uid)
    if (obj && isPlant(obj.name) && ![...this.objects.values()].some((m) => isPlant(m.name))) {
      this.leaf?.dispose()
      this.leaf = this.leafDepth = undefined
    }
  }
  dispose() {
    removeGroup(this.group)
    this.leaf?.dispose()
    this.objects.clear()
  }
}
