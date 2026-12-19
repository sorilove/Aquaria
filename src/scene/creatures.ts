import { BufferAttribute, BufferGeometry } from 'three'
import type { Kind } from '../world/catalog.ts'
import { Surface } from './geometry.ts'
import { shrimpGeometry } from './shrimp.ts'
import { turtle } from './turtle.ts'
import { ray } from './ray.ts'
import { seahorse } from './seahorse.ts'
import { crab } from './crab.ts'
import { star } from './star.ts'
import { snail } from './snail.ts'
import { moonJelly } from './jelly.ts'

const species: Partial<Record<Kind, (s: Surface, close: boolean) => void>> = {
  turtle,
  ray,
  seahorse,
  crab,
  star,
  snail,
  jelly: moonJelly,
}

// Reuse the immutable mesh across tank changes, never the instancing
// attributes or GL objects. Changing an animal count cannot invalidate
// the geometry being displayed by another tank.
const shapes = new Map<string, BufferGeometry>()
export function creatureGeometry(k: Kind, close = true) {
  if (k === 'shrimp' || k === 'krill') return shrimpGeometry(k === 'krill', close)
  const key = k + (close ? '-close' : '-far')
  let shape = shapes.get(key)
  if (!shape) {
    const s = new Surface()
    s.curveSamples = 32
    s.primitiveUV = k === 'jelly'
    species[k]!(s, close)
    shape = s.finish()
    shapes.set(key, shape)
  }
  const geometry = new BufferGeometry()
  for (const [name, attr] of Object.entries(shape.attributes))
    geometry.setAttribute(name, new BufferAttribute(attr.array, attr.itemSize, attr.normalized))
  geometry.setIndex(new BufferAttribute(shape.index!.array, 1))
  geometry.boundingSphere = shape.boundingSphere!.clone()
  return geometry
}
