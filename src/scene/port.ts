import * as T from 'three'
import { BACK, EDGE, FRONT, WATER } from '../world/catalog.ts'
import { interfaceCode } from './water.ts'
import type { Particles } from './particles.ts'

const midZ = (FRONT + BACK) / 2
const bottom = -0.23
const top = WATER + 0.16
const n = 1.333
const bounds = new T.Box3(new T.Vector3(-EDGE, bottom, BACK), new T.Vector3(EDGE, WATER, FRONT))
const hit = new T.Vector3()

// Refract the principal ray at each flat pane. Its underwater extension
// intersects the normal through the eye at this virtual observer. Off-axis
// projection preserves the exact outer silhouette of the pane.
export function virtualDistance(eye: T.Vector3, side: number, at?: T.Vector3) {
  const d = side ? eye.x * side - EDGE : eye.z - FRONT
  const y = eye.y - (at?.y ?? WATER * 0.5)
  const x = side ? eye.z - (at?.z ?? midZ) : eye.x - (at?.x ?? 0)
  const r2 = x * x + y * y
  return Math.sqrt(n * n * d * d + (n * n - 1) * r2)
}

// Pick along the same optical ray that was used to form the image.
export function throughPane(ray: T.Ray) {
  if (!ray.intersectBox(bounds, hit)) return
  if (hit.y >= WATER - 0.0001 && ray.origin.y > WATER) {
    // A live surface receives taps as disturbances. A still or paused
    // surface permits selection through the top along its mean normal.
    ray.origin.copy(hit)
    ray.direction.x /= n
    ray.direction.z /= n
    ray.direction.y = -Math.sqrt(1 - ray.direction.x ** 2 - ray.direction.z ** 2)
    return
  }
  const side = Math.abs(hit.x) >= EDGE - 0.0001 ? Math.sign(hit.x) : 0
  const gap = virtualDistance(ray.origin, side, hit)
  if (side) ray.origin.x = side * (EDGE + gap)
  else ray.origin.z = FRONT + gap
  ray.direction.subVectors(hit, ray.origin).normalize()
  ray.origin.copy(hit)
}

const vertex =
  interfaceCode +
  `
varying vec3 wp;
varying vec2 coord;
void main(){
  wp=(modelMatrix*vec4(position,1.)).xyz;
  if(uv.y>.99)wp.y=10.+interfaceAt(wp.xz).z;
  coord=vec2(uv.x,(wp.y+${-bottom})/${(top - bottom).toFixed(4)});
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
// Write the apparent depth, not the depth of the pane. The post pass
// converts it to tank coordinates again for attenuation and caustics.
// Geometry has already been bent at the cover before rasterization. Store
// the apparent depth so foreground fish occlude every farther surface.
const fragment = `
uniform sampler2D viewColour,viewDepth;
uniform vec3 clipInfo; uniform mat4 projectionMatrix;
uniform float finePort;
varying vec3 wp;
varying vec2 coord;
void main(){
  float raw=texture2D(viewDepth,coord).r;
  if(raw>=1.)discard;
  float near=clipInfo.x, far=clipInfo.y;
  float depth=max(.0,near*far/(far-(far-near)*raw)-clipInfo.z);
  vec3 offset=wp-cameraPosition;
  #ifdef SIDE_PANE
    float d=abs(offset.x);
    vec2 transverse=vec2(-sign(wp.x)*offset.z,offset.y);
    vec2 dimensions=vec2(12.2,10.39);
  #else
    float d=abs(offset.z);
    vec2 transverse=offset.xy;
    vec2 dimensions=vec2(27.4,10.39);
  #endif
  const float nn=1.333*1.333;
  float localGap=sqrt(nn*d*d+(nn-1.)*dot(transverse,transverse));
  vec3 point=cameraPosition+offset*(1.+depth/localGap);
  vec4 clip=projectionMatrix*viewMatrix*vec4(point,1.);
  gl_FragDepth=.5+.5*clip.z/clip.w;
  vec3 colour=texture2D(viewColour,coord).rgb;
  if(finePort>.5){
    vec2 separation=transverse/dimensions*depth/max(localGap+depth,1.)*.0034;
    separation/=max(1.,length(separation*vec2(textureSize(viewColour,0)))*.97);
    colour.r=mix(colour.r,texture2D(viewColour,coord+separation).r,.38);
    colour.b=mix(colour.b,texture2D(viewColour,coord-separation).b,.42);
  }
  gl_FragColor=vec4(colour,1.);
}`

export class Port {
  private target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  private camera = new T.PerspectiveCamera()
  private clipInfo = new T.Vector3()
  private width: number
  private side: boolean
  private last = -1
  private previous = new T.Vector3()
  mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  constructor(side: boolean, relief: T.IUniform, fp16: boolean) {
    this.side = side
    this.width = side ? FRONT - BACK : 2 * EDGE
    if (!fp16) this.target.texture.type = T.UnsignedByteType
    const mat = new T.ShaderMaterial({
      defines: side ? { SIDE_PANE: 1 } : {},
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        relief,
        finePort: { value: 1 },
        viewColour: { value: this.target.texture },
        viewDepth: { value: this.target.depthTexture },
        clipInfo: { value: this.clipInfo },
      },
    })
    this.mesh = new T.Mesh(new T.PlaneGeometry(this.width, WATER - bottom, side ? 144 : 320, 1), mat)
    this.mesh.visible = false
  }
  resize(w: number, h: number, high: boolean) {
    const resolution = Math.min(Math.max(w / (2 * EDGE), h / 21) * (high ? 1.29 : 1), high ? 108 : 48)
    const px = (units: number) => Math.max(64, Math.ceil((resolution * units) / 8) * 8)
    this.target.setSize(px(this.width), px(top - bottom))
    this.mesh.material.uniforms.finePort.value = +high
    this.reset()
  }
  reset() {
    this.last = -10
  }
  release() {
    // The target can be larger than the canvas. It is only sampled by
    // the exterior. Three recreates its attachments on the next render.
    this.target.dispose()
    this.reset()
  }
  render(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    eye: T.Vector3,
    particles: Particles,
    time: number,
    high: boolean,
    lens: T.Vector2,
  ) {
    const sign = this.side ? Math.sign(eye.x) : 0
    const outside = this.side ? Math.abs(eye.x) - EDGE : eye.z - FRONT
    this.mesh.visible = outside > 0
    if (!this.mesh.visible) return
    const gap = virtualDistance(eye, sign)
    if (
      time >= this.last &&
      time - this.last < (this.side ? (high ? 0.016 : 0.045) : 0.008) &&
      eye.distanceToSquared(this.previous) < 0.000001
    )
      return
    this.previous.copy(eye)
    this.last = time
    const cam = this.camera
    this.mesh.position.set(sign * EDGE, (WATER + bottom) * 0.5, sign ? midZ : FRONT)
    this.mesh.rotation.y = cam.rotation.y = sign * Math.PI * 0.5
    cam.position.copy(eye)
    if (sign) cam.position.x = sign * (EDGE + gap)
    else cam.position.z = FRONT + gap
    cam.near = gap - 0.21
    cam.far = gap + (sign ? EDGE * 2 : FRONT - BACK) + 0.42
    const horizontal = sign ? sign * (midZ - eye.z) : eye.x
    const ratio = cam.near / gap
    cam.projectionMatrix.makePerspective(
      (-this.width * 0.5 - horizontal) * ratio,
      (this.width * 0.5 - horizontal) * ratio,
      (top - eye.y) * ratio,
      (bottom - eye.y) * ratio,
      cam.near,
      cam.far,
    )
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld()
    this.clipInfo.set(cam.near, cam.far, gap)
    lens.set(gap, outside)
    renderer.setRenderTarget(this.target)
    renderer.render(scene, cam)
    particles.renderThroughWater(renderer, cam, this.target.height)
    lens.set(0, 0)
  }
}
