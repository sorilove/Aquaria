import * as T from 'three'
import type { GroundUniforms } from './bed.ts'
import type { Kind } from '../world/catalog.ts'
import type { TransmittedLight } from './lens.ts'
import { lampGLSL } from './lightbar.ts'
import { creatureMotion } from './creatureMotion.ts'
import { markings } from './markings.ts'

const varying = `
  varying vec3 rest;
  varying vec4 part;
  varying vec4 individual;
`
const pigment = `
  uniform samplerCube surroundings;
  uniform float focused,baseLayer;
  uniform vec3 emitter;
  float blot(vec3 p){
    p=fract(p*vec3(.1081,.11369,.13787));
    p+=dot(p,p.yzx+31.32);
    return fract((p.x+p.y)*p.z);
  }
  float mottling(vec3 pos){
    vec3 a=floor(pos),w=fract(pos);
    w=w*w*(3.-2.*w);
    vec2 A=vec2(blot(a),blot(a+vec3(1,0,0)));
    vec2 B=vec2(blot(a+vec3(0,1,0)),blot(a+vec3(1,1,0)));
    vec2 C=vec2(blot(a+vec3(0,0,1)),blot(a+vec3(1,0,1)));
    vec2 D=vec2(blot(a+vec3(0,1,1)),blot(a+vec3(1,1,1)));
    vec2 pair=mix(mix(A,B,w.y),mix(C,D,w.y),w.z);
    return mix(pair.x,pair.y,w.x);
  }
  float stripe(float x){return exp(-x*x);}
  float linework(float x,float r){
    float pixel=max(.00001,.56*fwidth(x));
    return (1.-smoothstep(r-pixel,r+pixel,abs(x)))*min(1.,r/pixel);
  }
  float threads(float x){
    return mix(.26,pow(.5+.5*cos(x),4.),1.-smoothstep(1.,4.8,fwidth(x)));
  }
  // Local slope from adjacent projected positions. Sampling undeformed
  // coordinates keeps growth marks fixed to the moving arm or shell.
  vec3 relief(vec3 n,vec3 pos,float h){
    vec3 a=dFdx(pos),b=dFdy(pos);
    vec3 u=cross(b,n),v=cross(n,a);
    float d=dot(a,u);
    vec3 g=(u*dFdx(h)+v*dFdy(h))/max(.00000001,abs(d));
    return normalize(n-sign(d)*g*min(1.,.61/max(.00001,length(g))));
  }
`
const begin = `
  float seed=individual.x, lightLevel=individual.y;
  if(abs(baseLayer-seed)<.00016)discard;
  bool tracked=abs(focused-seed)<.00016;
  bool eye=part.w< -8.5;
  vec3 p=rest, local=p+vec3(seed*3.17,seed*2.87,seed*8.74);
  vec3 tint=diffuseColor.rgb;
  vec2 uv=vMapUv;
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float detail=1.-smoothstep(.0011,.009,footprint);
  float fleck=mix(.5,mottling(local*224.),detail);
  float grain=mix(.5,mottling(local*478.),1.-smoothstep(.00094,.0034,footprint));
  float cloud=mottling(local*43.);
  float height=0.,rough=.58,wet=.47,wrap=.028;
  float tone=dot(tint,vec3(.26,.65,.09));
  if(eye){
    vec2 q=uv*2.-1.;
    float radius=length(q);
    float angle=atan(q.y,q.x+.00001);
    float rim=smoothstep(.78,.984,radius);
    float fringe=threads(47.*angle+radius*8.)+.57*threads(99.*angle-9.*radius);
    float lens=length(q*vec2(1.,1.11));
    vec3 iris=vec3(.196,.089,.021);
    float pupil=.618;
`
const finishEye = `
    float band=smoothstep(pupil-.016,pupil+.034,lens);
    iris*=.65+fringe*.61+.46*stripe((radius-.566)*15.);
    tint=mix(vec3(.0011,.0018,.0024),iris,band*(1.-rim));
    rough=.028; wet=1.; wrap=.0;
  }else{
`
const finish = `
    tint*=vec3(.932+.118*seed,.96+.067*seed,1.038-.078*seed);
    tint*=1.+.136*(fleck-.5)+.164*(grain-.5);
    height+=.000295*(grain-.5)+.00041*(fleck-.5);
  }
  diffuseColor.rgb=max(vec3(.0),tint);
  diffuseColor.a*=individual.z;
`
const wetCoat = `
  vec3 incident=normalize(vViewPosition);
  float facing=clamp(dot(normal,incident),0.,1.);
  float edge=pow(1.-facing,3.7);
  vec3 dir=reflect(-incident,normal)*mat3(viewMatrix);
  vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
  float travel=(lampYZ.x-world.y)/max(.094,dir.y);
  vec2 onLamp=world.xz+dir.xz*travel-vec2(0.,lampYZ.y);
  vec2 delta=max(vec2(0.),abs(onLamp)-.5*lampSize)/max(1.,travel);
  float upper=smoothstep(.04,.44,dir.y);
  float sharp=upper*exp(-dot(delta,delta)*mix(1127.,52.,rough));
  float broad=upper*exp(-dot(delta,delta)*9.4);
  vec3 env=mix(vec3(.096,.085,.061),vec3(.36,.51,.61),smoothstep(-.67,.84,dir.y))*lightLevel;
  if(tracked){
    vec3 reflected=textureLod(surroundings,dir,.58+rough*5.24).rgb;
    env=mix(env,reflected/(1.+.49*reflected),.86);
  }
  vec3 lamp=emitter*lightLevel;
  vec3 linear=diodeBank(onLamp,.013+rough*.25);
  vec3 film=lamp*(linear*upper*(1.-.68*rough)+sharp*(.16-.11*rough)+broad*.031);
  float skin=wet*(.039+.197*edge);
  outgoingLight*=eye?.81:1.018;
  outgoingLight+=env*skin+film*wet*(eye?2.45:.55+.79*edge);
  outgoingLight+=tint*lamp*(wrap*(1.28-facing)+.045);
  if(eye){
    vec3 n=normal*mat3(viewMatrix);
    vec3 axis=normalize(vec3(-.48,.8,.44)+incident*mat3(viewMatrix));
    outgoingLight+=lamp*(1.65*pow(max(.0,dot(axis,n)),161.));
    outgoingLight+=lamp*vec3(.82,.93,1.)*(.051*smoothstep(.09,.83,n.y)
      +.083*exp(-22.*dot(delta,delta))*upper);
  }
  #include <opaque_fragment>
`

export function animalSkin(
  k: Kind,
  map: T.Texture,
  spine: T.Texture,
  ground: GroundUniforms,
  light: T.Color,
  film: TransmittedLight,
) {
  const mat = new T.MeshPhongMaterial({
    color: 0xffffff,
    map,
    side: T.DoubleSide,
    vertexColors: true,
    transparent: true,
    depthWrite: true,
    specular: 0x0e1013,
    shininess: 65,
    alphaTest: 0.023,
  })
  mat.forceSinglePass = true
  const cone = { value: new T.Vector2() },
    viewport = new T.Vector4()
  mat.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getCurrentViewport(viewport)
    cone.value.x = 1.42 / Math.max(1, viewport.w * Math.abs(camera.projectionMatrix.elements[5]))
  }
  mat.customProgramCacheKey = () => 'animal-' + k
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      spineMap: { value: spine },
      fishCone: cone,
      ...ground,
    })
    shader.vertexShader =
      varying +
      creatureMotion(k) +
      shader.vertexShader
        .replace(
          'void main() {',
          `void main() {
        vec3 normalNow=normal;
        float coverage;
        vec3 bent=pose(position,normalNow,coverage);
        rest=position; part=flex;
        individual=vec4(variation.x,motion.w,coverage,length(instanceMatrix[0].xyz));
      `,
        )
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=normalNow;')
        .replace('#include <begin_vertex>', 'vec3 transformed=bent;')
    if (!shader.fragmentShader.includes('#include <opaque_fragment>')) {
      shader.uniforms.fishCone = { value: new T.Vector2() }
      return
    }
    Object.assign(shader.uniforms, { ...film.uniforms, focused: film.subject, emitter: { value: light } })
    const pattern = markings[k]!
    shader.fragmentShader =
      varying +
      lampGLSL +
      pigment +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        if(part.w> -8.5&&(vMapUv.x>0.||vMapUv.y>0.))
           diffuseColor.rgb*=texture2D(map,vMapUv).rgb;
      `,
        )
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n' + begin + (pattern.iris ?? '') + finishEye + pattern.skin + finish,
        )
        .replace(
          '#include <normal_fragment_maps>',
          'normal=relief(normal,-vViewPosition,height*individual.w);',
        )
        .replace('#include <opaque_fragment>', wetCoat)
  }
  return mat
}
