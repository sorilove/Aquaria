import * as T from 'three'
import { EDGE, FRONT, BACK, bankHeight, type Tank } from '../world/catalog.ts'
import { carpetRange, type Carpet } from '../world/cuba.ts'

// Small stones are below the resolution of the key light's shadow map.
// Project each rotated ellipsoid onto the bed, integrating the loss of
// diffuse light at its foot. This is generated once when rebuilding a bed.
export class PebbleShade {
  private w = 2048
  private h = 912
  private values = new Uint8Array(this.w * this.h).fill(255)
  readonly texture = new T.DataTexture(this.values, this.w, this.h, T.RedFormat)
  constructor() {
    this.texture.magFilter = T.LinearFilter
    this.texture.minFilter = T.LinearMipmapLinearFilter
    this.texture.generateMipmaps = true
    this.texture.needsUpdate = true
  }
  clear() {
    this.values.fill(255)
    this.texture.needsUpdate = true
  }
  stamp(transform: T.Matrix4) {
    const a = transform.elements
    const scaleX = this.w / (EDGE * 2),
      scaleZ = this.h / (FRONT - BACK)
    const cx = (a[12] + EDGE) * scaleX - 0.5,
      cz = (a[14] - BACK) * scaleZ - 0.5
    const xx = (a[0] ** 2 + a[4] ** 2 + a[8] ** 2) * scaleX ** 2 + 0.52
    const xz = (a[0] * a[2] + a[4] * a[6] + a[8] * a[10]) * scaleX * scaleZ
    const zz = (a[2] ** 2 + a[6] ** 2 + a[10] ** 2) * scaleZ ** 2 + 0.52
    const inv = 1 / (xx * zz - xz * xz)
    const dx = Math.sqrt(xx) * 2.38,
      dz = Math.sqrt(zz) * 2.38
    const top = Math.max(0, Math.floor(cz - dz)),
      bottom = Math.min(this.h - 1, cz + dz)
    const start = Math.max(0, Math.floor(cx - dx)),
      end = Math.min(this.w - 1, cx + dx)
    const opacity = 0.75 * Math.min(1, 0.28 + (xx + zz) * 0.119)
    for (let y = top; y <= bottom; y++) {
      const v = y - cz
      for (let x = start; x <= end; x++) {
        const u = x - cx
        const r2 = (zz * u * u - 2 * xz * u * v + xx * v * v) * inv
        if (r2 > 5.6) continue
        const foot = Math.min(1, 1.63 / (1 + r2 * r2))
        const fade = Math.min(1, (5.6 - r2) * 0.48)
        const j = x + y * this.w
        this.values[j] = Math.max(17, Math.round(this.values[j] * (1 - opacity * foot * fade)))
      }
    }
  }
}

export function groundUniforms(tank: Tank, carpet: Carpet) {
  const map = new T.DataTexture(carpet.heights, carpet.width, carpet.height, T.RedFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  return { bankHeight: { value: bankHeight(tank) }, carpetMap: { value: map } }
}
export type GroundUniforms = ReturnType<typeof groundUniforms>

// Conform the feet and moving shadows to the same substrate as Life.groundAt.
export const bedHeight = `
uniform float bankHeight;
uniform sampler2D carpetMap;
float bedAt(vec2 p){
  float x=p.x,z=p.y;
  vec2 uv=(p-vec2(${-EDGE},${BACK}))/vec2(${2 * EDGE},${FRONT - BACK});
  float carpet=texture2D(carpetMap,uv).r*${carpetRange};
  float dx=abs(x+sin(z*.6))-6.6,dz=z+2.6;
  float bank=exp(-dx*dx/12.-dz*dz/11.);
  float bed=.48+.31*sin(1.17*x-.89*z)+.21*cos(1.83*z+.41*x);
  float crest=cos(7.58*z+1.31*x+1.17*sin(1.84*x+.87*z)+.66*sin(3.1*z-.47*x));
  return carpet+.05+.04*sin(1.4*x+.4*sin(z))*cos(z*1.6)
    +.023*cos(x*3.4+z*.7)+.33*clamp((-z+2.)/7.,0.,1.)
    +bankHeight*bank+.05*cos(x*.6-z*.7)
    +bed*(.042*crest+.018*crest*crest+.019*sin(3.7*x-3.24*z));
}`

// R encodes scan height. G and B store ambient visibility and roughness
// mixed with height to minimise chroma loss when packed as a single WebP.
const substrateHeader = `
varying vec2 bedCoord;
uniform sampler2D bedRelief, dustMap, specks, contact;
uniform vec4 bedGrain;
float bedHash(vec2 p) {
  vec3 a=fract(p.xyx*vec3(.1071,.1137,.1723));
  a+=dot(a,a.zxy+31.71);
  return fract((a.x+a.y)*a.z);
}
float strataNoise(vec2 p) {
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(bedHash(i),bedHash(i+vec2(1,0)),f.x),
     mix(bedHash(i+vec2(0,1)),bedHash(i+vec2(1)),f.x),f.y);
}
// Follow a ray from above the exposed grains down to the first crossing
// of the height field. Use explicit gradients at every step. The contact
// map stays fixed in world space even at a grazing angle.
vec2 grainHit(vec2 uv,vec3 view,vec2 dx,vec2 dy,float area){
  float weight=1.-smoothstep(3.2,18.,area);
  if(weight<.005)return uv;
  vec2 drift=bedGrain.x*weight*view.xy/max(.28,view.z);
  vec2 start=uv+drift*(1.-bedGrain.y);
  vec2 stepUV=drift*.125;
  vec2 probe=start;
  float previous=1.,level=1.;
  for (int i=0;i<=8;i++) {
    float delta=level-textureGrad(bedRelief,probe,dx,dy).r;
    if(delta<=.0)return probe+stepUV*clamp(-delta/max(.0001,previous-delta),0.,1.);
    previous=delta;
    probe-=stepUV;
    level-=.125;
  }
  return uv;
}
`
const mineralLayers = `
  vec2 aUV=vMapUv;
  vec2 dx=dFdx(aUV),dy=dFdy(aUV);
  float footprint=1024.*max(length(dx),length(dy));
  vec3 V=normalize(vViewPosition)*tbn;
  // Two orientations share the same height, colour, normal and occlusion
  // coordinates. Eroded patches expose one bed through the other.
  const mat2 rotateBed=mat2(.8,.6,-.6,.8);
  vec2 bUV=rotateBed*aUV*1.233+vec2(.773,.108);
  vec2 bx=rotateBed*dx*1.233,by=rotateBed*dy*1.233;
  float warp=strataNoise(aUV*.75+8.3);
  float deposit=strataNoise(aUV*1.78+warp)+.29*(strataNoise(7.7*aUV)-.5);
  float patchMix=smoothstep(.31,.68,deposit);
  vec2 uv0=aUV,uv1=bUV;
  if(patchMix<.999)uv0=grainHit(aUV,V,dx,dy,footprint);
  if(patchMix>.001)uv1=grainHit(bUV,vec3(rotateBed*V.xy,V.z),bx,by,footprint*1.233);
  vec3 r0=textureGrad(bedRelief,uv0,dx,dy).rgb;
  vec3 r1=textureGrad(bedRelief,uv1,bx,by).rgb;
  float boundary=patchMix*(1.-patchMix);
  float layer=clamp(patchMix+boundary*4.9*(r1.x-r0.x),0.,1.);
  vec3 reliefData=mix(r0,r1,layer);
  float occlusion=clamp((reliefData.g-.68*reliefData.r)/.32,0.,1.);
  float wear=clamp((reliefData.b-.62*reliefData.r)/.38,0.,1.);
  vec3 mineral=mix(textureGrad(map,uv0,dx,dy).rgb,textureGrad(map,uv1,bx,by).rgb,layer);
  vec3 n0=textureGrad(normalMap,uv0,dx,dy).xyz*2.-1.;
  vec3 n1=textureGrad(normalMap,uv1,bx,by).xyz*2.-1.;
  n1.xy=n1.xy*rotateBed;
  vec3 mapN=mix(n0,n1,layer);
  mapN.xy*=normalScale;
  float mound=(reliefData.x-bedGrain.y)*bedGrain.z;
  float contrast=clamp(.96+mound*.39,.69,1.23);
  float sediment=smoothstep(.31,.87,.71*warp+.37*deposit-.2*mound);
  vec2 micro=vec2(1.98,-2.67)*aUV.x+vec2(2.67,1.98)*aUV.y;
  vec3 grains=texture2D(dustMap,micro).rgb;
  vec3 minerals=texture2D(specks,aUV*1.67+vec2(.392,.71)).rgb;
  float grainLight=dot(grains,vec3(.29,.53,.18));
  float stain=clamp(dot(minerals,vec3(.364,.55,.086))*2.4,0.,1.);
  #ifdef CRUSHED_CORAL
    mineral=mix(vec3(dot(mineral,vec3(.33,.52,.15)))*vec3(1.05,1.,.943),mineral,.18);
    mineral=mix(mineral,grains*vec3(.91,1.,1.17),.33+.24*sediment);
  #else
    mineral=mix(mineral,mix(grains,minerals,.53),.025+.17*sediment);
  #endif
  float shade=texture2D(contact,bedCoord).r;
  float fissure=mix(1.,occlusion,bedGrain.w);
  float mineralTone=mix(.912,1.14,warp)*(.946+.096*stain);
  float fine=clamp(.812+.864*grainLight,.791,1.32);
  mineral*=vec3(shade,mix(.019,1.,shade),mix(.048,1.,shade));
  diffuseColor.rgb*=mineral*mineralTone*fine*fissure*contrast;
  normal=normalize(tbn*mapN);
  roughnessFactor=clamp(.23+.62*wear+.16*(1.-occlusion)+.08*sediment,.43,.94);
`

// Each scan has a different mean height, amplitude and pore density.
const grains = {
  sand: [0.012, 0.686, 1.72, 0.28],
  gravel: [0.028, 0.481, 1.37, 0.39],
  pebbles: [0.045, 0.586, 1.36, 0.38],
  coral: [0.024, 0.253, 1.73, 0.36],
}
export function sedimentMaterial(
  maps: Record<string, T.Texture>,
  floor: keyof typeof grains,
  contact: PebbleShade,
) {
  const material = new T.MeshStandardMaterial({
    map: maps[floor + '_diff'],
    normalMap: maps[floor + '_nor_gl'],
    color: floor === 'coral' ? 0xf6f9ff : 0xfff8ed,
    side: T.DoubleSide,
    vertexColors: true,
  })
  material.normalScale.setScalar(floor === 'sand' ? 0.77 : floor === 'pebbles' ? 1.06 : 0.94)
  if (floor === 'coral') material.defines = { ...material.defines, CRUSHED_CORAL: 1 }
  material.addEventListener('dispose', () => contact.texture.dispose())
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      contact: { value: contact.texture },
      dustMap: { value: maps.sand_diff },
      specks: { value: maps.gravel_diff },
      bedRelief: { value: maps[floor + '_relief'] },
      bedGrain: { value: new T.Vector4().fromArray(grains[floor]) },
    })
    shader.vertexShader =
      'varying vec2 bedCoord;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n bedCoord=(position.xz+vec2(13.7,6.4))/vec2(27.4,12.2);',
      )
    shader.fragmentShader =
      substrateHeader +
      shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace('#include <normal_fragment_maps>', mineralLayers)
  }
  return material
}
