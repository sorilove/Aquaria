import type { PerspectiveCamera } from 'three'
import type { CameraRig } from '../scene/camera.ts'
import type { Settings } from '../world/catalog.ts'
import type { Outlet } from '../world/flow.ts'
import { clamp, EDGE, WATER } from '../world/catalog.ts'

export function listener(camera: PerspectiveCamera, mode: CameraRig['mode']) {
  const wet = mode === 'dive' || mode === 'follow'
  const p = camera.position
  const depth = wet ? clamp((WATER - p.y) / WATER) : 0
  const overhead = mode === 'display' ? clamp(camera.matrixWorld.elements[9] * 1.6) : 0
  return { p, right: camera.matrixWorld.elements, wet, depth, overhead, display: mode === 'display' }
}
type Listener = ReturnType<typeof listener>

// Relative to the camera's right axis, including rotations when following a fish.
// Outside, frame the whole tank without letting a narrow viewport push it out of earshot.
export function hear(ear: Listener, x: number, y: number, z: number) {
  const { p, right, wet } = ear
  const dx = x - p.x,
    dy = y - p.y,
    dz = z - p.z
  const distance = Math.hypot(dx, dy, dz)
  const side = dx * right[0] + dy * right[1] + dz * right[2]
  const pan = clamp(side / (wet ? 2.2 + distance : EDGE * 1.04), -0.9, 0.9)
  const gain = wet ? 1.65 / (1 + distance * 0.14) : ear.display ? 0.74 + ear.overhead * 0.17 : 1
  return { pan, gain }
}

// Keep the number of audio sources fixed even with many devices. Use two
// independent playbacks of the same loop at different offsets for the air stones.
export function mixRoom(ear: Listener, jets: readonly Outlet[], s: Settings) {
  let stream = 0,
    streamSide = 0,
    left = 0,
    right = 0,
    motor = 0,
    motorSide = 0
  for (const jet of jets) {
    const { id, pos } = jet
    const air = id === 'air' || id === 'bio'
    const { pan, gain } = hear(ear, pos.x, pos.y, pos.z)
    // A spray bar has seven holes, but only one motor.
    const power = (jet.power * gain) / (id === 'spray' ? 7 * 0.52 : 1)
    const nearTop = clamp(1 - (WATER - pos.y) * 0.17)
    const flow = power * (air ? 0 : id === 'pump' ? 0.14 : id === 'spray' ? 1.35 : 1) * (0.25 + 0.9 * nearTop)
    const hum = power * (air ? 0.37 : 1)
    const foam = power * (air ? 1 : id === 'pump' ? 0.045 : 0.18)
    stream += flow
    streamSide += flow * pan
    motor += hum
    motorSide += hum * pan
    left += foam * (0.5 - pan * 0.5)
    right += foam * (0.5 + pan * 0.5)
  }
  const current = s.current / 100,
    waves = s.waves / 100,
    bubbles = s.bubbles / 100
  const { wet, depth, display, overhead } = ear
  const surface = wet ? 0.42 - 0.26 * depth : display ? 0.69 + overhead * 0.32 : 1
  const flow = current * 0.46 + waves * 0.49 + stream * 0.43
  const limit = (x: number) => x / (0.6 + x * 0.65)
  return {
    current: limit(flow) * (wet ? 0.18 : 0.315 * surface),
    cascade: limit(stream) * (0.79 + 0.21 * waves) * surface,
    cascadePan: stream ? streamSide / stream : 0,
    left: limit(left * bubbles) * (wet ? 0.51 : 0.21 * surface),
    right: limit(right * bubbles) * (wet ? 0.51 : 0.21 * surface),
    motor: limit(motor) * (wet ? 0.63 : 0.39),
    motorPan: motor ? (motorSide / motor) * 0.62 : 0,
    depth: wet ? limit(flow) * (0.48 + 0.47 * depth) : 0,
    waterCutoff: wet ? 1800 - 1100 * depth : 8400 + overhead * 4600,
    bubbleCutoff: wet ? 3800 - 1200 * depth : 9700,
  }
}
