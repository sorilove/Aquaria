// Both shaders are used by the colour, shadow and one-pixel picking passes.
// trim = row, slow time, drive, cross-current
// wave = bend at the shoulder, delayed bend, pulse, load
export const marineHeader = `
// Match the rasterized edge across lighting, shadow and picking programs.
invariant gl_Position;
attribute vec4 trim, wave;
uniform highp sampler2D spineMap;
uniform vec2 fishCone;
float sampleRadius(){
  mat4 frame=modelViewMatrix*instanceMatrix;
  float d=-(frame*vec4(position,1.)).z;
  return clamp((d*fishCone.x+fishCone.y)/max(.0001,length(frame[0].xyz)),0.,.028);
}
`

export const rayMotion = `
vec3 swimRay(vec3 p, inout vec3 n, out float weight) {
  weight=1.;
  float pump=.5+.5*sin(trim.y*4.14+.37*sin(trim.y*2.7));
  if(flex.w==4.){
    float lip=1.-smoothstep(.67,1.,flex.x);
    p.x-=flex.y*lip*.55*pump;
    p.y+=.0028*lip*pump;
  }else if(flex.w==5.||flex.w==6.){
    float open=(.5+.5*sin(trim.y*4.14-flex.y*.37-2.1))*sin(flex.x*3.1415926);
    p.x+=open*(flex.w==5.?.0009:-.0017);
    p.y-=open*(flex.w==5.?.0017:.0024);
  }else if(flex.w==8.){
    p.x+=flex.y*(.001*pump+.0021*motion.z)*sin(flex.x*3.1415926);
  }
  if(flex.w== -1.){
    float radius=max(flex.y,1.29*sampleRadius());
    float scale=radius/flex.y;
    p.yz=vec2(flex.x,0.)+(p.yz-vec2(flex.x,0.))*scale;
    weight=1./scale;
  }
  float side=sign(p.z);
  float bank=wave.x*side;
  float over=clamp(abs(p.z)*2.06,.0,1.);
  float rim=smoothstep(.132,1.,over);
  float thrust=trim.z*(1.+.195*bank);
  // The crest runs aft along the margin. Fast travel changes wavelength
  // and cadence. It does not inflate the entire disc like a bell.
  float k=mix(12.88,8.96,wave.w);
  float ph=motion.x-k*p.x-1.39*over+.83*bank+.24*side*trim.w;
  float height=.098*rim*thrust;
  float swell=(sin(ph)+.113*sin(2.*ph-.36));
  float camber=height*swell;
  float lift=(.013*trim.z+.035*bank-.014*side*trim.w)*rim;
  p.y+=camber+lift;
  p.z-=side*rim*thrust*.018*swell*swell;
  float slope=height*(cos(ph)+.226*cos(2.*ph-.36));
  n.x+=k*slope*n.y;
  n.z-=side*(4.14*camber+3.58*lift-2.86*slope)*n.y;
  // A ray trails its whip without rowing with it. Use distance along
  // the centreline so the two stripes follow the bend of the tail.
  float t=clamp((p.x-.313)*1.37,0.,1.);
  float rear=t*t*(1.64-.64*t);
  float trail=mix(wave.x,wave.y,t);
  float sway=.025*sin(trim.y*1.84-2.9*t)+.058*trim.w+.305*trail;
  p.z+=rear*sway;
  p.y+=rear*(.019*sin(2.15*trim.y-2.17*t)+.018*trim.z-.044*(1.-trim.z));
  p.x-=rear*.88*sway*sway;
  return p;
}
`

export const horseMotion = `
vec3 swimHorse(vec3 p, inout vec3 n, out float weight) {
  weight=1.;
  float ph=motion.x;
  if(flex.w<=0.){
    // A seahorse can look in two directions at once. Each eye turns in
    // its own socket, independently of the slow feeding nod.
    if(flex.w< -8.5){
      float side=flex.z;
      float scan=trim.y*(1.83+.47*side)+side*1.57;
      vec3 pivot=vec3(-.142,.349,.054*side);
      float theta=.285*tanh(sin(scan)*2.)+.25*wave.x;
      float phi=.19*sin(scan*.79);
      mat2 pan=mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
      mat2 tilt=mat2(cos(phi),sin(phi),-sin(phi),cos(phi));
      p-=pivot;
      p.xz=pan*p.xz; n.xz=pan*n.xz;
      p.yz=tilt*p.yz; n.yz=tilt*n.yz;
      p+=pivot;
    }else if(flex.w== -3.){
      p.z+=.0028*flex.z*sin(trim.y*8.47);
    }
    float head=(1.-smoothstep(-.136,.038,p.x))*smoothstep(.143,.251,p.y);
    float nod=head*(.051*sin(trim.y*1.62)+.132*motion.z);
    mat2 tilt=mat2(cos(nod),sin(nod),-sin(nod),cos(nod));
    vec2 base=vec2(-.044,.368);
    p.xy=base+tilt*(p.xy-base);
    n.xy=tilt*n.xy;
  }
  if(flex.w>1.5){
    // Thin paired fins behind the operculum steer independently.
    float side=flex.w>2.5?-1.:1.;
    float t=flex.y;
    float spin=wave.z+1.13*side-1.68*flex.z-.41*t;
    float swing=side*wave.x-.4*side*trim.w;
    float open=clamp(.41+.43*trim.z+.21*swing,.12,1.14);
    vec2 spread=vec2(-open*.041*cos(spin),open*.029*sin(spin)+.009*swing);
    vec2 reach=normalize(vec2(.064,.089)+spread);
    float thickness=.0049-.0029*t;
    float radius=max(thickness,1.23*sampleRadius());
    vec2 across=vec2(reach.y,-reach.x);
    vec2 push=spread*t+across*radius*flex.x;
    p.x-=.003*flex.x;
    p.xz+=push*vec2(1.,side);
    p.y+=t*.013*sin(spin+1.13);
    n=normalize(vec3(across.x*flex.x, .1*(.5-flex.z), side*across.y*flex.x)+.05*n);
    weight=thickness/radius;
  } else if(flex.w>.5){
    // Very fast, short dorsal waves run down the back. Integrate a small
    // recording interval instead of sampling a full-amplitude fast edge
    // at one instant. The root stays entirely inside the back.
    float t=flex.y;
    float fast=ph-10.84*flex.z-1.61*t;
    float amp=.009+.018*trim.z;
    float swept=amp*wave.y*sin(fast);
    float skew=t*wave.y*.73*cos(fast);
    vec3 membrane=normalize(vec3(-swept*7.,-skew,1.));
    float width=.004-.00145*t;
    float radius=max(width,1.44*sampleRadius());
    p.z=t*(swept+.027*trim.w+.019*wave.x);
    p+=membrane*(radius*flex.x);
    weight=width/radius;
    p.x-=t*t*amp*(.085+.063*cos(fast*2.));
    n=normalize(.084*n+membrane*flex.x);
  } else if(flex.w==0.&&flex.x>=.5){
    float id=clamp((flex.x-.5)*26.,0.,13.);
    ivec2 index=ivec2(int(min(12.,floor(id))),int(trim.x+.5));
    vec4 section=mix(texelFetch(spineMap,index,0),texelFetch(spineMap,index+ivec2(1,0),0),id-float(index.x));
    vec2 axis=normalize(section.zw);
    mat2 basis=mat2(axis.x,axis.y,-axis.y,axis.x);
    p.xy=section.xy+basis*(p.xy-flex.yz);
    n.xy=basis*n.xy;
    float t=smoothstep(.5,.99,flex.x);
    p.z+=t*(.018*sin(trim.y*2.4-4.*t)+.067*wave.x+.042*trim.w);
  }
  return p;
}
`

export function marineCode(ray: boolean) {
  return marineHeader + (ray ? rayMotion : horseMotion)
}
