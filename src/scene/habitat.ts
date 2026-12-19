import * as T from 'three'
import type { Animal } from '../world/life.ts'

// An environment map at the head of the subject. Keep the six directions
// current over consecutive frames instead of rendering six more full views
// on every frame. Mip levels separate the sharp eye from the softer flank.
export class Habitat {
  private map = new T.WebGLCubeRenderTarget(128, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  private observer = new T.CubeCamera(0.037, 43, this.map)
  private nextFace = 0
  private last = -1
  private previous?: Animal
  private previousTone = new T.Color()
  private trim = new T.Color()
  uniform = { value: this.map.texture }

  invalidate() {
    this.previous = undefined
    this.last = -1
  }
  sample(
    r: T.WebGLRenderer,
    scene: T.Scene,
    fish: Animal,
    time: number,
    surface: T.Mesh,
    others: T.Group,
    sky: T.Color,
    power: number,
  ) {
    const fresh = this.previous !== fish || this.last > time
    if (!fresh && time - this.last < 0.024) return
    const cam = this.observer
    cam.position
      .set(
        -Math.cos(fish.yaw) * Math.cos(fish.pitch),
        Math.sin(fish.pitch),
        Math.sin(fish.yaw) * Math.cos(fish.pitch),
      )
      .multiplyScalar(0.276 * fish.length)
      .add(fish.pos)
    const showSheet = surface.visible
    const showActors = others.visible
    r.getClearColor(this.previousTone)
    const alpha = r.getClearAlpha()
    surface.visible = others.visible = false
    try {
      // The lamp reflection is evaluated separately at full resolution.
      // The ceiling here provides the diffuse blue fill between the ripples.
      this.trim.copy(sky).multiplyScalar(0.118 * power)
      r.setClearColor(this.trim, 1)
      if (fresh) {
        cam.update(r, scene)
        this.nextFace = 0
      } else {
        cam.updateMatrixWorld()
        r.setRenderTarget(this.map, this.nextFace)
        r.render(scene, cam.children[this.nextFace] as T.PerspectiveCamera)
        this.nextFace = (this.nextFace + 1) % 6
      }
      this.previous = fish
      this.last = time
    } finally {
      surface.visible = showSheet
      others.visible = showActors
      r.setClearColor(this.previousTone, alpha)
    }
  }
}
