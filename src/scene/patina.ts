import * as T from 'three'
import { rng } from '../world/catalog.ts'
import type { Assets } from './assets.ts'

// Texture coordinates are cut from the same block as the prop. A joint
// between two boards never stretches a complete photo onto a nail or a rim.
// Offsets are per object, stable under placement, scaling and reloading.
const surfaces = {
  granite: ['lichen', 0.57, 0.52, 0.56, 0.79, 0.02, 0xddd5c0, 1.02],
  stone: ['limestone', 0.47, 0.38, 0.49, 0.82, 0.015, 0xbcc9d8, 0.92],
  oak: ['bark', 0.33, 1.51, 1.17, 0.7, 0.016, 0xb07e59, 0.64],
  lacquer: ['bark', 1.38, 0.39, 1.26, 0.52, 0.04, 0xb44221, 0.33],
  brass: ['oxide', 1.17, 1.23, 1.14, 0.42, 0.48, 0xca904d, 0.29],
  iron: ['oxide', 0.94, 1.1, 1.35, 0.55, 0.43, 0x585554, 0.66],
  gold: ['oxide', 1.74, 1.27, 1.45, 0.3, 0.57, 0xffc04e, 0.124],
  rope: ['bark', 0.76, 2.66, 2.83, 0.81, 0, 0xc5ad7c, 0.48],
} as const

type Finish = keyof typeof surfaces

// Gradients in the two directions of each projection are expressed in
// the same local basis before being combined. Transform the resulting
// surface gradient to the camera frame even under a mirrored glass view.
const coating = `
varying vec3 vCut,vGrain;
#ifdef CUT_gold
  varying vec2 vCoin;
#endif
uniform vec3 grainScale, grainStart;
uniform sampler2D rind;
uniform float reliefPower;

vec3 blockSample(sampler2D tex,vec3 p,vec3 w) {
  return texture2D(tex,p.zy).rgb*w.x+
         texture2D(tex,p.xz).rgb*w.y+
         texture2D(tex,p.xy).rgb*w.z;
}
vec3 engraved(vec3 p,vec3 weight,vec3 n,float depth) {
  vec2 a=(texture2D(normalMap,p.zy).rg-.5)*2.;
  vec2 b=(texture2D(normalMap,p.xz).rg-.5)*2.;
  vec2 c=(texture2D(normalMap,p.xy).rg-.5)*2.;
  vec3 slope=vec3(0.,a.y,a.x)*weight.x + vec3(b.x,0.,b.y)*weight.y+vec3(c,0.)*weight.z;
  vec3 Vx=dFdx(-vViewPosition),Vy=dFdy(-vViewPosition);
  vec3 tx=cross(Vy,n),ty=cross(n,Vx);
  float jac=dot(Vx,tx);
  vec3 u=tx*dot(slope,dFdx(vCut))+ty*dot(slope,dFdy(vCut));
  return normalize(n+u*depth*sign(jac)/max(abs(jac),1.e-11));
}
`

const surfaceColour = `
  vec3 pCut = vCut*grainScale+grainStart;
  vec3 wCut = vGrain*vGrain; wCut*=wCut;
  wCut/=max(dot(wCut,vec3(1.)),.0001);
  vec3 baseCut=blockSample(map,pCut,wCut);
  vec2 tide=vec2(vCut.x+.41*vCut.z,vCut.y+.78*vCut.z);
  vec3 film=texture2D(rind,tide*.49+grainStart.zx).rgb;
  float pattern=texture2D(rind,tide*1.71+.028*film.bg).r;
  float moss=smoothstep(.166,.318,.38*pattern+.73*film.g+.063*vGrain.y+.021*sin(vCut.y*5.13));
  vec3 alga=vec3(.33,.55,.18)*film.g*(.66+2.9*pattern);
  float dirt=1.-smoothstep(.02,.54,vCut.y+.74*pattern-.137);
  float coat=0.,oxidation=0.;
  #if defined(CUT_stone) || defined(CUT_granite)
    vec3 grainCut=baseCut;
    #ifdef CUT_stone
      float strata=sin(vCut.y*54.+vCut.z*3.1+2.*sin(vCut.x*3.76+grainStart.y)+pattern*2.6);
      grainCut=vec3(.78,1.04,1.34)*grainCut*(.94+.079*strata);
    #else
      grainCut=1.16*grainCut;
    #endif
    diffuseColor.rgb*=grainCut*(.69+film.r*1.82);
    coat=clamp(.93*moss+.32*dirt,0.,.92);
  #elif defined(CUT_lacquer) || defined(CUT_oak) || defined(CUT_rope)
    float wood=dot(baseCut,vec3(2.11,2.47,.64));
    #ifdef CUT_lacquer
      float chips=smoothstep(.145,.32,film.g*.58+pattern*.23+baseCut.r*.24);
      diffuseColor.rgb=mix(diffuseColor.rgb*(.54+.71*wood),baseCut*vec3(.91,.72,.56),chips);
      coat=.28*moss+.42*dirt;
    #else
      diffuseColor.rgb*=.22+.89*wood;
      coat=.44*moss+.26*dirt;
    #endif
  #else
    float corrosion=smoothstep(.058,.281,baseCut.r-.95*baseCut.b);
    float pit=smoothstep(.064,.31,pattern*.65+film.g*.55-baseCut.b*.25);
    #ifdef CUT_iron
      oxidation=clamp(.72*corrosion+.39*pit-.088,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb*(.48+1.6*film.r),vec3(.30,.087,.021)*(.24+pattern*2.8),oxidation);
      coat=.44*moss+.38*dirt;
    #elif defined(CUT_brass)
      oxidation=clamp(.51*corrosion+.65*pit,0.,1.);
      vec3 copperSalt=mix(vec3(.071,.029,.014),vec3(.045,.21,.136),smoothstep(.07,.31,film.g));
      diffuseColor.rgb=mix(diffuseColor.rgb*(.72+film.g*2.),copperSalt,oxidation);
      coat=moss*.25+dirt*.188;
    #else
      float radius=length(vCoin);
      float aStamp=atan(vCoin.y,vCoin.x+.000001);
      float petal=.289+.156*cos(aStamp*8.);
      float seal=abs(radius-petal);
      float surround=length(vec2(radius-.704,.092*sin(aStamp*10.)));
      float worn=1.-smoothstep(.018,.048,min(min(seal,surround),min(abs(radius-.572),abs(radius-.11))));
      worn*=1.-smoothstep(.025,.147,fwidth(radius));
      oxidation=.27*corrosion+.26*pit+.39*worn;
      diffuseColor.rgb*=(.99+.38*pattern-.71*oxidation)*(.72+.28*smoothstep(.45,.8,radius));
    #endif
  #endif
  diffuseColor.rgb=mix(diffuseColor.rgb,alga,coat)*(.99-.36*dirt);
`

export function aged(art: Assets, finish: Finish, seed: number) {
  const [map, x, y, z, roughness, metalness, color, depth] = surfaces[finish]
  const r = rng(seed * 1549 + 171)
  const m = new T.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    side: T.DoubleSide,
    map: art.maps[map + '_diff'],
    normalMap: art.maps[map + '_nor_gl'],
  })
  m.name = finish
  m.defines = { ['CUT_' + finish]: 1 }
  m.customProgramCacheKey = () => 'etched:' + finish
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      grainScale: { value: new T.Vector3(x, y, z) },
      grainStart: { value: new T.Vector3(r(-3, 3), r(-3, 3), r(-3, 3)) },
      reliefPower: { value: depth },
      rind: { value: art.maps.lichen_diff },
    })
    s.vertexShader =
      `
      varying vec3 vCut,vGrain;
      #ifdef CUT_gold
        varying vec2 vCoin;
      #endif
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vCut=position; vGrain=normal;
      #ifdef CUT_gold
        vCoin=position.xz/.103;
      #endif
      #ifdef USE_INSTANCING
        vCut=(instanceMatrix*vec4(position,1.)).xyz;
        vGrain=mat3(instanceMatrix)*normal;
      #endif
    `,
      )
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', coating + '\nvoid main() {')
      .replace('#include <map_fragment>', surfaceColour)
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor + .24*oxidation+.17*coat+pattern*.26-.056,.19,.97);
      `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
        #include <metalnessmap_fragment>
        metalnessFactor*=1.-clamp(.85*oxidation+.94*coat,0.,1.);
      `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        normal=engraved(pCut,wCut,normal,reliefPower*(.78+pattern+oxidation*.62));
        #ifdef CUT_gold
          normal=normalize(normal+vec3(dFdx(worn),dFdy(worn),0.)*.31);
        #endif
      `,
      )
  }
  return m
}
