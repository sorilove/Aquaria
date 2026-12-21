import type { Item } from './catalog.ts'

// The editor mutates item coordinates in place. Keep previous values and
// invalidate both ends of a move, so deleting an overlapping object also
// reveals the correct layer beneath it.
export class Footprints {
  private previous = new Map<number, Item>()

  changed(items: Item[], radius: (it: Item) => number) {
    let left = Infinity,
      right = -Infinity,
      back = Infinity,
      front = -Infinity
    function cover(it: Item) {
      const r = radius(it)
      if (!r) return
      left = Math.min(left, it.x - r)
      right = Math.max(right, it.x + r)
      back = Math.min(back, it.z - r)
      front = Math.max(front, it.z + r)
    }
    const next = new Map<number, Item>()
    for (const it of items) {
      const old = this.previous.get(it.uid)
      if (
        old &&
        old.id === it.id &&
        old.x === it.x &&
        old.y === it.y &&
        old.z === it.z &&
        old.angle === it.angle &&
        old.scale === it.scale
      ) {
        next.set(it.uid, old)
        continue
      }
      if (old) cover(old)
      cover(it)
      next.set(it.uid, { ...it })
    }
    for (const [uid, old] of this.previous) if (!next.has(uid)) cover(old)
    this.previous = next
    return left <= right ? { left, right, back, front } : undefined
  }
}
