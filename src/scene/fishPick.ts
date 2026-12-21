import { jellyPose } from './jelly.ts'
import type { GroundUniforms } from './bed.ts'
import { creatureMotion } from './creatureMotion.ts'
import * as T from 'three'
import type { Animal } from '../world/life.ts'
import { deformFish } from './swimShader.ts'

// Raycasting the resting mesh misses an actively swept tail. Draw the
// deformed fish down a single ray, on demand. Red holds the row number
// and green/blue encode the distance for comparison with the aquascape.
const vertexShader =
  deformFish +
  `
attribute vec4 motion,gait,steering,variation;
uniform float firstInstance;
varying float tag;
void main(){
  vec3 n;
  vec4 bone;
  vec3 transformed=bendFish(motion,gait,steering,variation.yzw,n,bone);
  // Keep the visible mesh's transform order at subpixel fin edges.
  #include <project_vertex>
  tag=firstInstance+float(gl_InstanceID);

}`
const fragmentShader = `
varying float tag;
void main(){
  // The swept, closed volume includes the real edge of the fin.
  float d=floor(.5+1000./gl_FragCoord.w);
  gl_FragColor=vec4(tag,floor(d/256.),mod(d,256.),255.)/255.;
}`
export class FishPicker {
  private camera = new T.PerspectiveCamera(0.26, 1, 0.002, 65)
  private target = new T.WebGLRenderTarget(1, 1)
  private stage = new T.Scene()
  private colour = new T.Color()
  private cone = { value: new T.Vector2() }
  private pixel = new Uint8Array(4)
  private members: Animal[] = []
  private batches: { mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>; school: Animal[] }[] = []
  add(source: T.InstancedMesh, school: Animal[], example: Animal, spine: T.Texture, ground: GroundUniforms) {
    const other = !example.stroke
    const creature = other
      ? `
      varying float tag;
      uniform float firstInstance;
      ${example.kind === 'jelly' ? jellyPose : creatureMotion(example.kind)}
      void main(){
        vec3 n=normal;
        float coverage;
        vec3 transformed=pose(position,n,coverage);
        #include <project_vertex>
        tag=firstInstance+float(gl_InstanceID);
      }`
      : vertexShader
    const material = new T.ShaderMaterial({
      side: other ? T.DoubleSide : T.FrontSide,
      vertexShader: creature,
      fragmentShader,
      blending: T.NoBlending,
      uniforms: {
        firstInstance: { value: 0 },
        ...ground,
        spineMap: { value: spine },
        finWall: { value: source.geometry.userData.flank },
        fishCone: this.cone,
      },
    })
    const mesh = new T.InstancedMesh(source.geometry, material, source.count)
    mesh.instanceMatrix = source.instanceMatrix
    mesh.frustumCulled = false
    this.batches.push({ mesh, school })
    this.stage.add(mesh)
  }
  pick(renderer: T.WebGLRenderer, ray: T.Raycaster) {
    this.members.length = 0
    let any = false
    for (const { mesh, school } of this.batches) {
      mesh.visible = school.some(
        (a) => ray.ray.distanceSqToPoint(a.pos) < ((a.kind === 'ray' ? 1.12 : 0.86) * a.length) ** 2,
      )
      if (!mesh.visible) continue
      mesh.count = school.length
      mesh.material.uniforms.firstInstance.value = this.members.length + 1
      this.members.push(...school)
      any = true
    }
    if (!any) return
    const cam = this.camera
    const eye = ray.camera
    const gap = eye.position.distanceTo(ray.ray.origin)
    const pitch = 1.42 / (Math.abs(eye.projectionMatrix.elements[5]) * renderer.domElement.height)
    this.cone.value.set(gap > 0.001 ? pitch / 1.333 : pitch, gap * pitch)
    cam.position.copy(ray.ray.origin)
    cam.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), ray.ray.direction)
    const previous = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(this.colour)
    const bytes = this.pixel
    try {
      renderer.setClearColor(0, 0)
      renderer.setRenderTarget(this.target)
      renderer.render(this.stage, cam)
      renderer.readRenderTargetPixels(this.target, 0, 0, 1, 1, bytes)
    } finally {
      renderer.setRenderTarget(previous)
      renderer.setClearColor(this.colour, alpha)
    }
    const fish = this.members[bytes[0] - 1]
    if (!fish) return
    return { fish, distance: (bytes[1] * 256 + bytes[2]) * 0.001 }
  }
  dispose() {
    for (const { mesh } of this.batches) {
      mesh.material.dispose()
      mesh.dispose()
    }
    this.target.dispose()
  }
}
