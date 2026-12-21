import * as T from 'three'
import type { Animal } from '../world/life.ts'
import { poseWidth, putPose } from './finPose.ts'
import type { Animals } from './animals.ts'
import { deformFish } from './swimShader.ts'
import { flankGrid } from './fish.ts'

// A small velocity pass for the tracked fish, using its real vertices at
// both ends of the frame. Camera motion is included, so a steady eye stays
// sharp even when the aquarium moves behind it.
const vs =
  deformFish +
  `
uniform mat4 priorClip;
uniform vec4 motor[2],beat[2],heading[2],loadFin[2];
varying vec4 previous;
void main(){
  vec3 n;
  vec4 bone;
  vec3 p=bendFish(motor[0],beat[0],heading[0],loadFin[0].xyz,n,bone);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  vec3 before=bendFish(motor[1],beat[1],heading[1],loadFin[1].xyz,n,bone);
  previous=priorClip*vec4(before,1.);
}`
const fs = `
uniform sampler2D depthFrame;
uniform float exposure;
varying vec4 previous;
void main(){
  vec2 size=vec2(textureSize(depthFrame,0));
  vec2 uv=gl_FragCoord.xy/size;
  // Reuse the depth of the shaded scene, including transparent fin cutouts
  // and occluders such as foreground plants or another fish.
  float z=texelFetch(depthFrame,ivec2(gl_FragCoord.xy),0).r;
  // Resolved multisample depth can be taken anywhere inside the pixel.
  // Include its local gradient at the curved cheek and at a grazing fin.
  float tolerance=clamp(.69*fwidth(gl_FragCoord.z),.0000026,.00019);
  if(abs(gl_FragCoord.z-z)>tolerance || previous.w<.036)discard;
  vec2 delta=(uv-.5-previous.xy/previous.w*.5)*size*exposure;
  float speed=length(delta);
  float cap=min(17.,size.y*.013);
  delta*=cap/max(cap,speed);
  gl_FragColor=vec4(delta,1./gl_FragCoord.w,1.);
}`
const pair = () => [new T.Vector4(), new T.Vector4()]
export class Shutter {
  private atlas = new Float32Array(8 * poseWidth)
  private texture = new T.DataTexture(this.atlas, poseWidth, 2, T.RGBAFormat, T.FloatType)
  private velocity = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
    magFilter: T.NearestFilter,
    minFilter: T.NearestFilter,
  })
  private parameters = {
    spineMap: { value: this.texture },
    finWall: { value: new Float32Array(flankGrid.count * 4) },
    fishCone: { value: new T.Vector2() },
    priorClip: { value: new T.Matrix4() },
    motor: { value: pair() },
    beat: { value: pair() },
    heading: { value: pair() },
    loadFin: { value: pair() },
    depthFrame: { value: null as T.Texture | null },
    exposure: { value: 0 },
  }
  private empty = new T.BufferGeometry()
  private model = new T.Mesh(
    this.empty,
    new T.ShaderMaterial({
      uniforms: this.parameters,
      vertexShader: vs,
      fragmentShader: fs,
      depthWrite: false,
      depthTest: false,
      side: T.FrontSide,
      blending: T.NoBlending,
    }),
  )
  private tracking?: Animal
  private clock = -1
  private clear = new T.Color()
  uniforms = {
    velocityMap: { value: this.velocity.texture },
    activeShutter: { value: 0 },
    recordedDepth: this.parameters.depthFrame,
  }
  constructor() {
    this.model.matrixAutoUpdate = false
    this.model.frustumCulled = false
  }
  expose(
    renderer: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    actors: Animals,
    fish: Animal | undefined,
    frame: T.WebGLRenderTarget,
    time: number,
    dt: number,
  ) {
    const s = fish?.stroke
    this.uniforms.activeShutter.value = 0
    if (!s || !fish) {
      if (this.tracking) {
        this.velocity.dispose()
        this.parameters.depthFrame.value = null
        this.model.geometry = this.empty
      }
      this.tracking = undefined
      return
    }
    const geometry = actors.portrait(fish, this.model.matrix)
    if (!geometry) {
      this.tracking = undefined
      return
    }
    const u = this.parameters
    const advance = time - this.clock
    const ready = dt > 0.00025 && advance > 0 && advance < 0.146 && fish === this.tracking
    this.model.geometry = geometry
    u.finWall.value = geometry.userData.flank
    this.model.matrixWorldNeedsUpdate = true
    u.motor.value[0].set(fish.phase, fish.turn, fish.bite * 2, 1)
    u.beat.value[0].set(fish.drive, fish.breath, s.fin, s.brake)
    u.heading.value[0].set(0, s.pitchRate, s.gaze, s.gazeY)
    u.loadFin.value[0].set(0.65 * s.paddle + 0.35 * s.front, s.back, s.recovery, 0)
    putPose(this.atlas, 0, s)
    if (ready) {
      // Roughly a 1/100 s exposure independent of refresh rate.
      this.texture.needsUpdate = true
      u.fishCone.value.x = 1.42 / (frame.height * Math.abs(camera.projectionMatrix.elements[5]))
      u.exposure.value = Math.min(1.3, 0.0096 / dt)
      u.depthFrame.value = frame.depthTexture
      this.velocity.setSize(frame.width, frame.height)
      const opacity = renderer.getClearAlpha()
      renderer.getClearColor(this.clear)
      renderer.setClearColor(0, 0)
      renderer.setRenderTarget(this.velocity)
      renderer.render(this.model, camera)
      renderer.setClearColor(this.clear, opacity)
      this.uniforms.activeShutter.value = 1
    }
    this.tracking = fish
    this.clock = time
    this.atlas.copyWithin(poseWidth * 4, 0, poseWidth * 4)
    for (const attr of [u.motor, u.beat, u.heading, u.loadFin]) attr.value[1].copy(attr.value[0])
    u.heading.value[1].x = 1
    u.priorClip.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(this.model.matrix)
  }
}

// During the shutter interval a moving fin may cover a pixel which is
// background at the centre of the exposure. Search a narrow neighbourhood
// for those velocities. Reject colour behind an unrelated foreground edge.
export const integrateExposure = `
uniform sampler2D velocityMap,recordedDepth;
uniform float activeShutter;
vec4 sweep(vec4 centre,vec2 uv){
  vec4 best=centre;
  float top=dot(best.xy,best.xy);
  if(top>=1.21)return best;
  vec2 offset=vec2(0.,-1.);
  for(int i=0;i<8;i++){
    offset=mat2(.707107,.707107,-.707107,.707107)*offset;
    vec2 d=offset*(i%2==0 ? 2.2:4.3);
    vec4 hint=texture2D(velocityMap,uv+d*pixel);
    float k=dot(hint.xy,hint.xy);
    // Only a motion toward the sample can contribute to its exposure.
    if(k>top && abs(dot(d,hint.xy))>.46*sqrt(k*dot(d,d))){
      top=k;
      best=hint;
    }
  }
  return best;
}
vec3 exposeMotion(vec3 originalColor){
  if(activeShutter<.5)return originalColor;
  vec4 centre=texture2D(velocityMap,coord);
  vec4 motion=sweep(centre,coord);
  float speed=length(motion.xy);
  if(speed<.73 || motion.z<=0.)return originalColor;
  float z=texture2D(recordedDepth,coord).r;
  float current=2./(50.-49.96*z);
  bool subject=centre.z>.01;
  if(!subject && current<motion.z*.985)return originalColor;
  vec3 sum=originalColor;
  const int taps=8;
  for(int i=0;i<taps;i++){
    float moment=(float(i)-3.5)*.125;
    vec2 location=coord+pixel*motion.xy*moment;
    vec4 v=textureLod(velocityMap,location,0.);
    vec4 sampleHDR=textureLod(original,location,0.);
    float zBlur=abs(2.*sampleHDR.a-1.)*radius;
    vec3 c=sampleHDR.rgb;
    if(zBlur>.61)c=mix(c,textureLod(blurred,location,.0).rgb,smoothstep(.61,2.,zBlur));
    float weight=1.;
    if(!subject){
      weight=v.z>.0 ? smoothstep(.11,.69,dot(v.xy,motion.xy)/(speed*speed)) : .0;
    } else if(v.z<=0.){
      float other=2./(50.-49.96*textureLod(recordedDepth,location,0.).r);
      weight=smoothstep(.957,1.005,other/current);
    } else{
      weight=1.-.61*smoothstep(.39,.87,length(v.xy-motion.xy)/speed);
    }
    sum+=mix(originalColor,c,weight);
  }
  return mix(originalColor,sum/9.,smoothstep(.73,1.87,speed));
}`
