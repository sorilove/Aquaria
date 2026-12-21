import type { TransmittedLight } from './lens.ts'
import * as T from 'three'
import { kinds, atlasSize } from '../world/catalog.ts'
import type { Kind } from '../world/catalog.ts'
import { plans } from './fish.ts'
import { lampGLSL } from './lightbar.ts'
import { swimHeader, pose } from './swimShader.ts'

// Longitudinal scale density, platelet reflectance, membrane transmission
// and pigment family. All fish share a single program, including the school.
const scales: Partial<Record<Kind, [number, number, number, number]>> = {
  red: [53, 0.39, 0.82, 1],
  blue: [54, 0.74, 0.76, 1],
  angel: [39, 0.87, 0.9, 2],
  koiAngel: [40, 0.74, 0.87, 2],
  tetra: [37, 1, 1, 3],
  rasbora: [36, 0.9, 0.96, 3],
  rainbow: [42, 0.87, 0.92, 3],
  cory: [25, 0.39, 0.73, 0],
  gold: [56, 0.89, 0.89, 4],
  cap: [53, 0.8, 0.91, 4],
  kohaku: [47, 0.63, 0.96, 5],
  showa: [49, 0.71, 0.92, 5],
  clown: [73, 0.29, 0.52, 6],
  yellow: [84, 0.36, 0.62, 7],
  regal: [78, 0.49, 0.63, 8],
  copper: [54, 0.66, 0.8, 0],
  anthias: [49, 0.69, 0.9, 0],
  chromis: [42, 0.97, 0.93, 3],
  gramma: [63, 0.64, 0.74, 0],
  emperor: [76, 0.57, 0.69, 0],
}

// Pigment and optical density of the pectoral rays. Their membrane
// extends beyond the flank when fanned out. Sampling the body atlas
// across that whole fan would paint it with stripes and transparent gaps.
const pectoral: Partial<Record<Kind, [number, number]>> = {
  red: [0xc9b88c, 0.162],
  blue: [0xc9bc99, 0.162],
  angel: [0xcfc5a8, 0.207],
  koiAngel: [0xe0cfb3, 0.218],
  tetra: [0xcfbb99, 0.202],
  rasbora: [0xd79548, 0.33],
  rainbow: [0xe3bd71, 0.282],
  cory: [0xc5b08d, 0.416],
  gold: [0xdc8e19, 0.397],
  cap: [0xf3ded3, 0.476],
  kohaku: [0xf0decb, 0.427],
  showa: [0xe6d0bd, 0.422],
  clown: [0xe75a0b, 0.945],
  yellow: [0xdfc60c, 0.31],
  regal: [0xe6ad34, 0.395],
  copper: [0xcaba95, 0.271],
  anthias: [0xedaf90, 0.291],
  chromis: [0xbac8c4, 0.264],
  gramma: [0xc288ad, 0.246],
  emperor: [0xc1b3a1, 0.243],
}

const header =
  lampGLSL +
  `
varying vec4 vf,va,vTrait;
varying vec3 vAlong,vDorsal,vLocal;
varying float vCoverage;
uniform vec4 scales,finMark,eyeMark,patternSpace,finTint;
uniform vec3 emitter;
uniform sampler2D throughFin,behindDepth;
uniform highp samplerCube surroundings;
uniform vec4 throughLens;
uniform float focused,baseLayer;
float grain(vec2 p){
  vec3 k=fract(p.xyx*vec3(.1031,.1030,.0973));
  k+=dot(k,k.yzx+33.33);
  return fract((k.x+k.y)*k.z);
}
float pigment(vec2 p){
  vec2 cell=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(grain(cell),grain(cell+vec2(1,0)),f.x),
    mix(grain(cell+vec2(0,1)),grain(cell+1.),f.x),f.y);
}
float peakValue(vec3 c){return max(c.r,max(c.g,c.b));}
float lumin(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
// Diffuse return is integrated over a hemisphere. Sample the coarsest
// mip of each face with smooth, cosine-weighted lobes. Otherwise a bright
// sand bed casts a pixel-sharp horizon across every little scale.
vec3 fillFromTank(vec3 axis){
  vec3 w=axis*axis;
  vec3 dir=mix(vec3(-1.),vec3(1.),step(vec3(0.),axis));
  vec3 x=vec3(dir.x,0.,0.),y=vec3(0.,dir.y,0.),z=vec3(0.,0.,dir.z);
  return (textureLod(surroundings,x,7.).rgb*(w.x+.22)
         +textureLod(surroundings,y,7.).rgb*(w.y+.22)
         +textureLod(surroundings,z,7.).rgb*(w.z+.22)
         +textureLod(surroundings,-x,7.).rgb*.22
         +textureLod(surroundings,-y,7.).rgb*.22
         +textureLod(surroundings,-z,7.).rgb*.22)/2.32;
}
// The mucous film is smooth, the crystalline layer underneath is rough.
// Integrate the reflection in a small cone around the scale normal.
vec3 pearlescent(vec3 v){
  const vec3 d=vec3(.166,.0,.0);
  return (textureLod(surroundings,v,4.31).rgb*2.
        +textureLod(surroundings,v+d,4.35).rgb+textureLod(surroundings,v-d,4.35).rgb
        +textureLod(surroundings,v+d.yxz,4.35).rgb+textureLod(surroundings,v-d.yxz,4.35).rgb
        +textureLod(surroundings,v+d.zyx,4.35).rgb+textureLod(surroundings,v-d.zyx,4.35).rgb)*.125;
}
`

// Keep the atlas registered around the lips, eyes and fin roots. Small
// pigment variations are locked to the skin and can differ on either side.
const readPigment = `
  float tissue=vf.w;
  float seed=vTrait.x;
  float kind=scales.w;
  float glow=vTrait.y;
  bool scaleSkin=abs(tissue)<.1;
  bool eyeCap=abs(tissue+1.)<.1;
  bool streamer=tissue>1.22&&tissue<1.3;
  bool paired=tissue>1.3&&tissue<1.78;
  bool membrane=tissue>.5&&tissue<1.78;
  if(membrane && abs(baseLayer-seed)<.00016)discard;
  float fan=membrane && tissue<1.22 ? vf.z : 0.;
  vec2 local=vLocal.xy;
  float flank=smoothstep(.125,.35,vf.x)*(1.-smoothstep(.84,1.025,vf.x));
  float coatMask=flank*float(scaleSkin)*(1.-smoothstep(.86,.996,abs(va.x)));
  vec2 mm=local+vec2(seed*21.,seed*13.+sign(vLocal.z)*41.);
  float mottling=pigment(mm*24.);
  float patchiness=pigment(mm*6.7);
  if(scaleSkin && vf.x<.11){
    // Let the frontal pattern meet cleanly above the mouth.
    vec2 bridge=vec2(.81*vLocal.z,local.y)+seed*11.;
    float rim=smoothstep(.014,.11,vf.x);
    patchiness=mix(pigment(bridge*19.),patchiness,rim);
    mottling=mix(pigment(bridge*69.),mottling,rim);
  }
  vec2 pattern=vec2(patchiness-.5,pigment(mm*9.+7.)-.5);
  // Vary markings on individual flanks without shifting the eye, the
  // root of a fin or the common outline of a stock of fish.
  vec2 shiftPigment=pattern*.012;
  if(kind==5.){
    vec2 stain=vec2(pigment(mm*4.36+9.1),pigment(mm*5.1+3.78))-.5;
    shiftPigment+=(vec2(.078,.031)*stain+vec2(.029,.012)*pattern)*(1.-smoothstep(.61,.92,abs(va.x)));
  }else if(kind==6. || kind==1.){
    float warp=sin(local.y*13.2+seed*11.1+local.x*7.7);
    shiftPigment.x+=.0083*warp;
  }
  vec2 uvBase=vMapUv+coatMask*shiftPigment*patternSpace.xy;
  // Close up, the pectoral fans leave the flank. Sample the adjacent
  // pigment either side of the insertion to avoid a stationary second fin.
  vec2 arm=finMark.zw-finMark.xy;
  vec2 offset=local-finMark.xy;
  vec2 uvArm=vec2(dot(offset,arm),dot(offset,vec2(-arm.y,arm.x)))/dot(arm,arm);
  float mark=1.-smoothstep(.84,1.13,length((uvArm-vec2(.56,0.))*vec2(1.78,kind==6.?1.52:2.23)));
  mark*=float(scaleSkin)*smoothstep(-.01,.153,uvArm.x);
  vec4 skin=texture2D(map,uvBase);
  if(kind==6. && scaleSkin){
    // A saddle extends forward beneath the detached clownfish fin. Its
    // irregular black margin follows the stripe over the back.
    vec2 px=vec2(vMapUv.x,1.-vMapUv.y)*patternSpace.zw;
    float region=smoothstep(174.,200.,px.x)*(1.-smoothstep(316.,340.,px.x))
               *smoothstep(259.,292.,px.y)*(1.-smoothstep(411.,427.,px.y));
    float cy=px.y-292.;
    float boundary=297.-48.*exp(-cy*cy*.00044)+4.7*(patchiness-.5)+4.2*(mottling-.5)+3.4*(pigment(mm*81.)-.5);
    float x=px.x-boundary;
    float mask=smoothstep(2.4,7.2,x);
    vec3 orange=vec3(.921,.131,.005)*(1.-.54*smoothstep(269.,454.,px.y))*(.89+.24*patchiness);
    vec3 pigment=mix(orange,vec3(.016,.009,.014),smoothstep(-10.,-4.,x));
    pigment=mix(pigment,vec3(.887,.854,.777),mask);
    skin.rgb=mix(skin.rgb,pigment*(.92+.14*mottling),region);
  }else if(mark>.001){
    vec2 perp=vec2(-arm.y,arm.x);
    vec2 shift=vec2(.006*(mottling-.5),0.)-perp*uvArm.y;
    vec4 upper=texture2D(map,uvBase+patternSpace.xy*(shift+perp*.46));
    vec4 lower=texture2D(map,uvBase+patternSpace.xy*(shift-perp*.46));
    vec3 field=mix(upper.rgb,lower.rgb,lower.a*.44);
    if(kind==8.){
      field=vec3(.006,.054,.675)*(.86+.25*mottling);
      field=mix(field,vec3(.006,.006,.012),smoothstep(.07,.121,local.y)*.98);
    }
    float amount=kind==8.?1.:kind==1.?.16:.34;
    skin.rgb=mix(skin.rgb,field,mark*amount*upper.a);
  }
  if(membrane && tissue<1.22){
    // At grazing angles, wide texture footprints include clear water.
    // The volume defines coverage while the pigment determines absorption.
    float amount=skin.a;
    skin.rgb=min(vec3(1.),skin.rgb/max(.38,amount));
    skin.rgb=mix(finTint.rgb*.76,skin.rgb,smoothstep(.0,.24,amount));
    skin.a=.79+.21*amount;
  }
  float thickness=0.,rayInk=0.,tip=0.;
  if(!membrane) skin.a=1.;
  else{
    // Rays diverge from the peduncle and branch near the flexible edge.
    // Their contrast rolls off before an individual ray becomes subpixel.
    float u=paired ? vf.z*14. : (local.x+abs(local.y)*.23)*scales.x*1.28;
    tip=streamer?vf.z:paired?va.w:mix(clamp(abs(vf.y)*6.7,.0,1.),va.x,fan);
    float forks=clamp(tip*1.84-.69,0.,1.);
    float bend=sin(3.47*u+seed*5.+tip*1.7);
    float branching=paired?(.107*bend+.08*tip*tip*sin(u*.94+seed*12.)):.031*bend;
    float rr=6.283185*(u+branching);
    float visible=1.-smoothstep(.16,.92,fwidth(u));
    rayInk=visible*(.68*cos(rr)+.29*forks*cos(rr*2.+.41))*.13;
    if(paired) {
      // Thin rays curve and bifurcate. The membrane between them has
      // less pigment near the free edge than close to the shoulder.
      float branch=1.27*smoothstep(.42,.93,tip);
      float ridge=max(cos(rr+branch),cos(rr-branch));
      float lobes=pow(max(0.,ridge),3.8-.96*bend);
      float mask=smoothstep(.005,.11,min(vf.z,1.-vf.z));
      rayInk=visible*mask*(lobes*(.73+.38*mottling)-.204+.11*bend);
    }else{
      // Blend filtered ray patterns, not their frequencies. The thin
      // membrane then has a continuous density on both sides of the root.
      float radial=atan(va.y,max(.014,local.x-eyeMark.w+.033))*(kind==4.?15.8:12.8);
      float ray=6.283185*(radial+.031*sin(3.47*radial+seed*5.+tip*1.7));
      float coverage=1.-smoothstep(.16,.92,fwidth(radial));
      float stroke=coverage*(.68*cos(ray)+.29*forks*cos(ray*2.+.41))*.56;
      rayInk=mix(rayInk,stroke,fan);
    }
    rayInk*=smoothstep(.0,.24,tip);
    float clear=1.-smoothstep(.032,.38,peakValue(skin.rgb)-min(skin.r,min(skin.g,skin.b)));
    float pigmentDepth=clamp(1.-clear*.84,0.,1.);
    float soft=smoothstep(.03,.64,tip);
    thickness=clamp(.92-.57*soft*scales.z+.21*rayInk+.23*pigmentDepth,.11,1.);
    if(paired){
      float base=1.-smoothstep(.026,.32,tip);
      float wash=smoothstep(.26,1.,tip)*(.119+.091*rayInk);
      if(kind==7.) wash*=.38;
      vec3 pigment=mix(finTint.rgb,vec3(.83,.81,.72),wash);
      pigment*=.86+.16*patchiness+.089*mottling+.25*rayInk;
      skin.rgb=mix(pigment,skin.rgb,.66*base*skin.a);
      float band=smoothstep(.763,.855,tip-.022*rayInk+.061*abs(vf.z-.5));
      if(kind==6.) {
        skin.rgb=mix(vec3(.81,.117,.004)*(.724+.24*mottling+.27*tip),vec3(.008,.007,.012),band);
        skin.rgb*=1.+.117*rayInk;
        skin.rgb=mix(skin.rgb,vec3(.41),.43*smoothstep(.96,1.,tip));
      }
      if(kind==8.) {
        skin.rgb=mix(vec3(.005,.033,.237),vec3(.52,.374,.012),smoothstep(.36,.96,tip));
        skin.rgb*=.69+.23*rayInk;
      }
      // Clear tissue between denser, tapering rays. Seen edge-on, the
      // bunched rays become more opaque through their longer optical path.
      float clearWeb=smoothstep(.03,.58,tip)*(1.-.33*band);
      skin.a=finTint.a*(1.-.22*clearWeb)+.151*(1.-soft)+.27*rayInk+.047*band;
      if(kind==6.)skin.a+=.185*clearWeb;
      if(kind==1.||kind==2.) {
        float spine=smoothstep(.05,.89,rayInk);
        skin.rgb*=1.-.42*spine;
        skin.a+=.154*spine;
      }
      skin.a*=.84+.19*patchiness+.056*mottling;
      skin.a*=1.-.637*smoothstep(.916,1.,tip);
      skin.a*=.71+.29*smoothstep(.0,.16,min(vf.z,1.-vf.z));
      skin.a=max(.062,mix(skin.a,.975,.83*base));
    }else if(streamer) {
      float core=1.-smoothstep(.06,.33,abs(va.y+.22));
      skin.rgb=mix(skin.rgb,vec3(.92,.87,.76),.08+.18*core+.27*tip);
      skin.a=.92-.12*tip+.066*core;
    }else{
      float transmit=mix(.52,kind==4.?.72:1.,fan);
      float thin=soft*transmit*scales.z*(.23+.45*clear);
      skin.a*=clamp(1.-thin+.119*rayInk*soft,.21,1.);
    }
    skin.rgb*=1.+(.093+.067*tip)*rayInk;
  }
  if(eyeCap){
    vec2 gaze=vTrait.zw;
    vec2 iris=vf.yz;
    float radius=length(iris);
    iris-=gaze*(1.-smoothstep(.5,.99,radius));
    vec2 shift=(iris-vf.yz)*va.yz;
    skin=vec4(texture2D(map,vMapUv+shift).rgb,1.);
  }
  float albedo=lumin(skin.rgb);
  // Dark, broken pigment on the dorsal side and a pearly ventral side.
  if(scaleSkin){
    float dorsal=smoothstep(.29,1.,va.x);
    float belly=1.-smoothstep(-1.,-.37,va.x);
    float countershade=1.-.056*belly-.048*dorsal;
    float chroma=.089*(seed-.5)+.11*(mottling-.5);
    float cheek=smoothstep(.043,.095,distance(local,eyeMark.xy));
    float variegated=(patchiness-.45)*.132+(mottling-.5)*.107;
    skin.rgb*=countershade*(1.+variegated*cheek)*vec3(1.+chroma,1.-.37*chroma,1.-chroma);
    skin.rgb+=belly*belly*vec3(.019,.018,.013)*cheek;
    float cheekRim=length((local-eyeMark.xy)/eyeMark.z);
    skin.rgb*=1.-.43*exp(-8.*abs(cheekRim-1.077));
  }
  diffuseColor*=skin;
`

const microstructure = `
  #include <normal_fragment_maps>
  vec3 macroN=normal;
  vec3 along=normalize(vAlong), dorsalAxis=normalize(vDorsal);
  vec3 tangent=normalize(along-macroN*dot(macroN,along)+vec3(.00001));
  vec3 vertical=normalize(dorsalAxis-macroN*dot(macroN,dorsalAxis)+vec3(.00001));
  // Curved, staggered rows. Use skin-space axes so that the ridges roll
  // with a turning body. Density and reflectivity vary by species.
  vec2 uvScale=vec2(local.x-.41*local.y*local.y,
     local.y*(1.+.64*local.x*local.x)+.074*local.x*local.x+.023*local.x+.004*sin(11.7*local.x+seed*7.));
  vec2 tile=uvScale*scales.x*vec2(1.,.849)+pattern*.27+vec2(seed*16.,seed*6.);
  float resolution=1.-smoothstep(.31,1.04,length(fwidth(tile)));
  float strength=resolution*coatMask*(1.-smoothstep(.79,.99,abs(va.x)));
  tile+=.278*vec2(pigment(mm*57.81)-.5,pigment(mm*32.97+29.)-.5);
  float row=floor(tile.y);
  float flakeY=fract(tile.y)-.5;
  float warp=flakeY*flakeY*1.47;
  float axis=tile.x+.5*mod(row,2.)+warp;
  float flakeX=fract(axis)-.5;
  float edge=exp(-26.*abs(flakeX-.358));
  float shade=exp(-17.*abs(flakeX-.473));
  float flake=grain(vec2(floor(axis),row));
  float aspect=grain(vec2(row,14.7+floor(axis)));
  float facet=strength*(1.-smoothstep(.21,.51,abs(flakeY)));
  float overlap=1.-smoothstep(.355,.51,abs(flakeX));
  float lozenge=smoothstep(.0,.22, .5-abs(flakeY)-.26*flakeX*flakeX);
  facet*=lozenge*(.51+.49*overlap);
  facet*=.49+.62*mottling+.21*aspect;
  if(kind==6.)facet*=.76;
  float edgeFilter=facet*(.39+.61*resolution);
  float textureWeight=.5+.5*overlap;
  vec3 view=normalize(vViewPosition);
  // In addition to pigment, each scale carries a shallow curved reflector.
  if(scaleSkin){
    vec2 tilt=vec2(-.084*flakeX+.111*edge-.049*shade, .049*flakeY+.16*flakeY*edge);
    tilt+=vec2(flake-.5,aspect-.5)*.117;
    float pores=pigment(mm*314.)-.5;
    float poresAA=1.-smoothstep(.13,1.09,length(fwidth(mm*314.)));
    tilt*=facet;
    tilt+=vec2(pores,pigment(mm*203.+19.)-.5)*poresAA*.061;
    normal=normalize(macroN+tangent*tilt.x+vertical*tilt.y);
    float freckles=pigment(tile*2.81);
    diffuseColor.rgb*=1.+.083*(freckles-.5)*resolution;
    diffuseColor.rgb*=1.+facet*(.207*edge-.177*shade+.17*(flake-.5)*textureWeight)+.079*pores*poresAA;
  }
  if(membrane) {
    vec3 actual=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition))+vec3(1.e-12));
    normal=normalize(mix(macroN,actual,.47)+tangent*.059*rayInk);
  }
`

const radiance = `
  vec3 worldP=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 worldView=view*mat3(viewMatrix);
  vec3 n=normal*mat3(viewMatrix);
  float nv=clamp(dot(view,normal),0.,1.);
  float rim=pow(1.-nv,3.);
  vec3 reflection=reflect(-worldView,n);
  float drop=lampYZ.x-worldP.y;
  float travel=drop/max(.13,reflection.y);
  vec2 reflectedOnLight=worldP.xz+reflection.xz*travel-vec2(0.,lampYZ.y);
  vec2 away=max(abs(reflectedOnLight)-lampSize*.5,vec2(0.));
  vec2 spread=away/max(1.,travel);
  float reflectedEnergy=smoothstep(.04,.51,reflection.y);
  float filament=exp(-105.*dot(spread,spread))*reflectedEnergy;
  float broad=exp(-7.8*dot(spread,spread))*reflectedEnergy;
  vec3 lamp=emitter*glow;
  vec3 env=mix(vec3(.36,.49,.51),vec3(.59,.84,.98),smoothstep(-.71,.83,reflection.y));
  bool tracked=abs(focused-seed)<.00016;
  vec3 habitat=vec3(0.);
  if(tracked){
    // The crystalline layer sees a broad patch of the aquarium. Use a
    // finer reflection on the corneal surface where the pupil is visible.
    float roughness=eyeCap?.78:membrane?3.26:4.68;
    vec3 seen=textureLod(surroundings,reflection,roughness).rgb;
    habitat=seen/(1.+.59*seen);
  }
  if(scaleSkin || tissue< -4.5){
    float plate=scales.y*(.26+.74*smoothstep(.025,.4,albedo));
    // The platelet stack below a scale is more nearly vertical than the
    // skin. Its orientation varies within a narrow distribution.
    vec3 flakeN=normalize(macroN + tangent*((flake-.5)*.31 + .048)*facet
                          +vertical*((aspect-.5)*.24+.027)*facet);
    vec3 silver=reflect(-view,flakeN)*mat3(viewMatrix);
    vec3 sun=normalize(vec3(-worldP.x*.061,1.,(lampYZ.y-worldP.z)*.13));
    float sparkle=pow(max(.0,dot(silver,sun)),18.);
    float directional=mix(.59,1.27,flake)*facet;
    float facing=dot(view,flakeN);
    float hue=.48+.44*cos(13.4*facing+1.5*seed+1.57*facet*(aspect-.5));
    vec3 nacre=mix(vec3(.59,.87,.95),vec3(1.,.864,.624),hue);
    if(kind==3.)nacre=mix(nacre,vec3(.18,.86,1.),smoothstep(.54,.81,skin.b));
    float shine=sparkle*(.067+directional*(.38+.79*edge));
    // A structural blue stripe shifts toward green at shallow incidence.
    // Keep this local to the cyan scales and out of the red belly.
    if(kind==3.){
      float cyan=smoothstep(.164,.561,skin.b)*smoothstep(.036,.32,skin.g)
                *(1.-smoothstep(.051,.35,skin.r));
      float angle=smoothstep(.28,.91,abs(facing)+.048*flake);
      vec3 tint=mix(vec3(.81,1.294,.79),vec3(.85,.789,1.26),angle);
      outgoingLight*=mix(vec3(1.),tint,cyan);
    }
    float slope=dot(view,vertical);
    float anisotropy=exp(-9.5*pow(abs(slope+.26+.15*(aspect-.5)*facet),2.));
    float pearl=anisotropy*(.19+.59*facet*(.44+.61*flake))*(1.-.82*rim);
    vec3 layer=nacre*plate*(shine+.08*filament+.13*broad);
    // A broad field of grazing reflections on the cover scales. The
    // fine light is filtered well before the individual plates alias.
    vec3 spectral=mix(nacre,normalize(skin.rgb+vec3(.03)),.59);
    layer+=spectral*plate*pearl*(.44+.56*albedo)*(.29+1.05*edge*facet);
    if(tracked){
      vec3 smoothN=macroN*mat3(viewMatrix);
      vec3 reflected=pearlescent(silver);
      vec3 film=reflected/(1.+.47*reflected);
      vec3 waterFilm=mix(film,habitat,.29+.27*rim);
      float spread=.127+.27*facet+.94*edge*edgeFilter;
      outgoingLight+=film*plate*spread*flank*(.63+.37*albedo);
      outgoingLight+=waterFilm*(.034+.194*rim)*(.17+.83*flank);
      vec3 indirect=fillFromTank(smoothN);
      outgoingLight+=sqrt(max(skin.rgb,vec3(0.)))*indirect*.228;
    }
    float cheek=1.-smoothstep(.14,.39,vf.x);
    float pearlCheek=smoothstep(.02,.7,n.y)*pow(1.-nv,1.1)*cheek;
    layer+=nacre*.099*pearlCheek;
    float dark=1.-smoothstep(.012,.16,albedo);
    float mirrorFace=pow(max(0.,dot(n,normalize(vec3(-.23,.31,.92)))),5.);
    float tint=1.-.51*dark;
    // Soft scattered light through the belly and a narrow specular layer.
    vec3 bounce=(.033+.034*mirrorFace)*sqrt(max(vec3(0.),skin.rgb))*env;
    float domeLight=.835+.177*smoothstep(-.49,.11,n.y)+.108*smoothstep(.1,.58,n.y);
    outgoingLight=outgoingLight*(domeLight-.15*rim)+
      lamp*(bounce+layer*flank+env*(.041*rim+.044*filament+.025*broad)*tint);
  }
  if(membrane){
    float back=clamp(dot(n,normalize(vec3(worldP.x*.021,-1.,(worldP.z-lampYZ.y)*.16))),0.,1.);
    vec3 subsurface=(.63*skin.rgb+.37*sqrt(max(skin.rgb,vec3(.0))))*lamp;
    float rib=clamp(.66+.31*rayInk,.14,1.);
    if(paired){
      rib*=.53;
      // A tilted blade presents more tissue along the line of sight.
      float path=1.+.72*(1.-nv)*(1.-nv);
      diffuseColor.a=1.-pow(clamp(1.-diffuseColor.a,.0,1.),path);
    }
    float lightThrough=(.39+.51*back)*(.53+.47*thickness);
    vec3 lit=subsurface*(.55+lightThrough)+env*glow*(.025*rim+.023*tip+.092*filament)*rib;
    outgoingLight=mix(outgoingLight,lit,paired?.83:.41+.26*smoothstep(.0,.28,tip));
    if(tracked && tip>.005) {
      vec2 coord=gl_FragCoord.xy*throughLens.xy;
      float z=textureLod(behindDepth,coord,.0).r;
      float distanceBehind=2./(50.-49.96*z);
      float excess=max(.0,distanceBehind-throughLens.z-.12*throughLens.z);
      float r=throughLens.w*clamp(1.43*excess/distanceBehind,.0,1.);
      float lod=clamp(log2(max(1.,r*.009/throughLens.y)),.0,4.6);
      vec3 backdrop=textureLod(throughFin,coord,lod).rgb;
      float veil=smoothstep(.018,.14,tip)*smoothstep(.017,.18,r);
      float opacity=clamp(diffuseColor.a,0.,1.);
      vec3 filtered=mix(backdrop*.93,outgoingLight,opacity);
      outgoingLight=mix(outgoingLight,filtered,veil);
      diffuseColor.a=mix(opacity,1.,veil);
    }
  }
  // Very thin median fins and the body meet at a rounded insertion.
  // The shared pigment layer spans both meshes. Fade between front-lit
  // scales and transmitted light at the last few millimetres of tissue.
  if(scaleSkin || (membrane && !paired)){
    float blend=scaleSkin?max(smoothstep(.863,.998,abs(va.x)),smoothstep(.962,1.,vf.x))
                         :(1.-fan)*(1.-smoothstep(.0,.051,abs(vf.y)));
    float top=scaleSkin?va.x:clamp(-va.y*21.,-1.,1.);
    vec3 root=lamp*mix(skin.rgb,sqrt(max(skin.rgb,vec3(0.))),.067)*(.86+.105*top);
    root+=env*glow*(.016+.011*broad);
    outgoingLight=mix(outgoingLight,root,blend*.913);
  }
  if(eyeCap){
    vec2 xy=vf.yz;
    float r2=dot(xy,xy);
    float dome=sqrt(max(.0,1.-r2));
    // A pupil lies behind a transparent aqueous cornea. Its displacement
    // follows the viewing ray and the small, independent eye movements.
    vec2 iris=xy-vTrait.zw*(1.-smoothstep(.44,.99,length(xy)));
    iris-=.105*dome*vec2(dot(view,along),dot(view,dorsalAxis));
    float rad=length(iris);
    float angle=atan(iris.y,iris.x);
    float fibre=sin(41.*angle+.7*sin(9.*angle)+2.7*rad)+.58*sin(68.*angle-4.6*rad);
    float resolved=1.-smoothstep(.034,.26,length(fwidth(xy)));
    float pupilR=kind==6.?.561:kind==1.?.49:.508;
    float pupil=1.-smoothstep(pupilR-.042,pupilR+.029,rad);
    float limbus=smoothstep(.82,.99,length(xy));
    float ring=exp(-70.*abs(rad-pupilR-.023));
    vec3 irisPigment=skin.rgb*(.73+.18*fibre*resolved)+vec3(.097,.047,.012)*(1.-limbus);
    if(kind==1.)irisPigment=mix(irisPigment,vec3(.263,.006,.005)*(.79+.137*fibre),.528);
    if(kind==8.)irisPigment*=vec3(.36,.51,.69);
    vec3 inner=mix(irisPigment,vec3(.002,.003,.006),pupil);
    inner+=ring*vec3(.151,.091,.039);
    inner*=1.-.51*limbus;
    float wide=pow(max(0.,reflection.y),3.);
    float spot=pow(max(0.,dot(n,normalize(worldView+vec3(-.28,.8,.52)))),212.);
    float lid=1.-smoothstep(.03,.58,xy.y)*.719;
    vec3 wet=env*(.04*wide+.047*rim+.017*broad)
            +vec3(.86,.96,1.)*(.107*filament+.211*pow(filament,6.)+.786*spot);
    vec2 spill=xy-vec2(.21*dot(view,along)-.219,.234-.098*dot(view,dorsalAxis));
    spill.y*=1.29;
    wet+=vec3(.69,.87,1.)*(.048*exp(-8.46*dot(spill,spill))+.592*exp(-131.*dot(spill,spill)));
    // As the eye rolls toward the camera a miniature image of the
    // surrounding plants and gravel slides across the pupil.
    float glaze=.14+.39*pow(1.-nv,2.);
    vec3 glint=habitat*glaze*(.46+.81*wide);
    // Resolve the luminous strip in the clear part of the cornea.
    vec3 image=diodeBank(reflectedOnLight,.043+travel*.006);
    glint+=lamp*image*.719*reflectedEnergy;
    outgoingLight=inner*lamp*lid+(wet*lamp+glint)*min(1.,dome*2.1);
  }
  if(abs(tissue+4.)<.1)outgoingLight=vec3(.019,.003,.002)*glow;
  diffuseColor.a*=clamp(vCoverage,.075,1.);
  #include <opaque_fragment>
`

export function fishSkin(
  kind: Kind,
  map: T.Texture,
  spine: T.DataTexture,
  light: T.Color,
  film: TransmittedLight,
  flank: Float32Array,
) {
  const p = plans[kind]!
  const [left, , width] = kinds[kind].crop
  const [w, h] = atlasSize(kinds[kind].page)
  const first = p.spine[0],
    last = p.spine.at(-1)!
  const cy = (first[1] + first[2] + last[1] + last[2]) * 0.25
  const x = (u: number) => (u - left) / width - 0.5,
    y = (v: number) => (cy - v) / width
  const [color, density] = pectoral[kind]!
  const { r, g, b } = new T.Color(color)
  const mat = new T.MeshPhongMaterial({
    map,
    // The membrane has two surfaces and a rim. Cull the exit faces
    // before rasterisation, preserving the second physical lobe on a fan.
    side: T.FrontSide,
    vertexColors: true,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.123,
    specular: 0x10181c,
    shininess: 48,
  })
  mat.shadowSide = T.FrontSide
  const viewport = new T.Vector4()
  const fishCone = { value: new T.Vector2() }
  mat.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getCurrentViewport(viewport)
    fishCone.value.x = 1.42 / Math.max(1, viewport.w * Math.abs(camera.projectionMatrix.elements[5]))
  }
  mat.customProgramCacheKey = () => 'aquaria-scale-coat-v3'
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      ...film.uniforms,
      fishCone,
      finWall: { value: flank },
      focused: film.subject,
      spineMap: { value: spine },
      scales: { value: new T.Vector4(...scales[kind]!) },
      finTint: { value: new T.Vector4(r, g, b, density) },
      finMark: { value: new T.Vector4(x(p.fin[0]), y(p.fin[1]), x(p.fin[2]), y(p.fin[3])) },
      eyeMark: { value: new T.Vector4(x(p.eye[0]), y(p.eye[1]), p.eye[2] / width, x(last[0])) },
      patternSpace: { value: new T.Vector4(width / w, width / h, w, h) },
      emitter: { value: light },
    })
    shader.vertexShader =
      swimHeader +
      shader.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n' + pose)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal=finN;')
        .replace('#include <begin_vertex>', 'vec3 transformed=swim;')
    if (!shader.fragmentShader.includes('#include <opaque_fragment>')) {
      // The light sees the physical width. Never inherit the subpixel
      // adjustment of whichever camera last saw this shoal.
      shader.uniforms.fishCone = { value: new T.Vector2() }
      // Three copies the original atlas and alphaTest to custom depth
      // materials. Pectorals sweep over clear parts of that atlas, even
      // though the live membrane has its own pigment. The traced, closed
      // geometry already defines the exact boundary for the shadow.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace('#include <alphatest_fragment>', '')
      return
    }
    shader.fragmentShader =
      header +
      shader.fragmentShader
        .replace('#include <map_fragment>', readPigment)
        .replace('#include <alphatest_fragment>', 'if(diffuseColor.a < (paired ? .058 : alphaTest)) discard;')
        .replace('#include <normal_fragment_maps>', microstructure)
        .replace('#include <opaque_fragment>', radiance)
  }
  return mat
}
