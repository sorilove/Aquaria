import { Habitat } from './habitat.ts'
import { integrateExposure, Shutter } from './shutter.ts'
import * as T from 'three'

// A soft toe and a shoulder that compresses highlights without cutting off
// an entire colour channel on the first bright scale or lamp reflection.
export const cameraResponse = `
vec3 develop(vec3 rgb){
  vec3 x=max(vec3(0.),rgb);
  vec3 c=x*(1.66*x+.199)/(x*(1.53*x+1.08)+.253);
  float peak=max(c.r,max(c.g,c.b));
  float y=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(y),c,1.01-.076*smoothstep(.71,1.,peak));
  return max(vec3(.0),c);
}
`

const blit = `varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`

// The signed defocus radius travels with the HDR sample. Filter the close
// and far sides of the focal plane independently, so an orange fish does
// not project an orange halo onto the plants behind its silhouette.
const aperture = `
uniform sampler2D original;
uniform vec2 pixel;
uniform float radius;
varying vec2 coord;
void main(){
  vec4 centre=textureLod(original,coord,0.);
  float coc=2.*centre.w-1.;
  float r=abs(coc)*radius;
  if(r<.45){gl_FragColor=centre;return;}
  float signZ=sign(coc);
  vec3 total=centre.rgb*.43;
  float weight=.43;
  vec2 dir=normalize(vec2(.97,.31)+.18*vec2(sin(coord.y*39.),cos(coord.x*24.)));
  vec2 toEdge=coord-.5;
  float vignette=.33*dot(toEdge,toEdge);
  float level=clamp(log2(max(1.,r*.17)),.02,1.74);
  const int taps=36;
  for(int i=0;i<taps;i++){
    dir=mat2(-.737369,-.67549,.67549,-.737369)*dir;
    float d=sqrt((float(i)+.46)/float(taps));
    vec2 q=dir*d;
    // Slight narrowing of the entrance pupil at the edge of the lens.
    q-=toEdge*dot(q,toEdge)*.51;
    vec2 offset=q*pixel*r;
    vec4 s=textureLod(original,coord+offset,level);
    float z=signZ*(s.a*2.-1.);
    float cover=smoothstep(-1.18,1.13,z*radius-r*d*.75);
    float side=smoothstep(.0,.105,z);
    float lum=dot(s.rgb,vec3(.23,.59,.18));
    float rim=smoothstep(.74,1.,d);
    float w=side*cover*(1.+.16*rim+min(1.91,lum*.38))*(1.-vignette*rim);
    total+=w*s.rgb;
    weight+=w;
  }
  gl_FragColor=vec4(total/weight,centre.a);
}`

const resolve =
  cameraResponse +
  `
uniform sampler2D original,blurred;
uniform vec2 pixel;
uniform float radius;
varying vec2 coord;
` +
  integrateExposure +
  `
float seed(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00583715))));}
void main(){
  vec4 image=texture2D(original,coord);
  float coc=image.a*2.-1.;
  float r=abs(coc)*radius;
  vec3 col=image.rgb;
  if(r>.44){
    vec3 acc=col;
    float den=1.;
    vec2 di=vec2(.046,.999);
    float zSign=sign(coc);
    for(int i=0;i<9;i++){
      di=mat2(-.737369,-.67549,.67549,-.737369)*di;
      vec2 pos=coord+pixel*di*(.43+.11*float(i))*(.82+r*.105);
      vec4 v=texture2D(blurred,pos);
      float vCoC=(v.a*2.-1.)*zSign;
      float keep=smoothstep(.07,.56,vCoC/max(.0001,abs(coc)));
      float w=keep*6.2;
      acc+=v.rgb*w;
      den+=w;
    }
    col=mix(col,acc/den,smoothstep(.44,1.77,r));
  }else{
    vec3 neighbours=textureLod(original,coord,.92).rgb;
    col+=.19*clamp(col-neighbours,vec3(-.044),vec3(.044));
  }
  gl_FragColor=vec4(develop(exposeMotion(col)),1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(seed(gl_FragCoord.xy)-.5)/274.;
}`

export class MacroLens {
  private source = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  private circle = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  private gather = new T.Scene()
  private output = new T.Scene()
  shutter = new Shutter()
  private config = {
    ...this.shutter.uniforms,
    original: { value: this.source.texture },
    blurred: { value: this.circle.texture },
    pixel: { value: new T.Vector2() },
    radius: { value: 1 },
  }
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private enabled = false
  constructor() {
    const geometry = new T.PlaneGeometry(2, 2)
    for (const [scene, fs] of [
      [this.gather, aperture],
      [this.output, resolve],
    ] as const) {
      const quad = new T.Mesh(
        geometry,
        new T.ShaderMaterial({
          uniforms: this.config,
          vertexShader: blit,
          fragmentShader: fs,
          depthTest: false,
          depthWrite: false,
          blending: T.NoBlending,
        }),
      )
      quad.frustumCulled = false
      scene.add(quad)
    }
  }
  begin(r: T.WebGLRenderer, enabled: boolean, width: number, height: number) {
    if (this.enabled && !enabled) {
      this.source.dispose()
      this.circle.dispose()
    }
    this.enabled = enabled
    if (!enabled) {
      r.setRenderTarget(null)
      return
    }
    this.source.setSize(width, height)
    this.circle.setSize(Math.ceil(width * 0.5), Math.ceil(height * 0.5))
    this.config.pixel.value.set(1 / width, 1 / height)
    this.config.radius.value = Math.min(39, 0.032 * height)
    r.setRenderTarget(this.source)
  }
  end(r: T.WebGLRenderer) {
    if (!this.enabled) return
    r.setRenderTarget(this.circle)
    r.render(this.gather, this.camera)
    r.setRenderTarget(null)
    r.render(this.output, this.camera)
  }
}

// A defocused reed seen through a clear fin must stay defocused. Capture
// the radiance behind the fish separately, once per close-up, and filter
// that layer at the appropriate background depth before compositing it.
export class TransmittedLight {
  habitat = new Habitat()
  private plate = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  uniforms = {
    surroundings: this.habitat.uniform,
    throughFin: { value: null as T.Texture | null },
    behindDepth: { value: null as T.DepthTexture | null },
    baseLayer: { value: -1 },
    throughLens: { value: new T.Vector4() },
  }
  capture(
    r: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.Camera,
    focus: T.Vector4,
    tag: number,
    w: number,
    h: number,
  ) {
    // Keep the opaque shoulder and other fish in the plate. A moving
    // pectoral must transmit the scales below it when folded and only
    // reveal the distant defocused bed when extended beyond the body.
    const { throughFin, behindDepth, baseLayer } = this.uniforms
    throughFin.value = null
    behindDepth.value = null
    baseLayer.value = tag
    try {
      this.plate.setSize(Math.ceil(w / 3), Math.ceil(h / 3))
      r.setRenderTarget(this.plate)
      r.render(scene, camera)
    } finally {
      throughFin.value = this.plate.texture
      behindDepth.value = this.plate.depthTexture
      baseLayer.value = -1
    }
    this.uniforms.throughLens.value.set(1 / w, 1 / h, focus.x, focus.y)
    this.subject.value = tag
  }
  subject = { value: -1 }
  release() {
    if (!this.uniforms.throughFin.value) return
    this.uniforms.throughFin.value = this.uniforms.behindDepth.value = null
    this.plate.dispose()
  }
  end() {
    this.subject.value = -1
  }
}
