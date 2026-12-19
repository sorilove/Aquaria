// The mesh, the reflection in the surface and the view through Snell's
// window use the same emitter dimensions and colour temperature.
export const lightBar = { y: 11.62, z: -1.89, width: 22.45, depth: 1.04 }
export const lampGLSL = `
const vec2 lampSize=vec2(${lightBar.width},${lightBar.depth});
const vec2 lampYZ=vec2(${lightBar.y},${lightBar.z});
// Analytically filter each lens as its footprint grows. At grazing angles
// a row can be subpixel across the fixture yet resolved along its length.
vec3 diodeBank(vec2 uv,float frost){
  vec2 pitch=vec2(.247,.331);
  vec2 pixel=max(vec2(.001),fwidth(uv)+frost);
  vec2 col=uv/pitch;
  vec2 cell=fract(col+.5)-.5;
  vec2 width=pixel/pitch;
  vec2 var=vec2(.027,.014)+width*width/12.;
  vec2 kernel=exp(-.5*cell*cell/var)*sqrt(vec2(.027,.014)/var);
  vec2 fade=smoothstep(.29,.93,width);
  kernel=mix(kernel,vec2(.411,.297),fade);
  vec2 d=abs(uv)-lampSize*.5;
  vec2 edge=1.-smoothstep(-.32*pixel,.012+.46*pixel,d);
  float cup=kernel.x*kernel.y;
  float centre=1.-smoothstep(.06,.094,abs(uv.y));
  centre=mix(centre,.157,fade.y);
  float tube=exp(-pow(abs(cell.y)*4.92,2.));
  tube=mix(tube,.36,fade.y);
  float edgeMetal=exp(-pow(abs(abs(uv.y)-.481)/(.009+.46*pixel.y),2.));
  float trim=edgeMetal*(1.-smoothstep(.02,.18,pixel.y));
  float rhythm=cos(2.094395*floor(col.x+.5))*(1.-fade.x);
  vec3 tint=vec3(1.,.982,.928);
  tint+=vec3(-.17,.021,.25)*(.5+.45*rhythm-.43*centre);
  vec3 diode=tint*cup*(1.27+.51*centre+.078*rhythm);
  vec3 cover=vec3(.91,.978,1.)*(.033+.083*tube+.122*centre+.16*trim);
  return edge.x*edge.y*(cover+diode);
}
`
