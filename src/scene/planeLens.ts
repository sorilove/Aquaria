import * as T from 'three'
import { FRONT } from '../world/catalog.ts'

// The linear camera frustum is only valid for passes that don't bend rays.
// Keep a separate test per mesh so shadow cameras also get their own test.
const bounds = new WeakMap<T.Object3D, T.Object3D['intersectsFrustum']>()
export function waterBounds(mesh: T.Mesh, test: T.Object3D['intersectsFrustum']) {
  bounds.set(mesh, test)
}

// The close framing already uses the underwater virtual eye. At the
// transition across the glass blend from unit index to avoid a visual jump.
export function frontIndex(z: number) {
  return 1 + 0.333 * T.MathUtils.smoothstep(z - FRONT, 0.06, 3.4)
}
export function throughFront(ray: T.Ray) {
  const gap = ray.origin.z - FRONT
  const index = frontIndex(ray.origin.z)
  if (index <= 1 || ray.direction.z >= -1e-5) return
  ray.origin.addScaledVector(ray.direction, -gap / ray.direction.z)
  // The external eye sits gap / index away. Recover the internal
  // direction even when dragging an object up against the edge of a pane.
  const dir = ray.direction
  const g = (index * index - 1) * (dir.x * dir.x + dir.y * dir.y)
  dir.z = -Math.sqrt(dir.z * dir.z + g)
  dir.normalize()
}

// Air to water through a parallel-sided cover. Solve the boundary condition
// on transverse distance, with three bounded Newton steps. t is the fraction
// of that distance reached on the pane. The two glass faces change the amount
// of reflected light; the emergent angle depends on the two outer media.
export const flatProjection = `
vec4 throughWindow(vec4 clip,vec2 plane,vec4 proj){
  #ifdef WET_FRONT
  if(plane.x<.0){
    // An off-axis view through the front. Reconstruct world space only
    // after applying skinning, billboarding and current displacement.
    vec3 view=vec3((clip.xy+proj.zw*clip.w)/proj.xy,-clip.w);
    vec3 relative=view*mat3(viewMatrix);
    float gap=-plane.x;
    float depth=-relative.z-gap;
    if(depth<=0.)return clip;
    float nn=plane.y*plane.y;
    float a=gap*gap;
    float b=(nn-1.)*dot(relative.xy,relative.xy);
    float t=gap/(gap+depth);
    for(int i=0;i<3;i++){
      float v=inversesqrt(a+b*t*t);
      t=clamp(t-(t+depth*t*v-1.)/(1.+depth*a*v*v*v),0.,1.);
    }
    relative.z=-gap*(1.+depth*inversesqrt(a+b*t*t));
    return projectionMatrix*vec4(mat3(viewMatrix)*relative,1.);
  }
  #endif
  if(plane.x==.0 || clip.w<=plane.x)return clip;
  float distance=clip.w-plane.x;
  vec2 screen=clip.xy+proj.zw*clip.w;
  vec2 offset=screen/proj.xy;
  const float nn=1.333*1.333;
  float a=max(.00001,nn*plane.y*plane.y);
  float b=(nn-1.)*dot(offset,offset);
  float t=plane.x/clip.w;
  for(int i=0;i<3;i++){
    float v=inversesqrt(a+b*t*t);
    t=clamp(t-(t+distance*t*v-1.)/(1.+distance*a*v*v*v),0.,1.);
  }
  clip.xy=screen*(t*clip.w/plane.x)-proj.zw*clip.w;
  return clip;
}`

/** This hook changes the projection at the flat water interfaces.
 * It runs after skinning and plant movement. Light depth materials keep
 * their own projection and normal perspective applies to all other views. */
export class PaneProjection {
  private registered = new WeakSet<T.Material>()
  readonly field = { value: new T.Vector2() }
  attach(root: T.Object3D) {
    root.traverse((object) => {
      const mats = (object as T.Mesh).material
      if (!mats) return
      const test = bounds.get(object)
      if (test) {
        object.frustumCulled = true
        object.intersectsFrustum = (frustum) => this.field.value.x !== 0 || test(frustum)
        bounds.delete(object)
      }
      if (Array.isArray(mats)) {
        for (const mat of mats) this.install(mat)
      } else this.install(mats)
    })
  }
  private install(material: T.Material) {
    if (this.registered.has(material)) return
    this.registered.add(material)
    const field = this.field
    const initial = material.onBeforeCompile
    const cache = material.customProgramCacheKey()
    material.customProgramCacheKey = () => cache + ':wet-lens'
    material.onBeforeCompile = function (shader, renderer) {
      initial.call(this, shader, renderer)
      shader.uniforms.wetPlane = field
      const vertex = shader.vertexShader
      const end = vertex.lastIndexOf('}')
      shader.vertexShader =
        '#define WET_FRONT\nuniform vec2 wetPlane;\n' +
        flatProjection +
        '\n' +
        vertex.slice(0, end) +
        `
        if(wetPlane.x!=0.)gl_Position=throughWindow(gl_Position,wetPlane,
          vec4(projectionMatrix[0][0],projectionMatrix[1][1],projectionMatrix[2].xy));
      ` +
        vertex.slice(end)
    }
    material.needsUpdate = true
  }
}
