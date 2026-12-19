import { crabToes } from './crab.ts'

export const stepCrab = `
  vec3 stepCrab(float phase,float effort,float turn,float leg,float side){
    float t=fract(phase+.461*leg+.25*side);
    float swing=clamp((t-.617)/.383,0.,1.);
    float lift=sin(swing*3.1415927);
    float push=min(t,.617)-.617*smoothstep(.0,1.,swing)-.3085;
    float arc=clamp(turn,-1.65,1.65)*push;
    return vec3(-.052*arc*side,.058*lift*lift*min(1.,3.4*effort),.174*push+.027*(leg-1.5)*arc);
  }
`
export const animalContact =
  stepCrab +
  `
  float floorShadow(vec2 uv,vec3 data){
    vec2 p=(uv-.5)*vec2(1.24,-1.24);
    float soft=dot(p,p);
    if(data.g< -4.5){
      float shade=.89*exp(-soft*28.);
      const vec2 foot[4]=vec2[4](${crabToes.map(([x, , z]) => 'vec2(' + x + ',' + z + ')').join(',')});
      for(int i=0;i<4;i++) for(int j=-1;j<=1;j+=2){
        vec3 offset=stepCrab(-data.g-5.,data.r,data.b,float(i),float(j));
        vec2 end=foot[i]*vec2(1.,float(j))+offset.xz;
        vec2 d=p-end;
        vec2 leg=p-end*clamp(dot(p,end)/dot(end,end),.38,1.);
        float blob=exp(-dot(d,d)*3274.)*.88+.24*exp(-dot(leg,leg)*319.);
        shade+=blob*exp(-offset.y*46.);
      }
      return min(shade,.94);
    }
    if(data.g< -3.5) {
      float d=dot(p*vec2(1.,2.6),p*vec2(1.,2.6));
      return .91*(1.-smoothstep(.092,.387,d));
    }
    // A single circular patch leaves the spaces between the arms dark.
    float angle=atan(p.y,-p.x+.00001);
    float delta=mod(angle+.62831853,1.25663706)-.62831853;
    float d=length(p);
    float ahead=d*cos(delta),side=abs(d*sin(delta));
    float t=clamp((ahead-.13)/.36,.0,1.);
    float width=.091*sqrt(1.-t)*(1.-.47*t);
    float arm=1.-smoothstep(width-.046,width+.071,side);
    float disc=1.-smoothstep(.083,.195,d);
    return (.92-.32*t)*max(arm,disc)*(1.-smoothstep(.391,.52,d));
  }
`
