import * as T from 'three'
import { rng, mix, clamp, floorY } from '../world/catalog.ts'
import type { Item, Tank } from '../world/catalog.ts'
import type { OxygenSite } from '../world/cuba.ts'
import type { Assets } from './assets.ts'
import { Surface, tau, v } from './geometry.ts'
import { cuba } from './cuba.ts'

export function frondMaterial(art: Assets) {
  const m = new T.MeshPhongMaterial({
    map: art.maps.leaves,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.42,
    specular: 0x10120c,
    shininess: 27,
  })
  m.userData.shared = true
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, art.uniforms, { fernMap: { value: art.maps.fronds } })
    shader.vertexShader =
      `attribute vec4 flex,anchor,botany;
    varying vec4 vLeaf;
    uniform highp sampler3D currents,previous;
    uniform highp sampler2D waterShape;
    uniform float frameMix;
    uniform vec3 bounds,origin;
    uniform float seconds,leafPhase,leafStrength,oxygen;
    varying float tip;
    vec3 sampleFlow(vec3 q){
      vec3 encoded=mix(texture(previous,q).xyz,texture(currents,q).xyz,frameMix);
      return (encoded*255.-128.)/42.;
    }\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vLeaf=botany;
      float strength=leafStrength;
      if(botany.w>5.5){
        // Grow from the contact point. Its displaced leaf and sphere use
        // the same flow field up to the instant the free bubble takes over.
        float maturity=fract(botany.z+oxygen);
        vec3 offset=uv.y*(normal*vec3(1.,.93,1.)+vec3(0.,.76,0.));
        transformed-=offset*(1.-sqrt(smoothstep(0.,.86,maturity)));
      }
      vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
      vec3 axis=mat3(modelMatrix)*(transformed-anchor.xyz);
      // A progressively delayed bend, anchored at the base. Stems and their
      // leaves use the same field, with additional flutter at each blade tip.
      float f=flex.x;
      float phase=leafPhase - wp.y*.53 + wp.x*.56 + wp.z*.42;
      float detailPhase=phase*(1.63+flex.w*.34)+flex.y;
      vec3 samplePos=(wp-origin)/bounds;
      vec3 vel=sampleFlow(samplePos);
      vec3 below=sampleFlow(samplePos-vec3(0.,.126*min(1.,f),0.));
      vec3 shift=mix(vel,below,.53)*flex.z;
      shift.x+=strength*(sin(phase)*.38 + sin(detailPhase)*.137 +.076*sin(wp.z+seconds*.31));
      shift.z+=strength*(cos(phase*.73)*.26 + .068*sin(phase*1.49+flex.y));
      vec3 move=shift*f*inversesqrt(1.+dot(shift,shift)*.38);
      move.y=move.y*.147-dot(move.xz,move.xz)*.098;
      float flapping=strength*flex.w*sin(phase*2.23+flex.y)*f*.21;
      move.x+=flapping;
      move.z+=flapping*.68;
      // The current loads one edge before the other. This small torsion
      // travels towards the tip. Opposite banks never flap in lockstep.
      float stream=clamp(length(vel.xz),0.,1.4);
      float flexion=botany.y*botany.y;
      float roll=sin(leafPhase*2.26+botany.z*6.28-wp.y*.81-4.13*botany.y)
          + .29*cos(leafPhase*4.19-7.12*botany.y+botany.z*14.8);
      float edge=botany.x*flexion*(.024*strength+.043*stream);
      vec3 crossFlow=normalize(vec3(vel.z+.33,.35,.2-vel.x));
      move+=edge*roll*crossFlow*min(1.,f*2.7);
      // Resolve the longitudinal component around each leaf's own root.
      // This keeps a long ribbon from stretching like rubber in a pump jet.
      if(anchor.w>.0){
        vec3 bent=axis+move;
        float scale=sqrt((dot(axis,axis)+.0001)/(dot(bent,bent)+.0001));
        move+=bent*(scale-1.)*anchor.w;
      }
      float ceiling=9.978;
      if(anchor.w<.0) {
        // A pad and the upper end of its petiole share the same height.
        // The negative marker is the resting draft of this particular leaf.
        vec3 hub=(modelMatrix*vec4(anchor.xyz,1.)).xyz;
        float follow=smoothstep(7.71,9.28,hub.y);
        float along=clamp(f/.65,0.,1.);
        vec2 rim=(wp.xz+move.xz-origin.xz)/bounds.xz;
        vec2 centre=(hub.xz+move.xz-origin.xz)/bounds.xz;
        float wave=(texture2D(waterShape,rim).b-.5)*.38;
        float rise=(texture2D(waterShape,centre).b-.5)*.38;
        float level=10.+anchor.w-hub.y+mix(rise,wave,.63);
        move.y=mix(move.y,level*along,follow);
        ceiling+=wave;
      }else if(wp.y>9.38){
        vec2 surface=(wp.xz+move.xz-origin.xz)/bounds.xz;
        ceiling+=(texture2D(waterShape,surface).b-.5)*.38;
      }
      move.y=min(move.y,ceiling-wp.y);
      transformed+=transpose(mat3(modelMatrix))*move/max(.23,dot(modelMatrix[0].xyz,modelMatrix[0].xyz));
      tip=flex.x;
    `,
      )
    shader.fragmentShader =
      'uniform sampler2D fernMap; varying float tip; varying vec4 vLeaf;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec4 leaf=vMapUv.x<.00001?vec4(1.):vMapUv.x>1.?texture2D(fernMap,vMapUv-vec2(1.,0.)):texture2D(map,vMapUv);
        if(vMapUv.x< -3.5){
          vec2 oval=vec2(vMapUv.x+5.,2.*vMapUv.y-1.);
          if(dot(oval,oval)>1.) discard;
        }else if(vMapUv.x<=-1.99){
          // Radiating ribs, secondary veins and fine mottling in polar
          // coordinates. Fade unresolved veins to keep distant leaves stable.
          float radius=vMapUv.y;
          float theta=(-2.-vMapUv.x)*6.023185;
          vec2 xy=radius*vec2(cos(theta),sin(theta));
          float divisions=theta*2.46+.068*sin(9.*radius+2.*theta);
          float major=abs(fract(divisions)-.5);
          float detail=abs(fract(radius*11.4-.64*major+.061*sin(theta*32.))-.5);
          float rib=exp(-major*32.*radius)*(1.-smoothstep(.06,.64,fwidth(divisions)));
          float web=exp(-detail*27.)*(1.-smoothstep(.14,.58,fwidth(radius*11.4)));
          float speck=sin(23.*xy.x+4.*cos(xy.y*9.))*sin(xy.y*32.+sin(xy.x*21.));
          float edge=smoothstep(.926,1.,radius+.021*speck);
          vec3 tint=mix(vec3(.59,.84,.95),vec3(1.08,1.04,.91),radius);
          leaf.rgb=tint*(.85+.09*speck+.36*rib+.19*web)+vec3(.38,.12,.006)*edge;
        }else if(vMapUv.x<-.009){
          float u=-vMapUv.x-.03;
          vec3 fiber=texture2D(map,vec2(.348+.09*u,.18+.61*vMapUv.y)).rgb;
          float vein=exp(-37.*abs(u-.478));
          leaf.rgb=vec3(.57+1.73*fiber.g+.27*vein)*vec3(1.07,.99,.77);
        }
        float tissue=0., relief=0., translucence=.36;
        if(vLeaf.w>4.5 && vLeaf.w<5.5){
          // HC Cuba is only a few millimetres across. Its waxy blade
          // has a pale midrib, two fine arches and a thin translucent rim.
          float x=vLeaf.x, t=vLeaf.y, seed=vLeaf.z;
          float f=abs(x);
          float pixel=max(fwidth(t),fwidth(x)*.5);
          float close=1.-smoothstep(.042,.31,pixel);
          float grain=sin(35.*t+9.*x+14.*seed)*cos(29.*x+5.*sin(15.*t+seed*12.));
          float mottling=sin(14.*t+28.*seed+sin(x*19.))*cos(x*9.+3.*t+seed);
          float line=abs(x+.032*sin(7.*t+9.*seed)*sin(3.14*t));
          float mid=exp(-line*34.)*(1.-smoothstep(.47,.93,t));
          float arch=abs(f-.68*sin(3.77*t-.43));
          float veins=exp(-arch*19.)*smoothstep(.08,.25,t)*(1.-smoothstep(.65,.94,t));
          float edge=smoothstep(.79,1.,length(vec2(x,2.*t-1.))+.028*grain);
          tissue=close*(.51*mid+.193*veins);
          relief=close*(.021*mid+.009*veins+.0026*grain);
          translucence=.3+.37*t+.26*edge;
          leaf.rgb=vec3(1.+tissue+close*(.067*grain+.219*edge+.082*mottling));
          leaf.rgb+=vec3(.36,.073,-.083)*(tissue+edge*.53);
        }else if(vLeaf.w>.5 && vLeaf.w<3.5){
          float s=vLeaf.x,t=vLeaf.y;
          float f=abs(s);
          float age=vLeaf.z;
          float blade=smoothstep(.08,.34,t)*(1.-smoothstep(.92,1.,t));
          float pattern=15.32*t-1.93*f-1.63*f*f+age+.116*sin(31.*t+s);
          if(vLeaf.w>2.5)pattern=5.77*s+.086*cos(14.*t+age);
          float filterWidth=fwidth(pattern);
          float veins=exp(-abs(fract(pattern)-.5)*27.)*(1.-smoothstep(.16,.68,filterWidth));
          float centre=exp(-f*33.)*(1.-smoothstep(.06,.31,fwidth(s)));
          float cell=sin(36.*t+7.*s+age*13.)*cos(13.*s-3.1*sin(16.*t+age));
          vec2 stains=vec2(s*.51+t*.39,t*1.9)+vec2(3.77*age,-.72*age);
          float freckles=sin(13.*stains.x+2.*sin(21.*stains.y))*
            cos(27.*stains.y+2.8*stains.x)+.35*cell;
          float margin=smoothstep(.53,.98,f+.095*freckles)*blade+.57*smoothstep(.85,1.,t);
          float weather=smoothstep(.49,.93,age)*smoothstep(.23,.99,margin+.38*freckles);
          float textureWeight=vLeaf.w>1.5&&vLeaf.w<2.5?.44:1.;
          tissue=textureWeight*(.39*centre+.22*veins*blade);
          relief=textureWeight*(.054*centre+.019*veins*blade+.0037*cell);
          vec3 tone=mix(vec3(.77,.87,.93),vec3(1.16,1.069,.79),age);
          leaf.rgb*=tone*(.96+.06*cell+.033*freckles+.19*margin+tissue);
          leaf.rgb=mix(leaf.rgb,vec3(.24,.118,.017)*(.76+.23*cell),weather*.69);
          translucence=clamp(.12+.58*margin+.4*t-.51*tissue,0.,1.);
        }
        diffuseColor*=leaf;
      `,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `
        #include <normal_fragment_begin>
        // The blade pitches and twists in the current. Use the deformed
        // surface for part of the normal so the moving highlights follow it.
        vec3 face=cross(dFdx(vViewPosition),dFdy(vViewPosition));
        normal=normalize(mix(normal,face*inversesqrt(max(1.e-16,dot(face,face))),vLeaf.w>4.5?.11:.39));
        vec2 grad=vec2(dFdx(relief),dFdy(relief));
        normal=normalize(normal+vec3(-grad*2.4,.0));
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float transmit=clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.);
        float glow=max(0.,dot(reflectedLight.indirectDiffuse,vec3(.37,1.34,.33)));
        #if NUM_DIR_LIGHTS>0
          float backlit=max(.0,-dot(normal,directionalLights[0].direction));
          vec3 through=directionalLights[0].color*backlit*(.034+.144*translucence);
          outgoingLight+=diffuseColor.rgb*through*vec3(1.16,.97,.53)*(.36+.64*min(1.,tip));
        #endif
        outgoingLight+=diffuseColor.rgb*glow*(.29+transmit*.62+.17*tissue);
        outgoingLight+=diffuseColor.rgb*vec3(.16,.093,.037)*glow*min(1.,tip);
        outgoingLight*=vec3(1.46,1.24,1.01)*(.96+.11*tip);
        if(vLeaf.w>5.5){
          // Water to air. Beyond the critical angle the outer lens reflects
          // the tank. Near its centre the green support shows through.
          vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float reflected=smoothstep(.244,.367,transmit);
          float silver=smoothstep(-.16,.51,r.y);
          float light=length(reflectedLight.indirectDiffuse)/max(.006,length(diffuseColor.rgb));
          vec3 ceiling=mix(vec3(.016,.027,.013),vec3(.78,1.16,1.23),silver);
          vec3 lens=outgoingLight*(1.63-.94*transmit)+vec3(.039,.064,.018)*light;
          float spec=pow(max(0.,dot(r,normalize(vec3(-.54,.83,.21)))),16.);
          float bar=exp(-92.*(r.z-.15)*(r.z-.15))*smoothstep(.32,.88,r.y);
          float lip=smoothstep(.46,.87,transmit);
          outgoingLight=mix(lens,ceiling*light*1.43,reflected)+
             vec3(.91,.994,1.)*light*(4.8*spec+6.7*bar+.64*lip);
        }else if(vLeaf.w>3.5 && vLeaf.w<4.5){
          // A trapped oxygen bead shares the blade's motion. The lens
          // transmits leaf colour in the middle and reflects at the rim.
          vec3 r=reflect(-normalize(vViewPosition),normal);
          float sun=pow(max(0.,dot(r,normalize(vec3(-.32,.83,.34)))),28.);
          float glint=pow(max(0.,dot(r,normalize(vec3(.57,.67,-.31)))),12.);
          float rim=smoothstep(.17,.66,transmit);
          float sky=smoothstep(-.17,.81,r.y);
          vec3 env=mix(vec3(.017,.033,.027),vec3(.33,.61,.67),sky);
          float light=length(reflectedLight.indirectDiffuse)/max(.015,length(diffuseColor.rgb));
          outgoingLight=outgoingLight*(.56-.46*rim)+light*
            (env*(.32+1.8*rim)+vec3(.84,1.,.97)*(3.7*sun+1.8*glint+.18*transmit));
        }
        #include <opaque_fragment>
      `,
        )
  }
  return m
}

const atlas = [
  [7, 336],
  [350, 659],
  [671, 946],
  [977, 1235],
  [2, 240],
  [263, 592],
  [606, 902],
  [926, 1248],
]
// Reuse the actual blade vertices and normals for small projections in the
// glass, in distant views and in shadow maps. Nothing can drift relative to
// the stems, unlike an independent billboard or a second animation.
class PlantSurface extends Surface {
  smallLeaves = false
  private far: number[] = []
  override grid(cols: number, rows: number, emit: (u: number, v: number) => void, flip = false) {
    const start = this.points.length / 3
    super.grid(cols, rows, emit, flip)
    // Keep stem rings, their insertions and the round oxygen beads intact.
    const keep = cols === 5 || cols === 7 || (cols === 1 && rows === 8)
    const smallOval = this.smallLeaves && cols === 2
    const dx = cols === 64 || (this.smallLeaves && !keep) ? 2 : 1
    const dy = keep || smallOval ? 1 : 2
    const stride = cols + 1
    for (let y = 0; y < rows; y += dy)
      for (let x = 0; x < cols; x += dx) {
        const a = start + y * stride + x,
          b = a + Math.min(cols - x, dx)
        const c = a + stride * Math.min(rows - y, dy),
          d = c + (b - a)
        if (flip) this.far.push(a, c, b, b, c, d)
        else this.far.push(a, b, c, b, d, c)
      }
  }
  mesh(material: T.Material, threshold = 102) {
    const full = this.faces.length,
      far = this.far.length
    const geometry = this.finish()
    const indices = geometry.getIndex()!.array
    const all = indices instanceof Uint32Array ? new Uint32Array(full + far) : new Uint16Array(full + far)
    all.set(indices)
    all.set(this.far, full)
    this.far.length = 0
    geometry.setIndex(new T.BufferAttribute(all, 1))
    const mesh = new T.Mesh(geometry, material)
    const viewport = new T.Vector4(),
      centre = v()
    const detailed = () => geometry.setDrawRange(0, full)
    const distant = () => geometry.setDrawRange(full, far)
    detailed()
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getCurrentViewport(viewport)
      const depth = -centre.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z
      const pixels =
        (viewport.w * 0.5 * Math.abs(camera.projectionMatrix.elements[5]) * mesh.scale.x) /
        Math.max(0.1, depth)
      if (pixels < threshold) distant()
      else detailed()
    }
    mesh.onBeforeShadow = distant
    // Public picking and export always see the exact same full geometry.
    mesh.onAfterRender = mesh.onAfterShadow = detailed
    return mesh
  }
}

export function foliage(item: Item, leafMat: T.Material, tank: Tank = 'studio') {
  const r = rng(item.uid * 8173 + 812)
  const id = item.id
  const g = new PlantSurface()
  // Petioles and stems have a solid cross-section. They do not use the
  // transparency map of the blade atlas.
  g.primitiveUV = false
  const ties: number[] = []
  const roots: { start: number; end: number; x: number; y: number; z: number }[] = []
  const botany: number[] = []
  function tag(s: number, t: number, seed: number, group: number) {
    while (botany.length < g.flex.length - 4) botany.push(0, 0, 0, 0)
    botany.push(s, t, seed, group)
  }
  const anchor = (x: number, y: number, z: number, weight: number) => {
    if (ties.length < g.flex.length && weight >= 0)
      roots.push({ start: ties.length / 4, end: g.flex.length / 4, x, y, z })
    while (ties.length < g.flex.length) ties.push(x, y, z, weight)
  }
  const color = new T.Color()
  const beads: { first: number; end: number; site: OxygenSite }[] = []
  // Use the exact point on a blade, with its phase, bend and twist, for
  // each trapped bubble. The sphere and its support share a terrain anchor.
  function bead(i: number, rad: number, offset = 0.24) {
    const fine = id === 'cuba'
    const off = i * 4
    const before = g.flex.length
    const p = g.points
    g.sphere(
      [p[i * 3], p[i * 3 + 1] + offset * rad, p[i * 3 + 2]],
      [rad, 0.93 * rad, rad],
      fine ? color.fromArray(g.colors, i * 3) : color.setRGB(0.14, 0.38, 0.064),
      fine ? 12 : 7,
      fine ? 8 : 5,
      [g.flex[off], g.flex[off + 1], g.flex[off + 2], g.flex[off + 3]],
    )
    for (let k = before; k < g.flex.length; k += 4)
      botany.push(botany[off], botany[off + 1], botany[off + 2], fine ? 6 : 4)
    if (fine) {
      const first = before / 4,
        end = g.flex.length / 4
      for (let j = first; j < end; j++) g.uv[j * 2 + 1] = rad
      beads.push({
        first,
        end,
        site: { point: v(), axis: v(), phase: 0, radius: 0, bend: 0, sway: 0, gain: 1 },
      })
    }
  }
  const root = v(),
    dir = v(),
    point = v(),
    lateral = v(),
    up = v(),
    axis = v()
  function leaf(
    x: number,
    y: number,
    z: number,
    angle: number,
    reach: number,
    height: number,
    width: number,
    curve: number,
    idx: number,
    shade: T.Color,
    n: number,
    f: number,
    twist: number,
    cols = 2,
  ) {
    root.set(x, y, z)
    const phase = r(0, tau),
      speed = r(0.02, 0.47)
    axis.set(Math.cos(angle), 0, Math.sin(angle))
    const length = Math.hypot(reach, height)
    const bladeSeed = (phase + 3.1 * speed) / 8
    const bias = Math.sin(phase + height) * 0.29
    const stemX = [171, 493, 804, 1111, 106, 420, 721, 1035][idx]
    const stemOffset = ((stemX - (atlas[idx][0] + atlas[idx][1]) * 0.5) * 2) / (atlas[idx][1] - atlas[idx][0])
    const start = g.points.length / 3
    g.grid(cols, n, (u, t) => {
      const s = u * 2 - 1
      const arch = Math.sin(Math.PI * t)
      const h = height * t + curve * arch + 0.024 * length * Math.sin(t * t * 4 + phase) * t
      const horizontal = reach * (0.49 * t + 0.51 * t * t) + 0.047 * length * Math.sin(t * 5 + phase) * t
      dir.copy(axis).multiplyScalar(reach * (0.49 + 1.02 * t))
      dir.y = height + curve * Math.PI * Math.cos(t * Math.PI)
      dir.normalize()
      lateral.set(-axis.z, 0, axis.x).applyAxisAngle(dir, twist * (t - 0.34) + bias * arch)
      up.crossVectors(lateral, dir)
      point.copy(root).addScaledVector(axis, horizontal)
      point.y += h
      const span = s - stemOffset * (1 - t) ** 3
      const flutter = 0.047 * Math.sin(t * 31 + 2 * s + phase) + 0.016 * Math.cos(52 * t + 5 * s)
      const cup = (0.26 + 0.1 * Math.sin(phase)) * s * s + 0.14 * Math.abs(s)
      const crease = Math.sin(t * 17 + phase + s) * 0.096 + flutter * s * s
      point
        .addScaledVector(lateral, width * (span * (1 + flutter * arch) + bias * arch))
        .addScaledVector(up, width * (cup + crease) * arch)
      const occlusion = 0.14 + 0.96 * Math.pow(t, 0.93)
      color.copy(shade).multiplyScalar(occlusion * (0.94 + 0.09 * Math.cos(s * 3.15)))
      const uv = mix(atlas[idx][0], atlas[idx][1], u) / 1254 + (idx >= 4 ? 1 : 0)
      g.vertex(point.x, point.y, point.z, uv, 0.019 + 0.979 * t, color, [
        f * (0.19 * t + 0.81 * t * t),
        phase,
        1.33,
        speed,
      ])
      tag(span, t, bladeSeed, idx < 4 ? 1 : 2)
    })
    if (n >= 14 && idx < 4 && bladeSeed > 0.52 && bladeSeed < 0.794) {
      const count = 1 + Math.floor(7.16 * (bladeSeed - 0.5))
      for (let j = 0; j < count; j++) {
        const row = Math.floor(n * (0.43 + 0.17 * j + 0.14 * Math.sin(phase * 4 + j)))
        const col = Math.floor(cols * 0.5) + (j === 1 ? 1 : 0)
        const i = start + row * (cols + 1) + col
        const rad = 0.009 + width * (0.027 + 0.029 * Math.sin(j * 4 + phase) ** 2)
        bead(i, rad)
      }
    }
  }

  if (id === 'cuba') {
    g.smallLeaves = true
    cuba(g, item.uid, r, anchor, tag, bead)
  } else if (id === 'moss') {
    // Low, overlapping fans of Java moss. Each fork follows the parent tip
    // with additional compliance at the outermost pair of leaflets.
    for (let i = 0; i < 158; i++) {
      const a = i * 2.399963 + r(-0.31, 0.31),
        d = Math.sqrt(r()),
        x = Math.cos(a) * d * 0.84,
        z = Math.sin(a) * d * 0.56
      const reach = r(0.159, 0.47),
        h = r(0.21, 0.52) * (1.02 - 0.59 * d)
      const ph = r(0, 6.28),
        ca = Math.cos(a + 0.67 * Math.sin(ph)),
        sa = Math.sin(a + 0.67 * Math.sin(ph))
      const tint = new T.Color().setHSL(r(0.185, 0.306), r(0.49, 0.76), r(0.18, 0.42), T.SRGBColorSpace)
      const pt = (t: number) =>
        [
          x + ca * t * reach - 0.044 * sa * Math.sin(t * 6.1 + ph) * t,
          -0.067 + h * (t + 0.56 * Math.sin(t * 3.03)) - 0.11 * d * d * t,
          z + sa * t * reach + 0.044 * ca * Math.sin(t * 6.1 + ph) * t,
        ] as const
      g.grid(1, 8, (u, t) => {
        const [px, py, pz] = pt(t)
        const v = (u - 0.5) * (0.011 - 0.007 * t)
        g.vertex(px + sa * v, py, pz - ca * v, 0, 0, color.copy(tint).multiplyScalar(0.33 + t * 0.73), [
          t * t * 0.14,
          ph,
          0.84,
          0.16,
        ])
      })
      for (let j = 0; j < 8; j++) {
        const t = 0.125 + 0.125 * j,
          [ax, ay, az] = pt(t)
        for (const side of [-1, 1]) {
          const dir = a + side * (1.06 - 0.61 * t) + r(-0.47, 0.46)
          const length = r(0.047, 0.124) * (1.19 - 0.58 * t)
          const rise = r(0.14, 1.09)
          g.grid(1, 4, (u, l) => {
            const w = (u - 0.5) * length * 0.215 * (l === 0 ? 0.093 : Math.sqrt(1 - l) * Math.sin(2.61 * l))
            const angle = dir - side * l * (0.43 + 0.16 * Math.cos(ph))
            const off = Math.cos(angle) * l * length,
              along = Math.sin(angle) * l * length
            color.copy(tint).multiplyScalar((0.26 + 0.47 * t) * (0.84 + 1.27 * l + 0.12 * u))
            g.vertex(
              ax + off + Math.sin(angle) * w,
              ay + (0.34 + rise + 0.21 * Math.cos(l * 3.47)) * length * l + w * Math.cos(ph + l * 4.7),
              az + along - Math.cos(angle) * w,
              0,
              0,
              color,
              [t * t * 0.14 + 0.012 * l, ph, 0.84, 0.16],
            )
          })
        }
      }
      anchor(x, -0.067, z, 0.52)
    }
    // Fine secondary sprays fill the spaces between the primary forks.
    for (let i = 0; i < 236; i++) {
      const a = r(0, tau),
        d = Math.sqrt(r())
      const x = Math.cos(a) * 0.91 * d,
        z = Math.sin(a) * 0.57 * d
      const size = r(0.51, 0.91) * (1.17 - 0.67 * d)
      const tint = new T.Color(0.57, 0.96, 0.39).multiplyScalar(r(0.69, 1.82))
      leaf(
        x,
        -0.042,
        z,
        a + r(-1.33, 1.33),
        size * r(0.19, 0.56),
        size * 0.64,
        size * 0.149,
        0.158 * size,
        4,
        tint,
        5,
        0.118,
        r(-1.7, 1.7),
      )
      anchor(x, -0.042, z, 0.7)
    }
  } else if (id === 'vallis' || id === 'carpet') {
    const tall = id === 'vallis'
    for (let i = 0; i < (tall ? 32 : 313); i++) {
      const a = r(0, tau),
        p = r(0, tau),
        d = Math.sqrt(r())
      const reach = tall ? r(0.31, 2.93) : r(0.047, 0.284)
      const h = tall ? r(4.6, 8.05) * (1 - 0.11 * d) : r(0.14, 0.56) * (1 - d * 0.42)
      const x = d * Math.cos(p) * (tall ? 0.72 : 1.06),
        z = d * Math.sin(p) * (tall ? 0.7 : 0.66)
      const tint = new T.Color().setHSL(r(0.201, 0.336), r(0.49, 0.84), r(0.21, 0.52), T.SRGBColorSpace)
      const ph = r(0, tau),
        twist = r(-4.5, 4.5),
        speed = r(0.02, 0.4)
      const thick = tall ? r(0.027, 0.092) : r(0.0047, 0.016)
      g.grid(tall ? 4 : 2, tall ? 32 : 6, (u, t) => {
        const w = (u - 0.5) * 2 * thick * clamp((1 - t) * 4) ** 0.58
        const sin = Math.sin(a),
          cos = Math.cos(a)
        const bend = t * t * reach + t * Math.sin(t * 6.4 + ph) * (tall ? 0.57 : 0.028)
        const turn = a + twist * t
        const drift = (tall ? 0.76 : 0.061) * t * t
        const fold = (1 - 4 * (u - 0.5) ** 2) * thick * 0.33
        color.copy(tint).multiplyScalar((0.115 + 0.96 * t ** 0.89) * (u === 0.5 ? 1.14 : 0.74))
        g.vertex(
          x + cos * bend + w * Math.cos(turn) + drift - fold * Math.sin(turn),
          h * t - (tall ? 0.13 : 0.052),
          z + sin * bend + w * Math.sin(turn) + fold * Math.cos(turn),
          tall ? 0.321 + u * 0.154 : -0.03 - u,
          t * 0.75 + 0.13,
          color,
          [t * t * (tall ? 2.39 : 0.58 * h), ph, 1.4, speed],
        )
        tag(u * 2 - 1, t, ph / tau, 3)
      })
      anchor(x, tall ? -0.13 : -0.052, z, tall ? 0.92 : 0.58)
    }
  } else if (id === 'nana' || id === 'fern' || id === 'sword') {
    const nana = id === 'nana',
      fern = id === 'fern'
    const n = nana ? 22 : fern ? 33 : 25
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + r(-0.22, 0.22)
      const d = (i + 0.5) / n,
        arm = Math.sqrt(d)
      const x = Math.cos(a) * d * 0.31,
        z = Math.sin(a) * d * 0.31
      const scale = r(0.72, 1.21)
      const h = (nana ? 1.52 : fern ? 3.18 : 3.92) * scale * (1 - 0.76 * d)
      const span = (nana ? 1.04 : fern ? 1.22 : 1.54) * arm * scale
      const w = (nana ? 0.211 : fern ? 0.119 : 0.228) * r(0.61, 1.26)
      const shade = new T.Color(nana ? 0xbffecc : fern ? 0xb0ed98 : 0xc7fa9b).multiplyScalar(r(0.55, 1.31))
      leaf(
        x,
        -0.11,
        z,
        a,
        span,
        h,
        w,
        span * r(0.26, 0.62),
        nana ? 0 : fern ? (i % 3 ? 7 : 3) : 1,
        shade,
        20,
        Math.max(span, h) * 0.204,
        r(-1.7, 1.7),
        6,
      )
      anchor(x, -0.11, z, 0.89)
    }
  } else if (id === 'lotus') {
    for (let i = 0; i < 7; i++) {
      const x = r(-1.61, 1.61),
        z = r(-1.5, 1.5),
        y = 9.16 + r(-0.42, 0.13)
      const tint = new T.Color(0x62982b).multiplyScalar(r(0.53, 1.1))
      g.tube(
        [
          [0, -0.08, 0],
          [x * 0.63, 4.12, z * 0.27],
          [x, y, z],
        ],
        [0.023, 0.014],
        tint,
        24,
        5,
        1,
        undefined,
        0,
        (t) => [t * 0.65, 0, 0.63, 0.08],
      )
      const radius = r(0.42, 0.97)
      g.grid(64, 10, (u, t) => {
        const a = u * (tau - 0.26) + i
        const rad = radius * t * (1 + 0.019 * Math.sin(u * 55) + 0.054 * Math.cos(3 * a + i))
        color.copy(tint).multiplyScalar(0.68 + 0.17 * Math.abs(Math.sin(u * 48)) + 0.16 * t)
        g.vertex(
          x + rad * Math.cos(a),
          y + t * t * 0.042 + rad * 0.035 * Math.sin(a * 3 + i) + 0.016 * Math.sin(a * 14) * t * t,
          z + rad * Math.sin(a),
          -2 - u,
          t,
          color,
          [0.65, 0, 0.63, 0.08],
        )
      })
      anchor(x, y, z, -0.096 - 0.025 * (i % 5))
    }
  } else {
    const red = id === 'redStem',
      bush = id === 'willow'
    const n = red ? 17 : bush ? 18 : 29
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + r(-0.31, 0.31),
        d = Math.sqrt(r())
      const x = Math.cos(a) * d * (red ? 0.74 : bush ? 0.93 : 0.97),
        z = Math.sin(a) * d * (red ? 0.58 : bush ? 0.76 : 0.61)
      const height = (red ? 3.18 : bush ? 5.39 : 1.06) * r(0.38, 1.08) * (1 - 0.35 * d)
      const bend = r(0.11, 0.57) * height * 0.69
      const tint = new T.Color(red ? 0x96482c : 0x66913d).multiplyScalar(r(0.69, 1.16))
      const count = red ? 9 : bush ? 8 : 5
      const path = (t: number): [number, number, number] => [
        x + Math.cos(a) * bend * t * t,
        -0.098 + height * t,
        z + Math.sin(a) * bend * t * t,
      ]
      // Build a ring exactly at every leaf insertion. Both meshes sample
      // the same position and carry the very same root motion parameters.
      const node = (j: number) => 0.13 + 0.862 * (j / count)
      g.grid(
        5,
        count + 1,
        (u, v) => {
          const j = Math.round(v * (count + 1))
          const t = j === 0 ? 0 : node(j - 1)
          const [x, y, z] = path(t)
          const thick = (red ? 0.014 : bush ? 0.011 : 0.0087) * (1.12 - 0.57 * t)
          g.vertex(
            x + thick * Math.cos(u * tau),
            y,
            z + thick * Math.sin(u * tau),
            0,
            0,
            color.copy(tint).multiplyScalar(0.48 + 0.77 * t),
            [height * 0.172 * t * t, 0, 1.21, 0.13],
          )
        },
        true,
      )
      const per = bush ? 3 : 2
      const start = r(0, tau)
      for (let j = 0; j <= count; j++) {
        const t = node(j)
        const [px, py, pz] = path(t)
        for (let q = 0; q < per; q++) {
          const angle = start + j * (bush ? 2.39 : 1.61) + (q * tau) / per + r(-0.18, 0.18)
          const size = (bush ? 0.561 : red ? 0.48 : 0.28) * r(0.7, 1.24) * (1 - 0.43 * t * t)
          const col = new T.Color().setHSL(
            red ? r(0.015, 0.085) : r(0.184, 0.33),
            r(0.61, 0.91),
            r(0.31, 0.59),
            T.SRGBColorSpace,
          )
          if (red) col.setRGB(0.87 + 0.51 * t, 1.21 - 0.43 * t, 0.63 + 0.26 * t)
          else if (bush || j % 2) col.setRGB(r(0.38, 0.92), r(0.69, 1.14), r(0.41, 0.89))
          col.multiplyScalar(0.31 + t * 0.94)
          const k = g.flex.length
          leaf(
            px,
            py,
            pz,
            angle,
            size,
            size * (0.42 + t * t),
            size * (red ? 0.254 : bush ? 0.182 : 0.38),
            size * 0.17,
            red ? (i % 4 === 0 ? 6 : 2) : bush ? 5 : j % 2 ? 0 : 4,
            col,
            4,
            0.052,
            r(-1.35, 1.53),
            2,
          )
          for (let f = k; f < g.flex.length; f += 4) {
            g.flex[f] += height * 0.172 * t * t
            g.flex[f + 1] = 0
            g.flex[f + 2] = 1.21
            g.flex[f + 3] = 0.13
          }
        }
      }
      anchor(x, -0.098, z, 0.62)
    }
  }
  anchor(0, 0, 0, 0)
  while (botany.length < g.flex.length) botany.push(0, 0, 0, 0)
  const mesh = g.mesh(leafMat, id === 'cuba' ? 178 : 102)
  mesh.renderOrder = 2
  const geometry = mesh.geometry
  geometry.setAttribute('anchor', new T.Float32BufferAttribute(ties, 4))
  geometry.setAttribute('botany', new T.Float32BufferAttribute(botany, 4))
  ties.length = botany.length = 0
  if (g.smallLeaves) {
    // Analytic sphere normals keep a tiny growing bead smooth all the way
    // down to zero radius, even at the poles and across the UV seam.
    const { normal, position, uv } = geometry.attributes
    for (const { first, end } of beads) {
      const radius = uv.getY(first)
      const x = position.getX(first),
        y = position.getY(first) + 0.93 * radius,
        z = position.getZ(first)
      for (let i = first; i < end; i++)
        normal.setXYZ(
          i,
          (position.getX(i) - x) / radius,
          (position.getY(i) - y) / (0.93 * radius),
          (position.getZ(i) - z) / radius,
        )
    }
    // Thousands of tiny leaves share one draw. Keep the height and anchor
    // buffers editable at full precision, and pack the static attributes.
    for (const name of ['normal', 'color', 'uv', 'flex', 'botany']) {
      const attr = geometry.getAttribute(name)
      const data = new Uint16Array(attr.array.length)
      for (let i = 0; i < data.length; i++) data[i] = T.DataUtils.toHalfFloat(attr.array[i])
      geometry.setAttribute(name, new T.Float16BufferAttribute(data, attr.itemSize))
    }
    mesh.userData.pearls = beads.map(({ first, site }) => {
      site.phase = geometry.attributes.botany.getZ(first)
      site.bend = geometry.attributes.flex.getX(first)
      site.sway = geometry.attributes.flex.getY(first)
      return site
    })
  }
  if (roots.length) {
    const { position, anchor } = geometry.attributes
    const crown = geometry.boundingSphere!.clone()
    const rest = new Float32Array(position.count)
    for (let i = 0; i < rest.length; i++) rest[i] = position.getY(i)
    // Fit separate crowns to the actual bank under each root, including
    // after moving, scaling or rotating a whole cluster in the editor.
    mesh.userData.update = (item: Item) => {
      const a = (item.angle * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a)
      const centre = floorY(item.x, item.z, tank)
      let low = 0,
        high = 0
      for (const { start, end, x, y: base, z } of roots) {
        const y = floorY(item.x + (c * x + s * z) * item.scale, item.z + (c * z - s * x) * item.scale, tank)
        const lift = ((y - centre) / item.scale) * (1 - clamp(item.y / 0.62))
        low = Math.min(low, lift)
        high = Math.max(high, lift)
        for (let i = start; i < end; i++) {
          position.setY(i, rest[i] + lift)
          anchor.setY(i, base + lift)
        }
      }
      for (const { first, site } of beads) {
        const x = position.getX(first),
          z = position.getZ(first)
        site.radius = geometry.attributes.uv.getY(first) * item.scale
        site.point.set(
          item.x + (c * x + s * z) * item.scale,
          centre + item.y + position.getY(first) * item.scale + 0.93 * site.radius,
          item.z + (c * z - s * x) * item.scale,
        )
        site.gain = Math.min(1, item.scale ** 2 / 0.23)
        const dx = x - anchor.getX(first),
          dz = z - anchor.getZ(first)
        site.axis
          .set(c * dx + s * dz, position.getY(first) - anchor.getY(first), c * dz - s * dx)
          .multiplyScalar(item.scale)
        site.axis.y += 0.93 * site.radius
      }
      position.needsUpdate = anchor.needsUpdate = true
      // Only height varies. The original sphere swept through [low, high]
      // encloses every updated tip without rescanning all vertices twice.
      const bound = geometry.boundingSphere!.copy(crown)
      bound.center.y += (low + high) / 2
      bound.radius += (high - low) / 2
    }
  }
  mesh.castShadow = id !== 'willow' && id !== 'carpet' && id !== 'pearl' && id !== 'cuba'
  mesh.receiveShadow = true
  return mesh
}
