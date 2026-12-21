import * as T from 'three'
import { BACK, EDGE, FRONT, WATER, clamp, floorY, isWall } from '../world/catalog.ts'
import type { Item, Kind } from '../world/catalog.ts'
import { outside } from '../world/flow.ts'
import type { Life, Animal } from '../world/life.ts'
import { v } from './geometry.ts'
import { throughFront } from './planeLens.ts'

const portraitAspect = 390 / 844
const uprightFov = 68,
  landscapeFov = 44
const fitWidth =
  (portraitAspect * Math.tan((uprightFov * Math.PI) / 360)) / Math.tan((landscapeFov * Math.PI) / 360)

// First view by species: distance, pitch, angle ahead of a broadside,
// and room for the silhouette on a phone held upright.
const framing: Partial<Record<Kind, [number, number, number, number]>> = {
  turtle: [0.836, 0.418, 0.51, 2.87],
  ray: [0.81, 0.711, 0.27, 3.64],
  seahorse: [0.909, 0.047, 0.19, 1.98],
  crab: [0.793, 0.526, 0.33, 3.04],
  star: [0.729, 1.035, 0.08, 2.58],
  snail: [0.706, 0.294, 0.21, 2.89],
  jelly: [0.819, 0.397, 0, 2.69],
  shrimp: [0.755, 0.257, 0.17, 3.24],
  krill: [0.814, 0.17, 0.17, 3.24],
}
const sight = v(),
  relative = v(),
  travel = v()
function obstruction(focus: Animal, life: Life) {
  // Estimate only the first moments of the shot. A passing animal is
  // allowed to cross afterwards. No change to its route or to a drag.
  sight.subVectors(origin, target)
  const length2 = sight.lengthSq()
  let score = 0
  for (const other of life.animals) {
    if (other === focus || other.length < 0.11 * focus.length) continue
    const radius = (other.kind === 'seahorse' ? 0.38 : 0.29) * other.length + 0.154 * focus.length
    travel.subVectors(other.velocity, focus.velocity)
    if (other.pos.distanceToSquared(target) > length2 * 6 + radius * radius * 4) continue
    for (let i = 0; i < 4; i++) {
      relative.subVectors(other.pos, target).addScaledVector(travel, i * 0.67)
      const t = relative.dot(sight) / length2
      if (t < 0.057 || t > 1.09) continue
      const gap = relative.addScaledVector(sight, -t).length()
      const cover = clamp(1 - gap / radius)
      const size = clamp(other.length / (focus.length * (1.21 - t)))
      score += cover * size * (other.kind === 'jelly' ? 0.29 : 1) * (1 - i * 0.16)
    }
  }
  return score
}
const forward = v(),
  right = v(),
  target = v(),
  motion = v(),
  origin = v()
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// Clip the orbit in angle space. Projecting the position straight onto a
// pane can put the lens inside the fish. Choosing a new tangent from the
// sign of that projection flips the view when a drag crosses the normal.
function followView(yaw: number, pitch: number, dist: number, tank: Life['tank']) {
  const side = EDGE - 0.12,
    back = BACK + 0.23,
    front = FRONT + 7.3
  const dy = dist * Math.sin(pitch)
  const viewY = (x: number, z: number) => clamp(target.y + dy, floorY(x, z, tank) + 0.18, WATER - 0.21)
  const reach = dist * Math.cos(pitch)
  const top = viewY(
    clamp(target.x + reach * Math.sin(yaw), -side, side),
    clamp(target.z + reach * Math.cos(yaw), back, front),
  )
  // Retain enough horizontal travel when the floor or surface limits tilt.
  const radius = Math.max(0.82 * reach, Math.sqrt(Math.max(0, (0.8 * dist) ** 2 - (top - target.y) ** 2)))
  const x0 = -side - target.x,
    x1 = side - target.x
  const z0 = back - target.z,
    z1 = front - target.z
  const x = radius * Math.sin(yaw),
    z = radius * Math.cos(yaw)
  if (x < x0 || x > x1 || z < z0 || z > z1) {
    // Only the intersections of the safe orbit with the four panes
    // can be closest to an infeasible heading. Test both sides of each.
    let best = -Infinity,
      heading = 0
    const test = (dx: number, dz: number) => {
      if (dx < x0 || dx > x1 || dz < z0 || dz > z1) return
      const score = dx * x + dz * z
      if (score > best) {
        best = score
        heading = Math.atan2(dx, dz)
      }
    }
    for (const d of [x0, x1])
      if (Math.abs(d) < radius) {
        const span = Math.sqrt(radius * radius - d * d)
        test(d, span)
        test(d, -span)
      }
    for (const d of [z0, z1])
      if (Math.abs(d) < radius) {
        const span = Math.sqrt(radius * radius - d * d)
        test(span, d)
        test(-span, d)
      }
    if (best === -Infinity) heading = Math.atan2(target.x > 0 ? x0 : x1, z1 > -z0 ? z1 : z0)
    yaw += wrap(heading - yaw)
  }
  const span = Math.max(radius, reach)
  origin.x = clamp(target.x + span * Math.sin(yaw), -side, side)
  origin.z = clamp(target.z + span * Math.cos(yaw), back, front)
  origin.y = viewY(origin.x, origin.z)
  return yaw
}

// Constrain all four corner rays to the front pane even when zoomed or
// panned on ultrawide screens. Each side gives one linear half-space bound.
const upAxis = v(),
  planeNormal = v()
function fitPane(pos: T.Vector3, q: T.Quaternion, aspect: number, angle: number) {
  const dz = pos.z - FRONT
  if (dz <= 0) return angle
  forward.set(0, 0, -1).applyQuaternion(q)
  upAxis.set(0, 1, 0).applyQuaternion(q)
  right.set(1, 0, 0).applyQuaternion(q)
  let tangent = Math.tan((angle * Math.PI) / 360)
  const constrain = (x: number, y: number, z: number) => {
    planeNormal.set(x, y, z)
    const coverage = aspect * Math.abs(right.dot(planeNormal)) + Math.abs(upAxis.dot(planeNormal))
    const radius = -forward.dot(planeNormal) / Math.max(coverage, 1e-6)
    if (radius > 0) tangent = Math.min(tangent, radius)
  }
  constrain(0, dz, WATER - 0.12 - pos.y)
  constrain(0, -dz, pos.y - 0.16)
  constrain(dz, 0, EDGE - 0.15 - pos.x)
  constrain(-dz, 0, EDGE - 0.15 + pos.x)
  return (Math.atan(tangent) * 360) / Math.PI
}
export const travelKeys = [
  'w',
  'a',
  's',
  'd',
  'e',
  'q',
  'arrowup',
  'arrowleft',
  'arrowright',
  'arrowdown',
  'shift',
  ' ',
]
export class CameraRig {
  camera = new T.PerspectiveCamera(36.8, 1, 0.04, 50)
  ray = new T.Raycaster()
  keys = new Set<string>()
  stick = new T.Vector2()
  rise = 0
  mode: 'outside' | 'dive' | 'follow' | 'display' = 'outside'
  focus?: Animal
  private yaw = 0
  private pitch = 0
  private zoom = 1
  private slide = 0
  private lift = 0
  private distance = 1
  private displayAngle = 0
  private displayTilt = 0
  private displayZoom = 1
  private divePos = v()
  private followPos = v()
  private orbitYaw = 0
  private orbitPitch = 0
  private bearing = 0
  private frameFocus = true
  private speed = v()
  private eased = new T.Object3D()
  private edit?: Item & { wall: boolean }
  private returning = false
  private diveYaw = 0
  private divePitch = 0
  private easeRate = 9
  private first = true
  private probe = 0
  clearSight?: (origin: T.Vector3, target: T.Vector3, size: number) => boolean
  get inWater() {
    return this.mode === 'dive' || this.returning
  }
  get depth() {
    return Math.max(0, WATER - this.camera.position.y)
  }
  get uncentered() {
    return Math.abs(this.slide) + Math.abs(this.lift) > 0.09 || Math.abs(this.zoom - 1) > 0.01
  }
  clearKeys() {
    this.keys.clear()
    this.speed.setScalar(0)
    this.stick.setScalar(0)
    this.rise = 0
  }
  resize(width: number, height: number) {
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }
  aim(x: number, y: number) {
    this.camera.updateMatrixWorld()
    this.ray.setFromCamera(new T.Vector2((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), this.camera)
    if (this.mode === 'outside') throughFront(this.ray.ray)
    return this.ray
  }
  frameItem(item?: Item) {
    this.edit = item ? { ...item, wall: isWall(item.id) } : undefined
    this.easeRate = 6.4
  }
  home(snap = false) {
    if (this.mode === 'display') snap = true
    this.clearKeys()
    this.mode = 'outside'
    this.returning = false
    this.focus = undefined
    this.slide = this.lift = 0
    this.zoom = 1
    this.first = snap
    this.easeRate = 4.6
  }
  display(overhead = false) {
    this.home(true)
    this.mode = 'display'
    this.displayAngle = overhead ? 0.09 : 0.125
    this.displayTilt = overhead ? 0.87 : 0.322
    this.displayZoom = overhead ? 0.94 : 1
  }
  dive() {
    if (this.mode === 'display') this.home(true)
    this.clearKeys()
    this.mode = 'dive'
    this.focus = undefined
    this.returning = false
    this.divePos.set(clamp(this.slide, -4, 4), 4.05, 5.22)
    this.yaw = 0
    this.pitch = -0.013
    this.easeRate = 3.28
  }
  // Start an ordinary free dive just above a foreground planting. If it
  // touches the front glass, turn in from the side with more room.
  lookAtPlant(item: Item, life: Life) {
    const { x, z, scale } = item
    const y = floorY(x, z, life.tank) + item.y + scale * 0.132
    const range = Math.max(0.46, scale * (this.camera.aspect < 0.82 ? 1.17 : 0.99))
    const dz = Math.min(FRONT - 0.31 - z, range * 0.979)
    const dx = (x > 0 ? -1 : 1) * Math.sqrt(Math.max(0, range * range - dz * dz))
    this.divePos.set(x + dx, y + 0.61 * range, z + dz)
    this.constrainDive(life)
    const offset = forward.copy(this.divePos).sub(target.set(x, y, z))
    this.yaw = Math.atan2(offset.x, offset.z)
    this.pitch = -Math.atan2(offset.y, Math.hypot(offset.x, offset.z))
  }
  private constrainDive(life: Life) {
    const pos = outside(this.divePos, life.current.obs, 0.19)
    pos.x = clamp(pos.x, -EDGE + 0.32, EDGE - 0.32)
    pos.z = clamp(pos.z, BACK + 0.32, FRONT - 0.28)
    pos.y = clamp(pos.y, floorY(pos.x, pos.z, life.tank) + 0.32, WATER - 0.28)
    return pos
  }
  follow(a: Animal) {
    if (this.mode === 'display') this.home(true)
    this.clearKeys()
    if (this.mode === 'dive') {
      this.returning = true
      this.diveYaw = this.yaw
      this.divePitch = this.pitch
    }
    this.mode = 'follow'
    this.focus = a
    this.probe = 0
    const k = a.kind
    const upright = wrap(a.yaw)
    const broadside = upright - Math.round(upright / Math.PI) * Math.PI
    const frame = framing[k]
    if (frame) {
      const [distance, tilt, offset] = frame
      this.distance = distance
      this.pitch = tilt
      this.yaw =
        k === 'crab'
          ? upright - offset
          : k === 'jelly'
            ? 0
            : broadside - offset * Math.sign(Math.cos(upright))
    } else {
      const bottom = k === 'cory'
      this.distance = bottom ? 0.86 : 1
      this.yaw = bottom ? broadside * 0.81 + 0.14 : Math.abs(broadside) > 1 ? broadside * 0.57 : 0
      this.pitch = bottom ? 0.36 : 0.09
    }
    this.followPos.copy(a.pos)
    this.frameFocus = true
    this.easeRate = 4.13
  }
  release() {
    if (!this.returning) {
      this.mode = 'outside'
    } else {
      this.mode = 'dive'
      this.yaw = this.diveYaw
      this.pitch = this.divePitch
    }
    this.focus = undefined
    this.returning = false
    this.easeRate = 4.38
  }
  drag(dx: number, dy: number) {
    if (this.mode === 'display') {
      this.displayAngle = clamp(this.displayAngle - dx * 0.004, -0.98, 0.98)
      this.displayTilt = clamp(this.displayTilt + dy * 0.002, -0.061, 1.42)
    } else if (this.mode === 'outside') {
      const scale = 11 / innerHeight / this.zoom
      this.slide = clamp(this.slide - dx * scale, -8, 8)
      this.lift = clamp(this.lift + dy * scale, -2.36, 3.38)
    } else {
      const scale = 3.94 / Math.max(560, innerWidth)
      this.probe = 2.5
      this.yaw -= dx * scale
      this.pitch = clamp(this.pitch - dy * scale, -1.465, 1.465)
    }
    this.easeRate = 17
  }
  wheel(wheel: number) {
    if (this.mode === 'display') {
      this.displayZoom = clamp(this.displayZoom * Math.exp(wheel * 0.001), 0.64, 1.47)
    } else if (this.mode === 'outside') {
      this.zoom = clamp(this.zoom * Math.exp(-wheel * 0.0014), 1, 2.84)
    } else if (this.mode === 'follow') {
      this.distance = clamp(this.distance * Math.exp(wheel * 0.0012), 0.57, 2.87)
    } else {
      this.divePos.addScaledVector(this.camera.getWorldDirection(forward), clamp(-wheel * 0.006, -0.86, 0.86))
    }
  }
  update(dt: number, life: Life, timeScale = 1) {
    const cam = this.camera,
      aspect = cam.aspect
    const portrait = aspect < 0.82
    const baseFov = portrait ? 39.9 : Math.min(36.8, (2 * Math.atan(13.53 / (23 * aspect)) * 180) / Math.PI)
    const press = (k: string) => Number(this.keys.has(k))
    const walk = press('w') + press('arrowup') - press('s') - press('arrowdown') - this.stick.y
    const strafe = press('d') + press('arrowright') - press('a') - press('arrowleft') + this.stick.x
    const climb = press('e') - press('q') + press(' ') + this.rise
    let fov = baseFov
    if (this.mode === 'display') {
      // Frame the eight tank corners, including the air gap and cabinet top.
      this.displayAngle = clamp(this.displayAngle + dt * 0.72 * strafe, -0.98, 0.98)
      this.displayTilt = clamp(this.displayTilt + dt * 0.31 * (walk + climb), -0.061, 1.42)
      fov = portrait ? 46 : 33
      const spread = Math.tan((fov * Math.PI) / 360)
      this.eased.rotation.set(-this.displayTilt, this.displayAngle, 0, 'YXZ')
      forward.set(0, 0, 1).applyQuaternion(this.eased.quaternion)
      right.set(1, 0, 0).applyQuaternion(this.eased.quaternion)
      upAxis.set(0, 1, 0).applyQuaternion(this.eased.quaternion)
      let far = 0
      for (let i = 0; i < 8; i++) {
        const corner = motion.set(i & 1 ? 13.96 : -13.96, i & 2 ? 7.63 : -7.3, i & 4 ? 6.3 : -6.3)
        const horizontal = Math.abs(corner.dot(right)) / 0.955 / aspect
        const vertical = Math.abs(corner.dot(upAxis)) / 0.9
        far = Math.max(far, corner.dot(forward) + Math.max(horizontal, vertical) / spread)
      }
      origin.set(0, 4.98, -0.3).addScaledVector(forward, Math.min(184, far * this.displayZoom))
    } else if (this.mode === 'dive') {
      fov = portrait ? 79 : clamp(76 / aspect, 58, 76)
      this.eased.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
      forward.set(0, 0, -1).applyQuaternion(this.eased.quaternion)
      right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
      motion.copy(forward).multiplyScalar(walk).addScaledVector(right, strafe)
      motion.y += climb
      motion.clampLength(0, 1).multiplyScalar(press('shift') ? 5.54 : 2.64)
      this.speed.lerp(motion, 1 - Math.exp(-dt * 8.4))
      this.divePos.addScaledVector(this.speed, dt)
      origin.copy(this.constrainDive(life))
    } else if (this.mode === 'follow' && this.focus) {
      const animal = this.focus
      fov = portrait ? uprightFov : landscapeFov
      // Compensate for the lag of the two camera dampers. A small shoal
      // covers several body lengths while the same camera follows a discus.
      const shrimp = animal.kind === 'krill' || animal.kind === 'shrimp'
      const lead = (animal.stroke ? 0.217 : shrimp ? 0.301 : 0.229) * timeScale
      const lookAhead = motion.copy(animal.velocity).multiplyScalar(lead)
      lookAhead.clampLength(0, animal.length * 0.487)
      this.followPos.lerp(lookAhead.add(animal.pos), 1 - Math.exp(-dt * 6))
      target.copy(this.followPos)
      // The camera follows the visible body, which can extend well
      // beyond its pivot. On phones, leave room for the lower controls.
      const narrow = clamp((1.52 - aspect) / 0.4)
      let aft = 0
      if (animal.kind === 'ray') aft = 0.178 + 0.034 * narrow
      else if (animal.kind === 'jelly') target.y -= 0.069 * animal.length
      else if (animal.kind === 'seahorse' && portrait) {
        target.y -= 0.148 * animal.length
        aft = 0.062
      } else if (animal.kind === 'snail') aft = -0.103 * narrow
      if (aft) {
        target.x += aft * animal.length * Math.cos(animal.yaw)
        target.z -= aft * animal.length * Math.sin(animal.yaw)
      }
      const frame = framing[animal.kind]
      const minFactor = animal.kind === 'seahorse' ? 1 : 0.851
      const upright = frame ? frame[3] * clamp(portraitAspect / aspect, minFactor, 1.38) : 2.49
      // Preserve the horizontal field of view through the portrait to
      // landscape transition on square windows and small tablets.
      const across = frame && !shrimp ? Math.max(2.07, (frame[3] * fitWidth) / aspect) : 2.07
      const dist = animal.length * this.distance * (portrait ? upright : across)
      const place = (yaw: number, pitch: number) => followView(yaw, pitch, dist, life.tank)
      if (this.frameFocus && this.probe <= 0 && frame && !shrimp) {
        let best = Infinity,
          yaw = this.yaw,
          pitch = this.pitch
        const side = Math.cos(animal.yaw) >= 0 ? 1 : -1
        for (const [pan, tilt] of [
          [0, 0],
          [0.31, 0.109],
          [-0.36, 0.13],
          [0.57, -0.054],
          [-0.54, 0.24],
          [0.99, 0.091],
          [-1.07, 0.107],
          [Math.PI, 0.024],
        ]) {
          const y = this.yaw + side * pan,
            h = clamp(this.pitch + tilt, -0.12, 1.28)
          place(y, h)
          const blocked = this.clearSight && !this.clearSight(origin, target, animal.length)
          const cost = blocked
            ? Infinity
            : obstruction(animal, life) + 0.42 * Math.abs(pan) + 0.36 * Math.abs(tilt)
          if (cost < best) {
            best = cost
            yaw = y
            pitch = h
          }
          if (best < 0.084) break
        }
        this.yaw = yaw
        this.pitch = pitch
      }
      place(this.yaw, this.pitch)
      this.probe -= dt
      if (this.probe <= 0 && this.clearSight) {
        // Try a small vertical adjustment before orbiting the subject.
        // A manual drag always gets priority for the next few seconds.
        this.probe = 0.43
        if (!this.clearSight(origin, animal.pos, animal.length)) {
          const higher = clamp(this.pitch + 0.34, 0.32, 1.21)
          const candidates = [
            [0, higher],
            [0.69, this.pitch],
            [-0.69, this.pitch],
            [1.21, higher],
            [-1.21, higher],
            [0, 1.26],
            [2.18, 0.42],
            [-2.18, 0.42],
            [Math.PI, 0.25],
          ]
          for (const [delta, tilt] of candidates) {
            place(this.yaw + delta, tilt)
            if (this.clearSight(origin, animal.pos, animal.length)) {
              this.yaw += delta
              this.pitch = tilt
              this.easeRate = 3.35
              this.probe = 0.91
              break
            }
          }
          place(this.yaw, this.pitch)
        }
      }
      // Travel on an arc when the current sightline is occluded. A
      // straight chord between opposite views would cross the animal.
      const acquiring = this.frameFocus || this.first
      if (acquiring) {
        this.orbitYaw = this.yaw
        this.orbitPitch = this.pitch
        this.frameFocus = false
      } else {
        const manual = this.probe > 1
        const response = 1 - Math.exp(-(manual ? 28 : 7.6) * dt)
        const limit = dt * (manual ? 12 : 2.94)
        const arc = this.yaw - this.orbitYaw
        this.orbitYaw += clamp(wrap(arc) * response, -limit, limit)
        this.orbitPitch += clamp((this.pitch - this.orbitPitch) * response, -limit, limit)
      }
      const adjusted = place(this.orbitYaw, this.orbitPitch)
      // Continue each drag from the reachable heading. Reversing at a
      // pane immediately moves the lens back along the same arc.
      if (Math.abs(adjusted - this.orbitYaw) > 1e-5 && this.probe > 1) this.yaw = adjusted
      this.orbitYaw = adjusted
      // A moving fish can close off the small arc between two panes.
      // Ease around that corner even as the closest free arc changes.
      const dx = origin.x - target.x,
        dz = origin.z - target.z
      const heading = Math.atan2(dx, dz)
      const change = wrap(heading - this.bearing)
      const turn = dt * (this.probe > 1 ? 2.92 : 2.31)
      if (!acquiring && Math.abs(change) > turn) {
        this.bearing += Math.sign(change) * turn
        const span = Math.hypot(dx, dz)
        origin.x = clamp(target.x + span * Math.sin(this.bearing), 0.12 - EDGE, EDGE - 0.12)
        origin.z = clamp(target.z + span * Math.cos(this.bearing), BACK + 0.23, FRONT + 7.3)
        origin.y = Math.max(origin.y, floorY(origin.x, origin.z, life.tank) + 0.18)
      } else this.bearing = heading
      this.eased.position.setScalar(0)
      this.eased.lookAt(forward.subVectors(origin, target))
    } else {
      this.slide = clamp(this.slide + strafe * dt * 3.3, -8.8, 8.8)
      this.lift = clamp(this.lift + (walk + climb) * dt * 2.64, -2.76, 3.73)
      fov = baseFov / this.zoom
      this.eased.position.setScalar(0)
      if (this.edit) {
        // Move the working area clear of the sheet. Do not follow a drag
        // continuously, otherwise a finger would move its own reference plane.
        const { id, x, y, z, wall } = this.edit
        const bottomSheet = innerWidth <= 760 && innerHeight > innerWidth
        const targetX = clamp(x, -10.8, 10.8)
        if (bottomSheet) {
          const back = wall ? 22.5 : 15.15
          const h = wall ? 5.29 : 7.64
          origin.set(targetX, h, 16.5)
          const aimHeight = wall ? y - 1.84 : Math.min(7.12, y - 0.61)
          this.eased.lookAt(forward.set(0, h - aimHeight, back))
          fov = 39.1
        } else {
          const bias = clamp(385 / innerWidth, 0.18, 0.52)
          const aim =
            targetX + Math.min(4.53, 8.61 * aspect * Math.tan((baseFov * Math.PI) / 360) * bias * 1.85)
          const height = wall ? 5.1 : 6.29
          const pivot = wall ? 4.43 : clamp(2.7 + 0.57 * y, 2.73, 6.1)
          origin.set(clamp(targetX + 1, -10, 10), height, 16.5)
          this.eased.lookAt(forward.set(origin.x - aim, height - pivot, 17.13))
          fov = baseFov
        }
        if (id === 'cuba') {
          // Frame the low crown above the dock (or the phone's bottom sheet).
          const dy = origin.y - floorY(x, z, life.tank) - y - 0.13 * this.edit.scale
          const depth = Math.hypot(origin.x - x, origin.z - z)
          const bias = bottomSheet ? -0.109 : T.MathUtils.degToRad(fov * 0.105)
          this.eased.rotation.reorder('YXZ')
          this.eased.rotation.x = bias - Math.atan2(dy, depth)
        }
      } else {
        const subject = portrait && life.tank === 'forest' ? -1.18 : 0
        const pan = this.slide * 0.76 + subject
        origin.set(pan, 4.36 + this.lift * 0.67, 16.5)
        this.eased.lookAt(forward.set(-this.slide * 0.24, 0.43 - this.lift * 0.15, 16.5))
        fov = fitPane(origin, this.eased.quaternion, aspect, fov)
      }
    }
    const blend =
      this.first || matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 1
        : 1 - Math.exp(-dt * this.easeRate)
    this.first = false
    const rate =
      this.mode === 'dive' && origin.distanceToSquared(cam.position) < 1 ? 1 - Math.exp(-dt * 16) : blend
    cam.position.lerp(origin, rate)
    cam.quaternion.slerp(this.eased.quaternion, blend)
    cam.fov = T.MathUtils.lerp(cam.fov, fov, blend)
    if (this.mode === 'outside' && !this.edit && cam.position.z > 14) {
      cam.fov = fitPane(cam.position, cam.quaternion, aspect, cam.fov)
    }
    cam.near = this.mode === 'display' ? 1 : 0.04
    cam.far = this.mode === 'display' ? 320 : 50
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.easeRate = Math.min(19, this.easeRate + dt * 3)
  }
}
