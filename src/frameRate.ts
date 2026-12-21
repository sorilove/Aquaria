export const frameLimits = [0, 60, 30] as const
export type FrameLimit = (typeof frameLimits)[number]
export function frameLimit(value: unknown): FrameLimit {
  return value === 30 || value === 60 ? value : 0
}

// Pace real display callbacks only. Timestamps still feed the simulation,
// and an explicit photograph can always be rendered between two ticks.
export class FrameClock {
  private due = -1
  private limit: FrameLimit = 0

  ready(time: number, limit: FrameLimit) {
    if (!limit) {
      this.limit = 0
      return true
    }
    const step = 1000 / limit
    if (this.limit !== limit || time - this.due >= step || this.due - time > step + 1) {
      this.limit = limit
      this.due = time
    }
    // Keep the fractional remainder. Rounding a 16.67 ms screen tick to
    // 16 ms must not cause every other frame to be skipped.
    if (time + 1 < this.due) return false
    this.due += step
    return true
  }
}
