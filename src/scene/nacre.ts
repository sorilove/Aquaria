import * as T from 'three'
import { clamp, rng } from '../world/catalog.ts'
import { Surface, tau } from './geometry.ts'

// A shared hinge in a narrow band, and two convex valves. The inside is a
// different surface: smoother, paler and less fluted than the outside.
export function pearlShell(uid: number) {
  const group = new T.Group(),
    r = rng(uid * 181 + 556)
  const flesh = new Surface(),
    shell = new Surface()
  const ribs = Math.floor(r(13, 17))
  const tint = new T.Color()
  const ochre = new T.Color([0xa46744, 0x8d5142, 0x994430, 0xb67052][uid % 4])
  const rose = new T.Color(0xf1c2a6),
    cream = new T.Color(0xffe7c3)
  const rows = 35,
    columns = ribs * 11
  const open = r(0.988, 1.217)
  const sideGap = 0.017
  for (const side of [-1, 1]) {
    const angle = side > 0 ? open : 0,
      co = Math.cos(angle),
      si = Math.sin(angle)
    const start = shell.points.length / 3
    for (const outer of [true, false]) {
      shell.grid(
        columns,
        rows,
        (u, t) => {
          const theta = (u - 0.5) * 2.747
          const axis = ribs * tau * u + 0.34 * Math.sin(12 * u + 2 * t) + 0.128 * Math.sin(5 * t + 8 * u)
          const flute = 0.5 + 0.5 * Math.cos(axis)
          const shoulder = Math.sin(u * Math.PI) ** 0.46
          const belly = Math.sin(Math.PI * t) ** 0.84
          const cup = belly * shoulder
          const taper =
            t * (0.991 + 0.022 * flute + 0.011 * Math.sin(26 * u + t) + 0.004 * Math.sin(axis * 3) * t * t)
          const x =
            taper * (1.016 * Math.sin(theta) + 0.039 * Math.sin(4 * theta)) + (u - 0.5) * 0.484 * (1 - t)
          const z = taper * (0.528 + 1.055 * Math.cos(theta))
          const ridges = 0.057 * (flute ** 1.17 - 0.41) + 0.0028 * Math.sin(axis * 5)
          const strata = 0.0053 * Math.sin(t * 86 + 0.7 * Math.sin(axis) + 3 * Math.sin(theta * 2))
          const thickness = 0.018 + 0.061 * (1 - t) ** 2 + 0.013 * cup
          const y =
            side *
            (0.286 * cup + 0.03 * t + (ridges + strata) * t * (outer ? 1.07 : 0.66) + (outer ? thickness : 0))
          const stain = 0.5 + 0.39 * Math.cos(61 * u + 4 * t) + 0.09 * Math.sin(101 * u)
          if (outer) tint.copy(ochre).lerp(rose, 0.12 + 0.21 * flute + 0.27 * stain)
          else tint.copy(rose).lerp(cream, 0.37 + 0.34 * flute + 0.14 * Math.sin(theta * 5 + t))
          tint.lerp(ochre, clamp((t - 0.856) * 6) * (0.22 + 0.54 * stain))
          tint.multiplyScalar(
            (0.63 + 0.34 * t + 0.11 * flute + 0.057 * Math.sin(11 * u + 2 * t)) * (outer ? 0.77 : 1),
          )
          shell.vertex(x, 0.248 + side * sideGap + y * co + z * si, -0.72 + z * co - y * si, u, t, tint, [
            outer ? 0 : 1,
            flute,
            0,
            0,
          ])
        },
        side > 0 === outer,
      )
    }
    const stride = columns + 1,
      slice = (rows + 1) * stride
    const join = (a: number, b: number) => {
      if (side > 0) [a, b] = [b, a]
      const c = a + slice,
        d = b + slice
      shell.faces.push(a, c, b, b, c, d)
    }
    for (let i = 0; i < columns; i++) {
      const a = start + i,
        b = a + stride * rows
      join(a, a + 1)
      join(b + 1, b)
    }
    for (let j = 0; j < rows; j++) {
      const a = start + stride * j,
        b = a + columns
      join(a + stride, a)
      join(b, b + stride)
    }
  }
  const mineral = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.41, side: T.DoubleSide })
  mineral.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec4 flex;varying vec4 mantle;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n mantle=vec4(uv,flex.xy);')
    s.fragmentShader =
      'varying vec4 mantle;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        float age=mantle.y*397.+8.*sin(mantle.x*14.)+1.7*mantle.w;
        float rings=sin(age)+.51*sin(age*.49)+.38*sin(age*2.71);
        float fade=1.-smoothstep(.61,4.37,fwidth(age));
        float ribbed=(1.-.6*mantle.z)*rings*fade;
        diffuseColor.rgb*=.939+.077*ribbed+.094*mantle.w;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=.62-.351*mantle.z+.082*ribbed;
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        normal=normalize(normal-.193*vec3(dFdx(ribbed),dFdy(ribbed),0.));
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float iridescent=1.-abs(dot(normal,normalize(vViewPosition)));
        vec3 rainbow=cos(vec3(1.,3.09,5.33)+iridescent*12.39+age*.037);
        outgoingLight+=reflectedLight.indirectDiffuse*mantle.z*(.18+.32*iridescent)*(.6+rainbow);
        #include <opaque_fragment>
      `,
        )
  }
  group.add(new T.Mesh(shell.finish(), mineral))
  // The mantle holds the pearl clear of the hard lower valve.
  const foot = new T.Color(0xe7a05e)
  flesh.sphere([0.03, 0.046, 0.017], [0.435, 0.095, 0.368], foot, 32, 14)
  flesh.sphere([0, 0.241, -0.697], [0.31, 0.056, 0.059], ochre, 24, 8)
  for (let i = 0; i < 4; i++) {
    const phase = r(0, tau)
    flesh.grid(
      76,
      9,
      (u, t) => {
        const a = tau * u,
          b = tau * t
        const wave = Math.sin(a * 7 + phase) * 0.037 + Math.sin(a * 16) * 0.012
        const rad = 0.247 + i * 0.054 + wave + 0.028 * Math.cos(b)
        const x = 0.034 + Math.cos(a) * rad
        const z = 0.062 + 0.778 * Math.sin(a) * rad
        const y = 0.092 + 0.052 * Math.sin(b) + 0.011 * Math.sin(a * 14 + phase) + 0.011 * i
        tint
          .copy(foot)
          .lerp(rose, 0.166 + 0.29 * (1 + Math.sin(a * 2 + phase)))
          .multiplyScalar(0.54 + 0.33 * Math.sin(b))
        flesh.vertex(x, y, z, u, t, tint)
      },
      true,
    )
  }
  group.add(
    new T.Mesh(flesh.finish(false), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.43 })),
  )
  const pearl = new T.MeshStandardMaterial({ color: 0xffefe2, roughness: 0.215, metalness: 0.21 })
  pearl.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 eyeRay=normalize(vViewPosition);
      float grazing=1.-clamp(dot(normal,eyeRay),.0,1.);
      vec3 rNacre=inverseTransformDirection(reflect(-eyeRay,normal),viewMatrix);
      float bands=11.7*grazing+1.63*rNacre.x+1.42*sin(rNacre.z*3.1);
      vec3 opal=.151*cos(bands+vec3(.141,2.51,4.14));
      float lampY=rNacre.y-.89;
      float spot=exp(-65.*lampY*lampY-8.*rNacre.z*rNacre.z);
      float rim=.24+.48*max(.0,rNacre.y)+.24*grazing;
      vec3 fill=reflectedLight.indirectDiffuse;
      outgoingLight=outgoingLight*(.682+opal)+fill*((.42+opal)*rim+spot*1.28+.194*grazing);
      #include <opaque_fragment>
    `,
    )
  }
  const gem = new T.Mesh(new T.SphereGeometry(0.223, 56, 36), pearl)
  gem.position.set(0.031, 0.311, 0.076)
  gem.scale.set(0.99, 1.028, 1.01)
  group.add(gem)
  return group
}
