import { boneCount, type Stroke } from '../world/swimming.ts'

// The four texels after the vertebrae travel with that fish. The live
// renderer and both exposures of the shutter use the identical row layout.
// No extra vertex attributes or per-fish draw calls.
export const poseWidth = boneCount + 4
export function putPose(data: Float32Array, row: number, s: Stroke) {
  const at = row * poseWidth * 4
  data.set(s.path, at)
  let i = at + 4 * boneCount
  // Paired fins. Phase offset on either side of the mean, then excursion.
  data[i++] = s.split
  data[i++] = s.left
  data[i++] = s.right
  data[i++] = s.spread
  data[i++] = s.profile.lift
  data[i++] = s.profile.pliancy
  data[i++] = s.slow
  data[i++] = s.profile.arc
  // Median fins and local water in the moving frame.
  data[i++] = s.fringe
  data[i++] = s.ripple
  data[i++] = s.station.across
  data[i++] = s.station.vertical
  // Propelled tail, passive web motion and a short correcting sweep.
  data[i++] = s.tail
  data[i++] = s.drift
  data[i++] = s.flutter
  data[i] = s.correction
}
