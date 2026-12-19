import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { v, tau } from './geometry.ts'
import type { V3 } from './geometry.ts'
import type { Assets } from './assets.ts'

export class Kit {
  group = new T.Group()
  art: Assets
  private batches = new Map<T.Material, T.BufferGeometry[]>()
  constructor(art: Assets) {
    this.art = art
  }
  material(c: number, rough = 0.63, metal = 0.08) {
    return new T.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough, side: T.DoubleSide })
  }
  texture(key: string, c: number, normal = 0.68) {
    const m = this.material(c, 0.86, 0)
    m.map = this.art.maps[key + '_diff']
    m.normalMap = this.art.maps[key + '_nor_gl']
    m.normalScale.setScalar(normal)
    return m
  }
  piece(m: T.Material, g: T.BufferGeometry, p: V3, rot: V3 = [0, 0, 0]) {
    if (!this.batches.has(m)) this.batches.set(m, [])
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)))
    g.translate(...p)
    this.batches.get(m)!.push(g)
  }
  box(m: T.Material, p: V3, d: V3, round = 0.02, rot?: V3) {
    const g = round ? new RoundedBoxGeometry(...d, 2, round) : new T.BoxGeometry(...d)
    this.piece(m, g, p, rot)
  }
  cyl(m: T.Material, p: V3, r: number, h: number, rt = r, rot?: V3, n = 24) {
    this.piece(m, new T.CylinderGeometry(rt, r, h, n), p, rot)
  }
  torus(m: T.Material, p: V3, r: number, wire: number, rot?: V3, arc = tau) {
    this.piece(m, new T.TorusGeometry(r, wire, 8, 32, arc), p, rot)
  }
  lathe(m: T.Material, p: V3, lines: number[][], rot?: V3, n = 32) {
    const g = new T.LatheGeometry(
      lines.map(([x, y]) => new T.Vector2(x, y)),
      n,
    )
    this.piece(m, g, p, rot)
  }
  cord(m: T.Material, path: V3[], r: number, sides = 8, steps = 16) {
    const line = new T.CatmullRomCurve3(path.map((p) => v(...p)))
    this.piece(m, new T.TubeGeometry(line, steps, r, sides, false), [0, 0, 0])
  }
  sphere(m: T.Material, p: V3, d: V3) {
    const geom = new T.SphereGeometry(1, 16, 10)
    geom.scale(...d)
    this.piece(m, geom, p)
  }
  finish() {
    for (const [m, gs] of this.batches) {
      if (!gs.length) continue
      const simple = gs.map((g) => {
        const src = g.index ? g.toNonIndexed() : g
        // The batches always use a single material and the same P/N/UV layout.
        src.clearGroups()
        return src
      })
      const g = gs.length === 1 ? gs[0] : mergeGeometries(simple)
      if (gs.length > 1) for (const piece of new Set([...simple, ...gs])) piece.dispose()
      const obj = new T.Mesh(g, m)
      this.group.add(obj)
    }
    return this.group
  }
}
