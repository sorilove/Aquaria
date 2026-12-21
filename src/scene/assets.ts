import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mediaUrl } from '../media.ts'
import { NX, NY, NZ, flowInterval } from '../world/flow.ts'
import type { Current } from '../world/flow.ts'
import { BACK, EDGE, FRONT, WATER, landscapes } from '../world/catalog.ts'
import type { Resources } from './resources.ts'

const maps = [
  'discus',
  'shoal',
  'garden',
  'reef',
  'exotic',
  'turtle',
  'marine',
  'macro',
  'leaves',
  'fronds',
  ...landscapes,
  'walnut',
  'plaster',
]
const textures = ['sand', 'gravel', 'pebbles', 'coral', 'lava', 'bark', 'lichen', 'limestone', 'oxide']
const models = ['lichen', 'moss', 'twigs', 'log', 'slab', 'pot', 'staghorn', 'brain']
export class Assets {
  maps: Record<string, T.Texture> = {}
  stones: Record<string, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]> = {}
  field = new T.Data3DTexture(new Uint8Array(NX * NY * NZ * 4), NX, NY, NZ)
  previous = new T.Data3DTexture(new Uint8Array(NX * NY * NZ * 4), NX, NY, NZ)
  uniforms = {
    previous: { value: this.previous },
    frameMix: { value: 1 },
    seconds: { value: 0 },
    leafPhase: { value: 0 },
    leafStrength: { value: 0 },
    oxygen: { value: 0 },
    waterShape: { value: null as T.Texture | null },
    currents: { value: this.field },
    strength: { value: 0.5 },
    bounds: { value: new T.Vector3(EDGE * 2, WATER, FRONT - BACK) },
    origin: { value: new T.Vector3(-EDGE, 0, BACK) },
  }
  missing(need: Resources) {
    for (const name of need.images) if (!this.maps[name]) return true
    for (const name of need.models) if (!this.stones[name]) return true
    return false
  }
  async load(progress: (percent: number) => void = () => {}, need?: Resources) {
    const tex = new T.TextureLoader(),
      gltf = new GLTFLoader()
    const files = (
      need
        ? [...need.images]
        : [
            ...maps,
            ...textures.flatMap((k) => [k + '_diff', k + '_nor_gl']),
            ...['sand', 'gravel', 'pebbles', 'coral'].map((k) => k + '_relief'),
          ]
    ).filter((name) => !this.maps[name])
    const specimens = (need ? [...need.models] : models).filter((name) => !this.stones[name])
    let ready = 0
    const done = () => progress(++ready / (files.length + specimens.length))
    // On a failed transfer let the other requests settle before cleanup.
    // A retry can never race a late decode from the previous selection.
    const results = await Promise.allSettled([
      ...files.map(async (name) => {
        const t = await tex.loadAsync(mediaUrl('tex/' + name + '.webp'))
        if (!name.endsWith('_nor_gl') && !name.endsWith('_relief')) t.colorSpace = T.SRGBColorSpace
        if (!maps.includes(name) || name === 'walnut' || name === 'plaster')
          t.wrapS = t.wrapT = T.RepeatWrapping
        t.anisotropy = 4
        this.maps[name] = t
        done()
      }),
      ...specimens.map(async (name) => {
        const glb = await gltf.loadAsync(mediaUrl('models/' + name + '.glb'))
        const list = (this.stones[name] = [] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[])
        glb.scene.traverse((obj) => {
          if (!(obj instanceof T.Mesh)) return
          const g = obj.geometry
          g.center()
          g.computeBoundingBox()
          const dims = g.boundingBox.getSize(new T.Vector3())
          g.scale(1 / dims.x, 1 / dims.y, 1 / dims.z)
          g.userData.shared = true
          obj.position.set(0, 0, 0)
          obj.material.userData.shared = true
          obj.castShadow = obj.receiveShadow = true
          list.push(obj)
        })
        done()
      }),
    ])
    for (const result of results) if (result.status === 'rejected') throw result.reason
  }

  // Only release after the old scene has been removed. Photos have their
  // own lifetime in Photos.activate. A specimen can share maps internally.
  retain(files: Resources) {
    for (const [name, texture] of Object.entries(this.maps)) {
      if (name === 'photo' || files.images.has(name)) continue
      texture.dispose()
      delete this.maps[name]
    }
    const textures = new Set<T.Texture>()
    for (const [name, group] of Object.entries(this.stones)) {
      if (files.models.has(name)) continue
      for (const { geometry, material } of group) {
        for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value)
        material.dispose()
        geometry.dispose()
      }
      delete this.stones[name]
    }
    for (const texture of textures) {
      texture.dispose()
      if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close()
    }
  }

  constructor() {
    for (const field of [this.field, this.previous]) {
      field.format = T.RGBAFormat
      field.minFilter = field.magFilter = T.LinearFilter
      field.unpackAlignment = 1
      field.needsUpdate = true
    }
  }
  private source?: Current
  private revision = -1
  // Forces on a flexible leaf persist briefly after a passing tail or jet.
  // Integrate a damped response on the flow grid, in its original byte
  // units, leaving the instantaneous water velocities for the bubbles.
  private bend = new Float32Array(NX * NY * NZ * 4)
  private momentum = new Float32Array(NX * NY * NZ * 4)
  stream(current: Current, time: number, amount: number) {
    // Integrate the phase instead of multiplying elapsed time by the
    // current slider. A late change of flow cannot teleport a blade.
    const dt = Math.max(0, time - this.uniforms.seconds.value)
    if (this.source !== current || dt > 1) {
      this.uniforms.leafPhase.value = time * (0.52 + 0.0061 * amount)
      this.uniforms.leafStrength.value = amount / 100
    } else {
      const power = this.uniforms.leafStrength
      power.value += (amount / 100 - power.value) * (1 - Math.exp(-dt * 4.37))
      this.uniforms.leafPhase.value += dt * (0.52 + 0.61 * power.value)
    }
    this.uniforms.frameMix.value = T.MathUtils.clamp((time - current.clock) / flowInterval, 0, 1)
    this.uniforms.seconds.value = time
    this.uniforms.strength.value = amount / 100
    if (this.source !== current || this.revision !== current.revision) {
      // A zero flow is a new equilibrium, not a jump cut. The actual water
      // stops immediately, while bent blades and soft coral spring back.
      const snap = this.source !== current || this.revision + 1 !== current.revision
      this.previous.image.data!.set(snap ? current.data : this.field.image.data!)
      this.previous.needsUpdate = true
      this.source = current
      this.revision = current.revision
      const next = this.field.image.data!
      if (snap) {
        next.set(current.data)
        this.bend.set(current.data)
        this.momentum.fill(0)
      } else {
        for (let i = 0; i < next.length; i++) {
          const accel = (current.data[i] - this.bend[i]) * 0.372
          this.momentum[i] = accel + this.momentum[i] * 0.41
          this.bend[i] += this.momentum[i]
          next[i] = Math.min(255, Math.max(0, Math.round(this.bend[i])))
        }
      }
      this.field.needsUpdate = true
    }
  }
}
