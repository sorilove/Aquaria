import { flatProjection } from './planeLens.ts'
// Project one ray into the depth camera. A ray we see through the surface
// and a reflected ray under it use the same intersection routine. Units
// agree with the positions of the 3D models, not a fixed pixel offset.
export const traceWater =
  flatProjection +
  `
uniform vec4 mirrorProj;

uniform float sharp;
vec2 imagePoint(vec4 p){
  return throughWindow(p,mirrorPlane,mirrorProj).xy*(.5/max(.0001,p.w))+.5;
}
float paneExit(vec3 waterDir){
  vec3 safe=mix(vec3(-.00001),vec3(.00001),step(vec3(0.),waterDir));
  vec3 t0=(vec3(-13.699,-.15,-6.399)-wp)/(waterDir+safe);
  vec3 t1=(vec3(13.699,10.162,5.799)-wp)/(waterDir+safe);
  vec3 farSide=max(t0,t1);
  return clamp(min(farSide.x,min(farSide.y,farSide.z)),.013,29.);
}
float referenceDepth(vec4 q){
  return 2.*textureLod(mirrorDepth,imagePoint(q),0.).r-1.;
}
vec2 findIntersection(vec3 direction, out vec3 hit){
  vec4 start=mirror*vec4(wp,1.);
  vec4 delta=mirror*vec4(direction,0.);
  float limit=paneExit(direction);
  vec4 end=start+limit*delta;
  vec2 origin=imagePoint(start);
  vec2 travel=(imagePoint(end)-origin)*vec2(textureSize(mirrorDepth,0));
  float pixels=length(travel);
  float lo=0.,hi=limit;
  float stride=0.;
  // Early out on collinear rays. Long projected offsets need more samples
  // to distinguish a fin close to the viewer from the gravel behind it.
  if(pixels>.37 && end.w>.0){
    int n=int(clamp(ceil(pixels*.28),2.,sharp>.5?18.:6.));
    for(int i=1;i<=18;i++){
      if(i>n)break;
      // Perspective-correct distance steps along the projected line.
      float u=float(i)/float(n);
      float distanceAlong=limit*u*start.w/max(.0001,mix(end.w,start.w,u));
      vec4 q=start+distanceAlong*delta;
      if(q.z>=referenceDepth(q)*q.w){
        lo=stride;
        hi=distanceAlong;
        break;
      }
      stride=distanceAlong;
    }
    if(stride>=limit-.001)lo=limit*.993;
    for(int j=0;j<5;j++){
      float mid=.5*(lo+hi);
      vec4 q=start+delta*mid;
      if(q.z>=referenceDepth(q)*q.w)hi=mid;
      else lo=mid;
    }
  }
  vec4 best=start+hi*delta;
  float z=referenceDepth(best);
  float dz=delta.z-z*delta.w;
  float t=abs(dz)>.0000002?(z*start.w-start.z)/dz:hi;
  vec2 st=imagePoint(start+clamp(t,.0,limit)*delta);
  // On a silhouette an occluded part of the second view may be absent.
  // Keep that uncertainty local to the crossing, never stretch it to the border.
  vec2 rough=imagePoint(best);
  float jump=length((rough-st)*vec2(textureSize(mirrorDepth,0)));
  st=mix(st,rough,smoothstep(.79,2.63,jump));
  vec2 edge=min(st,1.-st);
  st=mix(clamp(origin,.002,.998),st,smoothstep(-.051,.008,min(edge.x,edge.y)));
  st=clamp(st,.001,.999);
  hit=fetchPoint(st);
  return st;
}`

export const filmFresnel = `
float fresnel(float cosI,float eta){
  float c=clamp(cosI,0.,1.);
  float h=1.-eta*eta*(1.-c*c);
  if(h<=.0)return 1.;
  float k=sqrt(h);
  float s=(eta*c-k)/(eta*c+k);
  float p=(c-eta*k)/(c+eta*k);
  return .5*(s*s+p*p);
}
// Incoherent average through two polished surfaces; the intervening
// low-iron glass slightly attenuates light on each round trip.
float plateReflection(float c,float fromIndex,float toIndex){
  const float glass=1.515;
  float internal=sqrt(max(.0,1.-(1.-c*c)*pow(fromIndex/glass,2.)));
  float a=fresnel(c,fromIndex/glass), b=fresnel(internal,glass/toIndex);
  return min(1.,a+(1.-a)*(1.-a)*b/max(.0001,1.-a*b));
}
`
