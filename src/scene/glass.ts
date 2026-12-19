import type { Particles } from './particles.ts'
import * as T from 'three'
import { BACK, EDGE, FRONT, WATER } from '../world/catalog.ts'
import { v } from './geometry.ts'

const uvp = new T.Matrix4(),
  point = v(),
  look = v()
const visible = new T.Frustum()

/** One-bounce reflections in the three clear panes. A reflected view is
 * cropped to the patch of glass visible on screen. The common straight-on
 * view has no visible panes and incurs no additional scene draws. */
export class Glass {
  target = new T.WebGLRenderTarget(384, 320, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  projection = new T.Matrix4()
  private camera = new T.PerspectiveCamera()
  private center: T.Vector3
  private box: T.Box3
  private last = -3
  private previousEye = v()
  private previousRotation = new T.Quaternion()
  private fov = 0
  private axis: 'x' | 'z'
  constructor(side: number) {
    this.axis = side ? 'x' : 'z'
    this.center = v(side * EDGE, WATER * 0.5, side ? (BACK + FRONT) * 0.5 : FRONT)
    this.box = new T.Box3().setFromCenterAndSize(
      this.center,
      v(side ? 0 : EDGE * 2, WATER, side ? FRONT - BACK : 0),
    )
  }
  reset() {
    this.last = -3
  }
  refresh(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    viewer: T.PerspectiveCamera,
    now: number,
    high: boolean,
    particles: Particles,
  ) {
    const axis = this.axis,
      pos = this.center[axis]
    if ((viewer.position[axis] - pos) * pos >= 0) return
    uvp.multiplyMatrices(viewer.projectionMatrix, viewer.matrixWorldInverse)
    visible.setFromProjectionMatrix(uvp)
    if (!visible.intersectsBox(this.box)) return
    const changed =
      viewer.position.distanceToSquared(this.previousEye) > 0.00079 ||
      1 - Math.abs(viewer.quaternion.dot(this.previousRotation)) > 0.000045 ||
      Math.abs(viewer.fov - this.fov) > 0.41
    if (!changed && now - this.last < (high ? 0.032 : 0.091)) return
    this.previousEye.copy(viewer.position)
    this.previousRotation.copy(viewer.quaternion)
    this.fov = viewer.fov
    this.last = now
    this.target.setSize(high ? (axis === 'z' ? 896 : 608) : 320, high ? 534 : 272)
    const cam = this.camera
    cam.copy(viewer)
    cam.position[axis] = 2 * pos - viewer.position[axis]
    viewer.getWorldDirection(look)
    look[axis] *= -1
    cam.lookAt(look.add(cam.position))
    cam.updateMatrixWorld()
    uvp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    let l = 1,
      r = -1,
      b = 1,
      t = -1
    for (let i = 0; i < 4; i++) {
      point.set(
        axis === 'x' ? pos : i & 1 ? EDGE : -EDGE,
        i & 2 ? WATER : 0,
        axis === 'x' ? (i & 1 ? FRONT : BACK) : pos,
      )
      point.applyMatrix4(uvp)
      if (point.z > 1 || !isFinite(point.x + point.y)) {
        l = b = -1
        r = t = 1
        break
      }
      l = Math.min(l, point.x)
      r = Math.max(r, point.x)
      t = Math.max(t, point.y)
      b = Math.min(b, point.y)
    }
    l = Math.max(-1, l - 0.07)
    r = Math.min(1, r + 0.07)
    b = Math.max(-1, b - 0.07)
    t = Math.min(1, t + 0.07)
    if (r <= l || t <= b) return
    cam.setViewOffset(2 * cam.aspect, 2, (1 + l) * cam.aspect, 1 - t, (r - l) * cam.aspect, t - b)
    this.projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    renderer.setRenderTarget(this.target)
    renderer.render(scene, cam)
    particles.renderThroughWater(renderer, cam, this.target.height)
  }
}
