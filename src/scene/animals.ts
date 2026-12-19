import { footShadow, shrimpSkin } from './shrimpSkin.ts'
import { tissue } from './shrimp.ts'
import { putCoil } from './coil.ts'
import { marineCode } from './marineMotion.ts'
import { finMask } from './finEdge.ts'
import { bedHeight } from './bed.ts'
import { FishPicker } from './fishPick.ts'
import type { TransmittedLight } from './lens.ts'
import * as T from 'three'
import { bankHeight, kinds, floorY } from '../world/catalog.ts'
import type { Kind } from '../world/catalog.ts'
import type { Animal, Life } from '../world/life.ts'
import { creatureGeometry } from './creatures.ts'
import { jellyMaterial } from './jelly.ts'
import { fishSkin } from './fishSkin.ts'
import { poseWidth, putPose } from './finPose.ts'
import { fishGeometry } from './fish.ts'
import { visibleAt } from './picking.ts'
import { depthFor, removeGroup } from './geometry.ts'

const motions: Partial<Record<Kind, string>> = {
  turtle: `
    float t=abs(flex.y);
    float stroke=ph-t*.92+flex.z*2.6;
    float span=mix(1.,.34,flex.z);
    transformed.y+=t*span*(.27*sin(stroke)-.03)+flex.x*(.016*cos(ph*.53)+.033*motion.z);
    transformed.x+=t*span*(.098*cos(stroke)+.018);
    transformed.z-=flex.y*span*(.108*pow(sin(stroke),2.)+.016*cos(stroke));
  `.replace('pow(sin(stroke),2.)', 'sin(stroke)*sin(stroke)'),
  crab: `
    if(flex.w<-.5){
      transformed.x+=flex.x*flex.y*.022*sin(ph*.54+flex.z);
      transformed.y+=flex.x*.009*sin(ph*.69);
    }else{
      float stepCycle=ph*1.38+flex.y*2.92+flex.z;
      transformed.y+=max(0.,sin(stepCycle))*.043*flex.x;
      transformed.z+=.044*cos(stepCycle)*flex.x;
    }
  `,
  snail: `
    if(flex.w<-.5){
      transformed.z+=flex.y*flex.x*.041*sin(ph*.46+flex.y);
      transformed.y+=flex.y*flex.x*.021*cos(ph*.51-flex.y);
      if(flex.w< -1.5)transformed.z*=1.+.038*sin(ph*1.11-flex.x*19.);
    }
  `,
}
const temp = new T.Object3D()
const glint = new T.Color()
const visibleWater = new T.Frustum()
const viewProjection = new T.Matrix4()
const extent = new T.Sphere()
function skin(k: Kind, map: T.Texture, spine: T.Texture) {
  if (k === 'jelly') return jellyMaterial()
  const mat = new T.MeshPhongMaterial({
    color: 0xffffff,
    map,
    side: T.DoubleSide,
    vertexColors: true,
    transparent: true,
    depthWrite: true,
    specular: 0x252937,
    shininess: 33,
    alphaTest: 0.04,
  })
  mat.forceSinglePass = true
  const mobile = k === 'ray' || k === 'seahorse'
  const fishCone = { value: new T.Vector2() }
  if (mobile) {
    const viewport = new T.Vector4()
    mat.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getCurrentViewport(viewport)
      fishCone.value.x = 1.42 / Math.max(1, viewport.w * Math.abs(camera.projectionMatrix.elements[5]))
    }
  }
  const code = motions[k] || ''
  mat.customProgramCacheKey = () => code + (mobile ? k : '')
  mat.onBeforeCompile = (shader) => {
    if (mobile) {
      shader.uniforms.spineMap = { value: spine }
      shader.uniforms.fishCone = fishCone
      shader.fragmentShader = 'varying float vCoverage;\n' + shader.fragmentShader
      const func = k === 'ray' ? 'swimRay' : 'swimHorse'
      shader.vertexShader =
        'varying float vCoverage;\n' +
        marineCode(k === 'ray') +
        shader.vertexShader
          .replace(
            'void main() {',
            'void main() { vec3 liveNormal=normal;vec3 livePosition=' +
              func +
              '(position,liveNormal,vCoverage);',
          )
          .replace(
            '#include <beginnormal_vertex>',
            '#include <beginnormal_vertex>\nobjectNormal=normalize(liveNormal);',
          )
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=livePosition;')
    }
    shader.vertexShader =
      `
      attribute vec4 flex;
      attribute vec4 motion;
      attribute float variation;
      varying float vTone;
      varying vec4 vFlex;
      varying float vGlow;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float ph=motion.x;
      vTone=variation;
      vFlex=flex;
      vGlow=motion.w;
      ${code}
    `,
      )
    shader.fragmentShader =
      'varying vec4 vFlex; varying float vGlow; varying float vTone;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          vec4 skin = vMapUv.x < .0001 && vMapUv.y < .0001 ? vec4(1.) : texture2D(map,vMapUv);
          if(vFlex.w<.5) skin.a=1.;
          ${
            k === 'seahorse'
              ? `
          if(vFlex.w>.5){
            float fin=vFlex.y, base=1.-smoothstep(.04,.62,fin);
            float rays=6.283185*vFlex.z*(vFlex.w>1.5?9.:18.);
            float contrast=1.-smoothstep(.46,5.7,fwidth(rays));
            float rib=pow(.5+.5*cos(rays+.64*fin),3.)*contrast;
            vec3 tint=vec3(.945,.699,.32)*(.84+.27*rib);
            if(vFlex.w<1.5)skin.rgb=mix(tint,skin.rgb,skin.a*.67);
            else skin.rgb=tint;
            skin.a=.24+.33*base+.28*rib;
          }
          `
              : ''
          }
          ${mobile ? 'skin.a=max(.052,skin.a*vCoverage);' : ''}
          diffuseColor*=skin;
        `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          outgoingLight*=1.12;
          outgoingLight+=fresnel*vec3(.04,.08,.095)*vGlow;
          #include <opaque_fragment>
        `,
        )
  }
  return mat
}

interface Batch {
  members: Animal[]
  mesh: T.InstancedMesh
  filaments?: T.InstancedMesh
  motion: T.InstancedBufferAttribute
  gait?: T.InstancedBufferAttribute
  steering?: T.InstancedBufferAttribute
  variation: T.InstancedBufferAttribute
}

// The bell of a jellyfish is drawn late and doesn't write depth. Let its
// light pass through a nearby krill's fine antennae. Reuse the
// actual body vertices and pose, changing only the triangle selection.
function translucentFringe(mesh: T.InstancedMesh) {
  const body = mesh.geometry
  const parts = body.getAttribute('flex')
  const triangles = body.index!.array
  const main: number[] = [],
    fine: number[] = []
  for (let i = 0; i < triangles.length; i += 3) {
    const part = parts.getW(triangles[i])
    const list = part === tissue.feeler ? fine : main
    list.push(triangles[i], triangles[i + 1], triangles[i + 2])
  }
  body.setIndex(main)
  const fringe = new T.BufferGeometry()
  for (const [name, attr] of Object.entries(body.attributes)) fringe.setAttribute(name, attr)
  fringe.setIndex(fine)
  const filaments = new T.InstancedMesh(fringe, mesh.material, mesh.count)
  filaments.instanceMatrix = mesh.instanceMatrix
  filaments.frustumCulled = false
  filaments.renderOrder = 6
  mesh.add(filaments)
  return filaments
}

// Build a traced outline once per decoded atlas region. Keep only the
// immutable vertex arrays across visits. Each batch owns its GPU buffers,
// so disposing a tank or changing a count never disposes another school.
const shapes = new WeakMap<ReturnType<typeof finMask>, T.BufferGeometry>()
function fishShape(kind: Kind, texture: T.Texture) {
  const mask = finMask(texture, kind)
  let source = shapes.get(mask)
  if (!source) {
    source = fishGeometry(kind, mask)
    shapes.set(mask, source)
  }
  const geometry = new T.BufferGeometry()
  for (const [key, attribute] of Object.entries(source.attributes))
    geometry.setAttribute(
      key,
      new T.BufferAttribute(attribute.array, attribute.itemSize, attribute.normalized),
    )
  geometry.setIndex(new T.BufferAttribute(source.index!.array, 1))
  geometry.userData.flank = source.userData.flank
  return geometry
}

export class Animals {
  group = new T.Group()
  batches: Batch[] = []
  private shrimpGroups: { all: Animal[]; near: Animal[]; far: Animal[]; detailed: Set<Animal> }[] = []
  shadows: T.InstancedMesh
  life: Life
  private picker = new FishPicker()
  private palette: Float32Array
  private spine: T.DataTexture
  private preceding?: number
  private exposure = 0
  private emitter = new T.Color()
  constructor(life: Life, maps: Record<string, T.Texture>, film: TransmittedLight) {
    const count = Math.max(1, life.animals.filter((a) => a.stroke || a.undulation).length)
    this.palette = new Float32Array(count * poseWidth * 4)
    this.spine = new T.DataTexture(this.palette, poseWidth, count, T.RGBAFormat, T.FloatType)
    this.spine.needsUpdate = true
    this.life = life
    const members = new Map<Kind, Animal[]>()
    for (const a of life.animals) {
      if (!members.has(a.kind)) members.set(a.kind, [])
      members.get(a.kind)!.push(a)
    }
    for (const [k, list] of members) {
      if (k === 'shrimp' || k === 'krill') {
        const far = this.addBatch(k, list, maps, film, false)
        const near = this.addBatch(k, list, maps, film, true)
        this.shrimpGroups.push({ all: list, far, near, detailed: new Set() })
      } else this.addBatch(k, list, maps, film)
    }
    const sha = new T.ShaderMaterial({
      uniforms: { bankHeight: { value: bankHeight(life.tank) } },
      vertexShader:
        bedHeight +
        `varying vec2 vUv; varying vec3 vContact;
        void main(){
          vUv=uv;
          vContact=instanceColor;
          vec4 p=instanceMatrix*vec4(position,1.);
          p.y=bedAt(p.xz)+(vContact.g<0.?.0035:.011);
          gl_Position=projectionMatrix*modelViewMatrix*p;
        }`,
      fragmentShader:
        footShadow +
        `varying vec2 vUv; varying vec3 vContact;
        void main(){
          float r=dot(vUv-.5,vUv-.5);
          float cover=exp(-14.1*r)*(1.-smoothstep(.116,.25,r));
          float alpha=vContact.r*cover;
          if(vContact.g<0.)alpha=1.-(1.-.71*cover)*(1.-grazingShadow(vUv,vContact));
          gl_FragColor=vec4(0.,0.,0.,alpha);
        }`,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    })
    sha.forceSinglePass = true
    this.shadows = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1, 12, 6).rotateX(-Math.PI / 2),
      sha,
      Math.max(1, life.animals.length),
    )
    this.shadows.frustumCulled = false
    this.group.add(this.shadows)
    this.update(1)
  }
  private addBatch(
    k: Kind,
    list: Animal[],
    maps: Record<string, T.Texture>,
    film: TransmittedLight,
    close = false,
  ) {
    const fish = !!list[0].stroke
    const shrimp = k === 'shrimp' || k === 'krill'
    const map = maps[kinds[k].page]
    const geo = fish ? fishShape(k, map) : creatureGeometry(k, close)
    const mat = fish
      ? fishSkin(k, map, this.spine, this.emitter, film, geo.userData.flank)
      : shrimp
        ? shrimpSkin(k === 'krill', bankHeight(this.life.tank), this.emitter, film)
        : skin(k, map, this.spine)
    const motion = new T.InstancedBufferAttribute(new Float32Array(4 * list.length), 4).setUsage(
      T.DynamicDrawUsage,
    )
    geo.setAttribute('motion', motion)
    const mobile = !!list[0].undulation
    const gait =
      fish || mobile
        ? new T.InstancedBufferAttribute(new Float32Array(4 * list.length), 4).setUsage(T.DynamicDrawUsage)
        : undefined
    const steering =
      fish || mobile
        ? new T.InstancedBufferAttribute(new Float32Array(4 * list.length), 4).setUsage(T.DynamicDrawUsage)
        : undefined
    if (gait && steering) {
      geo.setAttribute(mobile ? 'trim' : 'gait', gait)
      geo.setAttribute(mobile ? 'wave' : 'steering', steering)
    }
    // Keep colour variation and the three control loads in one
    // instance attribute. This stays within WebGL 2's attribute budget.
    const variation = new T.InstancedBufferAttribute(
      new Float32Array(list.length * (fish || shrimp ? 4 : 1)),
      fish || shrimp ? 4 : 1,
    )
    if (fish || shrimp) variation.setUsage(T.DynamicDrawUsage)
    for (let i = 0; i < list.length; i++) variation.setX(i, (list[i].uid * 0.618034) % 1)
    geo.setAttribute('variation', variation)
    const mesh = new T.InstancedMesh(geo, mat, list.length)
    mesh.frustumCulled = false
    mesh.name = k
    if (k !== 'jelly' && k !== 'krill') {
      mesh.castShadow = mesh.receiveShadow = true
      mesh.customDepthMaterial = depthFor(mat)
    }
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.renderOrder = k === 'jelly' ? 5 : 3
    this.group.add(mesh)
    if (fish || mobile) this.picker.add(mesh, list, this.spine)
    const members = shrimp ? [] : list
    const filaments =
      close && k === 'krill' && this.life.setup.counts.jelly ? translucentFringe(mesh) : undefined
    this.batches.push({ members, mesh, filaments, motion, gait, steering, variation })
    return members
  }
  private sortShrimp(camera?: T.Camera, height = 0) {
    // Use fine hairs and teeth only within the lens. A shoal to the side
    // of a close-up can have very little depth and still be off screen.
    if (!this.shrimpGroups.length) return
    if (camera)
      visibleWater.setFromProjectionMatrix(
        viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
    const focal = camera ? height * 0.5 * camera.projectionMatrix.elements[5] : 0
    for (const { all, near, far, detailed } of this.shrimpGroups) {
      near.length = far.length = 0
      for (const a of all) {
        const inShot = camera && visibleWater.intersectsSphere(extent.set(a.pos, 0.74 * a.length))
        const depth = inShot ? -temp.position.copy(a.pos).applyMatrix4(camera.matrixWorldInverse).z : 0
        const pixels = depth > 0 ? (focal * a.length) / depth : 0
        if (this.life.observing === a || pixels > (detailed.has(a) ? 111 : 157)) {
          detailed.add(a)
          near.push(a)
        } else {
          detailed.delete(a)
          far.push(a)
        }
      }
    }
  }
  update(light: number, emitter?: T.Color, camera?: T.Camera, height = 0) {
    this.sortShrimp(camera, height)
    this.emitter.setRGB(0.79, 0.92, 1)
    if (emitter) this.emitter.lerp(emitter, 0.64)
    // A paused camera move or a photo renders the same instant again.
    // Keep its dorsal sweep instead of sampling the fin a second time.
    const elapsed = this.life.time - (this.preceding ?? this.life.time)
    if (elapsed !== 0) this.exposure = Math.max(0, Math.min(0.035, elapsed))
    this.preceding = this.life.time
    let row = 0
    let ix = 0
    for (const { mesh, filaments, members, motion, gait, steering, variation } of this.batches) {
      mesh.count = members.length
      if (filaments) filaments.count = mesh.count
      mesh.visible = members.length > 0
      if (!members.length) continue
      if (members[0].kind === 'jelly') members.sort((a, b) => a.pos.z - b.pos.z)
      for (let i = 0; i < members.length; i++) {
        const a = members[i]
        const sz = a.length
        const w = a.undulation
        temp.position.copy(a.pos)
        temp.rotation.set(
          a.stroke
            ? a.stroke.roll
            : w
              ? (a.kind === 'ray' ? 0.145 : 0.071) * w.bank + 0.015 * Math.sin(w.clock * 1.79)
              : Math.min(0.195, Math.max(-0.195, a.turn * 0.12)) + 0.018 * Math.sin(a.phase),
          a.yaw,
          -a.pitch + (a.kind === 'seahorse' && w?.stretch ? 0.36 * w.stretch : 0),
          'YZX',
        )
        if (a.kind === 'shrimp') {
          const d = sz * 0.16,
            x = d * Math.sin(a.yaw),
            z = d * Math.cos(a.yaw)
          const low = floorY(a.pos.x - x, a.pos.z - z, this.life.tank)
          const high = floorY(a.pos.x + x, a.pos.z + z, this.life.tank)
          temp.rotation.x = Math.atan2(low - high, 2 * d)
        }
        if (a.kind === 'crab') temp.rotation.y += Math.PI * 0.5 + 0.11 * Math.cos(a.phase * 0.39)
        if (a.kind === 'jelly') {
          const tilt = 0.58 * Math.sin(a.uid * 39.57 + a.phase * 0.18)
          temp.rotation.set(
            0.27 * Math.cos(a.phase * 0.29 + a.uid * 9.14),
            a.yaw * 0.37,
            tilt + 0.12 * a.turn,
            'ZXY',
          )
        }
        temp.scale.setScalar(sz)
        temp.updateMatrix()
        mesh.setMatrixAt(i, temp.matrix)
        motion.setXYZW(i, a.phase, a.turn, a.bite * 2, light)
        if (a.kind === 'shrimp' || a.kind === 'krill') {
          variation.setXYZW(i, (a.uid * 0.618034) % 1, a.breath, a.drive, a.antennaDrift ?? 0)
        } else if (a.stroke && gait && steering) {
          const s = a.stroke
          putPose(this.palette, row, s)
          gait.setXYZW(i, a.drive, a.breath, s.fin, s.brake)
          steering.setXYZW(i, row, s.pitchRate, s.gaze, s.gazeY)
          variation.setY(i, 0.65 * s.paddle + 0.35 * s.front)
          variation.setZ(i, s.back)
          variation.setW(i, s.recovery)
          row++
        } else if (w && gait && steering) {
          const horse = a.kind === 'seahorse'
          if (horse) putCoil(this.palette, row, a)
          gait.setXYZW(i, row, w.clock, a.drive, w.drift)
          // The dorsal fin can cross the entire frame in one exposure.
          // The shutter factor depends on elapsed simulation time.
          const phi = Math.min(2.91, Math.PI * w.rate * this.exposure * 0.73)
          const resolved = phi < 1e-4 ? 1 : Math.sin(phi) / phi
          steering.setXYZW(i, horse ? w.bank : w.lag, horse ? resolved : w.follow, w.pair, w.load)
          row++
        }
        const ground = floorY(a.pos.x, a.pos.z, this.life.tank)
        const dy = Math.max(0.01, a.pos.y - ground)
        temp.position.y = ground + 0.037
        temp.rotation.set(0, a.yaw, 0)
        if (a.kind === 'shrimp') {
          temp.scale.set(sz * 1.49, 1, sz * 0.65)
          // A negative green component marks a walking shadow. All six
          // feet reuse this animal's existing ground projection.
          glint.setRGB(a.drive, -1 - (a.breath % 1), Math.min(2, Math.max(-2, a.turn)))
        } else {
          temp.scale.set(sz * 1.44 + 0.29 * dy, 1, sz * (a.kind === 'ray' ? 1.3 : 0.59) + 0.32 * dy)
          glint.setScalar(0.84 / (1 + dy * 1.47))
        }
        temp.updateMatrix()
        this.shadows.setMatrixAt(ix, temp.matrix)
        this.shadows.setColorAt(ix, glint)
        ix++
      }
      motion.needsUpdate = mesh.instanceMatrix.needsUpdate = true
      if (gait && steering) gait.needsUpdate = steering.needsUpdate = true
      if (variation.itemSize === 4) variation.needsUpdate = true
    }
    if (row) this.spine.needsUpdate = true
    this.shadows.visible = ix > 0
    this.shadows.count = ix
    this.shadows.instanceMatrix.needsUpdate = true
    if (this.shadows.instanceColor) this.shadows.instanceColor.needsUpdate = true
  }
  portrait(a: Animal, matrix: T.Matrix4) {
    for (const { mesh, members } of this.batches) {
      if (members[0]?.kind !== a.kind) continue
      const i = members.indexOf(a)
      if (i < 0) continue
      mesh.getMatrixAt(i, matrix)
      return mesh.geometry
    }
  }
  pick(ray: T.Raycaster, renderer: T.WebGLRenderer) {
    const selected = this.picker.pick(renderer, ray)
    let hit = selected?.fish
    let nearest = selected?.distance ?? Infinity
    for (const { mesh, members } of this.batches) {
      if (!members.length || members[0].stroke || members[0].undulation) continue
      mesh.boundingSphere = null
      for (const result of ray.intersectObject(mesh, false)) {
        if (result.distance < nearest && result.instanceId !== undefined) {
          const a = members[result.instanceId]
          const flex = mesh.geometry.getAttribute('flex')
          const mat = mesh.material as T.MeshPhongMaterial
          // Skin is solid. Fins are textured over swept membranes with
          // transparent margins, which should not intercept a click.
          if (a.kind === 'jelly' && result.point.distanceTo(a.pos) > 0.51 * a.length) continue
          if (mat.map && result.uv && result.face && flex.getW(result.face.a) > 0.5) {
            if (!visibleAt(mat.map, result.uv.x, result.uv.y, mat.alphaTest)) continue
          }
          nearest = result.distance
          hit = a
        }
      }
    }
    if (hit) ray.far = nearest
    return hit
  }
  dispose() {
    this.picker.dispose()
    this.spine.dispose()
    removeGroup(this.group)
  }
}
