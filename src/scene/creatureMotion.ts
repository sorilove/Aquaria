import { stepCrab } from './animalContact.ts'
import type { Kind } from '../world/catalog.ts'
import { bedHeight } from './bed.ts'
import { marineCode } from './marineMotion.ts'

const common = `
attribute vec4 motion,flex,variation;
mat2 hinge(float angle){
  float c=cos(angle),s=sin(angle);
  return mat2(c,s,-s,c);
}
`

// Keep subpixel whiskers connected. Expand only their camera footprint
// and pay back the extra area as fractional opacity in the colour pass.
const tapered = `
uniform vec2 fishCone;
float preserveTip(inout vec3 p,vec3 n,float radius){
  vec4 eye=modelViewMatrix*instanceMatrix*vec4(p,1.);
  float width=(-eye.z*fishCone.x+fishCone.y)/max(.00001,length(instanceMatrix[0].xyz));
  float r=max(radius,min(.01,width*1.81));
  p+=n*(r-radius);
  return max(.087,radius/r);
}
`
const turtle = `
vec3 pose(vec3 p,inout vec3 n,out float coverage){
  coverage=1.;
  float stroke=motion.x;
  float turn=clamp(motion.y,-1.45,1.45);
  float drive=variation.z;
  float t=flex.x,side=flex.y;
  if(flex.w==6.||flex.w==7.||flex.w==9.){
    if(flex.w==9.)coverage=preserveTip(p,n,.0013);
    // Rotate each section about its own leading edge, then sweep the
    // paddle about the shoulder. The recovery stroke feathers the blade.
    bool rear=flex.w==7.;
    float phase=stroke-.76*t+.087*side*turn;
    float reach=.4+.6*drive;
    float power=sin(phase)+.143*sin(phase*2.-.34);
    float lift=rear?.087*sin(phase-2.64)+.148*side*turn:
                   (.6-.063*side*turn)*reach*power-.093+.086*side*turn;
    float sweep=rear?.048*sin(phase+.93)-.19*side*turn:
                    -.298*cos(phase-.38)*reach+.125*side*turn-.112;
    vec3 pivot=rear?vec3(.211,-.038,side*.099):vec3(-.192,-.039,side*.132);
    float twist=rear?.16*side*turn-.089*cos(phase):
                      smoothstep(.0,.64,t)*(.42*cos(phase)+.093)*reach;
    mat2 roll=hinge(twist), flap=hinge(-side*lift), pull=hinge(-side*sweep);
    p-=pivot;
    p.xy=roll*p.xy; n.xy=roll*n.xy;
    p.yz=flap*p.yz; n.yz=flap*n.yz;
    p.xz=pull*p.xz; n.xz=pull*n.xz;
    p+=pivot;
  }else if(flex.w==8.){
    coverage=preserveTip(p,n,.0016+.036*(1.-t));
    p.z+=t*t*(.012*sin(stroke-.41)-.04*turn);
  }else if(flex.w>=3.||flex.w<0.){
    if(flex.w==5.||flex.w==10.||flex.w<0.){
      float blink=smoothstep(.987,.999,sin(variation.y*1.14+.16*sin(stroke)));
      if(flex.w<0.){
        p.z-=.0098*blink*flex.z;
      }else{
        // The lid rolls across the dome. Its attached edge stays in the
        // socket while the two free edges meet just above the cornea.
        float lip=flex.w==5.?1.:abs(flex.y);
        float upper=sign(flex.y);
        float fold=lip*blink;
        float arch=sin(t*3.1415926);
        float depth=sqrt(max(0.,fold*(2.-fold)));
        p.y-=.0176*arch*fold*upper;
        p.z+=arch*flex.z*(.011*depth+.0044*fold*upper);
        n=normalize(mix(n,vec3(-.36,.25,flex.z),depth*.79));
      }
    }
    float neck=1.-smoothstep(-.408,-.229,p.x);
    mat2 nod=hinge((-.054*cos(stroke*.48)-.097*motion.z)*neck);
    mat2 look=hinge((-.17*turn+.059*sin(stroke*.59))*neck);
    p.x+=.275; p.xy=nod*p.xy; p.xz=look*p.xz; p.x-=.275;
    n.xy=nod*n.xy; n.xz=look*n.xz;
    p.x+=neck*(.009*sin(stroke*.67)-.014*motion.z);
  }
  return p;
}
`

// The bed correction operates along the animal's tilted local up vector.
// A second sample accounts for the XZ component of that correction.
const terrain =
  bedHeight +
  stepCrab +
  `
float seat(vec3 p,float clearance) {
  vec3 w=(instanceMatrix*vec4(p,1.)).xyz;
  vec3 axis=instanceMatrix[1].xyz;
  float base=clearance*length(axis)-w.y;
  float delta=(bedAt(w.xz)+base)/axis.y;
  return clamp((bedAt(w.xz+delta*axis.xz)+base)/axis.y,-.245,.245);
}
`
const walking: Partial<Record<Kind, string>> = {
  crab: `
    vec3 pose(vec3 p,inout vec3 n,out float coverage){
      coverage=1.;
      float link=flex.x,index=flex.y,side=flex.z,phase=motion.x;
      float turn=motion.y;
      bool leg=flex.w==3.||flex.w==10.;
      if(leg){
        if(flex.w==10.){
          float hair=4.*fract(index);
          index=floor(index);
          coverage=preserveTip(p,n,.00032+.0023*(1.-hair));
        }
        vec3 stride=stepCrab(variation.y,variation.z,turn,index,side);
        float lever=smoothstep(.14,4.3,link);
        p+=stride*lever;
        p.y+=.56*stride.y*sin(link*.627);
        p.z+=side*.021*sin(link*.63)*stride.y/.058;
        if(link>1.7){
          float h=p.y;
          p.y=-.13;
          float bed=seat(p,.0008);
          p.y=h+smoothstep(1.7,4.9,link)*bed;
        }
      }else if(flex.w==4.){
        float f=phase*(.67+.093*side)+side*2.13;
        float closing=smoothstep(-.31,.81,sin(1.73*f+.49*sin(f)));
        if(index>0.){
          vec2 base=vec2(.051,.164*side);
          mat2 jaw=hinge(side*(.33-.418*closing));
          p.yz=base+jaw*(p.yz-base);
          n.yz=jaw*n.yz;
        }
        float grasp=motion.z*(.64+.25*side);
        mat2 raise=hinge((-.147*sin(f)-.27*grasp)*smoothstep(.01,1.93,link));
        mat2 tuck=hinge((.076*cos(f*.74)+.36*grasp)*side*smoothstep(.01,1.91,link));
        vec3 pivot=vec3(-.121,-.006,side*.161);
        p-=pivot; p.xy=raise*p.xy;n.xy=raise*n.xy;
        p.xz=tuck*p.xz; n.xz=tuck*n.xz;
        p+=pivot;
      }else if(flex.w==5.||flex.w<0.){
        float scan=phase*(.68+side*.135)+side*1.3;
        p.z+=link*(.011*sin(scan)+.012*turn);
        p.y+=link*.005*cos(scan*1.34);
        p.x+=link*.005*sin(scan+1.3);
      }else if(flex.w==6.){
        coverage=preserveTip(p,n,.00064+.0063*(1.-link));
        float twitch=phase*2.87+side*1.09+index;
        p.y+=link*(.017*sin(twitch)+.004*cos(phase*7.));
        p.z+=link*(.012*side*cos(twitch)+.008*variation.w);
      }else if(flex.w==7.){
        p.z+=link*side*.009*sin(phase*3.67+.9*index+side);
        p.y+=link*.009*cos(phase*3.29+index);
      }
      float body=leg?1.-smoothstep(.01,3.86,link):1.;
      p.y+=body*(.003*cos(phase*.93)+.007*variation.z*cos(12.56637*variation.y));
      return p;
    }
  `,
  snail: `
    vec3 pose(vec3 p,inout vec3 n,out float coverage){
      coverage=1.;
      float t=flex.x, side=flex.z, clock=motion.x;
      if(flex.w==0.||flex.w==1.||flex.w==3.){
        mat2 sway=hinge(.012*sin(clock*.71)+.022*motion.y);
        p.yz=sway*(p.yz+vec2(.086,0.))-vec2(.086,0.);
        n.yz=sway*n.yz;
        return p;
      }
      if(flex.w==7.){
        coverage=preserveTip(p,n,.0012+.012*pow(1.-t,1.73));
        float probe=clock*(1.09-.16*side)-2.46*t+side*.81;
        p.z+=t*(.053*sin(probe)+.055*variation.w+.023*motion.y);
        p.y+=t*(.052*cos(probe*.91)+.023*cos(clock*.62+side));
        p.x+=t*(.039*sin(probe*.78)-.021*cos(clock*.93));
      }else if(flex.w==6.||flex.w<0.){
        p.z+=.004*t*sin(clock*1.4+side);
        p.y+=.005*t*cos(clock+side);
      }
      if(flex.w==5.){
        float rasp=sin(clock*5.8+flex.z*.69);
        p.x-=t*.0054*(1.+rasp);
        p.y+=t*.0036*rasp;
      }
      // Muscle waves pass down the sole, leaving the solid shell intact.
      float wave=variation.y*6.283185+p.x*47.;
      float sole=1.-smoothstep(-.207,-.102,p.y);
      p.z*=1.+sole*(.027*cos(wave)+.016*sin(wave*.46));
      p.x+=sole*.0031*sin(wave);
      p.z+=(1.-smoothstep(-.371,-.057,p.x))*(.034*motion.y+.014*sin(.72*clock));
      float h=p.y;
      p.y=-.218;
      float contact=seat(p,.0);
      p.y=h+contact*(1.-smoothstep(-.2,.061,h))+.003*sole*cos(wave);
      return p;
    }
  `,
  star: `
    vec3 pose(vec3 p,inout vec3 n,out float coverage){
      coverage=1.;
      float span=length(p.xz);
      float tip=smoothstep(.23,.496,span);
      float phase=motion.x-4.1*span+flex.z*2.46;
      float grip=.5+.5*cos(phase);
      float rise=tip*tip*(.001+.022*grip*grip*grip)-.014*pow(tip,8.);
      float swivel=tip*tip*(.024*sin(phase*.762)+.031*motion.y);
      p.xz=hinge(swivel)*p.xz;
      n.xz=hinge(swivel)*n.xz;
      if(flex.w==3.){
        float stroke=variation.y*6.283185+flex.x*39.+flex.z*.48;
        p.x+=.007*flex.y*cos(stroke);
        p.y+=.005*flex.y*max(.0,sin(stroke));
      }
      // Sample the whole footprint, even between the arms. The lower
      // side and the bosses then bend as one continuous skin.
      float h=p.y;
      p.y=-.028;
      p.y+=seat(p,0.)+h+.028+rise;
      n.xz-=.34*tip*grip*n.y*p.xz;
      return p;
    }
  `,
}
export function creatureMotion(k: Kind) {
  if (k === 'ray' || k === 'seahorse')
    return (
      common +
      marineCode(k === 'ray') +
      `
vec3 pose(vec3 p,inout vec3 n,out float coverage){
  return ${k === 'ray' ? 'swimRay' : 'swimHorse'}(p,n,coverage);
}
`
    )
  if (k === 'turtle') return common + tapered + turtle
  return (
    common +
    tapered +
    terrain +
    (walking[k] ??
      `
    vec3 pose(vec3 p,inout vec3 n,out float coverage){coverage=1.;return p;}
  `)
  )
}
