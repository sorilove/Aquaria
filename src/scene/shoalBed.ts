import * as T from 'three'
import { clamp, floorY, rng } from '../world/catalog.ts'
import type { Tank } from '../world/catalog.ts'
import { Surface, tau } from './geometry.ts'
import type { V3 } from './geometry.ts'
import type { PebbleShade } from './bed.ts'
import type { Assets } from './assets.ts'

// Angular gravel chips accumulate near a larger stone, or form a thin
// streak along the trough between two ripples. One instanced draw.
export function grit(tank: Tank, rock: T.InstancedMesh, material: T.Material, marine: boolean) {
  const r = rng(marine ? 31259 : 92812)
  const count = 8800
  const grain = new T.IcosahedronGeometry(1, 0)
  const pos = grain.getAttribute('position')
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j),
      y = pos.getY(j),
      z = pos.getZ(j)
    const f = 1 + 0.23 * Math.sin(x * 11 + z * 14 + y * 10)
    pos.setXYZ(j, x * f + 0.18 * y, y * f, z * (2.1 - f))
  }
  grain.computeVertexNormals()
  const pieces = new T.InstancedMesh(grain, material, count)
  const tint = new T.Color()
  const obj = new T.Object3D()
  const m = new T.Matrix4()
  let x0 = 0,
    z0 = 0,
    theta = 0,
    s = 0
  for (let i = 0; i < count; i++) {
    if (i % 7 === 0) {
      if (i % 3 !== 0) {
        rock.getMatrixAt(Math.floor(r(0, rock.count)), m)
        x0 = m.elements[12]
        z0 = m.elements[14]
        theta = r(-0.54, 0.54)
        s = r(0.24, 0.88)
      } else {
        x0 = r(-13.2, 13.2)
        z0 = r(-5.98, 5.48)
        theta = r(-0.83, 0.45)
        s = r(0.34, 1.36)
      }
    }
    const drift = r(-s, s) * r(),
      offset = r(-0.27, 0.27)
    const x = clamp(x0 + Math.cos(theta) * drift, -13.56, 13.56)
    const z = clamp(z0 + offset + Math.sin(theta) * drift, -6.27, 5.67)
    const rad = (0.01 + 0.046 * r() ** 2.88) * (1.13 - 0.51 * Math.abs(drift / s))
    obj.scale.set(rad * r(0.72, 1.58), rad * r(0.36, 0.91), rad * r(0.65, 1.14))
    obj.position.set(x, floorY(x, z, tank) + 0.08 * rad, z)
    obj.rotation.set(r(-0.55, 0.75), r(-3.14, 3.14), r(-0.52, 0.52))
    obj.updateMatrix()
    pieces.setMatrixAt(i, obj.matrix)
    const hue = marine ? r(0.026, 0.111) : r(0.032, 0.106)
    const lightness = (marine ? 0.45 : 0.26) + r(-0.096, 0.394)
    pieces.setColorAt(i, tint.setHSL(hue, r(0.054, 0.32), lightness, T.SRGBColorSpace))
  }
  pieces.receiveShadow = true
  pieces.name = 'grit'
  return pieces
}

// Ground fragments are curved, two-sided meshes, not painted onto the
// floor. Keep deposits in a fixed seeded order so amount can be scrubbed
// without regenerating or relocating the objects already on the bottom.
export function deposits(art: Assets, tank: Tank, marine: boolean) {
  const r = rng(marine ? 915482 : 894471)
  const body = new Surface()
  const stamps: T.Matrix4[] = [],
    ends: number[] = [0]
  const obj = new T.Object3D()
  const scratch = new T.Color()
  const n = marine ? 312 : 201
  for (let i = 0; i < n; i++) {
    const x0 = i % 4 === 0 ? r(-11.44, 11.44) : (i % 2 ? -1 : 1) * r(1.31, 8.2)
    const z0 = i % 4 === 0 ? r(-3.85, 4.97) : r(-1.23, 3.72) + 0.59 * Math.sin(x0 * 1.55)
    const yaw = r(0, tau),
      co = Math.cos(yaw),
      si = Math.sin(yaw)
    const half = (marine ? 0.044 : 0.082) + (marine ? 0.109 : 0.238) * r() ** 1.91
    const width = half * (marine ? r(0.61, 1.09) : r(0.19, 0.54))
    const h0 = floorY(x0, z0, tank)
    const jitter = r(0, tau)
    function at(x: number, z: number, y: number): V3 {
      const a = x0 + co * x - si * z
      const b = z0 + si * x + co * z
      return [a, floorY(a, b, tank) + y, b]
    }
    function point(x: number, z: number, y: number, u: number, v: number, tint: T.Color, brightness: number) {
      const [a, h, b] = at(x, z, y)
      body.vertex(
        a,
        h,
        b,
        u * 0.24 + jitter,
        v * 0.29 + 0.717 * jitter,
        scratch.copy(tint).multiplyScalar(brightness),
      )
    }
    const branch = marine ? i % 3 === 0 : i % 3 === 2
    const tint = new T.Color().setHSL(
      marine ? r(0.016, 0.121) : branch ? r(0.034, 0.095) : i % 4 ? r(0.044, 0.119) : r(0.128, 0.202),
      marine ? r(0.078, 0.45) : r(0.34, 0.62),
      marine ? r(0.47, 0.81) : branch ? r(0.23, 0.38) : r(0.212, 0.475),
      T.SRGBColorSpace,
    )
    if (branch) {
      const rad = half * (marine ? 0.154 : 0.044)
      const lift = (marine ? 0.088 : 0.037) * half
      const spot = (t: number) =>
        at(t * half, 0.11 * half * Math.sin(t * 3.7 + jitter), rad * 0.31 + lift * (1 - t * t))
      body.tube(
        [spot(-1), spot(-0.42), spot(0.19), spot(1)],
        [0.71 * rad, rad, 0.91 * rad, 0.43 * rad],
        tint,
        7,
        5,
        0.44,
        undefined,
        0.131,
      )
      const tip = spot(0.23)
      body.tube(
        [tip, at(0.39 * half, 0.21 * half, rad), at(0.57 * half, 0.41 * half, 0.008)],
        [rad * 0.72, rad * 0.26],
        tint,
        4,
        5,
        0.26,
      )
    } else if (marine) {
      const extent = r(0.76, 1.11),
        ribs = Math.round(r(8, 15)),
        raised = r(0.24, 0.53)
      const shard = i % 5 === 0
      const band = r(-0.39, 0.27)
      // Ribs radiate from the hinge. The fractured edge of a shell sits
      // slightly proud of the substrate, while the hinge is half buried.
      body.grid(28, 7, (u, t) => {
        const a = extent * (u * 2 - 1)
        const rib = Math.cos(tau * u * ribs)
        const lip = (0.091 + 0.91 * t) * (1 + 0.038 * rib - 0.043 * Math.cos(4 * a + jitter))
        const shape = 1 - (shard ? 0.39 * clamp(5 * u - 2.2) : 0)
        const length = lip * shape
        const x = half * (1.84 * length * Math.cos(a) - 0.95)
        const z = width * 1.23 * length * Math.sin(a)
        const y =
          half * (0.006 + Math.sin(length * 2.97) * raised * (1 - 0.53 * a * a) + 0.043 * length * rib)
        const banding = 1 + band * Math.sin(14 * t + 1.85 * a) + 0.093 * Math.sin(48 * t - 0.48 * rib)
        point(x, z, y, u, t, tint, banding * (0.93 + 0.154 * rib + 0.24 * t))
      })
    } else {
      const bow = r(-0.43, 0.57),
        curve = r(-0.23, 0.36),
        tip = r(0.008, 0.24)
      const notched = i % 5 === 1
      // Fold a fallen leaf around its central vein and curl one edge.
      body.grid(6, 15, (u, t) => {
        const f = 2 * u - 1
        const outline = Math.sin(Math.PI * (0.026 + 0.956 * t)) ** 0.69
        const tear = notched && f > 0.2 ? 1 - 0.61 * Math.max(0, 1 - 15 * Math.abs(t - 0.4)) : 1
        const span =
          outline * width * (0.83 + 0.37 * t) * tear * (1 + 0.1 * Math.sin(t * 29 + jitter + 2 * f))
        const x = half * (t * 2 - 1) + 0.044 * f * f * half
        const z = f * span + width * bow * outline
        const y =
          width * (0.017 + tip * t * t + 0.047 * outline + 0.24 * f * f * outline + curve * f * outline) +
          0.0029 * Math.cos(11 * t + jitter)
        point(
          x,
          z,
          y,
          u,
          t,
          tint,
          (f === 0 ? 1.36 : 1 - 0.28 * Math.abs(f)) *
            (0.79 + 0.26 * Math.sin(2.8 * t) + 0.079 * Math.sin(t * 37 + jitter)),
        )
      })
      const p = at(-half, 0, 0.003)
      body.tube(
        [p, at(-half * 1.16, -bow * width * 0.32, 0.005), at(-half * 1.39, -bow * width * 0.47, 0.001)],
        width * 0.047,
        tint,
        4,
        4,
      )
    }
    ends.push(body.faces.length)
    obj.position.set(x0, h0, z0)
    obj.scale.set(half * 0.98, 0.021, branch ? half * 0.087 : 0.78 * width)
    obj.rotation.y = -yaw
    obj.updateMatrix()
    stamps.push(obj.matrix.clone())
  }
  const map = marine ? 'coral' : 'bark'
  const mat = new T.MeshStandardMaterial({
    map: art.maps[map + '_diff'],
    normalMap: art.maps[map + '_nor_gl'],
    normalScale: new T.Vector2(0.47, 0.47),
    color: new T.Color().setScalar(marine ? 3.84 : 5.26),
    side: T.DoubleSide,
    roughness: marine ? 0.64 : 0.88,
    vertexColors: true,
  })
  const mesh = new T.Mesh(body.finish(false), mat)
  mesh.name = 'deposits'
  mesh.receiveShadow = true
  return {
    mesh,
    show(amount: number, shade: PebbleShade) {
      const count = Math.round((amount * n) / 100)
      mesh.visible = count > 0
      mesh.geometry.setDrawRange(0, ends[count])
      for (let j = 0; j < count; j++) shade.stamp(stamps[j])
    },
  }
}
