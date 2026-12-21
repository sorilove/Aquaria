import * as T from 'three'
import type { Animal } from '../world/life.ts'
import { FRONT } from '../world/catalog.ts'
import { waterBounds } from './planeLens.ts'

const sphere = new T.Sphere()
const refracted = new T.Box3()

// throughWindow changes only Z for the front pane. The apparent point
// lies between the physical point and the glass, including off axis.
function inView(frustum: T.Frustum, front: boolean) {
  if (frustum.intersectsSphere(sphere)) return true
  if (!front) return false
  sphere.getBoundingBox(refracted)
  refracted.max.z = Math.max(FRONT, refracted.max.z)
  return frustum.intersectsBox(refracted)
}

// A moving shoal has no useful static bounding sphere. Pack only the
// visible instances at the front of the buffer for each linear view.
// The shadow pass still reads the full shoal before the colour draw.
export class SchoolView {
  private mesh: T.InstancedMesh
  private members: Animal[]
  private reach: number
  private channels: { current: T.BufferAttribute; saved: T.BufferAttribute }[]
  private order: Uint16Array
  private limit = -1
  private changed = false

  constructor(mesh: T.InstancedMesh, members: Animal[], fringe?: T.InstancedMesh) {
    this.mesh = mesh
    this.members = members
    const geo = mesh.geometry
    if (!geo.boundingSphere) geo.computeBoundingSphere()
    const bound = geo.boundingSphere!
    this.reach = Math.max(1.28, bound.radius + bound.center.length() + 0.34)
    this.order = new Uint16Array(mesh.count)
    const attributes = [mesh.instanceMatrix]
    for (const attr of Object.values(geo.attributes))
      if (attr instanceof T.InstancedBufferAttribute) attributes.push(attr)
    this.channels = attributes.map((current) => ({ current, saved: current.clone() }))
    for (const part of fringe ? [mesh, fringe] : [mesh]) {
      waterBounds(part, (frustum) => {
        // A light can still see an animal behind the viewing camera.
        if (this.limit > 0) return true
        for (const animal of members)
          if (frustum.intersectsSphere(sphere.set(animal.pos, this.reach * animal.length))) return true
        return false
      })
      part.onBeforeRender = () => {
        if (this.limit >= 0) part.count = this.limit
      }
      part.onAfterRender = () => {
        part.count = members.length
      }
    }
  }

  select(frustum: T.Frustum, front: boolean) {
    const { members, order, mesh } = this
    if (!mesh.visible || members.length < 2) return
    let seen = 0,
      end = members.length
    for (let i = 0; i < members.length; i++) {
      const animal = members[i]
      sphere.set(animal.pos, this.reach * animal.length)
      if (inView(frustum, front)) order[seen++] = i
      else order[--end] = i
    }
    this.limit = seen
    if (!seen || order[seen - 1] === seen - 1) return
    // Preserve the order of the visible fish (especially translucent
    // bells), their original spine rows, variation and per-fin controls.
    for (const { current, saved } of this.channels) {
      saved.array.set(current.array)
      for (let i = 0; i < members.length; i++) current.copyAt(i, saved, order[i])
      current.needsUpdate = true
    }
    this.changed = true
  }

  restore() {
    this.limit = -1
    if (!this.changed) return
    for (const { current, saved } of this.channels) {
      current.array.set(saved.array)
      current.needsUpdate = true
    }
    this.changed = false
  }
}
