import { boneCount } from '../world/swimming.ts'
import { flankGrid } from './fish.ts'

// The spine holds points in rest-length order. Moving the centre and the
// tangent together transports every cross-section, including eyes and gills.
export const deformFish = `
uniform highp sampler2D spineMap;
uniform vec4 finWall[${flankGrid.count}];
attribute vec4 flex, anatomy;
attribute vec3 finSupport;
uniform vec2 fishCone;
float opticalWeight;
// Width of a camera sample in local body lengths. Preserve integrated
// opacity when the diameter of a projected filament falls below a sample.
float rayRadius(){
  mat4 frame=modelViewMatrix;
  #ifdef USE_INSTANCING
    frame=frame*instanceMatrix;
  #endif
  float dist=-(frame*vec4(position,1.)).z;
  return clamp((dist*fishCone.x+fishCone.y)/max(.0001,length(frame[0].xyz)),0.,.026);
}
vec4 boneAt(float x,float row){
  float at = clamp(x+.5,0.,1.)*${boneCount - 1}.;
  ivec2 ij = ivec2(int(min(${boneCount - 2}.,floor(at))),int(row+.5));
  vec4 bone = mix(texelFetch(spineMap,ij,0),texelFetch(spineMap,ij+ivec2(1,0),0),at-float(ij.x));
  bone.zw=normalize(bone.zw);
  return bone;
}
vec4 finPose(float row,int slot){
  return texelFetch(spineMap,ivec2(${boneCount}+slot,int(row+.5)),0);
}
mat2 turn2(float a){
  float s=sin(a), c=cos(a);
  return mat2(c,s,-s,c);
}
// Interpolate the body envelope from the same ribs as the opaque mesh.
// The index is a longitudinal offset from this species' own shoulder.
float cheekAt(vec2 p){
  float along=clamp(${flankGrid.lead}.+p.x/${flankGrid.stride},0.,${flankGrid.count - 1}.);
  int j=min(${flankGrid.count - 2},int(along));
  vec4 rib=mix(finWall[j],finWall[j+1],along-float(j));
  float v=clamp((p.y-rib.x)/max(.001,rib.y),-1.,1.);
  return (rib.z-rib.w*v)*sqrt(max(.0,1.-v*v));
}
vec3 bendFish(vec4 motion,vec4 gait,vec4 steering,vec3 rudder,out vec3 finN,out vec4 bone){
  float ph=motion.x;
  float drive=gait.x;
  float inhale=.5+.5*sin(gait.y);
  float brake=gait.w;
  float side=sign(flex.y);
  float fin=flex.w;
  float tail=flex.x;
  finN=normal;
  vec3 swim=position;
  vec3 rolledRim=vec3(0.);
  opticalWeight=1.;
  float radius=fin>.5 ? rayRadius() : .0;
  float rigid=0.;
  if(abs(finSupport.z)>.00001 && !(fin<1.22 && abs(anatomy.z)>.0)){
    float thick=abs(finSupport.z);
    float delta=max(.0,radius-thick);
    float attachment=fin>1.3 ? smoothstep(.0,.29,anatomy.w) :
                     smoothstep(.0,.026,abs(flex.y)+anatomy.x);
    swim.xy+=finSupport.xy*delta*attachment;
    swim.z+=sign(finSupport.z)*delta*attachment;
    opticalWeight=1.-.49*length(finSupport.xy)*delta/max(thick,radius);
  }
  if(fin< -2.5 && fin> -4.5){
    swim.y-=flex.z*(.0026*inhale+.0087*motion.z);
    swim.x-=(.00083*inhale+.006*motion.z)*(1.-smoothstep(.51,.93,anatomy.w));
  }else if(fin< -4.5){
    float open=.5+.5*sin(gait.y-2.12);
    swim.z+=flex.z*(.0013+.0058*open);
    swim.x+=abs(flex.z)*.0037*open;
  }else if(fin>1.72){
    float t=flex.z;
    float wave=ph*.91-3.6*t;
    float draw=gait.y+side-1.51*t;
    vec3 axis=vec3(finSupport.x,-abs(flex.y),finSupport.y);
    vec3 tangent=normalize(axis+vec3(.017*(sin(draw)-1.51*t*cos(draw))-.005*motion.z,
      .0,side*.0093*t*(2.*sin(wave)-3.6*t*cos(wave))));
    axis=normalize(axis);
    vec3 spin=cross(axis,tangent);
    vec3 offset=anatomy.xyz;
    vec3 swept=cross(spin,offset);
    vec3 radial=offset+swept+cross(spin,swept)/(1.+dot(axis,tangent));
    float scale=max(1.,1.06*radius/max(.0001,anatomy.w));
    swim+=radial*scale-offset;
    finN=normalize(radial);
    opticalWeight=1./scale;
    swim.z+=side*t*t*.0093*sin(wave);
    swim.x+=t*(.017*sin(draw)-.005*motion.z);
  }else if(fin>1.3){
    // Integrate the stroke from the shoulder out to each ray. The animal
    // controls left and right separately. Leading rays catch the water
    // before the flexible edge follows and the blade turns edge-on to return.
    vec4 pair=finPose(steering.x,0);
    vec4 shape=finPose(steering.x,1);
    float span=anatomy.w;
    float ray=flex.z-.5;
    float pivot=side*mix(tanh(motion.y*.74),rudder.x,.78);
    float outer=max(.0,-pivot);
    float inner=max(.0,side*rudder.y);
    float catchUp=clamp(side*rudder.z,-1.,1.);
    float early=max(.0,pivot-inner);
    float effort=side>0.?pair.y:pair.z;
    float soft=shape.y;
    float clock=gait.z+pair.x*side-.92*outer+.62*inner;
    float beat=clock-(.46+.58*soft)*span;
    // Propagate a bend outwards. The tip is still moving back at the
    // moment the base reverses. Rays lag progressively across the fan.
    float strokePhase=beat-(.21+.23*soft)*ray;
    float pull=sin(strokePhase-.27*cos(strokePhase));
    float recover=cos(beat+.16);
    float baseline=pair.w+.401*outer-.238*early-.115*max(.0,pivot)+.071*inner;
    float stroke=(.386+.072*shape.z)*effort*(1.-.41*outer-.31*early)+.088*inner;
    float fan=clamp(baseline+stroke*(pull+.081*cos(2.*strokePhase))+.115*catchUp,.094,1.43);
    vec3 joint=vec3(anatomy.x+anatomy.z,anatomy.y,position.z-finSupport.z);
    vec3 local=swim-joint;
    float layer=finSupport.z+sign(finSupport.z)*max(0.,radius-abs(finSupport.z))*smoothstep(.0,.29,span);
    local.z-=layer;
    // Feather about the length of the fin itself. The ray lengths stay
    // fixed as the membrane bunches on the return and opens under load.
    float sweep=smoothstep(.0,.31,span);
    float reach=length(local.xy);
    float rake=-shape.w*ray*sweep;
    float fold=smoothstep(-.48,.92,recover)*min(1.,effort*1.15);
    float feather=.113*brake+shape.x*effort*recover+.127*outer-.161*inner+.095*catchUp;
    vec2 axis=turn2(feather*sweep-rake)*local.xy;
    float roll=sweep*(.124*pull+(.65+.29*soft)*fold+.13*effort*ray);
    float angle=rake*(1.-.43*fold);
    float blade=sin(angle);
    vec2 normalAxis=vec2(-axis.y,axis.x)/max(.00001,reach);
    local.xy=axis*cos(angle)+normalAxis*reach*blade*cos(roll);
    local.z=side*reach*blade*sin(roll);
    float cup=(1.-4.*ray*ray)*effort;
    local.z+=side*span*reach*(.052*soft*effort*sin(beat+2.36*ray)+.11*cup*recover);
    local.y+=reach*sweep*(.031*recover+.066*pivot-.048*outer);
    mat2 yaw=turn2(side*fan);
    local.xz=yaw*local.xz;
    vec3 across=vec3(-normalAxis*sin(roll),side*cos(roll));
    across.xz=yaw*across.xz;
    finN=normalize(across+vec3(.0,ray*.16+.091*recover,.0))*sign(finSupport.z)*side;
    swim=joint+local;
    // Let a folded membrane slide over the ribs instead of cutting through
    // them. Resolve the mid-surface once, then restore the two skins about
    // its normal. Leave the insertion sunk into the shoulder.
    float wall=cheekAt(vec2(local.x+anatomy.z,swim.y));
    float off=wall+.007-side*swim.z;
    swim.z+=side*(.5*(off+sqrt(off*off+.000024)))*smoothstep(.0,.15,span);
    rolledRim=across*(side*layer);
    rigid=smoothstep(.27,.91,fan);
  }else if(fin>1.22){
    // Transport an elliptical cross-section normal to the deformed
    // filament. Horizontal slices collapse where a taper sweeps back.
    float t=flex.z;
    vec4 current=finPose(steering.x,2);
    vec4 web=finPose(steering.x,3);
    float wave=web.y-4.24*t+.57*side;
    float amp=.033+.026*web.z;
    float drift=.087*drive+.016*brake+.027*sin(wave);
    float slide=.36+.128*side;
    float flare=current.x-3.1*t;
    vec3 bend=vec3(drift,drift*slide+.009*cos(1.17*wave)+.045*current.w,
                   amp*sin(wave+.73)+.009*side*cos(flare)+.131*current.z+.12*web.w);
    float dx=-.027*4.24*cos(wave);
    vec3 rate=vec3(dx,dx*slide+.009*1.17*4.24*sin(1.17*wave),
                   -amp*4.24*cos(wave+.73)+.009*side*3.1*sin(flare));
    vec3 tangent=vec3(anatomy.z,-anatomy.w,side*.031)+2.*t*bend+t*t*rate;
    vec3 a=normalize(vec3(-tangent.y,tangent.x,0.));
    vec3 b=normalize(cross(tangent,a));
    vec3 centre=vec3(anatomy.x,position.y,side*(.012+.031*t));
    vec2 spread=position.xz-centre.xz;
    vec2 ring=vec2(abs(anatomy.y),sqrt(max(.0,1.-anatomy.y*anatomy.y)));
    vec2 wide=max(abs(spread),ring*radius)*sign(spread);
    swim=centre+t*t*bend+a*wide.x+b*wide.y;
    opticalWeight=length(spread)/max(.0001,length(wide));
    finN=normalize(a*spread.x+b*spread.y);
  }else if(fin>.5){
    // The same surface continues behind the last vertebra. Bring in
    // caudal lag gradually along the fan, leaving the free dorsal and
    // anal margins free to flex above and below the narrow attachment.
    float fan=flex.z;
    float len=abs(flex.y);
    vec4 current=finPose(steering.x,2);
    vec4 web=finPose(steering.x,3);
    // A travelling ripple moves aft, with an offset between the upper
    // and lower membranes. Multiply by distance from the shared rib.
    float w=current.x-11.8*tail-len*5.4+side*.93;
    float edge=smoothstep(.0,.108,len);
    float trim=1.-smoothstep(.0,.43,abs(tail-.83));
    float check=trim*rudder.z*edge;
    float wave=sin(w)+.21*cos(1.73*w+side);
    float falloff=1./(1.+.94*len);
    float tension=(.026+.131*current.y)*falloff;
    float load=.139*current.z+.158*check+.042*rudder.y;
    float flutter=len*(tension*wave+load);
    // Transport the section of a long sail with the surface. Its two
    // skins otherwise slip alongside one another when the travelling
    // wave is steep. Remove the original rim before rotating it, so the
    // cross-section travels on the very same bone on either side.
    float sail=smoothstep(.094,.228,len)*(1.-fan);
    if(sail>.0 && abs(finSupport.z)>.0 && abs(anatomy.z)<.00001){
      float rate=tension*(cos(w)-.3633*sin(1.73*w+side));
      vec2 slope=vec2(-15.6*len*rate,side*(5.4*len*rate-falloff*tension*wave-load));
      vec3 axis=normalize(vec3(-slope,1.));
      vec3 spin=vec3(-axis.y,axis.x,0.);
      float thick=abs(finSupport.z);
      vec3 original=vec3(finSupport.xy*max(.0,radius-thick),sign(finSupport.z)*max(thick,radius));
      float r=max(thick,1.18*radius);
      vec3 section=vec3(finSupport.xy*max(.0,r-thick),sign(finSupport.z)*r);
      vec3 sweep=cross(spin,section);
      rolledRim=sail*(section+sweep+cross(spin,sweep)/(1.+axis.z));
      swim-=sail*original;
      finN=normalize(mix(finN,axis*sign(finSupport.z),sail));
      opticalWeight*=mix(1.,max(radius,thick)/r,sail);
    }
    swim.z+=(1.-fan)*flutter;
    swim.y-=(1.-fan)*flex.y*(.073*drive-.081*brake+(.012+.031*current.y)*cos(w)-.064*abs(check));
    swim.x+=(1.-fan)*len*(.057*drive+.036*current.y*sin(w*.86)-.014*abs(check));
    float d=anatomy.x;
    float fold=d*d*fan;
    float twin=anatomy.z;
    #ifdef USE_INSTANCING
      // The first copy of a fork is always the distant one. Exchange
      // the two lobes as a unit, leaving the common base in place.
      // The velocity pass still evaluates both physical lobes directly.
      if(abs(twin)>.0001){
        vec4 hinge=boneAt(.31,steering.x);
        mat4 frame=modelViewMatrix*instanceMatrix;
        vec3 lateral=mat3(frame)*vec3(-hinge.w,0.,hinge.z);
        if(dot(frame[3].xyz,lateral)>0.){
          swim.z-=2.*anatomy.w;
          twin=-twin;
          finN.xy=-finN.xy;
        }
      }
    #endif
    // The peduncle can stop pushing while water is still drawing the
    // trailing web aft. Both lobes share the base and get different tip
    // lags as the beam spreads. A current also bends a resting tail.
    float lobes=abs(twin);
    float lag=ph-4.31-d*(1.51+.57*lobes)-abs(anatomy.y)*3.21;
    float slack=web.y-1.9*d-3.1*anatomy.y+.58*twin;
    float stream=web.x*(sin(lag)+.18*sin(1.94*lag+1.22));
    float floatWave=web.z*(sin(slack)+.29*cos(1.71*slack-1.1));
    float trail=.82*rudder.y+.39*rudder.z+.68*web.w;
    float flare=brake+.26*abs(trail);
    float curl=(.013+.018*lobes)*stream+(.009+.017*lobes)*floatWave
             +(.018+.017*lobes)*(trail+.78*rudder.z+.54*current.z);
    float branchFlare=.016*web.x*sin(lag+1.4*twin)+.043*flare+.013*floatWave;
    swim.z+=fold*(curl+twin*branchFlare);
    swim.y+=anatomy.y*fold*(flare*.161-.105*web.x+.048*stream+.066*floatWave)
           +fold*(.007+.014*lobes)*(web.x*cos(lag-1.5)+web.z*cos(slack-.83)+current.w-.43*lobes*web.z);
    swim.x-=fold*((.007+.015*lobes)*(.49+.35*web.x*cos(lag)+.26*web.z*cos(slack))+1.6*curl*curl);
    if(abs(twin)>.0001 && abs(finSupport.z)>.0){
      // A flared lobe is a curved shell. Offsetting its two skins in Z
      // makes them tangent in a steep view. Rotate the cross-section onto
      // the local normal of the swept fan (lift proportional to branch^1.36).
      float branch=clamp((d-7./34.)*(34./27.),.0,1.);
      float dx=3.574*abs(anatomy.w)/max(.07,d-7./34.);
      float dy=.445*pow(branch,1.36)*sin(3.+8.22*anatomy.y);
      vec3 across=normalize(vec3(-twin*vec2(dx,dy),1.));
      float stepId=max(0.,floor(length(finSupport.xy)+.5)-1.);
      float cs=cos(stepId*.62831853);
      vec2 path=finSupport.xy/(1.+stepId);
      vec3 tangent=vec3(path,dot(twin*vec2(dx,dy),path));
      tangent*=inversesqrt(max(1.e-6,dot(tangent,tangent)));
      float section=abs(finSupport.z)/cs;
      float r=max(section,min(.016,radius*1.42));
      float f=smoothstep(.0,.39,branch);
      vec3 roundEdge=cs*sign(finSupport.z)*across+sin(stepId*.62831853)*tangent;
      // The two skins must be carried by the exact same vertebra. Looking
      // up a bone after adding the rolled edge pinches the inside of a turn
      // to a cusp whenever the bend radius approaches the lobe separation.
      rolledRim=mix(vec3(0.,0.,sign(finSupport.z)*max(section,radius)),r*roundEdge,f);
      swim.z-=finSupport.z;
      opticalWeight*=mix(1.,sqrt(section/r),f);
    }
    finN.xz=turn2(mix(-(.03+.13*current.y)*edge*cos(w),d*(.163*stream+.171*trail+.134*floatWave),fan))*finN.xz;
  }
  // The cheek, cornea and lip rims travel on the same breathing head.
  swim.z*=1.+.021*sin(gait.y-.58)*exp(-115.*(tail-.31)*(tail-.31));
  swim.x-=.005*motion.z*(1.-smoothstep(.01,.21,tail));
  float attachment=mix(swim.x,anatomy.x+anatomy.z,rigid);
  bone=boneAt(attachment,steering.x);
  mat2 basis=mat2(bone.z,bone.w,-bone.w,bone.z);
  swim.xz=bone.xy+basis*vec2(swim.x-clamp(attachment,-.5,.5),swim.z);
  finN.xz=basis*finN.xz;
  // During ascent and descent the tail trails the change in pitch.
  float flexion=max(0.,position.x+.23);
  swim.y+=clamp(steering.y,-1.,1.)*flexion*flexion*.149;
  finN.xy=turn2(clamp(steering.y,-1.,1.)*flexion*.298)*finN.xy;
  rolledRim.xz=basis*rolledRim.xz;
  return swim+rolledRim;
}
`

export const swimHeader =
  deformFish +
  `
attribute vec4 motion, gait, steering;
attribute vec4 variation;
varying vec4 vf, va;
varying vec3 vLocal;
varying vec4 vTrait;
varying vec3 vAlong;
varying vec3 vDorsal;
varying float vCoverage;
`

// Evaluate exactly the same shape for colour, shadow, and shutter motion.
export const pose = `
  vec3 finN;
  vec4 bone;
  vec3 swim=bendFish(motion,gait,steering,variation.yzw,finN,bone);
  vf=flex;
  va=anatomy;
  vLocal=position;
  vCoverage=opticalWeight;
  vTrait=vec4(variation.x,motion.w,steering.zw);
  mat3 localView=mat3(modelViewMatrix)*mat3(instanceMatrix);
  vAlong=normalize(localView*vec3(bone.z,0.,bone.w));
  vDorsal=normalize(localView*vec3(0.,1.,0.));
`
