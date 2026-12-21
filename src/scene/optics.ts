import type { Animals } from './animals.ts'
import { cameraResponse, MacroLens, TransmittedLight } from './lens.ts'
import { filmFresnel } from './refraction.ts'
import { frontIndex, PaneProjection } from './planeLens.ts'
import * as T from 'three'
import { BACK, EDGE, FRONT, WATER, rng } from '../world/catalog.ts'
import type { Lighting, Settings, Palette } from '../world/catalog.ts'
import type { Particles } from './particles.ts'
import type { Life } from '../world/life.ts'
import { objectY } from '../world/setups.ts'
import { Port } from './port.ts'
import { Glass } from './glass.ts'
import {
  SurfaceFilm,
  WaterField,
  water,
  waterline,
  interfaceCode,
  surfaceFragment,
  surfaceVertex,
  lightField,
} from './water.ts'
import { v, tau } from './geometry.ts'

const palettes: Record<Palette, number[]> = {
  lagoon: [0x57d9ef, 0x03627e, 0x00132a],
  jade: [0x92e7c5, 0x18675e, 0x08252b],
  ocean: [0x49cafa, 0x075b9e, 0x031438],
  indigo: [0x4857d2, 0x161866, 0x050925],
  amber: [0xffbb81, 0x85603b, 0x261e24],
}
const lights: Record<Lighting, number> = { sun: 0xfff6df, warm: 0xffb875, moon: 0x789bff, aqua: 0x93edff }

// Include the virtual copies of the surface in the two side panes and
// the front. Allow room for crests, the meniscus and displaced glass rays.
const reflectedSurface = new T.Box3(
  v(-3 * EDGE, WATER - 0.55, BACK - 0.6),
  v(3 * EDGE, WATER + 0.55, 2 * FRONT - BACK + 0.6),
)
const view = new T.Frustum()
const viewProjection = new T.Matrix4()

// Periodic bands of surface slopes shared by reflection and light refraction.
function waves() {
  const N = 256,
    r = rng(18453)
  const texels = new Uint8Array(N * N * 4)
  const heights = new Float32Array(N * N)
  for (let band = 0; band < 6; band++) {
    const scale = 2 ** band
    for (let i = 0; i < 11; i++) {
      const a = r(0, tau),
        k = r(1.5, 3) * scale
      const u = (Math.round(Math.cos(a) * k) * tau) / N,
        w = (Math.round(Math.sin(a) * k) * tau) / N
      const phase = r(0, tau),
        gain = 0.22 / scale ** 1.86
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) heights[x + N * y] += Math.sin(phase + u * x + w * y) * gain
    }
  }
  const p = (x: number, y: number) => heights[((x + N) % N) + N * ((y + N) % N)]
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = 4 * (x + N * y)
      texels[i] = T.MathUtils.clamp(128 + 965 * (p(x + 1, y) - p(x - 1, y)), 0, 255)
      texels[i + 1] = T.MathUtils.clamp(128 + 965 * (p(x, y + 1) - p(x, y - 1)), 0, 255)
      texels[i + 2] = T.MathUtils.clamp(128 + 96 * p(x, y), 0, 255)
      texels[i + 3] = r(0, 255)
    }
  const tex = new T.DataTexture(texels, N, N)
  tex.generateMipmaps = true
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

const backgroundFragment =
  interfaceCode +
  filmFresnel +
  lightField +
  `
uniform sampler2D panorama;
uniform vec2 crop;
uniform int backdrop;
uniform vec4 vista;
uniform float density,caustics;
// Trace through the rectangular back pane to a stationary ellipsoid beyond
// it. The same eye-ray intersection is used for every virtual glass mirror.
// Reserve the flat, aspect-preserving projection for personal photographs.
vec3 environmentAt(vec3 p, vec3 waterLight){
  vec3 ray=normalize(p-cameraPosition);
  vec3 scale=vec3(19.61,7.34,vista.x);
  vec3 local=(p-vec3(0.,5.,-6.4))/scale;
  vec3 dir=ray/scale;
  float a=dot(dir,dir),b=dot(local,dir),c=dot(local,local)-1.;
  float travel=max(0.,(sqrt(max(0.,b*b-a*c))-b)/a);
  vec3 hit=p+travel*ray;
  vec2 uv=vec2(.5+hit.x/33.5,(hit.y+vista.z)/vista.w);
  vec3 photo=texture2D(panorama,uv).rgb;
  float h=smoothstep(.0,9.8,hit.y);
  float rim=smoothstep(.0,.075,min(min(uv.y,1.-uv.y),.5-abs(.5-uv.x)));
  vec3 distant=mix(horizon*.074,waterLight+.12*sky,h);
  vec3 depth=exp(-travel*density*vec3(.063,.043,.033));
  vec3 color=photo*mix(warm,vec3(1.),.43)*vista.y;
  // The soft variation here comes from the refracted lamp pattern at
  // the real pane. Neither the environment nor a user's photo moves.
  float pool=causticAt(vec3(p.x,.8+.71*p.y,-5.4+.19*p.y));
  color*=1.+caustics*(.25-.17*h)*clamp(pool,-.8,2.);
  color=color*depth+distant*(1.-depth);
  color*=.68+.32*smoothstep(.26,1.72,p.y);
  return mix(distant,color,rim);
}
#ifndef BOUNCE
uniform sampler2D leftPane,rightPane,frontPane;
uniform sampler2D leftDepth,rightDepth,frontDepth;
uniform mat4 leftMatrix,rightMatrix,frontMatrix;
uniform vec3 eye;
vec3 inGlass(sampler2D tex,sampler2D zTex,mat4 vp,vec3 p,vec3 incident,vec3 normal){
  vec4 projected=vp*vec4(p,1.);
  vec2 uv=projected.xy/max(.0002,projected.w)*.5+.5;
  uv=clamp(uv,.001,.999);
  float d=texture2D(zTex,uv).r;
  float z=exterior>.5?320./(320.-319.*d):2./(50.-49.96*d);
  // Subtract the distance from the virtual mirror camera to the glass.
  // The primary pass handles the path between the real eye and the pane.
  float cameraDistance=length(eye-p);
  float path=clamp((z/max(.0002,projected.w)-1.)*cameraDistance,.0,29.);
  vec3 direction=reflect(incident,normal);
  vec3 hit=p+path*direction;
  // Two polished faces contribute at different positions. Most of the
  // light returns from the outer interface, after traversing the glass.
  vec3 tangent=incident-normal*dot(normal,incident);
  const float eta=1.333/1.515;
  float travel=.192*eta*inversesqrt(1.-eta*eta*dot(tangent,tangent));
  vec3 shift=tangent*travel*cameraDistance/max(.001,cameraDistance+path);
  vec4 secondary=projected+vp*vec4(shift,0.);
  vec2 offset=secondary.xy/max(.0002,secondary.w)*.5+.5;
  vec3 close=texture2D(tex,uv).rgb;
  vec3 distant=texture2D(tex,clamp(offset,.001,.999)).rgb;
  float c=abs(dot(normal,incident));
  float ratio=fresnel(c,eta)/max(.0001,plateReflection(c,1.333,1.));
  vec3 scene=mix(distant,close,clamp(ratio,0.,1.));
  vec3 transmittance=exp(-path*density*vec3(.059,.028,.019));
  vec3 medium=mix(abyss*.46,horizon*.227,smoothstep(0.,9.,hit.y));
  medium+=sky*.067*smoothstep(5.,10.,hit.y);
  if(caustics>.0 && path<24.)
    scene*=1.+.31*caustics*clamp(causticAt(hit),-.85,2.79);
  return scene*transmittance+(1.-transmittance)*medium*intensity;
}
#endif
varying vec3 wp;
void main(){
  float h=clamp(wp.y/10.,0.,1.);
  vec2 q=wp.xz + vec2(wp.y*.18,0.);
  float dist=length((wp.xz-vec2(sourceX,-3.))*vec2(.089,.052));
  float sun=exp(-dist*dist);
  float fleck=texture2D(wave,q*.046+vec2(.002*time,0.)).b;
  vec3 color=mix(abyss*.45,horizon*.37,pow(h,2.3));
  color+=sky*pow(h,5.)*.69*sun;
  color*=.35+.7*sun+.17*fleck;
  if(wp.z>5.79&&cameraPosition.z>5.78)discard;
  if(abs(wp.x)>13.699&&cameraPosition.x*wp.x>187.68)discard;
  if(abs(wp.x)>13.699||wp.z>5.79){
    vec3 toward=normalize(cameraPosition-wp);
    bool side=abs(wp.x)>13.699;
    float incidence=abs(side?toward.x:toward.z);
    // Rays first entering through the front bend towards its normal.
    // When rendering through a pane the observer already occupies a
    // virtual position in water. Do not refract that sightline twice.
    vec3 tint=vec3(.847,.945,.956);
    vec3 behind=(1.-darkRoom*.996)*(vec3(.007,.013,.022)+sky*intensity*h*h*.037);
    float lightbar=exp(-abs(wp.x+8.4-4.*toward.x)*2.4)*smoothstep(3.,10.,wp.y);
    behind+=vec3(.115,.142,.156)*lightbar*(1.-darkRoom);
    // A fine contact line and the clear bond along the tank corners.
    float seal=side?min(wp.z+6.4,5.8-wp.z):13.7-abs(wp.x);
    float width=clamp(fwidth(seal),.001,.063);
    float trim=1.-smoothstep(.014,.034+width,abs(seal));
    float border=exp(-abs(abs(seal)-.046)*77.);
    float line=10.+interfaceAt(wp.xz).z-wp.y;
    float meniscus=exp(-abs(line-.018)*94.)*.34+exp(-abs(line-.041)*178.)*.41;
    float reveal=.16+.61*h*h;
    vec3 scatter=intensity*vec3(.213,.442,.438)*((.26*trim+.16*border)*reveal+meniscus);
    behind+=.011*intensity*sky*pow(h,8.)+.004*intensity*horizon*h;
    #ifdef BOUNCE
      gl_FragColor=vec4(behind+color*intensity*.14+scatter,1.);
    #else
      vec3 refl;
      vec3 n=side?vec3(sign(wp.x),0.,0.):vec3(0.,0.,1.);
      if(side)refl=wp.x<0.?inGlass(leftPane,leftDepth,leftMatrix,wp,-toward,n):
                             inGlass(rightPane,rightDepth,rightMatrix,wp,-toward,n);
      else refl=inGlass(frontPane,frontDepth,frontMatrix,wp,-toward,n);
      // Internal reflection at the water–glass–air interface.
      float ratio=plateReflection(incidence,1.333,1.);
      float spread=clamp(fwidth(incidence),.001,.018);
      ratio=(ratio*2.+plateReflection(incidence+spread,1.333,1.)+
        plateReflection(max(.0,incidence-spread),1.333,1.))*.25;
      vec3 pane=mix(behind,refl*tint+horizon*.021*intensity,ratio);
      gl_FragColor=vec4(pane*(1.-trim*.53)+scatter,1.);
    #endif
    return;
  }
  if(backdrop==1){
    float x=wp.x/27.4+.5;
    vec3 pano=texture2D(panorama,(vec2(x,h)-.5)*crop+.5).rgb;
    color=mix(color,pano*2.22*mix(warm,vec3(1.),.39),.94);
  }
  if(backdrop==2)color=vec3(.0005,.001,.0015);
  if(backdrop==3)color=mix(color,environmentAt(wp,color),.969);
  color*=1.-darkRoom*(.36+.34*(1.-h)+.14*(1.-sun));
  gl_FragColor=vec4(color*intensity+abyss*.023*(1.-darkRoom),1.);
}`

const fullVertex = `varying vec2 coord;
  void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`

// Downsample and scatter highlights with a separable kernel, before grading.
// Exposure is linear here, so a glint can illuminate its immediate neighbours.
const bloomFragment = `
varying vec2 coord;
uniform sampler2D frame;
uniform vec2 stride;
uniform float threshold;
vec3 sampleLight(vec2 q){
  vec3 rgb=texture2D(frame,q).rgb;
  float peak=max(max(rgb.r,rgb.g),rgb.b);
  float energy=dot(rgb,vec3(.27,.55,.18))*.67+peak*.33;
  return min(vec3(5.),rgb)*mix(1.,smoothstep(.46,1.46,energy),threshold);
}
void main(){
  vec2 d=stride;
  vec3 light=sampleLight(coord)*.183;
  light+=(sampleLight(coord-1.34*d)+sampleLight(coord+1.34*d))*.204;
  light+=(sampleLight(coord-3.34*d)+sampleLight(coord+3.34*d))*.122;
  light+=(sampleLight(coord-5.34*d)+sampleLight(coord+5.34*d))*.061;
  light+=(sampleLight(coord-8.41*d)+sampleLight(coord+8.41*d))*.0215;
  gl_FragColor=vec4(light,1.);
}`
const finalFragment =
  cameraResponse +
  water +
  filmFresnel +
  lightField +
  `
varying vec2 coord;
uniform sampler2D sceneMap,depthMap,halo;
uniform float night, black;
uniform int lampCount;
uniform vec4 lamps[6],directions[6];
uniform mat4 inverseVP,fromLight;
uniform highp sampler2DShadow occlusion;
uniform float caustics, density,inside,sharp,frontIOR;
uniform vec2 pixel;
uniform vec3 eye;
uniform vec4 lens;
uniform float macroShot;
float hash(vec2 p){ return fract(52.982*fract(dot(p,vec2(.06711,.00583715)))); }
vec3 positionAt(vec2 uv){
  float z=texture2D(depthMap,uv).r;
  vec4 wp=inverseVP*vec4(uv*2.-1.,z*2.-1.,1.);
  return wp.xyz/wp.w;
}
float depth(vec2 uv) {
  float z=texture2D(depthMap,uv).x;
  if(exterior>.5)return 320./(320.-319.*z);
  return 2.0/(50.0-(50.0-.04)*z);
}
float shade(vec2 uv,vec3 p,vec3 n){
  float ao=0.;
  float theta=6.283*hash(gl_FragCoord.xy);
  vec2 offset=vec2(cos(theta),sin(theta));
  float sz=clamp(31./distance(p,eye),.7,8.);
  for(int i=0;i<8;i++) {
    offset=mat2(-.737,-.676,.676,-.737)*offset;
    vec3 d=positionAt(uv+offset*pixel*sz*(.88+float(i)*.76))-p;
    float l=length(d);
    ao+=max(0.,dot(n,d)/(l+.0001)-.17)*max(0.,1.-l*1.36);
  }
  return max(.43,1.-ao*.235);
}
float direct(vec3 p){
  vec3 clip=(fromLight*vec4(p,1.)).xyz;
  vec2 safe=min(clip.xy,1.-clip.xy);
  if(min(safe.x,safe.y)<.0)return 1.;
  return texture(occlusion,vec3(clip.xy,clip.z-.0012));
}
// Follow the light through scattering water. A passing body or a moving
// frond blocks the column below it. Jitter the intervals along each ray
// rather than introducing bands as silhouettes move through the beam.
float shafts(vec3 p){
  float fall=10.-p.y;
  vec2 uv=p.xz+vec2(sourceX*.03884,.13764)*fall;
  float x=(uv.x-sourceX*.86)/(1.+.037*fall);
  float t=time*swell;
  vec2 strip=vec2(uv.x*.13-uv.y*.04,uv.y*.039);
  vec3 large=texture2D(wave,strip*.68+vec2(-t*.013,t*.009)).rgb;
  vec3 small=texture2D(wave,strip*vec2(2.61,1.39)-vec2(t*.016,t*.03)).rgb;
  float beam=exp(-.102*x*x);
  float band=exp(-.43*pow(abs(uv.y+1.29)/(1.4+fall*.32),2.));
  float shafts=.084+pow(max(.0,large.b+.52*small.b-.593),2.)*3.3;
  float focus=0.;
  if(caustics>0.){
    vec2 q=poolUV(uv);
    float flux=textureLod(pattern,vec2(q.x,(clamp(q.y,.015,.985)+1.)/3.),2.1).g;
    focus=clamp(flux*7.87-1.,-.64,2.1)*caustics;
  }
  float flux=(.26+.56*beam)*(.27+.73*band)*(.75+.54*focus);
  float cone=(.048+flux*shafts)*(.19+.81*smoothstep(-2.,10.7,p.y));
  return cone*(.13+.87*direct(p));
}
void main(){
  vec2 uv=coord;
  vec2 q=uv-.5;
  vec2 wobble=texture2D(wave,uv*.63+time*.015).rg-.5;
  // A submerged camera has no moving free surface across the lens.
  uv=clamp(uv+wobble*swell*.00016*inside,.0001,.9999);
  vec3 p=positionAt(uv);
  vec3 windowPoint=p;
  vec3 dir=normalize(p-eye);
  vec3 start=eye;
  vec3 sparkle=vec3(0.);
  bool waterTop=false;
  if(exterior>.5){
    if(abs(p.x)>13.72||p.y<-.51||p.y>10.16||p.z< -6.413||p.z>5.814){
      vec3 dry=texture2D(sceneMap,uv).rgb;
      dry+=texture2D(halo,uv).rgb*sharp*.13;
      dry*=1.-smoothstep(.083,.52,dot(q,q))*.65;
      gl_FragColor=vec4(develop(dry),1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/253.;
      return;
    }
    vec3 t1=(vec3(-13.7,-.04,-6.4)-eye)/dir;
    vec3 t2=(vec3(13.7,10.,5.8)-eye)/dir;
    vec3 entry=min(t1,t2);
    float first=max(max(entry.x,entry.y),entry.z);
    start+=first*dir;
    waterTop=entry.y==first&&eye.y>10.&&p.y>9.82;
    vec3 normal=first==entry.z?vec3(0.,0.,1.):first==entry.x?vec3(sign(eye.x),0.,0.):vec3(0.,1.,0.);
    float f=plateReflection(abs(dot(dir,normal)),1.,1.333);
    vec3 mirrorRay=reflect(dir,normal);
    float panel=exp(-abs(mirrorRay.x+.38)*11.)*smoothstep(-.04,.25,mirrorRay.y);
    float line=exp(-abs(mirrorRay.x+.413)*211.)*smoothstep(-.08,.17,mirrorRay.y);
    float vertical=smoothstep(2.4,9.8,start.y);
    float window=exp(-abs(start.x+11.4-dir.x*5.)*1.28)*vertical;
    float strip=exp(-abs(start.x+10.65-dir.x*5.)*16.8)*vertical;
    if(!waterTop && p.y>=-.24){
      float c=abs(dot(dir,normal));
      float actual=sqrt(1.333*1.333-1.+c*c)/max(.00001,c);
      if(first==entry.z)p.z=5.8+(p.z-5.8)*actual;
      else if(first==entry.x)p.x=start.x+(p.x-start.x)*actual;
      dir=normalize(p-start);
    }
    if(!waterTop) {
      vec2 windowHit=start.xy+mirrorRay.xy*(21./max(.21,abs(mirrorRay.z)));
      vec2 arc=abs(windowHit-vec2(-14.,9.3));
      float reveal=(1.-smoothstep(4.12,4.81,arc.x))*(1.-smoothstep(6.3,6.74,arc.y));
      float frame=smoothstep(.023,.082,abs(fract(windowHit.x*.26)-.5));
      float gleam=.68*panel+.18*line+.023+.71*window+.47*strip+.59*reveal*frame;
      sparkle=vec3(.79,.915,1.)*gleam*f*(1.-darkRoom);
    }
  }else if(eye.z>5.8 && dir.z<-.00001){
    start+=dir*((5.8-eye.z)/dir.z);
    if(frontIOR>1. && p.z<5.8){
      float slope2=dot(dir.xy,dir.xy)/max(.0000001,dir.z*dir.z);
      p.z=5.8+(p.z-5.8)*sqrt(1.+(frontIOR*frontIOR-1.)*slope2);
      dir=normalize(p-start);
    }
  }
  float dist=length(p-start);
  vec3 col=texture2D(sceneMap,uv).rgb;
  if(waterTop){
    col+=texture2D(halo,uv).rgb*sharp*.103;
    col*=1.-smoothstep(.04,.52,dot(q,q))*.39;
    gl_FragColor=vec4(develop(col),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;
    return;
  }
  float zf = mix(abs(p.z-2.),max(0.,dist-4.1)*.59,inside);
  float coc=(smoothstep(2.4,9.12,zf)*1.52+smoothstep(.25,.65,dot(q,q))*1.25);
  coc*=1.-.82*night;
  coc*=1.-.8*smoothstep(9.78,10.,p.y);
  if(macroShot>.5){
    coc=0.;
  }else if(lens.x>.0&&lens.y>0.){
    // A thin lens focused at the tracked animal. Projected depth of field
    // protects its body, with a different falloff for translucent bells.
    float z0=depth(uv);
    float offset=max(0.,abs(z0-lens.x)-.32*lens.z)/max(z0,.08);
    float soft=clamp(offset*1.22,0.,1.);
    if(lens.w>.5)soft=smoothstep(.29,.63,length(q*vec2(pixel.y/pixel.x,1.)));
    coc=soft*lens.y*min(12.,.0095/pixel.y);
    if(coc>.35){
      vec3 acc=col;
      float weight=1.;
      int taps=sharp>.5?22:8;
      vec2 ring=vec2(.898,-.442);
      for(int i=0;i<22;i++){
        if(i>=taps)break;
        ring=mat2(-.737,-.676,.676,-.737)*ring;
        vec2 a=uv+pixel*coc*ring*sqrt((float(i)+.5)/float(taps));
        float dz=depth(a)-z0;
        float keep=1.-smoothstep(.13,.53,abs(dz)/max(.09,z0));
        acc+=texture2D(sceneMap,a).rgb*keep;
        weight+=keep;
      }
      col=acc/weight;
    }
  }else if(lens.x<=.0 && sharp>.5 && coc>.26){
    vec3 sum=col*2.;
    vec2 ring=vec2(.0,.98);
    float total=2.;
    float d0=depth(uv);
    for (int i=0;i<10;i++){
      ring=mat2(-.737,-.676,.676,-.737)*ring;
      vec2 a=uv+pixel*coc*ring*(.59+.067*float(i));
      float w=smoothstep(-1.89,-.1,depth(a)-d0);
      sum+=texture2D(sceneMap,a).rgb*w;
      total+=w;
    }
    col=sum/total;
  }
  float height=clamp(p.y*.1,0.,1.);
  float surface=smoothstep(9.80,9.93,p.y);
  vec3 normal=normalize(cross(dFdx(p),dFdy(p))+vec3(.000000001));
  vec3 screenNormal=normalize(cross(dFdx(windowPoint),dFdy(windowPoint))+vec3(.000000001));
  if(sharp>.5 && surface<.1 && p.z>-6.26 && abs(p.x)<13.6){
    col*=shade(uv,windowPoint,screenNormal);
  }
  float depthMix=1.-exp(-dist*density*(.011+.005*height+.0019*dist));
  float z=clamp((5.8-p.z)/12.,0.,1.);
  vec3 rays=caustics>0.?clamp(causticSpectrum(p),-.84,3.6):vec3(0.);
  float sunlit=clamp(.78+.3*normal.y-.026*abs(p.x-sourceX),.21,1.);
  float pane=smoothstep(-6.37,-6.14,p.z)*(1.-smoothstep(5.68,5.796,p.z))*(1.-smoothstep(13.56,13.68,abs(p.x)));
  if(pane>.0 && surface<1. && caustics>.0){
    float lit=direct(p+.073*normal);
    // Focus is strongest on the substrate. Soften the spectral fringe on
    // curved translucent bodies, whose scales scatter the incoming light.
    vec3 achromatic=vec3(dot(rays,vec3(.224,.637,.139)));
    rays=mix(achromatic,rays,.77-.39*height);
    float beam=.426+.186*smoothstep(.18,.78,normal.y);
    col*=1.+rays*beam*caustics*sunlit*(.18+.82*lit)*(1.-surface)*pane;
  }
  // Wavelength-dependent absorption, then in-scattering along the view ray.
  vec3 transmittance=exp(-density*dist*vec3(.051,.023,.016));
  col*=transmittance*vec3(1.19,1.125,1.064);
  col*=mix(1.0,.76,z*z);
  // The emitter is a long, narrow strip. Attenuate light leaving its
  // footprint, especially on the rear banks and the unlit front gravel.
  float fall=10.-p.y;
  float localZ=p.z+.138*fall+.3;
  float across=exp(-.5*localZ*localZ/pow(2.8+.32*fall,2.));
  float along=exp(-.12*pow(max(0.,abs(p.x)-9.2),2.));
  float diffuse=exp(-.0086*p.x*p.x-.011*(p.z-.71)*(p.z-.71));
  col*=mix(.62+diffuse*.56,.27+.32*diffuse+.76*mix(.13,1.,across)*(.48+.52*along),darkRoom);
  vec3 water=mix(abyss*.61,horizon*.31,height);
  water+=sky*height*height*.117;
  if(black>.5)water*=.14;
  col=mix(col,water*intensity,depthMix*.88);
  if(shaft>.0){
    float light=0.;
    // Avoid a fixed diagonal screen pattern in the scattered light.
    vec3 seed=fract(gl_FragCoord.xyx*vec3(.10411,.11469,.13317));
    seed+=dot(seed,seed.zyx+19.17);
    float noise=.16+.68*fract((seed.x+seed.y)*seed.z);
    int n=sharp>.5?18:8;
    for(int i=0;i<18;i++){
      if(i>=n)break;
      light+=shafts(mix(start,p,(float(i)+noise)/float(n)));
    }
    col+=light*mix(sky,warm,.29)*(.084/float(n))*min(13.,dist)*shaft*intensity*(.41+.61*density);
  }
  for(int j=0;j<6;j++){
    if(j>=lampCount)break;
    vec3 axis=directions[j].xyz;
    vec3 delta=start-lamps[j].xyz;
    float height0=dot(delta,axis),s=dot(dir,axis);
    // Resolve the interval occupied by a lamp cone, truncated by the
    // nearest opaque surface. Focus samples around the cone axis.
    float mid=clamp((height0*s-dot(delta,dir))/max(.018,1.-s*s),0.,dist);
    float extent=(.48+.66*max(0.,height0+mid*s))*inversesqrt(max(.093,1.-s*s));
    float nearHit=max(0.,mid-extent);
    float farHit=min(dist,mid+extent);
    float glow=0.;
    for(int i=0;i<8;i++){
      float t=mix(nearHit,farHit,(float(i)+.5)/8.);
      vec3 local=delta+dir*t;
      float h=dot(local,axis);
      float radius=.22*directions[j].w+max(h,0.)*.51;
      float axial=max(0.,dot(local,local)-h*h)/(radius*radius);
      glow+=exp(-axial*2.53-max(0.,h)*.57)*smoothstep(-.182,.25,h);
    }
    col+=mix(vec3(.28,.92,1.52),vec3(.236,.29,1.74),night)*glow*(farHit-nearHit)
      *lamps[j].w*.039*(.4+.51*density);
  }
  col*=1.17;
  float penumbra=exp(-.15*pow(abs(p.x-sourceX+(p.y-10.)*.31),2.));
  col*=.92+.18*penumbra;
  float fill=smoothstep(5.75,10.,p.y)*penumbra;
  col+=fill*(sky+.11*warm)*intensity*.076;
  if(sharp>.5){
    vec3 scatter=texture2D(halo,uv).rgb;
    col+=scatter*(.067+.071*night)*(.4+.6*transmittance);
  }
  col=max(vec3(0.),col-.0036)+sparkle;
  float vignette=1.-smoothstep(.045,.52,dot(q,q))*(macroShot>.5?.41:.53);
  col*=vignette;
  if(macroShot>.5){
    float z=depth(uv);
    float radius=max(.0,abs(z-lens.x)-.222*lens.z)/max(.068,z);
    float signedRadius=sign(z-lens.x)*clamp(radius*1.43,.0,1.)*lens.y;
    if(lens.w>.5)signedRadius=lens.y*smoothstep(.355,.78,length(q*vec2(pixel.y/pixel.x,1.)));
    gl_FragColor=vec4(min(col,vec3(9.)),.5+.5*signedRadius);
    return;
  }
  gl_FragColor=vec4(develop(col),1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/218.;
}`

export class Optics {
  sheet: T.Mesh
  rimGlass: T.Mesh
  private surfaceFilm: SurfaceFilm
  readonly exterior = new T.Scene()
  private frontView: Port
  private sideView: Port
  private topView: T.Mesh
  walls: T.Mesh<T.BoxGeometry, T.ShaderMaterial>
  private reflectionWalls: T.ShaderMaterial
  private glass = [new Glass(-1), new Glass(1), new Glass(0)]
  key = new T.DirectionalLight(0xfff6dd, 2.13)
  amb = new T.HemisphereLight(0xdbfcff, 0x92a0a5, 1.32)
  fill = new T.DirectionalLight(0xe1fcff, 1.12)
  rim = new T.DirectionalLight(0xa2efff, 0.91)
  target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  private waterField = new WaterField()
  private projection = new PaneProjection()
  private actors?: Animals
  get waterShape() {
    return this.waterField.uniforms.relief
  }
  reflectMap = new T.WebGLRenderTarget(512, 256, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  mirrorCamera = new T.PerspectiveCamera()
  private bloomA = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type: T.HalfFloatType })
  private bloomB = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type: T.HalfFloatType })
  private bloomScene = new T.Scene()
  private filter = {
    frame: { value: this.target.texture },
    stride: { value: new T.Vector2() },
    threshold: { value: 1 },
  }
  private maps: Record<string, T.Texture>
  private uniforms = {
    ...this.waterField.uniforms,
    darkRoom: { value: 0 },
    above: { value: 0 },
    mirrorDepth: { value: this.reflectMap.depthTexture },
    mirrorProj: { value: new T.Vector4() },
    mirrorPlane: { value: new T.Vector2() },
    mirrorInverse: { value: new T.Matrix4() },
    lampCount: { value: 0 },
    lamps: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    directions: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    exterior: { value: 0 },
    black: { value: 0 },
    night: { value: 0 },
    halo: { value: this.bloomB.texture },
    crop: { value: new T.Vector2(1, 1) },
    panorama: { value: null as T.Texture | null },
    backdrop: { value: 0 },
    vista: { value: new T.Vector4() },
    wave: { value: waves() },
    time: { value: 0 },
    drops: { value: Array.from({ length: 12 }, () => new T.Vector4()) },
    ringCount: { value: 0 },
    swell: { value: 0.5 },
    shaft: { value: 0.65 },
    caustics: { value: 0.72 },
    density: { value: 1 },
    inside: { value: 0 },
    frontIOR: { value: 1 },
    sharp: { value: 1 },
    intensity: { value: 1 },
    sourceX: { value: -2 },
    warm: { value: new T.Color() },
    sky: { value: new T.Color() },
    horizon: { value: new T.Color() },
    abyss: { value: new T.Color() },
    pixel: { value: new T.Vector2() },
    eye: { value: new T.Vector3() },
    lens: { value: new T.Vector4() },
    macroShot: { value: 0 },
    inverseVP: { value: new T.Matrix4() },
    fromLight: { value: this.key.shadow.matrix },
    occlusion: { value: null as T.DepthTexture | null },
    mirror: { value: new T.Matrix4() },
    reflection: { value: this.reflectMap.texture },
    depthMap: { value: this.target.depthTexture },
    sceneMap: { value: this.target.texture },
  }
  private output = new T.Scene()
  private quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private lensTarget = v()
  private macroLens = new MacroLens()
  transmission = new TransmittedLight()
  private prevEye = v()
  private prevAim = new T.Quaternion()
  private observedFov = 0
  private lastMirror = -2
  private lastShadow = -2
  glow = 1
  constructor(scene: T.Scene, renderer: T.WebGLRenderer, maps: Record<string, T.Texture>) {
    this.maps = maps
    scene.onBeforeRender = (_r, _scene, camera) => {
      const plane = this.projection.field.value.x
      if (plane <= 0) this.actors?.beginView(camera, plane < 0)
    }
    scene.onAfterRender = () => this.actors?.endView()
    if (!renderer.extensions.has('EXT_color_buffer_float')) {
      for (const target of [this.target, this.reflectMap, this.bloomA, this.bloomB])
        target.texture.type = T.UnsignedByteType
    }
    const shader = (fragmentShader: string, side: T.Side) =>
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        fragmentShader,
        side,
        depthFunc: T.LessDepth,
        vertexShader: `varying vec3 wp;
      void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
      })
    this.waterField.init(this.uniforms, renderer.extensions.has('EXT_color_buffer_float'))
    const surf = shader(surfaceFragment, T.DoubleSide)
    surf.vertexShader = surfaceVertex
    this.sheet = new T.Mesh(new T.PlaneGeometry(EDGE * 2, FRONT - BACK, 268, 120).rotateX(-Math.PI / 2), surf)
    this.sheet.position.set(0, WATER, (FRONT + BACK) / 2)
    this.rimGlass = waterline(this.uniforms)
    this.surfaceFilm = new SurfaceFilm(this.uniforms)
    const fp16 = renderer.extensions.has('EXT_color_buffer_float')
    this.frontView = new Port(false, this.uniforms.relief, fp16)
    this.sideView = new Port(true, this.uniforms.relief, fp16)
    this.topView = this.sheet.clone()
    // Shade the water and walls only after the opaque aquascape has
    // filled depth. At equal depth the foreground still wins.
    this.sheet.renderOrder = 7
    this.exterior.add(this.rimGlass, this.frontView.mesh, this.sideView.mesh, this.topView)
    scene.add(this.surfaceFilm.mesh)
    const walls = new T.BoxGeometry(EDGE * 2, WATER + 0.2, FRONT - BACK, 72, 26, 32)
    // Only the inner faces are seen through the glass. Join the four
    // vertical sides for one draw, omitting the box's top and bottom.
    const indices = walls.getIndex()!.array
    let length = 0
    for (const i of [0, 1, 4, 5]) {
      const { start, count } = walls.groups[i]
      indices.copyWithin(length, start, start + count)
      length += count
    }
    walls.clearGroups()
    walls.setDrawRange(0, length)
    if (fp16) for (const glass of this.glass) glass.target.texture.type = T.HalfFloatType
    const [left, right, front] = this.glass
    Object.assign(this.uniforms, {
      leftMatrix: { value: left.projection },
      rightMatrix: { value: right.projection },
      frontMatrix: { value: front.projection },
      leftDepth: { value: left.target.depthTexture },
      rightDepth: { value: right.target.depthTexture },
      frontDepth: { value: front.target.depthTexture },
      leftPane: { value: left.target.texture },
      rightPane: { value: right.target.texture },
      frontPane: { value: front.target.texture },
    })
    this.walls = new T.Mesh(walls, shader(backgroundFragment, T.BackSide))
    this.walls.renderOrder = 8
    this.reflectionWalls = shader('#define BOUNCE\n' + backgroundFragment, T.BackSide)
    this.walls.position.set(0, WATER * 0.5, (FRONT + BACK) / 2)
    this.fill.position.set(-2, 4, 9)
    this.rim.position.set(1, 5, -6)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    Object.assign(this.key.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 0.1, far: 44 })
    this.key.shadow.camera.updateProjectionMatrix()
    this.key.shadow.normalBias = 0.035
    this.key.shadow.bias = -0.00021
    this.key.shadow.radius = 5.76
    this.key.shadow.intensity = 0.84
    this.key.shadow.autoUpdate = false
    this.key.shadow.needsUpdate = true
    scene.add(this.sheet, this.walls, this.amb, this.key, this.fill, this.rim, this.key.target)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    const final = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: fullVertex,
        fragmentShader: finalFragment,
        depthTest: false,
        depthWrite: false,
      }),
    )
    final.frustumCulled = false
    this.output.add(final)
    const glint = new T.Mesh(
      final.geometry,
      new T.ShaderMaterial({
        uniforms: this.filter,
        vertexShader: fullVertex,
        fragmentShader: bloomFragment,
        depthTest: false,
        depthWrite: false,
      }),
    )
    glint.frustumCulled = false
    this.bloomScene.add(glint)
  }
  resize(w: number, h: number, high: boolean) {
    if (this.target.samples > 0 !== high) this.target.dispose()
    this.target.samples = high ? 4 : 0
    if (this.reflectMap.texture.generateMipmaps !== high) {
      this.reflectMap.dispose()
      this.reflectMap.texture.generateMipmaps = high
      this.reflectMap.texture.minFilter = high ? T.LinearMipmapLinearFilter : T.LinearFilter
    }
    for (const buffer of [this.bloomA, this.bloomB]) buffer.setSize(Math.ceil(w * 0.25), Math.ceil(h * 0.25))
    this.target.setSize(w, h)
    this.uniforms.pixel.value.set(1 / w, 1 / h)
    this.uniforms.sharp.value = +high
    this.waterField.resize(high)
    this.frontView.resize(w, h, high)
    this.sideView.resize(w, h, high)
  }
  reset() {
    for (const pane of this.glass) pane.reset()
    this.lastMirror = -2
    this.transmission.habitat.invalidate()
    this.waterField.reset()
    this.frontView.reset()
    this.sideView.reset()
    this.key.shadow.needsUpdate = true
  }
  light(s: Settings) {
    const u = this.uniforms
    const scheme = palettes[s.palette]
    u.panorama.value = this.maps[s.background] || this.maps.river
    const photo = u.panorama.value.image as HTMLImageElement
    const fit = s.background === 'photo' && photo?.height ? photo.width / (photo.height * 2.74) : 1
    u.crop.value.set(Math.min(1, 1 / fit), Math.min(1, fit))
    u.backdrop.value =
      s.background === 'gradient' ? 0 : s.background === 'black' ? 2 : s.background === 'photo' ? 1 : 3
    switch (s.background) {
      case 'sunken':
        u.vista.value.set(5.6, 0.82, 0.37, 12.8)
        break
      case 'pond':
        u.vista.value.set(3.78, 1.26, 1.15, 12.39)
        break
      case 'temple':
        u.vista.value.set(5.23, 1.73, 0.64, 12.04)
        break
      case 'spring':
        u.vista.value.set(4.2, 0.61, 0.99, 12.8)
        break
      case 'oasis':
        u.vista.value.set(3.48, 2.15, 0.72, 11.7)
        break
      case 'canyon':
        u.vista.value.set(4.17, 2.08, 1.23, 12.2)
        break
      default:
        u.vista.value.set(3.56, 2.28, 0.96, 12.4)
    }
    u.night.value = +(s.lighting === 'moon')
    u.black.value = +(s.background === 'black')
    u.sky.value.setHex(scheme[0])
    u.horizon.value.setHex(scheme[1])
    u.abyss.value.setHex(scheme[2])
    const gain = s.lights ? s.brightness / 100 : 0
    const mult = s.lighting === 'moon' ? 0.63 : 1
    this.glow = gain * mult
    u.intensity.value = (s.darkRoom ? 0 : 0.009) + this.glow
    u.sourceX.value = (s.angle - 50) * 0.159
    u.warm.value.setHex(lights[s.lighting])
    u.shaft.value = u.intensity.value ? s.shafts / 100 : 0
    u.caustics.value = (s.caustics / 100) * Math.min(1, gain)
    u.density.value = 0.11 + s.haze * 0.021
    u.swell.value = s.waves * 0.01
    this.key.color.copy(u.warm.value)
    this.key.position.set(u.sourceX.value * 1.24, 17, 3.12)
    this.key.target.position.set(u.sourceX.value * 0.36, 0, 0)
    this.key.intensity = (s.darkRoom ? 2.84 : 2.47) * this.glow
    this.amb.color.setHex(0xd1efff).lerp(u.sky.value, 0.24).multiply(u.warm.value)
    this.amb.intensity = (s.darkRoom ? 0 : 0.042) + (s.darkRoom ? 0.87 : 1.18) * this.glow
    this.fill.color.setHex(0xd5f6ff).lerp(u.warm.value, 0.51)
    this.fill.intensity = (s.darkRoom ? 0.95 : 1.07) * this.glow
    this.rim.color.copy(u.sky.value)
    this.rim.intensity = (s.darkRoom ? 1.53 : 1.26) * this.glow
  }
  render(
    r: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    life: Life,
    particles: Particles,
    animals: Animals,
    dt: number,
    inside: boolean,
    dry?: T.Group,
  ) {
    const u = this.uniforms,
      time = life.time
    this.actors = animals
    u.time.value = time
    u.ringCount.value = 0
    for (const ring of life.ripples) {
      const age = time - ring.at
      if (age > 1.53 || u.ringCount.value === u.drops.value.length) continue
      u.drops.value[u.ringCount.value++].set(ring.x, ring.z, age, ring.strength)
    }
    u.inside.value = +inside
    if (u.exterior.value && !dry) {
      this.frontView.release()
      this.sideView.release()
    }
    u.exterior.value = Number(!!dry)
    u.darkRoom.value = +life.setup.settings.darkRoom
    camera.updateMatrixWorld()
    u.eye.value.copy(camera.position)
    const subject = life.observing
    if (subject) {
      // Focus closer to the eye than the tail, also on an oblique approach.
      const aim =
        subject.stroke || subject.kind === 'krill' || subject.kind === 'shrimp'
          ? subject.length * 0.19
          : subject.kind === 'turtle'
            ? subject.length * 0.242
            : subject.kind === 'ray' || subject.kind === 'snail'
              ? subject.length * 0.134
              : 0
      this.lensTarget.set(
        -Math.cos(subject.yaw) * Math.cos(subject.pitch),
        Math.sin(subject.pitch),
        Math.sin(subject.yaw) * Math.cos(subject.pitch),
      )
      const depth = -this.lensTarget
        .multiplyScalar(aim)
        .add(subject.pos)
        .applyMatrix4(camera.matrixWorldInverse).z
      u.lens.value.set(
        depth,
        life.setup.settings.blur * 0.01,
        subject.length,
        Number(subject.kind === 'jelly'),
      )
    } else u.lens.value.set(0, 0, 0, 0)
    particles.uniforms.lensPoint.value.copy(u.lens.value)
    u.inverseVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    u.lampCount.value = 0
    for (const lamp of life.setup.items) {
      if (lamp.id !== 'lamp' || !lamp.enabled || !lamp.power || !this.glow) continue
      const k = u.lampCount.value++,
        angle = (lamp.angle * Math.PI) / 180
      u.lamps.value[k].set(
        lamp.x,
        objectY(lamp, life.tank) + 0.43 * lamp.scale,
        lamp.z,
        lamp.power * 0.01 * Math.min(1, this.glow * 2),
      )
      u.directions.value[k].set(Math.sin(angle) * 0.236, 0.9717, Math.cos(angle) * 0.236, lamp.scale)
      if (u.lampCount.value === 6) break
    }
    this.waterField.render(r, life.surface, time, !!u.sharp.value, u.caustics.value > 0, dt, !u.swell.value)
    // Refresh moving silhouettes at a separate rate from the water pass.
    // Use simulation time so pausing leaves the lighting completely still.
    const refresh = this.key.shadow.needsUpdate
    if (
      refresh ||
      time < this.lastShadow ||
      (this.glow > 0 && time - this.lastShadow >= (u.sharp.value ? 0.031 : 0.097))
    ) {
      this.key.shadow.needsUpdate = true
      this.lastShadow = time
    }
    // A virtual eye can lie behind the room wall. Reflect only the wet contents.
    const planar = this.projection.field.value
    planar.set(0, 0)
    if (refresh) {
      this.projection.attach(scene)
      this.projection.attach(particles.reflectedAir)
      this.projection.attach(particles.airScene)
    }
    u.frontIOR.value = inside || dry ? 1 : frontIndex(camera.position.z)
    if (dry) dry.visible = false
    const mainWalls = this.walls.material
    this.walls.material = this.reflectionWalls
    const above = !!dry && camera.position.y > WATER
    const seeSurface =
      !!dry ||
      view
        .setFromProjectionMatrix(
          viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        )
        .intersectsBox(reflectedSurface)
    if (!seeSurface) {
      this.lastMirror = -Infinity
      this.sheet.visible = false
    }
    // When looking through the top, resolve internal side reflections
    // before tracing the refracted view, otherwise the side panes go blank.
    if (above) {
      this.sheet.visible = false
      for (const pane of this.glass) pane.refresh(r, scene, camera, time, !!u.sharp.value, particles)
      this.sheet.visible = true
      this.walls.material = mainWalls
    }
    const flip = +above !== u.above.value
    u.above.value = +above
    if (
      seeSurface &&
      (flip ||
        time - this.lastMirror > (u.sharp.value ? (above || inside ? 0.015 : 0.033) : 0.068) ||
        refresh ||
        camera.position.distanceToSquared(this.prevEye) > (above ? 0.0004 : 0.023) ||
        1 - Math.abs(camera.quaternion.dot(this.prevAim)) > 0.00013 ||
        Math.abs(this.observedFov - camera.fov) > 0.12)
    ) {
      this.observedFov = camera.fov
      this.prevEye.copy(camera.position)
      this.prevAim.copy(camera.quaternion)
      this.lastMirror = time
      const mirror = this.mirrorCamera
      mirror.copy(camera)
      const high = !!u.sharp.value
      if (above) {
        // Virtual eye in air whose ray at the centre matches the ray bent
        // into water. Reproject the actual depths per pixel for local slopes.
        const p = camera.position
        const eta = 1.333
        const mid = (FRONT + BACK) * 0.5
        const gap = Math.sqrt((p.y - WATER) ** 2 * eta ** 2 + (eta ** 2 - 1) * (p.x ** 2 + (p.z - mid) ** 2))
        mirror.position.y = WATER + gap
        mirror.rotation.set(-Math.PI / 2, 0, 0)
        mirror.near = gap - 0.27
        mirror.far = gap + WATER + 1.1
        const ratio = mirror.near / gap
        const side = EDGE + 0.16
        mirror.projectionMatrix.makePerspective(
          (-side - p.x) * ratio,
          (side - p.x) * ratio,
          (p.z - BACK + 0.16) * ratio,
          (p.z - FRONT - 0.16) * ratio,
          mirror.near,
          mirror.far,
        )
        mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
        planar.set(gap, p.y - WATER)
        const pixels = Math.max(1024, Math.min(2112, Math.ceil(this.target.width / 64) * 64))
        this.reflectMap.setSize(high ? pixels : 800, high ? Math.ceil(0.522 * pixels) : 396)
      } else {
        mirror.position.y = WATER * 2 - camera.position.y
        const dir = camera.getWorldDirection(v())
        dir.y = -dir.y
        mirror.up.set(0, 1, 0)
        mirror.lookAt(dir.add(mirror.position))
        // Overscan picks up rays curved in from beyond the visible frame.
        mirror.fov = (2 * Math.atan(1.276 * Math.tan((camera.fov * Math.PI) / 360)) * 180) / Math.PI
        mirror.updateProjectionMatrix()
        const width = high ? (inside ? 1216 : 864) : 576
        this.reflectMap.setSize(width, Math.round(width / Math.max(0.88, camera.aspect)))
      }
      mirror.updateMatrixWorld()
      const proj = mirror.projectionMatrix.elements
      u.mirrorProj.value.set(proj[0], proj[5], proj[8], proj[9])
      u.mirrorPlane.value.copy(planar)
      u.mirror.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
      u.mirrorInverse.value.multiplyMatrices(mirror.matrixWorld, mirror.projectionMatrixInverse)
      this.sheet.visible = false
      r.setRenderTarget(this.reflectMap)
      r.render(scene, mirror)
      particles.renderThroughWater(r, mirror, this.reflectMap.height)
      planar.set(0, 0)
      this.sheet.visible = true
    }
    if (!above)
      for (const pane of this.glass) pane.refresh(r, scene, camera, time, !!u.sharp.value, particles)
    this.walls.material = mainWalls
    if (seeSurface) this.surfaceFilm.update(life.bubbles)
    // The surface shell is seen directly from above. Else it belongs
    // behind the glass, along with the underwater view of the surface.
    const filmParent = above ? this.exterior : scene
    if (this.surfaceFilm.mesh.parent !== filmParent) filmParent.add(this.surfaceFilm.mesh)
    const close =
      !!subject &&
      !dry &&
      u.lens.value.y > 0.0 &&
      u.lens.value.x > 0.04 &&
      u.sharp.value > 0 &&
      this.target.texture.type === T.HalfFloatType
    u.macroShot.value = +close
    if (!close) this.transmission.release()
    if (close) {
      this.walls.material = this.reflectionWalls
      this.transmission.habitat.sample(
        r,
        scene,
        subject,
        time,
        this.sheet,
        animals.group,
        u.sky.value,
        this.glow,
      )
      this.walls.material = mainWalls
      const tag = (subject.uid * 0.618034) % 1
      // A hard shell sees the room but does not transmit the backdrop.
      if (!subject.stroke && !['krill', 'shrimp', 'jelly'].includes(subject.kind)) {
        this.transmission.subject.value = tag
      } else
        this.transmission.capture(r, scene, camera, u.lens.value, tag, this.target.width, this.target.height)
    }
    if (dry) {
      dry.visible = this.rimGlass.visible = true
      this.sheet.visible = !above
      this.topView.visible = above
      this.frontView.render(r, scene, camera.position, particles, time, !!u.sharp.value, planar)
      this.sideView.render(r, scene, camera.position, particles, time, !!u.sharp.value, planar)
      r.setRenderTarget(this.target)
      r.render(this.exterior, camera)
      this.sheet.visible = true
    } else {
      if (u.frontIOR.value > 1) planar.set(FRONT - camera.position.z, u.frontIOR.value)
      r.setRenderTarget(this.target)
      r.render(scene, camera)
    }
    this.transmission.end()
    this.sheet.visible = true
    this.surfaceFilm.mesh.visible = false
    this.rimGlass.visible = false
    if (u.sharp.value) {
      const f = this.filter
      f.frame.value = this.target.texture
      f.stride.value.set(1 / this.bloomA.width, 0)
      f.threshold.value = 1
      r.setRenderTarget(this.bloomA)
      r.render(this.bloomScene, this.quadCam)
      f.frame.value = this.bloomA.texture
      f.stride.value.set(0, 1 / this.bloomA.height)
      f.threshold.value = 0
      r.setRenderTarget(this.bloomB)
      r.render(this.bloomScene, this.quadCam)
    }
    u.occlusion.value = this.key.shadow.map!.depthTexture
    this.macroLens.shutter.expose(r, camera, animals, close ? subject : undefined, this.target, time, dt)
    this.macroLens.begin(r, close, this.target.width, this.target.height)
    r.render(this.output, this.quadCam)
    this.macroLens.end(r)
    // Keep bubbles on the same ray and the same depth as the fish.
    if (!dry) particles.refractBubbles(r, camera, this.target)
    planar.set(0, 0)
  }
}
