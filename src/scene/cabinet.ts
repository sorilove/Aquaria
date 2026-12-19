import * as T from 'three'
import { lightBar, lampGLSL } from './lightbar.ts'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { BACK, FRONT, EDGE, WATER } from '../world/catalog.ts'
import type { V3 } from './geometry.ts'
import type { Assets } from './assets.ts'

// The dry side of the glass. Illumination in the room remains independent
// of the aquarium. Only spill onto the plaster and the LED diffuser follow it.
const vertex = `
  varying vec3 wp,n;
  void main(){
    wp=(modelMatrix*vec4(position,1.)).xyz;
    n=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`
const surface =
  lampGLSL +
  `
  varying vec3 wp,n;
  uniform int materialId;
  uniform sampler2D veneer,plaster;
  uniform float gain, dark, time;
  uniform vec3 source;
  void main(){
    vec3 normal=normalize(n);
    vec3 eye=normalize(cameraPosition-wp);
    vec3 lamp=normalize(vec3(-.81,.55,.67));
    float grazing=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
    float soft=dot(normal,lamp)*.44+.56;
    float gloss=pow(max(.0,dot(reflect(-eye,normal),lamp)),18.);
    vec3 colour=vec3(.012,.014,.016)*soft;
    if(materialId==0){
      // Broad studio wash with indirect light reflected up from the tank.
      vec2 q=wp.xy-vec2(0.,5.);
      if(abs(normal.x)>.6)q.x=sign(wp.x)*(43.+.53*(wp.z+19.));
      vec3 stucco=texture2D(plaster,q*.043).rgb;
      float grad=exp(-.0013*dot(q,q));
      float vignette=exp(-.0013*q.x*q.x-.0031*q.y*q.y);
      float bounce=exp(-.0029*q.x*q.x-.008*q.y*q.y);
      float shadows=.75+.25*smoothstep(-8.,6.,q.y);
      colour=(vec3(.012,.016,.022)+vec3(.073,.091,.111)*grad*shadows+gain*source*bounce*.31)
        *(.27+vignette*.73)*(.73+.34*stucco.g);
      colour+=vec3(.11,.09,.067)*exp(-.0021*(q.x+19.)*(q.x+19.)-.003*(q.y-2.)*(q.y-2.));
    }else if(materialId==1){
      vec2 q=abs(normal.x)>.54?wp.yz:wp.yx;
      vec3 wood=texture2D(veneer,q*.085).rgb;
      colour=wood*vec3(.47,.271,.166)*(.32+.81*soft);
      colour*=mix(.28,1.,smoothstep(.93,2.12,-wp.y));
      colour+=.014*gloss+.043*grazing;
    }else if(materialId==2){
      vec3 ref=reflect(-eye,normal);
      float streak=pow(max(0.,ref.y),6.);
      colour=vec3(.092,.115,.143)*(.12+.56*soft)+.21*gloss+.07*grazing+.064*streak;
    }else if(materialId==3){
      vec3 strip=diodeBank(wp.xz-vec2(0.,lampYZ.y),.017);
      colour=vec3(.013,.018,.021)+source*gain*(.059+strip*6.75)*(.54+.46*abs(normal.y));
    }else if(materialId==4){
      // Light guided by a polished edge only escapes at the bevels.
      vec3 r=reflect(-eye,normal);
      float high=pow(max(dot(r,normalize(vec3(.17,.95,-.26))),0.),36.);
      float band=smoothstep(.19,.97,abs(normal.y));
      float edge=1.-max(max(abs(normal.x),abs(normal.y)),abs(normal.z));
      float angle=pow(.5+.5*r.z,4.);
      colour=mix(vec3(.006,.026,.024),vec3(.051,.214,.204),.46*band+.22*soft)
        *(.28+.49*gain)+vec3(.84,.97,1.)*(.72*grazing+.88*gloss+.77*edge+.062*angle+high);
    }else if(materialId==5){
      vec3 pebble=texture2D(plaster,(wp.xy+wp.zy)*vec2(.23,.76)).rgb;
      colour=pebble*vec3(.76,.83,.81)*(.12+.37*gain);
    }
    if(materialId==7){
      // Honed stone below the cabinet. Falloff and contact shadow keep
      // the plinth grounded when viewed from almost directly above it.
      vec2 q=wp.xz+vec2(.0,.28);
      vec2 edge=max(abs(q)-vec2(14.,6.26),vec2(.0));
      float radius=length(edge);
      vec2 uv=q*.052;
      vec2 joint=abs(fract(uv+.18)-.5);
      float grout=smoothstep(.492,.499,max(joint.x,joint.y));
      float grain=texture2D(plaster,q*.064).r;
      float shade=(1.-.86*exp(-.76*radius))*(1.-.35*exp(-.11*radius));
      float diffuse=exp(-.0011*dot(q,q));
      colour=mix(vec3(.017,.022,.026),vec3(.139,.133,.121),diffuse)
        *(.72+.47*grain)*(1.-grout*.31)*shade;
      colour+=source*gain*.033*exp(-.14*radius)*shade;
    }
    if(dark>.5){
      // No room lamps. Only light escaping the glass and LED casing can
      // reach the plaster, the side edges and the upper cabinet reveal.
      float spill=exp(-.72*max(0.,-wp.y-.6));
      float top=smoothstep(8.1,10.,wp.y);
      float ends=exp(-.0047*wp.x*wp.x);
      vec3 cold=source*vec3(.57,1.09,1.22)*gain;
      if(materialId==0){
        float w=exp(-.007*wp.x*wp.x-.029*(wp.y-9.)*(wp.y-9.));
        float leak=exp(-.0064*wp.x*wp.x-.085*(wp.y-13.)*(wp.y-13.));
        vec2 uv=wp.xy*.012;
        float grain=texture2D(plaster,uv).r;
        float wave=sin(wp.x*1.33+sin(wp.y+time)*1.9+time*.72);
        colour=cold*(w*.0036+leak*.0031)*(.76+.11*wave+.23*grain);
      }else if(materialId==1){
        colour=colour*(.001+.039*spill)*gain+cold*spill*.0021*(.41+.59*ends);
      }else if(materialId==2){
        colour=colour*(.021+.14*spill)*gain+cold*spill*(.007+.047*grazing);
      }else if(materialId==3){
        colour*=gain>.0?1.:.0;
      }else if(materialId==4){
        float sheen=pow(max(.0,normal.y),2.);
        colour=cold*(.007+.009*ends+.082*sheen+.021*top*ends)+colour*(.34+.37*top)*gain;
      }else if(materialId==5)colour*=.73*gain;
      else if(materialId==7)colour*=.002*gain;
      else colour*=.057*gain;
    }
    if(materialId==2 && wp.y>11.){
      vec2 panel=abs(wp.xz-vec2(0.,lampYZ.y));
      float knurl=sin(wp.z*830.+sin(wp.x*.43));
      float edge=1.-max(max(abs(normal.x),abs(normal.y)),abs(normal.z));
      float stripe=smoothstep(.36,.57,panel.y);
      float longitudinal=.55+.45*cos(wp.x*.48);
      float brushed=.94+.06*knurl;
      colour=colour*(.36+.29*longitudinal+.41*stripe)*brushed;
      colour+=source*gain*(.008*longitudinal+.036*stripe+.17*edge);
    }
    gl_FragColor=vec4(colour,1.);
  }`

export class Cabinet {
  group = new T.Group()
  private dark = { value: 0 }
  private time = { value: 0 }
  private gain = { value: 1 }
  private source = { value: new T.Color() }
  constructor(art: Assets) {
    this.group.visible = false
    const materials = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (materialId) =>
        new T.ShaderMaterial({
          uniforms: {
            materialId: { value: materialId },
            gain: this.gain,
            dark: this.dark,
            time: this.time,
            source: this.source,
            veneer: { value: art.maps.walnut },
            plaster: { value: art.maps.plaster },
          },
          vertexShader: vertex,
          fragmentShader: surface,
        }),
    )
    const piece = (id: number, size: V3, center: V3, r = 0.012) => {
      const g = r > 0 ? new RoundedBoxGeometry(...size, 2, r) : new T.BoxGeometry(...size)
      const o = new T.Mesh(g, materials[id])
      o.position.set(...center)
      this.group.add(o)
    }
    const width = EDGE * 2,
      depth = FRONT - BACK,
      mid = (FRONT + BACK) * 0.5
    // The framing camera can move outside the room on narrow displays.
    // Single-sided walls only present their *interior* face to the lens.
    const wall = new T.PlaneGeometry(512, 512)
    const back = new T.Mesh(wall, materials[0])
    back.position.z = -19
    this.group.add(back)
    for (const sign of [-1, 1]) {
      const side = new T.Mesh(wall, materials[0])
      side.position.x = 43 * sign
      side.rotation.y = -sign * Math.PI * 0.5
      this.group.add(side)
    }
    const floor = new T.Mesh(wall, materials[7])
    floor.position.y = -20.735
    floor.rotation.x = -Math.PI * 0.5
    this.group.add(floor)
    // Three push-to-open doors with a narrow, recessed shadow gap.
    piece(6, [width + 0.53, 20, depth + 0.09], [0, -10.76, mid])
    piece(2, [width + 0.62, 0.19, depth + 0.56], [0, -0.74, mid], 0.05)
    for (let i = -1; i <= 1; i++) {
      const size = (width + 0.62) / 3
      piece(1, [size - 0.082, 20, 0.36], [i * size, -11.06, FRONT + 0.104], 0.032)
    }
    for (const side of [-1, 1])
      piece(1, [0.226, 20, depth + 0.34], [side * (EDGE + 0.232), -11.06, mid - 0.089], 0.034)
    piece(6, [width + 0.41, 0.115, depth + 0.42], [0, -0.596, mid], 0.037)
    piece(5, [width - 0.03, 0.308, depth - 0.03], [0, -0.39, mid], 0.009)
    // Polished glass seams, upper rim and waterline.
    for (const side of [-1, 1]) {
      for (const end of [BACK, FRONT]) {
        piece(4, [0.108, WATER + 0.93, 0.106], [side * (EDGE + 0.044), 4.931, end + 0.033], 0.023)
      }
      piece(4, [0.114, 0.058, depth + 0.238], [side * (EDGE + 0.041), WATER + 0.391, mid], 0.018)
    }
    for (const z of [BACK - 0.066, FRONT + 0.066]) {
      piece(4, [width + 0.207, 0.058, 0.114], [0, WATER + 0.39, z], 0.017)
      piece(4, [width + 0.239, 0.106, 0.119], [0, -0.46, z], 0.01)
    }
    // Suspended extrusion, end caps, cooling ribs and cable ferrules.
    const { y, z, width: w, depth: d } = lightBar
    for (const sign of [-1, 1]) {
      const x = 8.75 * sign
      piece(6, [0.024, 192, 0.024], [x, y + 96.45, z])
      piece(2, [0.077, 0.34, 0.081], [x, y + 0.52, z], 0.034)
      piece(2, [0.22, 0.108, 0.22], [x, y + 0.331, z], 0.047)
      piece(6, [0.156, 0.03, 0.159], [x, y + 0.394, z])
      piece(2, [0.126, 0.263, d + 0.184], [sign * (w * 0.5 + 0.177), y + 0.177, z], 0.036)
      piece(6, [0.028, 0.206, d + 0.203], [sign * (w * 0.5 + 0.095), y + 0.189, z], 0.011)
      piece(2, [w + 0.23, 0.106, 0.092], [0, y + 0.108, z + sign * (d * 0.5 + 0.064)], 0.035)
    }
    piece(2, [w + 0.192, 0.181, d + 0.197], [0, y + 0.212, z], 0.06)
    piece(6, [w + 0.25, 0.074, d + 0.128], [0, y + 0.079, z], 0.029)
    piece(3, [w, 0.053, d], [0, y + 0.0265, z], 0.024)
    for (let i = -3; i <= 3; i++) piece(2, [w - 0.19, 0.033, 0.059], [0, y + 0.316, z + 0.14 * i], 0.012)
  }
  set(active: boolean, light: T.Color, warm: T.Color, gain: number, dark: boolean, time: number) {
    this.group.visible = active
    this.source.value.copy(warm).lerp(light, 0.32)
    this.dark.value = +dark
    this.time.value = time
    this.gain.value = gain
  }
}
