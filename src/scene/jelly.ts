import * as T from 'three'
import { rng } from '../world/catalog.ts'
import { Surface, tau } from './geometry.ts'
import type { V3 } from './geometry.ts'

// The bell, marginal tentacles and four oral arms are independent surfaces.
// flex = [bell radius, distance along the arm, angle, tissue type].
export function moonJelly(s: Surface) {
  const r = rng(8129)
  const white = new T.Color(1, 1, 1)
  // Fine, irregular tentacles grow from the scalloped margin.
  for (let i = 0; i < 112; i++) {
    const a = ((i + r(-0.33, 0.33)) * tau) / 112
    const reach = 0.102 + r() ** 2 * 0.204
    const rad = 0.466 + 0.007 * Math.sin(32 * a)
    const curve = r(-0.061, 0.024)
    const x = Math.cos(a),
      z = Math.sin(a)
    s.grid(3, 9, (u, t) => {
      const d = rad + t * curve - 0.044 * t * t
      const side = 0.011 * Math.sin(41 * a + t * 5.6) * t
      const w = 0.00188 * (1.09 - t)
      s.vertex(
        x * d - z * side + w * Math.cos(u * tau),
        0.006 - reach * t + 0.008 * Math.sin(32 * a),
        z * d + x * side + w * Math.sin(u * tau),
        u,
        t,
        white,
        [1, t, a, 1],
      )
    })
  }
  for (let j = 0; j < 4; j++) {
    const a = j * tau * 0.25 + 0.29,
      x = Math.cos(a),
      z = Math.sin(a),
      h = r(0.656, 0.83)
    // Soft pleats are cut into the two sides of each ribbon. The middle
    // is a continuous seam, both edges are free to roll in the current.
    s.grid(14, 74, (u, t) => {
      const wave = a + t * 6 + 0.67 * Math.sin(t * 7 + a)
      const w = (u - 0.5) * 0.193 * (0.51 + 0.45 * Math.sin(Math.PI * t)) * Math.min(1, (1 - t) * 7) ** 0.61
      const f = t * 53 + u * 5.8 + Math.sin(t * 26 + a) * 1.04
      const edge = Math.sin(f) * w
      const d = 0.052 + 0.057 * t + 0.045 * Math.sin(wave)
      const angle = a + 2.68 * t + Math.sin(t * 6.1) * 0.36
      const forward = w * 0.91,
        across = 0.47 * edge
      s.vertex(
        x * d + Math.sin(angle) * forward + across * Math.cos(angle),
        0.157 - h * t + 0.31 * w * Math.cos(f),
        z * d + Math.cos(angle) * forward - across * Math.sin(angle),
        u,
        t,
        white,
        [0.28, t, a, 2],
      )
    })
    // Horseshoe-shaped organs visible through the central disc.
    const loop: V3[] = []
    for (let i = 0; i <= 34; i++) {
      const ang = (i / 34 - 0.5) * 5.27
      const radius = 0.126 + 0.059 * Math.cos(ang)
      const width = 0.056 * Math.sin(ang)
      loop.push([radius * x - width * z, 0.196 - 0.038 * Math.cos(ang), radius * z + width * x])
    }
    s.tube(loop, [0.005, 0.018, 0.025, 0.019, 0.005], white, 35, 8, 1, undefined, 0.14, (t) => [
      0.25,
      t * 0.041,
      a,
      3,
    ])
  }
  // A nearly flat, translucent inner surface cups the gastric cavity.
  s.grid(80, 12, (u, t) => {
    const a = u * tau,
      rad = t * 0.446
    s.vertex(rad * Math.cos(a), 0.154 * (1 - t * t), rad * Math.sin(a), u, t, white, [t, 0, a, 4])
  })
  s.grid(144, 33, (u, t) => {
    const a = tau * u,
      b = t * 1.727
    const scallop = Math.cos(32 * a) + 0.38 * Math.cos(8 * a)
    const rad = (0.468 + 0.006 * scallop * t * t) * Math.sin(b)
    s.vertex(
      Math.cos(a) * rad,
      0.045 + 0.218 * Math.cos(b) + 0.009 * Math.sin(32 * a) * t ** 4,
      Math.sin(a) * rad,
      u,
      t,
      white,
      [t, 0, a, 0],
    )
  })
}

export function jellyMaterial() {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 flex,motion;
      attribute float variation;
      varying vec4 part;
      varying vec2 tex;
      varying float hue,glow,rim,pulse;
      void main(){
        part=flex; tex=uv;
        hue=variation; glow=motion.w;
        float t=flex.x,arm=flex.y,a=flex.z;
        float phase=motion.x+1.1-.62*t-2.3*arm;
        float squeeze=pow(.5+.5*sin(phase),2.3);
        pulse=squeeze;
        vec3 p=position;
        p.xz*=1.06-squeeze*(.072+.212*t*t);
        p.y+=.072*squeeze*(1.-1.71*t);
        p.y+=.008*sin(8.*a+phase)*t*t;
        if(arm>.0){
          float swirl=phase*.65+1.24*a-3.64*arm;
          p.xz+=arm*vec2(.049*sin(swirl)-.096*cos(phase*.52),.047*cos(swirl)+.059*sin(phase*.73));
          p.xz*=1.+.157*arm*sin(phase*1.13);
          p.y+=arm*.039*cos(phase*1.31);
        }
        vec4 view=modelViewMatrix*instanceMatrix*vec4(p,1.);
        vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
        rim=pow(1.-abs(dot(n,normalize(-view.xyz))),2.);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      varying vec4 part;
      varying vec2 tex;
      varying float hue,glow,rim,pulse;
      float fine(float x,float width){
        float w=fwidth(x)*.5+.001;
        return (1.-smoothstep(width-w,width+w,abs(x)))*min(1.,width/w);
      }
      void main(){
        float t=part.x,a=part.z;
        float jitter=sin(a*13.+4.*t)+.61*sin(a*51.+13.*t);
        float ring=fine(t-.953,.018);
        float spokes=fine(sin(8.*a+.6*t+.103*jitter),.054);
        float fork=fine(sin(16.*a+.5*sin(t*11.+a*8.)+.091*jitter),.095);
        float film=.5+.5*sin(172.*a+7.*t+sin(16.*t));
        vec3 dye=mix(vec3(.063,.46,1.25),vec3(.74,.168,1.17),hue*.81);
        vec3 net=mix(vec3(.24,1.28,1.73),vec3(1.65,.67,1.51),hue);
        vec3 color;
        float alpha;
        if(part.w<.5){
          float cap=1.-smoothstep(.18,.7,t);
          float radial=(spokes*.8+fork*.34*smoothstep(.34,.63,t))*smoothstep(.14,.35,t);
          float lobe=smoothstep(.74,.94,t);
          float veil=(lobe*.74+rim*.78+radial*.79+ring)*(.92+.24*film);
          color=dye*(.72+.73*rim)+net*(veil+.17*cap);
          alpha=.091+.085*cap+.38*veil+rim*.39+.037*pulse;
        } else if(part.w<1.5){
          color=net*1.17;
          alpha=(1.-tex.y)*(.59+.27*sin(a*62.));
        } else if(part.w<2.5){
          float fold=abs(2.*tex.x-1.);
          float lace=.54+.46*sin(tex.y*83.+sin(tex.x*7.)+a);
          color=mix(dye,net,.37+.32*fold)+vec3(.27,.159,.17)*lace;
          alpha=(.17+.44*pow(fold,3.)+.27*rim+.11*lace)*(1.-.47*tex.y);
        } else if(part.w<3.5) {
          color=net*1.22+vec3(.53,.168,.25);
          alpha=.68-rim*.26;
        } else {
          color=net*(.73+.42*spokes);
          alpha=.067+.083*spokes+.14*smoothstep(.78,.99,t);
        }
        gl_FragColor=vec4(color*(min(glow*2.7,1.)+.35*glow),min(alpha,.91));
      }`,
  })
  mat.forceSinglePass = true
  return mat
}
