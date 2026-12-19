import * as T from 'three'
import { BACK, EDGE, FRONT, WATER, clamp, rng } from '../world/catalog.ts'
import type { Life } from '../world/life.ts'
import { removeGroup, v } from './geometry.ts'

const foodColor = new T.Color(),
  foodScale = v(),
  foodMatrix = new T.Matrix4()
const count = 1420
const strandCount = 370,
  steps = 19
const r = rng(8723)
const pos = v(),
  vel = v()
const billboard = `
attribute float size;
attribute float opacity;
uniform float height;
varying float alpha,diameter;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp(size*height*projectionMatrix[1][1]/max(.01,-mv.z),1.15,125.);
  diameter=gl_PointSize;
  alpha=opacity*smoothstep(.065,.36,-mv.z);
}`
// Bubble shells are composited over the resolved tank using its depth.
// A convex air/water interface bends the actual scene behind each point.
const airVertex = `
attribute float size,opacity;
uniform float height,time;
uniform vec3 focus;
varying float alpha,diameter,defocus;
varying vec2 shape;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*mv;
  float distance=max(.012,-mv.z);
  diameter=clamp(size*height*projectionMatrix[1][1]/distance,1.08,135.);
  float coc=max(.0,abs(distance-focus.x)-focus.z*.192)/distance;
  defocus=min(.032*height,39.)*focus.y*clamp(1.43*coc,.0,1.);
  gl_PointSize=diameter+defocus*2.;
  alpha=opacity*smoothstep(.075,.38,distance);
  shape=vec2(sin(5.1*time+position.y*2.03+size*1.24),cos(4.2*time+position.x*19.+position.y*1.61));
}`
const bubbles = `
varying float alpha,diameter,defocus;
varying vec2 shape;
uniform vec3 tint;
uniform float light;
uniform sampler2D liquid,depthMap;
uniform vec2 pixel;
void main(){
  vec2 uv=gl_FragCoord.xy*pixel;
  if(gl_FragCoord.z>texture2D(depthMap,uv).x+.000001)discard;
  vec2 uvBall=vec2(1.,-1.)*(gl_PointCoord-.5)*2.;
  float spread=2.*defocus/diameter;
  vec2 p=uvBall*(1.+spread);
  float large=smoothstep(5.,31.,diameter);
  p.y=p.y*(1.03+.09*large+.046*shape.y)+.085*shape.x*large*p.x;
  float r=length(p), blur=smoothstep(.42,3.7,defocus);
  if(length(uvBall)>1.)discard;
  float z=sqrt(max(.0,1.-dot(p,p)));
  vec3 normal=vec3(p,z);
  float edge=pow(1.-z,1.5);
  // A water-to-air ray reaches total internal reflection at sin(i)=1/n.
  // The transmitted centre and the reflecting outer ring see different
  // pieces of the live scene.
  float c=1./1.333;
  float aa=clamp(1.4/diameter,.024,.26);
  float boundary=smoothstep(c-aa,c+aa,r);
  float airZ=sqrt(max(.0,1.-1.333*1.333*r*r));
  float bending=1.333*z-airZ;
  vec2 shift=p*pixel*diameter;
  vec3 through=texture2D(liquid,uv-shift*(.61+.82*bending)).rgb;
  vec3 internal=texture2D(liquid,uv+shift*(.24+2.44*z)).rgb;
  vec3 env=mix(through,internal,boundary);
  vec3 sun=vec3(.76,.895,.97)+tint*.16;
  float high=pow(max(0.,dot(normal,normalize(vec3(-.43,.52,.738)))),87.+136.*large);
  float second=pow(max(0.,dot(normal,normalize(vec3(.17,-.69,.74)))),95.+109.*large);
  float arc=boundary*max(p.y-.18*p.x,0.)*(1.-smoothstep(.868,.997,r));
  float horizon=exp(-abs(r-.857)*24.)*smoothstep(.48,.9,-p.y);
  float rail=exp(-abs(p.y-.65+.44*p.x*p.x)*26.)*(1.-smoothstep(.17,.77,abs(p.x)));
  float trim=1.-.61*smoothstep(.42,.64,r)*(1.-smoothstep(.645,.787,r));
  vec3 color=env*(.73-.48*boundary)*trim+vec3(.008,.019,.027)*light;
  color+=sun*(arc*.79+edge*.069+high*3.41+second*1.51+horizon*.8+rail*.56)*light;
  color=mix(color,sun*.91*light,.47*(1.-smoothstep(.92,5.3,diameter)));
  float opacity=(.31+.47*boundary+high+second+edge*.76)*(1.-smoothstep(.87,1.,r));
  if(defocus>.35){
    float radius=length(uvBall);
    float focus=1./(1.+spread);
    float blurRing=exp(-pow(abs(radius-focus*.8)/max(.089,1.-focus),2.));
    float disc=1.-smoothstep(.61,.988,radius);
    float hot=exp(-5.2*dot(uvBall-vec2(-.39,.49)*focus,uvBall-vec2(-.39,.49)*focus));
    float a=disc*(.25*blurRing+.24*hot+.061)*pow(focus,1.13);
    opacity=mix(opacity,a,blur);
    color=mix(color,sun*(.36+.43*hot+.28*blurRing)*light,blur);
  }
  gl_FragColor=vec4(color,clamp(alpha*opacity,0.,1.));
  #include <colorspace_fragment>
}`
// Approximate the much smaller inverted bubble images seen in the
// secondary water view. Depth testing is against the actual plants and
// animals in that view, before the surface bends the entire image.
const submergedBubbles = `
varying float alpha,diameter;
uniform vec3 tint;
uniform float light;
void main(){
  vec2 p=(gl_PointCoord-.5)*2.;
  float r=length(p);
  if(r>1.)discard;
  float gloss=exp(-19.*dot(p+vec2(.28,.54),p+vec2(.28,.54)));
  float rim=smoothstep(.44,.79,r)*(1.-smoothstep(.84,1.,r));
  float small=1.-smoothstep(2.,6.,diameter);
  vec3 c=(vec3(.84,.94,1.)+.21*tint)*(gloss*2.74+rim*(.48-.28*p.y)+small*.44+.021)*light;
  gl_FragColor=vec4(c,alpha*(.28+rim*.48+gloss*.65+small*.29));
}`
// A floating grain occupies a few pixels when focused. It cannot light
// up an entire fish merely because it passes close to the virtual lens.
// Spread the flux over its circle of confusion and attenuate near the eye.
const grainVertex = `
attribute float size,opacity;
uniform float height;
uniform vec4 lensPoint;
varying float alpha;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*mv;
  float z=max(.08,-mv.z);
  float sizePx=clamp(.73*size*height*projectionMatrix[1][1]/z,1.04,14.);
  float coc=clamp((abs(z-lensPoint.x)-.15*lensPoint.z)/z,.0,1.);
  float radius=mix(.47,14.*coc,lensPoint.y)+6.*(1.-smoothstep(.0,2.48,z));
  float width=sqrt(sizePx*sizePx+4.*radius*radius);
  gl_PointSize=width;
  alpha=opacity*sizePx*sizePx/(width*width)*smoothstep(.11,1.97,z);
  alpha*=.91-.48*smoothstep(3.1,14.,sizePx);
}`
const dust = `
varying float alpha;
uniform vec3 tint;
uniform float light;
void main(){
  float d=length(gl_PointCoord*2.-1.);
  gl_FragColor=vec4((vec3(.75)+tint*.74)*light,max(0.,1.-d*d)*alpha);
}`

function particles(
  n: number,
  fragmentShader: string,
  uniforms: Record<string, T.IUniform>,
  additive: boolean,
) {
  const g = new T.BufferGeometry()
  for (const attr of ['position', 'size', 'opacity']) {
    const size = attr === 'position' ? 3 : 1
    g.setAttribute(attr, new T.BufferAttribute(new Float32Array(n * size), size).setUsage(T.DynamicDrawUsage))
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: billboard,
    fragmentShader,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
  })
  const points = new T.Points(g, mat)
  points.renderOrder = additive ? 6 : 7
  points.frustumCulled = false
  return points
}
function write(
  g: T.BufferGeometry,
  i: number,
  x: number,
  y: number,
  z: number,
  size: number,
  opacity: number,
) {
  g.attributes.position.setXYZ(i, x, y, z)
  g.attributes.size.setX(i, size)
  g.attributes.opacity.setX(i, opacity)
}
function upload(g: T.BufferGeometry, n: number) {
  g.setDrawRange(0, n)
  for (const k in g.attributes) g.attributes[k].needsUpdate = true
}
export class Particles {
  group = new T.Group()
  uniforms = {
    lensPoint: { value: new T.Vector4() },
    height: { value: 800 },
    light: { value: 1 },
    tint: { value: new T.Color() },
  }
  private refract = {
    ...this.uniforms,
    focus: { value: new T.Vector3() },
    time: { value: 0 },
    liquid: { value: null as T.Texture | null },
    depthMap: { value: null as T.Texture | null },
    pixel: { value: new T.Vector2() },
  }
  air = particles(970, bubbles, this.refract, false)
  airScene = new T.Scene()
  private reflectedAirScene = new T.Scene()
  get reflectedAir() {
    return this.reflectedAirScene
  }
  private secondary = { ...this.uniforms, height: { value: 1 } }
  private secondaryAir = new T.Points(
    this.air.geometry,
    new T.ShaderMaterial({
      uniforms: this.secondary,
      transparent: true,
      depthWrite: false,
      vertexShader: billboard,
      fragmentShader: submergedBubbles,
    }),
  )
  dust = particles(count, dust, this.uniforms, true)
  food = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({ roughness: 0.7 }),
    114,
  )
  paths: T.LineSegments
  tracerHeads = particles(strandCount, dust, this.uniforms, true)
  private pathBuf = new Float32Array(strandCount * steps * 3)
  private frames = new Uint16Array(strandCount)
  private previous = -1
  private life: Life
  constructor(life: Life) {
    this.life = life
    this.dust.material.vertexShader = grainVertex
    this.air.material.vertexShader = airVertex
    this.airScene.add(this.air)
    this.secondaryAir.frustumCulled = false
    this.reflectedAirScene.add(this.secondaryAir)
    this.air.material.depthTest = false
    this.group.add(this.dust, this.food, this.tracerHeads)
    this.food.frustumCulled = false
    for (let i = 0; i < 114; i++)
      this.food.setColorAt(i, new T.Color([0xca7029, 0xfcb346, 0xdc5424, 0xc69353][i % 4]))
    const trails = new T.BufferGeometry()
    const length = strandCount * (steps - 1) * 2
    trails.setAttribute(
      'position',
      new T.BufferAttribute(new Float32Array(length * 3), 3).setUsage(T.DynamicDrawUsage),
    )
    const colors = new T.BufferAttribute(new Float32Array(length * 4), 4)
    for (let i = 0; i < length; i++) {
      const s = 1 - (i % (2 * steps - 2)) / (2 * steps - 2)
      colors.setXYZW(i, 0.08 + s * 0.47, 0.99, 0.88, s * s * 0.79)
    }
    trails.setAttribute('color', colors)
    this.paths = new T.LineSegments(
      trails,
      new T.LineBasicMaterial({
        transparent: true,
        depthWrite: false,
        vertexColors: true,
        blending: T.AdditiveBlending,
      }),
    )
    this.paths.frustumCulled = false
    this.paths.renderOrder = 10
    this.paths.visible = false
    this.group.add(this.paths)
    for (let i = 0; i < count; i++)
      write(
        this.dust.geometry,
        i,
        r(-EDGE, EDGE),
        r(0.2, WATER),
        r(BACK, FRONT),
        r(0.004, 0.022),
        r(0.028, 0.48),
      )
  }
  private trace() {
    const now = this.life.time
    if (now - this.previous < 0.034) return
    this.previous = now
    const g = this.paths.geometry
    const arr = this.pathBuf
    const jets = this.life.current.jets
    for (let i = 0; i < strandCount; i++) {
      const base = i * steps * 3
      pos.fromArray(arr, base)
      if (
        this.frames[i] === 0 ||
        Math.abs(pos.x) > EDGE ||
        pos.y < 0.1 ||
        pos.y >= WATER ||
        pos.z < BACK ||
        pos.z > FRONT
      ) {
        this.frames[i] = Math.floor(r(63, 134))
        if (i % 3 === 0 && jets.length > 0)
          pos
            .copy(jets[Math.floor(r(0, jets.length))].pos)
            .add(v(r(-0.48, 0.48), r(-0.45, 0.45), r(-0.42, 0.42)))
        else pos.set(r(-9, 9), r(0.55, 9.7), r(-5.63, 3.7))
        for (let j = 0; j < steps; j++) pos.toArray(arr, base + j * 3)
      }
      this.frames[i]--
      this.life.current.at(pos, vel)
      pos.addScaledVector(vel, 0.144)
      arr.copyWithin(base + 3, base, base + (steps - 1) * 3)
      pos.toArray(arr, base)
      for (let j = 0; j < steps - 1; j++) {
        const a = base + j * 3,
          k = 2 * (i * (steps - 1) + j)
        g.attributes.position.setXYZ(k, arr[a], arr[a + 1], arr[a + 2])
        g.attributes.position.setXYZ(k + 1, arr[a + 3], arr[a + 4], arr[a + 5])
      }
      write(this.tracerHeads.geometry, i, pos.x, pos.y, pos.z, 0.031, clamp(vel.length() * 8))
    }
    g.attributes.position.needsUpdate = true
    upload(this.tracerHeads.geometry, strandCount)
  }
  update(dt: number, height: number, light: number, tint: T.Color) {
    const life = this.life
    this.uniforms.height.value = height
    this.uniforms.light.value = (this.life.setup.settings.darkRoom ? 0 : 0.015) + light
    this.uniforms.tint.value.copy(tint)
    const air = this.air.geometry
    let n = 0
    for (const b of life.bubbles) {
      if (b.cap > 0) continue
      const p = b.pos
      write(air, n++, p.x, p.y, p.z, b.size, 0.98 * clamp(b.age * 8))
    }
    upload(air, n)
    const flecks = this.dust.geometry
    const nDust = Math.round(life.setup.settings.dust * count * 0.01)
    for (let i = 0; i < nDust; i++) {
      pos.fromBufferAttribute(flecks.attributes.position, i)
      life.current.at(pos, vel)
      pos.addScaledVector(vel, dt)
      pos.y += 0.019 * Math.sin(i * 37) * dt
      if (pos.y < 0.14 || pos.y > WATER) pos.set(r(-EDGE, EDGE), r(0.26, WATER), r(BACK, FRONT))
      if (Math.abs(pos.x) > EDGE) pos.x = -Math.sign(pos.x) * (EDGE - 0.01)
      if (pos.z < BACK || pos.z > FRONT) pos.z = pos.z < BACK ? FRONT - 0.01 : BACK + 0.01
      flecks.attributes.position.setXYZ(i, pos.x, pos.y, pos.z)
    }
    upload(flecks, nDust)
    this.food.count = life.pellets.length
    for (let i = 0; i < this.food.count; i++) {
      const f = life.pellets[i],
        s = f.size * clamp(24 - f.age)
      this.food.setColorAt(
        i,
        foodColor.setHex(f.plankton ? 0xffdb97 : [0xca7029, 0xfcb346, 0xdc5424, 0xc69353][f.seed % 4]),
      )
      const spin = f.seed * 1.39 + f.age * 4.63
      foodScale.set(s, (f.plankton ? 0.71 : 0.46) * s, s * 0.87)
      foodMatrix
        .makeRotationZ(0.8 * Math.sin(spin) * Math.min(1, -f.vel.y * 3))
        .scale(foodScale)
        .setPosition(f.pos)
      this.food.setMatrixAt(i, foodMatrix)
    }
    this.food.instanceMatrix.needsUpdate = true
    this.food.instanceColor!.needsUpdate = true
    this.tracerHeads.visible = this.paths.visible
    if (this.paths.visible) this.trace()
  }
  renderThroughWater(renderer: T.WebGLRenderer, camera: T.Camera, height: number) {
    if (!this.life.bubbles.length || this.uniforms.light.value === 0) return
    this.secondary.height.value = height
    renderer.autoClear = false
    renderer.render(this.reflectedAirScene, camera)
    renderer.autoClear = true
  }
  refractBubbles(renderer: T.WebGLRenderer, camera: T.Camera, target: T.WebGLRenderTarget) {
    if (!this.life.bubbles.length) return
    const f = this.refract
    f.time.value = this.life.time
    const v = this.uniforms.lensPoint.value
    f.focus.value.set(v.x, v.y, v.z)
    f.liquid.value = target.texture
    f.depthMap.value = target.depthTexture
    f.pixel.value.set(1 / target.width, 1 / target.height)
    renderer.autoClear = false
    renderer.render(this.airScene, camera)
    renderer.autoClear = true
  }
  dispose() {
    removeGroup(this.group)
    removeGroup(this.airScene)
    this.secondaryAir.material.dispose()
  }
}
