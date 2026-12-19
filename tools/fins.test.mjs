import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Ray, Vector3, Color, DataTexture, ShaderLib, Texture } from 'three'
import { fishGeometry, plans, flankGrid } from '../src/scene/fish.ts'
import { atlasSize, kinds } from '../src/world/catalog.ts'
import { depthFor, Surface } from '../src/scene/geometry.ts'
import { fishSkin } from '../src/scene/fishSkin.ts'
import { TransmittedLight } from '../src/scene/lens.ts'
import { deformFish } from '../src/scene/swimShader.ts'

const species = Object.keys(plans)

test('Fish surface normals match Three.js before smoothing across fin roots', (t) => {
  const finish = Surface.prototype.finish
  let checked = 0
  t.mock.method(Surface.prototype, 'finish', function (...args) {
    const geometry = finish.apply(this, args)
    const actual = geometry.getAttribute('normal')
    geometry.deleteAttribute('normal')
    geometry.computeVertexNormals()
    const expected = geometry.getAttribute('normal')
    assert.ok(Buffer.from(actual.array.buffer).equals(Buffer.from(expected.array.buffer)))
    geometry.setAttribute('normal', actual)
    checked++
    return geometry
  })
  for (const k of species) fishGeometry(k).dispose()
  assert.equal(checked, species.length)
})

test('Shadow and visible fins deform against the same shoulder without a second atlas cut', () => {
  const map = new Texture(),
    spine = new DataTexture()
  const geometry = fishGeometry('clown')
  const flank = geometry.userData.flank
  const surface = fishSkin('clown', map, spine, new Color(), new TransmittedLight(), flank)
  const depth = depthFor(surface)
  for (const [mat, lib] of [
    [surface, ShaderLib.phong],
    [depth, ShaderLib.depth],
  ]) {
    const compiled = { ...lib, uniforms: {} }
    mat.onBeforeCompile(compiled)
    assert.ok(compiled.vertexShader.includes(deformFish))
    assert.equal(compiled.uniforms.finWall.value, flank)
    assert.equal(compiled.uniforms.spineMap.value, spine)
    if (mat === depth)
      assert.doesNotMatch(compiled.fragmentShader, /#include <(map_fragment|alphatest_fragment)>/)
    else assert.match(compiled.fragmentShader, /paired/)
  }
  surface.dispose()
  map.dispose()
  spine.dispose()
  geometry.dispose()
})

function membrane(f, i) {
  return f.getW(i) > 0.5 && f.getW(i) < 1.22
}
function hingeIndices(g) {
  const { flex: f, position: p } = g.attributes
  const ring = []
  for (let i = 0; i < f.count; i++) if (membrane(f, i) && f.getX(i) === 1) ring.push(i)
  return ring.sort((i, j) => p.getY(j) - p.getY(i))
}

// A mere overlap in the resting model cannot detect a split under
// animation. Each segment must have one index pair shared by both sides.
test('Dorsal and anal rays share a single indexed edge with the tail in every species', () => {
  assert.equal(species.length, 20)
  for (const kind of species) {
    const g = fishGeometry(kind)
    const { flex: f, position: p, anatomy: a, uv } = g.attributes
    const ring = hingeIndices(g)
    assert.ok(ring.length > 25, kind)
    const segments = new Map()
    const faces = g.index.array
    for (let j = 0; j < faces.length; j += 3) {
      for (let k = 0; k < 3; k++) {
        const i = faces[j + k],
          next = faces[j + ((k + 1) % 3)],
          third = faces[j + ((k + 2) % 3)]
        if (!membrane(f, i) || f.getX(i) !== 1 || f.getX(next) !== 1) continue
        const key = Math.min(i, next) * p.count + Math.max(i, next)
        const stride = f.getX(third) - 1
        segments.set(key, (segments.get(key) || 0) | (stride < 0 ? 1 : stride > 0 ? 2 : 0))
      }
    }
    let shared = 0
    for (let r = 1; r < ring.length; r++) {
      const u = ring[r - 1],
        v = ring[r]
      assert.ok(p.getY(u) > p.getY(v), kind + ' has duplicate hinge samples')
      const key = Math.min(u, v) * p.count + Math.max(u, v)
      const free = f.getY(u) !== 0 || f.getY(v) !== 0
      assert.equal(segments.get(key), free ? 3 : 2, kind + ' segment ' + r)
      if (free) shared++
    }
    assert.ok(shared >= 24, kind)
    let anchors = 0
    for (let i = 0; i < p.count; i++)
      if (f.getW(i) === 0 && f.getX(i) === 1) {
        const at = ring.find((v) => p.getY(v) === p.getY(i))
        assert.ok(at !== undefined, kind)
        assert.equal(p.getX(at), p.getX(i), kind)
        assert.equal(p.getZ(at), p.getZ(i), kind)
        assert.equal(uv.getY(at), uv.getY(i), kind)
        assert.equal(uv.getX(at), uv.getX(i), kind)
        // All displacement terms vanish at the common points.
        for (const val of [f.getY(at), f.getZ(at), a.getX(at), a.getZ(at)])
          assert.equal(Math.abs(val), 0, kind)
        anchors++
      }
    assert.ok(anchors >= 24, kind)
    g.dispose()
  }
})

test('Both lobes of a double tail grow from one fork behind the peduncle', () => {
  for (const k of ['gold', 'cap']) {
    const g = fishGeometry(k)
    const { flex: f, anatomy: a, position: p } = g.attributes
    const fork = new Map(),
      mirror = new Map()
    const faces = g.index.array
    for (let j = 0; j < faces.length; j += 3) {
      const tri = faces.subarray(j, j + 3)
      if (!membrane(f, tri[0])) continue
      for (const i of tri)
        if (!a.getZ(i))
          for (const n of tri) {
            const side = a.getZ(n)
            if (side) fork.set(i, (fork.get(i) || 0) | (side > 0 ? 1 : 2))
          }
    }
    assert.equal(fork.size, hingeIndices(g).length, k)
    for (const [index, bits] of fork) {
      assert.equal(bits, 3, k)
      assert.ok(f.getX(index) > 1.05, k)
      assert.equal(Math.abs(a.getW(index)), 0, k)
    }
    for (let i = 0; i < p.count; i++)
      if (membrane(f, i) && a.getZ(i) !== 0) {
        const key = p.getX(i) + ',' + p.getY(i)
        if (a.getZ(i) < 0) mirror.set(key, i)
        else {
          const j = mirror.get(key)
          assert.ok(j !== undefined, k)
          assert.equal(a.getZ(i), -a.getZ(j))
          assert.ok(Math.abs(p.getZ(i) - 2 * a.getW(i) - p.getZ(j)) < 1e-7, k)
          mirror.delete(key)
        }
      }
    assert.equal(mirror.size, 0)
    g.dispose()
  }
})

test('Corneas and appendages attach to the body and the folding envelope follows its surface', () => {
  const ray = new Ray(),
    hit = new Vector3()
  for (const k of species) {
    const g = fishGeometry(k)
    const { flex: f, anatomy: a, position: p } = g.attributes
    const faces = g.index.array,
      body = []
    for (let i = 0; i < faces.length; i += 3) {
      if (f.getW(faces[i]) !== 0) continue
      const tri = Array.from(faces.subarray(i, i + 3), (n) => new Vector3().fromBufferAttribute(p, n))
      body.push([Math.min(...tri.map((v) => v.x)), Math.max(...tri.map((v) => v.x)), tri])
    }
    let roots = 0,
      rims = 0
    const lensStride = kinds[k].length < 1.1 ? 21 : 33
    for (let i = 0; i < p.count; i++) {
      const part = f.getW(i)
      const rim = part === -1 && f.getW(i + lensStride) !== -1
      if (!rim && (part < 1.22 || (part > 1.8 ? f.getZ(i) : a.getW(i)) !== 0)) continue
      ray.origin.set(p.getX(i), p.getY(i), 0)
      ray.direction.set(0, 0, Math.sign(p.getZ(i)))
      const inside = body.some(
        ([lo, hi, t]) =>
          ray.origin.x >= lo &&
          ray.origin.x <= hi &&
          ray.intersectTriangle(t[0], t[1], t[2], false, hit) &&
          Math.abs(hit.z) > Math.abs(p.getZ(i)),
      )
      assert.ok(inside, k + ' root ' + i + ' part ' + part)
      if (rim) rims++
      else roots++
    }
    assert.ok(roots >= 30, k)
    assert.equal(rims, lensStride * 2, k)
    // Check 210 independent surface intersections per species. Requiring
    // the support to stay within the width of a ray prevents a fan from
    // floating or disappearing into the fish on its return stroke.
    const wall = g.userData.flank
    assert.equal(wall.length, flankGrid.count * 4)
    assert.ok(wall.every(Number.isFinite))
    let first = 0
    while (first < p.count && Math.abs(f.getW(first) - 1.6) > 0.001) first++
    assert.ok(first < p.count)
    ray.direction.set(0, 0, 1)
    for (let j = 0; j < 14; j++)
      for (let h = -7; h <= 7; h++) {
        const v = h * 0.1,
          at = 4 * (j + flankGrid.lead)
        ray.origin.set(a.getX(first) + flankGrid.stride * j, wall[at] + v * wall[at + 1], 0)
        const width = (wall[at + 2] - wall[at + 3] * v) * Math.sqrt(1 - v * v)
        assert.ok(
          body.some(
            ([lo, hi, t]) =>
              ray.origin.x >= lo && ray.origin.x <= hi && ray.intersectTriangle(...t, false, hit),
          ),
          k,
        )
        assert.ok(Math.abs(hit.z - width) < 0.0025, k + ' at rib ' + j + ', height ' + v)
      }
    g.dispose()
  }
})

test('Contour geometry is finite and follows the tissue that supports it', () => {
  for (const k of species) {
    const {
      page,
      crop: [x, y, w, h],
    } = kinds[k]
    const [W, H] = atlasSize(page)
    const mask = (u, v) => ((u * W - x) / w - 0.5) ** 2 + (((1 - v) * H - y) / h - 0.5) ** 2 < 0.45 ** 2
    const g = fishGeometry(k, mask)
    const { position: p, flex: f, anatomy: a, uv, finSupport: support } = g.attributes
    for (const attr of Object.values(g.attributes)) {
      assert.equal(attr.count, p.count, k)
      assert.ok(attr.array.every(Number.isFinite), k)
    }
    const faces = g.index.array
    assert.ok(
      faces.every((i) => i < p.count),
      k,
    )
    let pairs = 0
    const edges = new Map()
    const live = new Set()
    // Test the actual solid. Each face must share its three edges with
    // its neighbours, including the transition to the narrow side wall.
    for (let j = 0; j < faces.length; j += 3) {
      if (!support.getZ(faces[j])) continue
      for (let l = 0; l < 3; l++) {
        const i = faces[j + l],
          n = faces[j + ((l + 1) % 3)]
        assert.ok(support.getZ(i) !== 0, k)
        live.add(i)
        const id = Math.min(i, n) * p.count + Math.max(i, n)
        edges.set(id, (edges.get(id) || 0) + 1)
      }
    }
    for (const uses of edges.values())
      assert.ok(uses === 2 || (uses === 3 && (k === 'gold' || k === 'cap')), k + ' open edge')
    for (let i = 0; i < p.count; i++) {
      if (!support.getZ(i)) continue
      assert.ok(live.has(i) && live.has(i + 1), k)
      assert.ok(membrane(f, i) || Math.abs(f.getW(i) - 1.6) < 0.001, k)
      const thickness = p.getZ(i) - p.getZ(i + 1)
      // Only the fleshy part of paired fins thickens into a shoulder.
      // Preserve the original thin membrane limit everywhere else.
      const fan = Math.abs(f.getW(i) - 1.6) < 0.001
      if (fan && a.getW(i) < 0.43) {
        const span = a.getW(i)
        assert.ok(Math.abs(thickness - (0.0048 - 0.00156 * span + 0.0112 * (1 - span / 0.43) ** 2)) < 1e-6, k)
      } else assert.ok(thickness > 0.001 && thickness < 0.006, k)
      assert.equal(support.getZ(i), -support.getZ(i + 1))
      assert.ok(Math.abs(thickness - 2 * support.getZ(i)) < 1e-6)
      assert.equal(p.getX(i), p.getX(i + 1))
      assert.equal(p.getY(i), p.getY(i + 1))
      for (const attr of [a, f, uv])
        for (let c = 0; c < attr.itemSize; c++)
          assert.equal(attr.getComponent(i, c), attr.getComponent(i + 1, c), k)
      i++
      pairs++
    }
    assert.ok(pairs > 700, k)
    assert.equal(live.size, 2 * pairs, k)
    g.dispose()
  }
})

test('The oral disc and moving lip share the same opening and motion around all 20 jaws', () => {
  for (const kind of species) {
    const g = fishGeometry(kind)
    const { position: p, flex: f } = g.attributes
    const rim = [],
      mouth = []
    for (let i = 0; i < p.count; i++) {
      if (f.getW(i) === -3) rim.push([p.getX(i), p.getY(i), p.getZ(i), f.getZ(i)])
      if (f.getW(i) === -4) mouth.push([p.getX(i), p.getY(i), p.getZ(i), f.getZ(i)])
    }
    assert.equal(mouth.length, 23 * 5, kind)
    assert.deepEqual(rim.slice(0, 23), mouth.slice(-23), kind)
    g.dispose()
  }
})
