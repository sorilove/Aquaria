// Observe the unmodified deterministic simulation at half-second intervals.
import assert from 'node:assert/strict'
import { BACK, EDGE, FRONT, WATER, kinds } from '../src/world/catalog.ts'
import { Life } from '../src/world/life.ts'
import { preset } from '../src/world/setups.ts'

export const inhabited = ['forest', 'reef', 'zen', 'meadow', 'ruin']

export function observe(tank, seconds) {
  const life = new Life(tank, preset(tank))
  const fish = life.animals.filter((a) => ['school', 'glide', 'bottom'].includes(kinds[a.kind].mode))
  let left = 0,
    right = 0,
    centre = 0,
    front = 0,
    back = 0,
    both = 0,
    samples = 0
  for (let step = 0; step < 40 * seconds; step++) {
    if (step % 20 === 0) {
      const previousLeft = left,
        previousRight = right
      for (const {
        pos: { x, y, z },
      } of fish) {
        assert.ok(Math.abs(x) < EDGE && z >= BACK && z <= FRONT && y >= 0 && y < WATER, tank)
        left += Number(x < (-2 * EDGE) / 3)
        right += Number(x > (2 * EDGE) / 3)
        centre += Number(Math.abs(x) < EDGE / 3)
        front += Number(z > 3)
        back += Number(z < -3)
      }
      both += Number(left > previousLeft && right > previousRight)
      samples++
    }
    life.update(0.025)
  }
  return { left, right, centre, front, back, both, samples, count: fish.length, total: samples * fish.length }
}

if (import.meta.main) {
  const chosen = process.argv.slice(2)
  const pct = (n, d) => ((100 * n) / d).toFixed(1) + '%'
  const rows = []
  for (const tank of chosen.length ? chosen : inhabited) {
    assert.ok(inhabited.includes(tank))
    const { left, right, centre, both, total, samples, count } = observe(tank, 120)
    rows.push({
      tank,
      count,
      samples,
      centre: pct(centre, total),
      outer: pct(left + right, total),
      simultaneous: pct(both, samples),
    })
  }
  console.table(rows)
}
