import { traceWater, filmFresnel } from './refraction.ts'
import * as T from 'three'
import { lampGLSL } from './lightbar.ts'
import { BACK, EDGE, FRONT } from '../world/catalog.ts'
import { cols, rows } from '../world/surface.ts'
import type { Bubble } from '../world/life.ts'
import type { SurfaceWaves } from '../world/surface.ts'

export const water = `
uniform float time, swell, intensity, shaft, sourceX, exterior, darkRoom;
uniform vec3 sky,horizon,abyss,warm;
uniform sampler2D wave;
const vec2 poolSize=vec2(27.4,12.2);
const vec2 poolOrigin=vec2(-13.7,-6.4);
vec2 poolUV(vec2 xz){return (xz-poolOrigin)/poolSize;}
`
export const interfaceCode =
  water +
  `
uniform sampler2D relief;
// RG = derivative of height along X and Z, B = height, A = local agitation
vec4 interfaceAt(vec2 p){
  return (texture2D(relief,poolUV(p))-vec4(.5,.5,.5,0.))*vec4(.91,.91,.38,1.);
}
`
const quad = `varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`

// Longer gravity waves, short capillary waves and the propagated disturbances
// share a single signed height and slope field. The vertex, shading and
// refracted light passes all sample this field in world space.
const field =
  water +
  `
uniform sampler2D impact;
uniform int ringCount;
uniform vec4 drops[12];
// Outrunning capillary waves form a fine dispersive packet at the rim of
// a drop. The broader wave and its reflections come from the height solver.
void capillary(inout vec3 h,vec2 p,vec4 pulse) {
  vec2 off=p-pulse.xy;
  float t=pulse.z;
  float r=length(off);
  float wavefront=r-.085-2.79*t;
  float width=.119+.32*t;
  if(abs(wavefront)>width*2.6)return;
  float gain=.00535*pulse.w*exp(-1.92*t-wavefront*wavefront/(width*width));
  gain*=smoothstep(0.,.049,t)*smoothstep(.008,.112,r);
  float chirp=7.7/width;
  float arg=wavefront*(29.4+chirp*wavefront)+t*14.;
  float dh=gain*(cos(arg)*(29.4+2.*chirp*wavefront)-sin(arg)*2.*wavefront/(width*width));
  h+=vec3(dh*off/max(r,.002),gain*sin(arg));
}
varying vec2 coord;
void addWave(inout vec3 h,vec2 p,float t,vec2 k,float amp,float phase) {
  float w=length(k);
  float arg=dot(p,k)-t*sqrt(w*(3.75+.003*w*w))+phase;
  h+=vec3(k*cos(arg),sin(arg))*amp;
}
void main(){
  vec2 p=poolOrigin+poolSize*coord;
  float t=time*(.37+.57*swell);
  vec3 h=vec3(0.);
  addWave(h,p,t,vec2(.61,1.91),.024,.6);
  addWave(h,p,t,vec2(-1.53,1.27),.018,1.43);
  addWave(h,p,t,vec2(2.52,-.74),.009,2.31);
  addWave(h,p,t,vec2(.75,-3.47),.011,1.15);
  addWave(h,p,t,vec2(-1.34,4.87),.0066,4.16);
  addWave(h,p,t,vec2(2.16,5.39),.0045,1.65);
  addWave(h,p,t,vec2(4.77,-6.82),.0029,2.4);
  vec3 a=texture2D(wave,p*.131+vec2(-t*.023,t*.029)).rgb-.5;
  vec3 b=texture2D(wave,p.yx*.214+vec2(t*.036,t*.019)).grb-.5;
  h.xy+=.077*a.xy+.053*b.xy;
  h.z+=.032*a.z+.013*b.z;
  vec4 disturbance=texture2D(impact,(coord*vec2(319.,143.)+.5)/vec2(320.,144.));
  vec3 bump=(disturbance.rgb-128./255.)*vec3(1.,1.,.25);
  // Short, parasitic capillaries cluster on advancing wave faces. Calm
  // patches between them still reflect a recognisable lamp and room.
  float chop=1.+.72*sin(p.x*.89+p.y*1.46-t*.7+2.1*a.x)*cos(p.y*1.86-t*.64);
  vec3 cap=vec3(0.);
  addWave(cap,p,t,vec2(7.9,-4.7),.00168,.478);
  addWave(cap,p,t,vec2(-3.9,11.4),.00146,5.713);
  addWave(cap,p,t,vec2(8.67,13.61),.00073,2.16);
  addWave(cap,p,t,vec2(-14.55,7.58),.00048,3.17);
  h=h*1.27+cap*chop+bump*1.79;
  for(int i=0;i<12;i++){
    if(i>=ringCount)break;
    capillary(h,p,drops[i]);
  }
  h*=swell;
  // The contact line curves up the glass. Fade excursions near the silicone.
  vec2 dist=min(coord,1.-coord)*poolSize;
  vec2 edge=exp(-dist*18.5);
  h*=.75+.25*smoothstep(.0,.19,min(dist.x,dist.y));
  h.z+=.026*(edge.x+edge.y);
  h.xy+=.42*sign(coord-.5)*edge;
  gl_FragColor=vec4(.5+h.xy/.91,.5+clamp(h.z,-.14,.14)/.38,disturbance.a*swell);
}`

export const surfaceVertex =
  interfaceCode +
  `
varying vec3 wp;
void main(){
  wp=(modelMatrix*vec4(position,1.)).xyz;
  wp.y+=interfaceAt(wp.xz).z;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`

// Trace refracted flux to three receiving planes, packing them in an atlas.
// Varying the receiver depth prevents the same pattern being painted on a
// fish, a leaf and the sand underneath it. Crossing rays add their energy.
const focusVertex =
  interfaceCode +
  `
varying vec2 src,dst;
varying vec3 band;
uniform float sharp;
void main(){
  float slice=mod(float(gl_InstanceID),3.);
  float colour=floor(float(gl_InstanceID)/3.);
  // Shorter wavelengths bend a little further. Accumulate their energy
  // where it lands instead of tinting the edges of the final image.
  float index=sharp<.5?1.333:colour<.5?1.3312:colour<1.5?1.333:1.3371;
  band=sharp<.5?vec3(1.):colour<.5?vec3(1,0,0):colour<1.5?vec3(0,1,0):vec3(0,0,1);
  src=poolOrigin+uv*poolSize;
  vec2 slope=interfaceAt(src).xy*1.26;
  vec3 incoming=normalize(vec3(-sourceX*.88,-17.,-3.12));
  vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 ray=refract(incoming,normal,1./index);
  float drop=2.+4.*slice;
  dst=src+(ray.xz/-ray.y-incoming.xz/(-incoming.y*1.333))*drop;
  vec2 coord=poolUV(dst);
  gl_Position=vec4(coord.x*2.-1.,(coord.y+slice)*(2./3.)-1.,0.,1.);
}`
const focusFragment = `
varying vec2 src,dst;
varying vec3 band;
float area(vec2 p){
  vec2 a=dFdx(p),b=dFdy(p);
  return abs(a.x*b.y-a.y*b.x);
}
void main(){
  float flux=area(src)/max(1.e-9,area(dst));
  if(dst.y< -6.4||dst.y>5.8) discard;
  gl_FragColor=vec4(band*(.127*min(6.5,flux)),1.);
}`

export const lightField = `
uniform sampler2D pattern;
vec3 causticSpectrum(vec3 wp){
  float depth=clamp(10.-wp.y,0.,10.);
  vec2 xy=wp.xz+vec2(sourceX*.03884,.13764)*depth;
  vec2 uv=poolUV(xy);
  vec2 fringe=min(uv,1.-uv)*poolSize;
  float hit=smoothstep(0.,.55,min(fringe.x,fringe.y));
  float layer=clamp((depth-2.)*.25,0.,2.);
  float index=min(1.,floor(layer));
  vec2 q=vec2(uv.x,(clamp(uv.y,.006,.994)+index)/3.);
  // The strip is a finite source, not a pinhole. At greater distances
  // neighbouring wavelets illuminate the same footprint.
  float lod=clamp(depth*.091-.096,0.,.98);
  vec3 a=textureLod(pattern,q,lod).rgb;
  vec3 b=textureLod(pattern,q+vec2(0.,1./3.),lod).rgb;
  return (mix(a,b,layer-index)*7.87-1.)*hit*smoothstep(0.,1.43,depth);
}
float causticAt(vec3 wp){
  return dot(causticSpectrum(wp),vec3(.224,.637,.139));
}
`

export class WaterField {
  private source?: SurfaceWaves
  private revision = -1
  private pixels = new Uint8Array(cols * rows * 4)
  private impact = new T.DataTexture(this.pixels, cols, rows)
  private relief = new T.WebGLRenderTarget(960, 428, { depthBuffer: false, type: T.HalfFloatType })
  private history = this.relief.clone()
  private focus = new T.WebGLRenderTarget(960, 428 * 3, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  private rays!: T.InstancedMesh
  private shape = new T.Scene()
  private light = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private lastShape = -1
  private still = false
  private lastLight = -1
  private lightValid = false
  uniforms = {
    impact: { value: this.impact },
    relief: { value: this.relief.texture },
    pastSurface: { value: this.history.texture },
    slopeSpan: { value: 0 },
    pattern: { value: this.focus.texture },
  }
  init(uniforms: Record<string, T.IUniform>, floatTextures: boolean) {
    if (!floatTextures) this.history.texture.type = this.relief.texture.type = T.UnsignedByteType
    this.impact.minFilter = this.impact.magFilter = T.LinearFilter
    const plane = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: quad,
        fragmentShader: field,
        depthTest: false,
        depthWrite: false,
      }),
    )
    plane.frustumCulled = false
    this.shape.add(plane)
    const grid = new T.InstancedMesh(
      new T.PlaneGeometry(EDGE * 2, FRONT - BACK, 354, 158),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: focusVertex,
        fragmentShader: focusFragment,
        side: T.DoubleSide,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
      9,
    )
    this.rays = grid
    grid.material.forceSinglePass = true
    grid.frustumCulled = false
    this.light.add(grid)
  }
  resize(high: boolean) {
    const w = high ? 960 : 576,
      h = high ? 428 : 256
    this.rays.count = high ? 9 : 3
    this.relief.setSize(w, h)
    this.history.setSize(w, h)
    this.focus.setSize(w, h * 3)
    this.reset()
  }
  reset() {
    this.lastShape = this.lastLight = -1
    this.lightValid = false
  }
  render(
    r: T.WebGLRenderer,
    source: SurfaceWaves,
    t: number,
    high: boolean,
    caustics: boolean,
    dt: number,
    still = false,
  ) {
    if (this.source !== source) {
      this.source = source
      this.revision = -1
      this.reset()
    }
    // Keep the last slope in tank coordinates. Camera pans, a pause,
    // changing the layout or resetting the clock must not drag a ghost
    // of an older view across the glass.
    const age = t - this.lastShape
    this.uniforms.slopeSpan.value =
      !still && high && dt > 0 && this.lastShape >= 0 && age > 0 && age < 0.147
        ? Math.min(1, 1 / (104 * dt))
        : 0
    // With zero waves the edge meniscus is the only remaining height
    // signal. It and the three refracted light planes are time invariant.
    if (still !== this.still) this.lightValid = false
    const unchanged = still && this.still && this.lastShape >= 0
    if (!unchanged && (t !== this.lastShape || still !== this.still)) {
      this.still = still
      const prev = this.relief
      this.relief = this.history
      this.history = prev
      this.uniforms.relief.value = this.relief.texture
      this.uniforms.pastSurface.value = this.history.texture
      if (source.revision !== this.revision) {
        source.encode(this.pixels)
        this.impact.needsUpdate = true
        this.revision = source.revision
      }
      this.lastShape = t
      r.setRenderTarget(this.relief)
      r.render(this.shape, this.camera)
    }
    if (caustics && (!this.lightValid || (!unchanged && t - this.lastLight >= (high ? 0.015 : 0.048)))) {
      this.lastLight = t
      this.lightValid = true
      r.setRenderTarget(this.focus)
      r.render(this.light, this.camera)
    }
  }
}

export const surfaceFragment =
  interfaceCode +
  lightField +
  lampGLSL +
  `
uniform mat4 mirror,mirrorInverse;
uniform vec2 mirrorPlane;
uniform sampler2D reflection,mirrorDepth;
uniform float density,caustics,above;
uniform sampler2D pastSurface;
uniform float slopeSpan;
varying vec3 wp;
vec3 fetchPoint(vec2 st){
  float z=textureLod(mirrorDepth,st,0.).r;
  vec4 m=mirrorInverse*vec4(vec3(st,z)*2.-1.,1.);
  vec3 p=m.xyz/m.w;
  if(above>.5){
    float yVirtual=10.+mirrorPlane.x;
    vec4 base=mirrorInverse*vec4(st*2.-1.,0.,1.);
    vec3 q=base.xyz/base.w;
    vec2 crossing=(q.xz-cameraPosition.xz)*((10.-yVirtual)/(q.y-yVirtual));
    float d=cameraPosition.y-10.;
    const float nn=1.333*1.333;
    float gap=sqrt(nn*d*d+(nn-1.)*dot(crossing,crossing));
    p.xz=cameraPosition.xz+crossing*(1.+(10.-p.y)/gap);
  }
  return p;
}
// The luminaire is an area source, in the same place as the housing.
// Its apparent width and broken highlights follow the view, not screen Y.
vec3 room(vec3 dir,float blur){
  float height=max(.012,dir.y);
  vec2 ceiling=wp.xz+dir.xz*((lampYZ.x-wp.y)/height)-vec2(0.,lampYZ.y);
  vec2 trimEdge=abs(ceiling)-lampSize*.5;
  vec2 delta=max(vec2(0.),trimEdge);
  float d=length(delta);
  float filterWidth=clamp(length(fwidth(ceiling))*.32,.002,.42);
  float trim=1.-smoothstep(.05,.12+filterWidth,d);
  vec3 lamp=mix(warm,vec3(.83,.971,1.),.25)*intensity;
  float coverage=1.-smoothstep(-.036-filterWidth,.022+filterWidth,max(trimEdge.x,trimEdge.y));
  vec3 core=diodeBank(ceiling,blur);
  // Individual lens cups, a cool reflected edge and the broader diffuser
  // fall off at different angular widths. Specular intensity is in linear HDR.
  float rail=exp(-abs(abs(ceiling.y)-.485)/(.012+.48*filterWidth))*trim;
  float row=exp(-abs(ceiling.y)/(.051+.28*filterWidth));
  float beam=1./(1.+d*d*67.);
  // The housing shields grazing rays. The direct image retains the
  // separation between diodes even with a bright reflection above water.
  float vignette=smoothstep(.05,.54,height);
  float mask=(.36+.64*coverage)*(.53+.47*vignette);
  vec3 flux=core*mask*(above>.5 ? 23.8 : 4.01);
  flux+=vec3(.81,.941,1.)*coverage*(.195+.19*row);
  float glare=(.065+.176*vignette)*beam+.028*exp(-.53*d);
  vec3 lights=lamp*(flux+glare+(.18+.21*vignette)*rail);
  lights+=vec3(.19,.41,.72)*intensity*rail*.37;
  float open=1.-darkRoom;
  vec3 room=vec3(.00023,.00032,.00051)+open*vec3(.063,.084,.119)*(.42+height);
  vec2 source=wp.xz+dir.xz*((24.7-wp.y)/height);
  vec2 softbox=abs(source-vec2(8.,-9.));
  float fill=exp(-.022*softbox.y*softbox.y-.0038*softbox.x*softbox.x);
  room+=open*vec3(.116,.174,.228)*fill;
  vec2 pane=wp.xy+dir.xy*(19.+wp.z)/max(.01,-dir.z);
  vec2 glass=abs((pane-vec2(-13.,17.5))*vec2(.112,.148));
  float window=1.-smoothstep(.97,1.04,max(glass.x,glass.y));
  float bar=smoothstep(.012,.032,abs(fract(pane.x*.22)-.5));
    room+=open*vec3(.54,.67,.78)*window*(.21+.79*bar);
  float skim=exp(-32.*height);
  room+=mix(sky,warm,.51)*skim*(.19+.28*open)*intensity;
  room+=open*vec3(.16,.22,.26)*exp(-abs(pane.x-19.)*.38);
  room+=lamp*.027*exp(-.072*abs(pane.y-9.));
  // The only illumination returned from a dark ceiling comes from the
  // water. Soft spill from the wall and the sides of the housing adds
  // depth to the dark part of Snell's window.
  vec2 spill=source-vec2(0.,lampYZ.y);
  room+=darkRoom*intensity*(.014*sky+.011*warm)*exp(-.0026*dot(spill,spill));
  float sheen=exp(-abs(d-.135)*41.)*.12+.025*exp(-2.81*d);
  room+=vec3(.51,.65,.74)*intensity*sheen;
  room*=1.-trim*.92;
  return room+lights*smoothstep(.0,.16,dir.y);
}
` +
  traceWater +
  filmFresnel +
  `
void main(){
  vec4 h=interfaceAt(wp.xz);
  vec2 micro=texture2D(wave,wp.xz*.41+vec2(.044,-.074)*time).rg-.5;
  vec2 fine=texture2D(wave,wp.zx*.88+vec2(.061,.08)*time).gr-.5;
  float patches=.86+.78*texture2D(wave,wp.xz*.059-time*.019).b;
  float flicker=.67+min(1.,23.*dot(h.xy,h.xy)+.69*h.w);
  vec2 g=h.xy+swell*(.046*micro+.017*fine)*patches*flicker;
  // Integrate light over the same 1/104 s shutter as the moving fish.
  // Follow the local slope, not a screen-space blend of successive frames.
  vec2 swing=vec2(0.);
  if(slopeSpan>0.){
    vec2 previous=(texture2D(pastSurface,poolUV(wp.xz)).rg-.5)*.91;
    swing=(h.xy-previous)*(.387298*slopeSpan);
    swing/=max(1.,length(swing)*16.);
  }
  vec3 up=normalize(vec3(-g.x,1.,-g.y));
  vec3 view=normalize(wp-cameraPosition);
  vec3 n=above>.5?up:-up;
  float incidence=clamp(-dot(view,n),0.,1.);
  vec3 bounced=reflect(view,n);
  vec3 ray=refract(view,n,above>.5?1./1.333:1.333);
  float F=fresnel(incidence,above>.5?1./1.333:1.333);
  vec3 under=above>.5?ray:bounced;
  vec3 point=vec3(0.);
  vec2 st=findIntersection(under,point);
  // One pixel may cover several texels of the bed where waves compress
  // the image. Filter in that direction, preserving detail across it.
  vec2 texelCount=vec2(textureSize(reflection,0));
  vec2 sx=dFdx(st)*texelCount,sy=dFdy(st)*texelCount;
  vec2 major=dot(sx,sx)>dot(sy,sy)?sx:sy;
  float width=length(major);
  float minor=abs(sx.x*sy.y-sx.y*sy.x)/max(.001,width);
  float lod=clamp(log2(max(1.,min(5.7,max(minor,.397*width))))-.18,0.,2.34)*sharp;
  vec3 col=textureLod(reflection,st,lod).rgb;
  if(sharp>.5 && width>1.39){
    vec2 axis=.329*major*min(1.,6.2/width)/texelCount;
    vec3 halo=textureLod(reflection,st+axis,lod).rgb+textureLod(reflection,st-axis,lod).rgb;
    float weight=.33*smoothstep(1.39,3.19,width);
    col+=weight*(halo-2.*col);
  }
  vec3 n0=n,n1=n;
  if(slopeSpan>0.){
    vec3 offset=vec3(swing.x,0.,swing.y)*n.y;
    n0=normalize(n+offset);
    n1=normalize(n-offset);
    vec3 a=above>.5?refract(view,n0,1./1.333):reflect(view,n0);
    vec3 b=above>.5?refract(view,n1,1./1.333):reflect(view,n1);
    // Two nearby rays intersect the tangent plane at the resolved depth.
    // Restrict their footprint so a fish crossing a rock stays distinct.
    float depth=min(12.,distance(wp,point));
    vec2 shift=(imagePoint(mirror*vec4(wp+a*depth,1.))
               -imagePoint(mirror*vec4(wp+b*depth,1.)))*.5;
    vec2 size=texelCount;
    shift/=max(1.,length(shift*size)/2.15);
    vec3 around=textureLod(reflection,st+shift,lod).rgb+textureLod(reflection,st-shift,lod).rgb;
    col+=.27778*(around-2.*col);
  }
  if(sharp>.5 && above>.5){
    // Fraunhofer red and blue wavelengths travel at slightly different
    // angles. Bound the footprint near depth discontinuities.
    float lengthInWater=min(11.6,distance(wp,point));
    vec3 red=refract(view,n,1./1.3312);
    vec3 blue=refract(view,n,1./1.3371);
    vec2 pR=imagePoint(mirror*vec4(wp+red*lengthInWater,1.));
    vec2 pB=imagePoint(mirror*vec4(wp+blue*lengthInWater,1.));
    vec2 spread=pR-pB;
    spread/=max(1.,length(spread*texelCount)*.368);
    col.r=mix(col.r,textureLod(reflection,st+.31*spread,lod).r,.47);
    col.b=mix(col.b,textureLod(reflection,st-.48*spread,lod).b,.51);
  }
  col*=.595+.58*exp(-.008*point.x*point.x-.008*(point.z-.71)*(point.z-.71));
  float distanceInWater=clamp(length(wp-point),.04,19.);
  vec3 transmit=exp(-density*distanceInWater*vec3(.055,.026,.017));
  vec3 scatter=mix(horizon*.16,sky*.115,clamp(point.y*.1,0.,1.));
  if(caustics>0.) col*=1.+clamp(causticSpectrum(point),-.83,2.93)*.31*caustics;
  col=col*transmit+scatter*(1.-transmit)*intensity;
  vec3 result;
  if(above>.5){
    // Air to water. At grazing angles the room dominates, and the
    // refracted bottom comes into view as the camera is raised.
    float frost=.008+.021*swell;
    vec3 outside=room(bounced,frost);
    if(slopeSpan>0.){
      vec3 first=room(reflect(view,n0),frost);
      vec3 last=room(reflect(view,n1),frost);
      outside+=.27778*(first+last-2.*outside);
      F+=.27778*(fresnel(clamp(-dot(view,n0),0.,1.),1./1.333)
               +fresnel(clamp(-dot(view,n1),0.,1.),1./1.333)-2.*F);
    }
    // A narrow lobe around the reflected bar is seen on the smaller
    // capillary waves, even at angles where most light passes through.
    float glint=smoothstep(.64,1.27,max(outside.r,outside.g));
    // Attenuate near-grazing rays occluded by the neighbouring wave face.
    float mask=smoothstep(-.099,.032,bounced.y);
    vec3 lip=col*.33+sky*.018*intensity;
    result=mix(col*.985,mix(lip,outside,mask),F)+outside*glint*.007*mask;
    result+=sky*.113*h.w*intensity*F;
  }else{
    // Water to air. Past the critical angle total internal reflection
    // replaces the view of the lights overhead with the moving fish.
    vec3 outside=room(ray,.008);
    if(slopeSpan>0.){
      vec3 first=room(refract(view,n0,1.333),.008);
      vec3 last=room(refract(view,n1,1.333),.008);
      outside+=.27778*(first+last-2.*outside);
    }
    float motion=abs(dot(n0-n1,view))*.34;
    float aa=clamp(fwidth(incidence)*.45+motion,.0005,.027);
    F=(2.*F+fresnel(incidence+aa,1.333)+fresnel(incidence-aa,1.333))*.25;
    vec3 spectralF=vec3(F);
    // Smooth the three critical angles over a pixel. The reflection
    // begins a fraction of a degree earlier in the blue channel.
    if(sharp>.5 && incidence>.62 && incidence<.81){
      float red=.5*(fresnel(incidence-aa,1.3312)+fresnel(incidence+aa,1.3312));
      float blue=.5*(fresnel(incidence-aa,1.3371)+fresnel(incidence+aa,1.3371));
      spectralF+=vec3(red-F,0.,blue-F)*.57;
    }
    float sun=exp(-.082*pow(abs(wp.x-sourceX),2.));
    outside+=sky*(.092+.27*sun)*intensity*(1.-darkRoom);
    // Snell's window has a water-coloured fringe from grazing rays.
    float rim=exp(-abs(incidence-.6612)*44.);
    result=mix(outside,col*.988+sky*.003*intensity,spectralF);
    result+=sky*rim*intensity*.037;
  }
  gl_FragColor=vec4(result,1.);
}`

// Air gap and meniscus as seen through the *outside* of each pane.
// Sampling the simulation at the wall avoids the old rigid ruler line.
export function waterline(uniforms: Record<string, T.IUniform>) {
  // The air gap is open. Only retain the panes with horizontal normals,
  // so top views do not acquire a second film across the entire water.
  const sides = new T.BoxGeometry(2 * EDGE + 0.046, 0.62, FRONT - BACK + 0.046)
  const faces = sides.index!.array
  sides.setIndex([...faces.slice(0, 12), ...faces.slice(24)])
  sides.clearGroups()
  const rim = new T.Mesh(
    sides,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      depthWrite: false,
      transparent: true,
      vertexShader: `varying vec3 wp;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
      fragmentShader:
        interfaceCode +
        `
      varying vec3 wp;
      void main(){
        bool side=abs(wp.x)>13.721;
        vec3 normal=side?vec3(sign(wp.x),0.,0.):vec3(0.,0.,sign(wp.z+.3));
        vec3 v=normalize(cameraPosition-wp);
        vec4 sampleEdge=interfaceAt(wp.xz);
        vec4 inside=interfaceAt(wp.xz-.118*normal.xz);
        float line=wp.y-10.-sampleEdge.z;
        float fw=max(.004,.52*fwidth(line));
        float lens=1.-smoothstep(.009,.022+fw,abs(line));
        float lower=1.-smoothstep(.011,.021+fw,abs(line+.045+.43*inside.z));
        float feather=1.-smoothstep(.054,.093+fw,abs(line+.02));
        float incidence=abs(dot(v,normal));
        float specular=pow(1.-incidence,4.);
        float sparkle=smoothstep(.023,.16,abs(dot(inside.xy,normal.xz)));
        vec3 source=mix(warm,sky,.52);
        vec3 c=source*(.31+lens*(1.29+sparkle*1.86)+.49*specular);
        c=mix(c,vec3(.006,.091,.097),lower*.91);
        float reflection=step(.0,line)*(.037+specular*.163);
        float opacity=reflection+.66*lower+.54*lens+.16*feather;
        gl_FragColor=vec4(c*(intensity+.047*(1.-darkRoom)),min(.91,opacity));
      }`,
    }),
  )
  rim.position.set(0, 10.085, (FRONT + BACK) * 0.5)
  rim.renderOrder = 9
  rim.visible = false
  rim.material.forceSinglePass = true
  return rim
}

// Air shells that have reached the free surface move with the simulated
// height. Keep these out of the secondary view to avoid double images.
export class SurfaceFilm {
  private matrix = new T.Matrix4()
  mesh: T.InstancedMesh
  constructor(uniforms: Record<string, T.IUniform>) {
    this.mesh = new T.InstancedMesh(
      new T.SphereGeometry(1, 14, 9),
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        vertexShader:
          interfaceCode +
          `
        varying vec3 wp,n;
        void main(){
          wp=(instanceMatrix*vec4(position,1.)).xyz;
          vec4 h=interfaceAt(wp.xz);
          wp.y+=h.z;
          n=normalize(normal*vec3(1.,1.28,1.)-vec3(h.x,0.,h.y));
          gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
        }`,
        fragmentShader:
          water +
          `
        varying vec3 wp,n;
        void main(){
          vec3 eye=normalize(cameraPosition-wp);
          vec3 normal=normalize(n);
          float rim=pow(1.-abs(dot(eye,normal)),1.3);
          vec3 light=normalize(vec3(-.24,.89,.32));
          vec3 reflected=reflect(-eye,normal);
          float sheen=pow(max(.0,dot(light,reflected)),21.);
          float arc=exp(-abs(reflected.z+.51)*9.)*max(.0,reflected.y);
          vec3 c=mix(warm,sky,.38)*(rim*.61+sheen*4.9+arc*1.9+max(.0,normal.y)*.022)*intensity;
          gl_FragColor=vec4(c,clamp(.36+rim*.44+sheen+arc,.0,.94));
        }`,
      }),
      960,
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 8
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  update(bubbles: Bubble[]) {
    let count = 0
    for (const b of bubbles) {
      if (b.cap <= 0) continue
      const r = b.size * (1 + 0.34 * Math.min(1, b.cap * 11))
      this.matrix.makeScale(r, r * 0.71, r).setPosition(b.pos.x, 9.996, b.pos.z)
      this.mesh.setMatrixAt(count++, this.matrix)
    }
    this.mesh.count = count
    this.mesh.visible = count > 0
    if (count > 0) {
      this.mesh.instanceMatrix.clearUpdateRanges()
      this.mesh.instanceMatrix.addUpdateRange(0, count * 16)
      this.mesh.instanceMatrix.needsUpdate = true
    }
  }
}
