import * as T from 'three'
import { clamp, rng } from '../world/catalog.ts'
import { Surface, tau } from './geometry.ts'
import type { V3 } from './geometry.ts'
import type { TransmittedLight } from './lens.ts'
import { lampGLSL } from './lightbar.ts'

const white = new T.Color()
const rosette = 0.29

// Measure radial position along the curved bell rather than in a flat
// projection. The radial canals, rim, sense organs and tentacle roots all
// use this meridian and the same travelling contraction.
function bell(a: number, t: number): V3 {
  const lobe = Math.cos(16 * a) + 0.33 * Math.cos(8 * a)
  const rad = (0.467 - 0.0083 * lobe * t * t) * Math.sin(1.631 * t)
  return [
    Math.cos(a) * rad,
    0.036 + 0.218 * Math.cos(1.631 * t) + t ** 5 * (0.009 * Math.cos(8 * a) + 0.0041 * Math.sin(32 * a)),
    Math.sin(a) * rad,
  ]
}

function vessels(s: Surface, close: boolean) {
  // Eight simple canals alternate with eight branching trees. Daughter
  // vessels start on their parent and end at the circumferential ring.
  const turn = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
  for (let i = 0; i < 16; i++) {
    const a = rosette + (i * tau) / 16
    const central = (t: number) =>
      a + 0.024 * Math.sin(13.1 * t + i * 6.84) + 0.016 * Math.sin(21 * t + i * 17.23)
    function channel(start: number, axis: (t: number) => number, width: number) {
      s.grid(2, close ? 28 : 12, (u, v) => {
        const t = start + (0.961 - start) * v
        const theta = axis(t) + ((u - 0.5) * width * (1 - 0.51 * v)) / Math.max(0.27, t)
        const [x, y, z] = bell(theta, t)
        const h = y - 0.015 - 0.021 * (1 - t) + 0.0012 * Math.sin(Math.PI * u)
        s.vertex(0.969 * x, h, 0.969 * z, u, v, white, [t, 0, theta, 5])
      })
    }
    channel(0.167, central, i % 2 ? 0.019 : 0.025)
    if (i % 2 === 0)
      for (const side of [-1, 1]) {
        const at = 0.37 + 0.06 * Math.sin(i + side * 0.64)
        const daughter = (t: number) =>
          central(t) + side * (0.123 + 0.013 * Math.sin(t * 31 + i)) * turn((t - at) / 0.396)
        channel(at, daughter, 0.014)
        if (close)
          for (const j of [-1, 1]) {
            const root = 0.611 + 0.05 * Math.cos(i + j * side)
            channel(
              root,
              (t) =>
                daughter(t) + side * j * (0.052 + 0.009 * Math.cos(t * 42 + side)) * turn((t - root) / 0.276),
              0.0082,
            )
          }
      }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    s.sphere(bell(a, 1), [0.0067, 0.0081, 0.0067], white, close ? 10 : 6, close ? 6 : 4, [1, 0, a, 6])
  }
  s.grid(close ? 224 : 112, 5, (u, v) => {
    const a = u * tau,
      t = 0.961 + 0.007 * Math.sin(tau * v)
    const [x, y, z] = bell(a, t)
    const d = 0.969 + 0.0062 * Math.cos(tau * v)
    s.vertex(x * d, y - 0.015, z * d, u, v, white, [t, 0, a, 7])
  })
}

function arms(s: Surface, close: boolean) {
  for (let j = 0; j < 4; j++) {
    const a = (j * tau) / 4 + rosette,
      x = Math.cos(a),
      z = Math.sin(a)
    const h = 0.624 + 0.041 * Math.cos(j * 1.61)
    // Pair of scalloped margins roll around the thicker axial line.
    s.grid(close ? 18 : 9, close ? 181 : 69, (u, t) => {
      const across = u * 2 - 1,
        fold = Math.abs(across)
      const wave = a + t * 5.84 + 0.58 * Math.sin(t * 7 + a)
      const w = across * 0.082 * (0.63 + 0.39 * Math.sin(t * Math.PI)) * clamp((1 - t) * 5.6) ** 0.56
      const f = t * 59 + u * 6.71 + Math.sin(t * 25 + a) * 1.14
      const lace = t * 107 + 6.7 * u + 1.18 * Math.sin(f)
      const radial = 0.053 + 0.071 * t + 0.039 * Math.sin(wave)
      const angle = a + 3.41 * t + Math.sin(t * 5.8) * 0.49
      const forward = w * (0.879 + 0.158 * Math.cos(f) * fold)
      const curl =
        w * (0.413 * Math.sin(f) + 0.139 * fold * Math.sin(lace)) + 0.012 * (1 - fold) * Math.cos(2.52 * t)
      s.vertex(
        x * radial + Math.sin(angle) * forward + curl * Math.cos(angle),
        0.164 - h * t + w * (0.242 * Math.cos(f) + 0.093 * fold * Math.cos(lace)),
        z * radial + Math.cos(angle) * forward - curl * Math.sin(angle),
        u,
        t,
        white,
        [0.194, t, a, 2],
      )
    })
    // The four horseshoes have an inner lumen, a denser fringe and
    // a thick outer arc. Keep all three edges inside the clear bell.
    s.grid(close ? 20 : 10, close ? 63 : 28, (u, t) => {
      const ang = (t - 0.5) * 5.28
      const taper = 0.27 + 0.73 * Math.sin(Math.PI * t) ** 0.52
      const rib = 1 + 0.092 * Math.sin(t * 96.74)
      const r = 0.065 + 0.019 * Math.cos(tau * u) * taper * rib
      const d = 0.121 + r * Math.cos(ang)
      const w = 0.876 * r * Math.sin(ang)
      const y = 0.179 - 0.029 * Math.cos(ang) + 0.017 * Math.sin(tau * u) * taper
      const px = d * x - w * z,
        pz = d * z + w * x
      s.vertex(px, y, pz, u, t, white, [Math.hypot(px, pz) / 0.73, 0, a, 3])
    })
  }
}

export function moonJelly(s: Surface, close: boolean) {
  const r = rng(8129)
  const count = close ? 176 : 80
  const segments = close ? 224 : 96
  for (let i = 0; i < count; i++) {
    // Use actual rim vertices as anchors. Every contraction keeps the
    // same attachment even at the deepest notch in the scalloped lip.
    const a = (Math.round((i * segments) / count) * tau) / segments
    const reach = 0.062 + r() ** 2 * 0.158
    const [x, y, z] = bell(a, 1)
    const curve = r(-0.032, 0.008)
    const c = Math.cos(a),
      d = Math.sin(a)
    // The strands are shorter towards the sensory notches. Tube sides
    // keep the filaments visible through oblique views of the rim.
    s.grid(close ? 4 : 3, close ? 14 : 7, (u, t) => {
      const radial = t * curve - 0.022 * t * t
      const offset = 0.0064 * Math.sin(41 * a + t * 6.84) * t
      const w = (close ? 0.00136 : 0.00193) * (1.1 - 0.86 * t) * clamp(t * 26)
      s.vertex(
        x + c * radial - d * offset + w * Math.cos(u * tau),
        y - reach * t,
        z + d * radial + c * offset + w * Math.sin(u * tau),
        u,
        t,
        white,
        [1, t, a, 1],
      )
    })
  }
  arms(s, close)
  s.grid(close ? 128 : 64, close ? 21 : 10, (u, t) => {
    const a = tau * u,
      [x, y, z] = bell(a, t)
    s.vertex(x * 0.958, y - 0.087 + 0.069 * t ** 1.34, z * 0.958, u, t, white, [t, 0, a, 4])
  })
  vessels(s, close)
  s.grid(segments, close ? 48 : 22, (u, t) => {
    const a = tau * u
    s.vertex(...bell(a, t), u, t, white, [t, 0, a, 0])
  })
}

export const jellyPose = `
  attribute vec4 flex,motion,variation;
  vec3 pose(vec3 p,inout vec3 n,out float pulse){
    float arc=flex.x,lag=flex.y,a=flex.z;
    float phase=motion.x+.92-.63*arc-1.69*lag;
    float effort=.87+.17*variation.z;
    float cycle=phase+.213*sin(phase+.89);
    float squeeze=pow(.5+.5*sin(cycle),2.18);
    pulse=squeeze;
    float skirt=smoothstep(.54,1.,arc);
    float radius=1.047-effort*squeeze*(.063+.192*arc*arc)
      -.021*skirt*sin(phase*2.-.78);
    p.xz*=radius;
    p.y+=.072*effort*squeeze*(1.-1.73*arc);
    p.y+=.006*sin(8.*a+phase)*arc*arc;
    p.y+=.021*skirt*cos(phase-1.12);
    n.xz/=radius;
    n.xz+=n.y*p.xz*.41*squeeze;
    if(lag>0.){
      float swirl=phase*.73+a-2.62*lag;
      float fringe=flex.w==1.?1.:0.;
      float pull=lag*(1.-.51*fringe);
      p.xz+=pull*(vec2(.045*sin(swirl),.057*cos(swirl))
             +vec2(-.084*cos(phase*.58),.057*sin(phase*.74)+variation.w*.12));
      p.xz*=1.+pull*.135*sin(phase);
      p.y+=pull*.028*cos(phase*1.24);
    }
    return p;
  }
`
export function jellyMaterial(light: T.Color, film: TransmittedLight) {
  const mat = new T.ShaderMaterial({
    uniforms: { ...film.uniforms, emitter: { value: light }, focused: film.subject },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader:
      jellyPose +
      `
      varying vec4 part;
      varying vec2 tex;
      varying vec3 viewPos,norm;
      varying float hue,glow,pulse;
      void main(){
        part=flex;
        tex=uv;
        hue=variation.x;
        glow=motion.w;
        vec3 n=normal;
        vec3 p=pose(position,n,pulse);
        vec4 view=modelViewMatrix*instanceMatrix*vec4(p,1.);
        norm=normalize(normalMatrix*mat3(instanceMatrix)*n);
        viewPos=view.xyz;
        gl_Position=projectionMatrix*view;
      }
    `,
    fragmentShader:
      lampGLSL +
      `
      varying vec4 part;
      varying vec2 tex;
      varying vec3 viewPos,norm;
      varying float hue,glow,pulse;
      uniform samplerCube surroundings;
      uniform sampler2D throughFin;
      uniform vec4 throughLens;
      uniform vec3 emitter;
      uniform float focused,baseLayer;
      float silk(float x){
        return mix(.27,pow(.5+.5*cos(x),4.),1.-smoothstep(1.,4.,fwidth(x)));
      }
      void main(){
        if(abs(baseLayer-hue)<.00016)discard;
        bool tracked=abs(focused-hue)<.00016;
        float t=part.x,a=part.z;
        vec3 view=normalize(-viewPos);
        vec3 normal=normalize(norm);
        if(dot(normal,view)<0.)normal=-normal;
        float grazing=1.-clamp(dot(view,normal),0.,1.);
        float rim=pow(grazing,1.73);
        vec3 filaments=mix(vec3(.288,.788,1.071),vec3(.839,.436,1.074),hue);
        vec3 pearl=mix(vec3(.618,.989,1.27),vec3(1.249,.826,1.247),hue);
        vec3 silver=mix(filaments,pearl,.58);
        float filament=silk(a*196.+t*4.7+1.9*sin(16.*t+8.*a));
        float rings=silk(t*175.+.58*sin(a*16.+t*9.));
        vec3 col;
        float alpha;
        vec3 environment=vec3(0.);
        if(part.w<.5){
          float cap=1.-smoothstep(.1,.64,t);
          float border=smoothstep(.789,.964,t);
          float band=exp(-pow(abs(t-.941)*69.,2.));
          float halo=.215*cap+.573*rim+.38*border+.38*band+.21*filament*border;
          vec3 dir=reflect(-view,normal)*mat3(viewMatrix);
          vec3 world=cameraPosition+viewPos*mat3(viewMatrix);
          float gap=(lampYZ.x-world.y)/max(.091,dir.y);
          vec2 lamp=world.xz+dir.xz*gap-vec2(0.,lampYZ.y);
          vec2 edge=max(vec2(.0),abs(lamp)-.5*lampSize)/max(1.,gap);
          float upper=smoothstep(.09,.4,dir.y);
          vec3 sheen=diodeBank(lamp,.137)+vec3(.21*exp(-124.*dot(edge,edge)));
          environment=emitter*upper*sheen*glow*(.67+rim);
          if(tracked){
            // The displaced sample comes from a separate, subject-free
            // plate. The foreground anatomy still shows through the gel.
            vec2 st=gl_FragCoord.xy*throughLens.xy;
            vec2 bend=normal.xy*(.006+.019*rim)*(1.-.48*border);
            vec3 through=textureLod(throughFin,st+bend,.72).rgb;
            vec3 reflection=textureLod(surroundings,dir,2.68).rgb;
            environment+=through*(.69-.38*rim)+reflection*(.086+.26*rim);
          }
          col=filaments*(.39+.26*cap)+pearl*(halo+.037*rings);
          alpha=.071+.059*cap+.538*halo+.043*pulse+.042*rings*border;
        }else if(part.w<1.5){
          col=pearl*(.92+.29*sin(a*54.));
          alpha=(1.-.81*tex.y)*(.28+.146*sin(a*62.)+.13*rim);
        }else if(part.w<2.5){
          float fold=abs(2.*tex.x-1.);
          float lace=silk(tex.y*178.+sin(tex.x*7.)+a+fold*6.9);
          float cord=exp(-fold*fold*41.);
          float veil=.29*pow(fold,3.)+.26*rim+.19*lace+.28*cord;
          col=mix(filaments,pearl,.18+veil)+vec3(.117,.059,.099)*lace;
          alpha=(.109+veil)*(1.-.48*tex.y);
        }else if(part.w<3.5){
          float seam=silk(tex.y*171.+tex.x*3.1);
          float ova=silk(tex.y*371.+sin(25.*tex.x))*silk(69.*tex.x);
          float edge=pow(abs(cos(tex.x*6.283185)),2.);
          col=mix(silver,vec3(1.051,.523,.777),.29+seam*.31)+ova*.22;
          alpha=.154+.116*seam+.177*edge+.14*ova+.087*rim;
        }else if(part.w<4.5){
          float fibres=silk(a*98.+t*7.+1.47*sin(a*31.+t*14.));
          col=filaments*(.651+.24*fibres);
          alpha=.028+.048*fibres+.096*smoothstep(.77,.99,t);
        }else if(part.w<5.5){
          float path=1.-abs(2.*tex.x-1.);
          col=pearl*(.93+.25*path);
          alpha=(.112+.429*path)*(.972-.334*tex.y);
        }else{
          col=pearl*1.12;
          alpha=part.w<6.5?.441:.307+.093*rim;
        }
        float light=min(glow*2.47,1.)+.373*glow;
        gl_FragColor=vec4(col*light+environment,min(.89,alpha));
      }
    `,
  })
  mat.forceSinglePass = true
  return mat
}
