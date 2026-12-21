import * as T from 'three'
import { FrameClock, type FrameLimit } from './frameRate.ts'
import { Photos } from './scene/photos.ts'
import { Assets } from './scene/assets.ts'
import { roomResources } from './scene/resources.ts'
import { Optics } from './scene/optics.ts'
import { Animals } from './scene/animals.ts'
import { Scenery } from './scene/scenery.ts'
import { Particles } from './scene/particles.ts'
import { throughPane } from './scene/port.ts'
import { lightBar } from './scene/lightbar.ts'
import { Cabinet } from './scene/cabinet.ts'
import { CameraRig } from './scene/camera.ts'
import { Life } from './world/life.ts'
import { restore, storageKey, makeItem, preset, objectY } from './world/setups.ts'
import {
  BACK,
  FRONT,
  EDGE,
  WATER,
  clamp,
  floorY,
  isDevice,
  isPlant,
  isWall,
  countAll,
  maxItems,
  maxAnimals,
} from './world/catalog.ts'
import type { Prop, Item, Tank, Kind } from './world/catalog.ts'
import { visibleAt } from './scene/picking.ts'
import { v } from './scene/geometry.ts'
import { translations } from './ui/locales/index.ts'
import type { Save } from './world/setups.ts'

export class Aquarium {
  save: Save
  renderer: T.WebGLRenderer
  scene = new T.Scene()
  rig = new CameraRig()
  art = new Assets()
  photos = new Photos()
  life!: Life
  optics!: Optics
  cabinet!: Cabinet
  animals!: Animals
  decor!: Scenery
  particles!: Particles
  selected?: Item
  paused = false
  debug = false
  fps = 60
  frameHook = () => {}
  notify = (_message: string) => {}
  private last = 0
  private clock = new FrameClock()
  private frameCount = 0
  private period = 0
  private budget = 1
  private low = false
  private fineSubject = false
  private stable = 0
  private dirty = true
  private previousPose = new T.Matrix4()
  private previousProjection = new T.Matrix4()
  private poseNow = new T.Matrix4()
  private failedSave = false
  private marker = new T.Mesh(
    new T.RingGeometry(0.95, 1, 72).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x89fff0,
      depthWrite: false,
      transparent: true,
      opacity: 0.94,
      side: T.DoubleSide,
      depthTest: false,
    }),
  )
  private pose = new T.Vector3()
  private ground = new T.Plane()
  private offset = new T.Vector3()
  get text() {
    return translations[this.save.language]
  }
  get tank() {
    return this.save.tank
  }
  get room() {
    return this.life.setup
  }
  get settings() {
    return this.room.settings
  }
  get camera() {
    return this.rig.camera
  }
  get canvas() {
    return this.renderer.domElement
  }
  get flow() {
    return this.particles.paths.visible
  }
  set flow(active: boolean) {
    this.particles.paths.visible = active
    this.dirty = true
  }

  constructor(canvas: HTMLCanvasElement, save = restore()) {
    this.save = save
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.setClearColor(0x000000)
    this.renderer.info.autoReset = false
    this.renderer.localClippingEnabled = true
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.renderer.setAnimationLoop(null)
      document.body.dataset.lost = 'true'
    })
    canvas.addEventListener('webglcontextrestored', () => {
      // Rebuild render targets and recompile materials from the last saved room.
      location.reload()
    })
    window.addEventListener('blur', () => this.rig.clearKeys())
    document.addEventListener('visibilitychange', () => {
      this.last = 0
      this.rig.clearKeys()
    })
  }
  resources(tank: Tank, reset = false) {
    const room = !reset && this.save.rooms[tank]
    return roomResources(tank, room || preset(tank))
  }
  async boot(progress: (percent: number) => void, gallery = false) {
    const files = gallery ? undefined : this.resources(this.tank)
    await Promise.all([this.art.load(progress, files), this.photos.restore()])
    this.optics = new Optics(this.scene, this.renderer, this.art.maps)
    this.art.uniforms.waterShape = this.optics.waterShape
    const sight = new T.Raycaster()
    const direction = v()
    this.rig.clearSight = (origin, target, size) => {
      sight.set(origin, direction.subVectors(target, origin).normalize())
      sight.far = Math.max(0, origin.distanceTo(target) - size * 0.147)
      return !this.nearestItem(sight)
    }
    this.cabinet = new Cabinet(this.art)
    this.optics.exterior.add(this.cabinet.group)
    this.marker.renderOrder = 13
    this.marker.visible = false
    this.scene.add(this.marker)
    this.switch(this.tank)
    window.addEventListener('resize', () => this.resize())
    this.resize()
    this.renderer.setAnimationLoop((t) => this.render(t, false))
  }

  switch(tank: Tank, reset = false) {
    this.select()
    this.rig.home(true)
    this.animals?.dispose()
    this.particles?.dispose()
    this.decor?.dispose()
    this.save.tank = tank
    if (reset || !this.save.rooms[tank]) this.save.rooms[tank] = preset(tank)
    this.life = new Life(tank, this.save.rooms[tank]!)
    this.decor = new Scenery(this.art, tank, this.room)
    this.life.pearls = this.decor.pearls
    this.life.leafMotion = this.art.uniforms
    this.particles = new Particles(this.life)
    this.animals = new Animals(this.life, this.art.maps, this.optics.transmission)
    this.scene.add(this.decor.group, this.particles.group, this.animals.group)
    this.decor.group.updateMatrixWorld()
    this.activatePhoto()
    this.optics.reset()
    this.persist()
  }
  activatePhoto() {
    this.photos.activate(this.tank, this.art.maps, () => this.optics.reset())
    if (this.settings.background === 'photo' && !this.photos.urls.has(this.tank))
      this.settings.background = 'river'
  }

  persist(warnIfUnavailable = false) {
    this.dirty = true
    if (this.failedSave) {
      if (warnIfUnavailable) this.notify(this.text.saveError)
      return
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(this.save))
    } catch {
      this.failedSave = true
      this.notify(this.text.saveError)
    }
  }
  resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight)
    const quality = this.save.quality
    const lite = quality === 'low' || (quality === 'auto' && this.low)
    const maxPixels = lite ? 1_330_000 : quality === 'high' ? 5_980_000 : 2_920_000
    this.fineSubject = !!this.rig.focus && !this.rig.focus.stroke
    let ratio =
      Math.min(Math.max(devicePixelRatio, quality === 'high' ? 1.35 : 1), Math.sqrt(maxPixels / (w * h))) *
      (quality === 'auto' ? this.budget : 1)
    // Preserve the footprint of fine legs and antennae on a small screen.
    // The floor is bounded by both CSS resolution and a modest pixel count.
    if (this.fineSubject && quality === 'auto') {
      ratio = Math.max(ratio, Math.min(1, Math.sqrt(396_000 / (w * h))))
    }
    const rw = Math.max(2, Math.round(w * ratio)),
      rh = Math.max(2, Math.round(h * ratio))
    this.rig.resize(w, h)
    this.renderer.setSize(rw, rh, false)
    this.optics.resize(rw, rh, !lite)
    this.optics.reset()
  }
  setFrameLimit(limit: FrameLimit) {
    this.save.frameLimit = limit
    this.period = this.frameCount = this.stable = 0
    this.persist()
  }
  render(t: number, force = true) {
    if (document.hidden) return
    if (!force && !this.clock.ready(t, this.paused ? 0 : this.save.frameLimit)) return
    if (
      this.save.quality === 'auto' &&
      this.budget < 1 &&
      this.fineSubject !== (!!this.rig.focus && !this.rig.focus.stroke)
    )
      this.resize()
    const dt = this.last ? clamp((t - this.last) * 0.001, 0, 0.07) : 1 / 60
    this.last = t
    const sim = this.paused ? 0 : (dt * this.settings.speed) / 100
    this.life.observer =
      this.rig.mode === 'outside' || this.rig.mode === 'display' ? undefined : this.camera.position
    this.life.observing = this.rig.focus
    if (sim > 0) {
      const steps = Math.ceil(sim * 40)
      for (let i = 0; i < steps; i++) this.life.update(sim / steps)
    }
    this.rig.update(dt, this.life, dt > 0 ? sim / dt : 0)
    // Keep controls and the camera responsive while a still aquarium rests.
    // Explicit captures always draw a fresh frame before reading the canvas.
    this.poseNow.copy(this.camera.matrixWorld)
    const shift = this.poseNow.elements.some((x, i) => Math.abs(x - this.previousPose.elements[i]) > 0.000035)
    const zoom = this.camera.projectionMatrix.elements.some(
      (x, i) => Math.abs(x - this.previousProjection.elements[i]) > 0.000009,
    )
    if (this.paused && !force && !this.dirty && !shift && !zoom && !this.optics.key.shadow.needsUpdate) {
      this.frameHook()
      return
    }
    this.renderer.info.reset()
    this.previousPose.copy(this.poseNow)
    this.previousProjection.copy(this.camera.projectionMatrix)
    this.dirty = false
    this.optics.light(this.settings)
    this.art.stream(this.life.current, this.life.time, this.settings.current)
    this.art.uniforms.oxygen.value = this.life.oxygen
    this.decor.update(this.room, sim)
    this.animals.update(this.optics.glow, this.optics.key.color, this.camera, this.canvas.height)
    this.particles.update(sim, this.canvas.height, this.optics.glow, this.optics.rim.color)
    const exterior = this.rig.mode === 'display'
    this.cabinet.set(
      exterior,
      this.optics.rim.color,
      this.optics.key.color,
      this.optics.glow,
      this.settings.darkRoom,
      this.life.time,
    )
    this.optics.render(
      this.renderer,
      this.scene,
      this.camera,
      this.life,
      this.particles,
      this.animals,
      sim > 0 ? dt : 0,
      this.rig.mode === 'dive' || this.rig.mode === 'follow',
      exterior ? this.cabinet.group : undefined,
    )
    this.frameHook()
    if (!this.paused) {
      this.frameCount++
      this.period += dt
    }
    if (this.period > 1.4) {
      this.fps = this.frameCount / this.period
      this.period = this.frameCount = 0
      if (this.save.quality === 'auto') {
        // A chosen frame cap must not itself trigger a resolution cut.
        const limited = this.save.frameLimit === 30
        if (this.fps < (limited ? 24 : 32)) {
          this.stable = 0
          if (!this.low) {
            this.low = true
            this.resize()
          } else if (this.budget > 0.61) {
            this.budget = Math.max(0.6, this.budget * 0.82)
            this.resize()
          }
        } else if (this.fps > (limited ? 28 : 53) && this.low) {
          // Recover after a temporary slowdown. Separate thresholds avoid
          // repeated changes on hardware close to the frame budget.
          if (++this.stable >= 8) {
            this.stable = 0
            if (this.budget < 1) this.budget = Math.min(1, this.budget / 0.82)
            else this.low = false
            this.resize()
          }
        } else this.stable = 0
      }
    }
    if (!document.body.dataset.ready) document.body.dataset.ready = 'true'
  }
  fish(k: Kind, n: number) {
    const count = this.room.counts[k] || 0
    if (n > count && countAll(this.room) >= maxAnimals) {
      this.notify(this.text.animalLimit)
      return
    }
    this.room.counts[k] = clamp(n, 0, maxAnimals - countAll(this.room) + count)
    this.animals.dispose()
    this.life.populate()
    this.animals = new Animals(this.life, this.art.maps, this.optics.transmission)
    this.optics.reset()
    this.scene.add(this.animals.group)
    if (this.rig.focus && !this.life.animals.includes(this.rig.focus)) this.rig.release()
    this.persist()
  }
  select(i?: Item) {
    this.dirty = true
    if (i !== this.selected) this.rig.frameItem(i)
    this.selected = i
    this.marker.visible = !!i
    if (i) {
      const wall = isWall(i.id)
      this.marker.rotation.x = wall ? Math.PI / 2 : 0
      this.marker.scale.setScalar(i.scale * (wall ? 0.8 : 0.99))
      this.marker.position.set(i.x, objectY(i, this.tank) + 0.078, i.z + (wall ? 0.24 : 0))
    }
  }
  add(id: Prop) {
    if (this.room.items.length >= maxItems) {
      this.notify(this.text.itemLimit)
      return
    }
    if (id === 'lamp' && this.room.items.filter((i) => i.id === 'lamp').length >= 6) {
      this.notify(this.text.lampLimit)
      return
    }
    const uid = Math.max(0, ...this.room.items.map((i) => i.uid)) + 1
    const x = clamp(this.camera.position.x + (innerWidth > 840 ? -1.5 : 0), -8.3, 8.3)
    const item = makeItem(id, uid, x, 1.4)
    if (id === 'vallis' || id === 'lotus') item.z = -1.48
    if (id === 'cuba') item.z = 2.9
    this.room.items.push(item)
    this.decor.add(item)
    this.select(item)
    this.rebuild()
    return item
  }
  remove() {
    if (!this.selected) return
    const { uid, id } = this.selected
    this.room.items = this.room.items.filter((i) => i.uid !== uid)
    this.decor.remove(uid)
    this.select()
    this.rebuild(id)
  }
  changeItem() {
    if (!this.selected) return
    this.decor.move(this.selected)
    this.select(this.selected)
    this.rebuild()
  }
  rebuild(changed = this.selected?.id) {
    if (!changed || !isDevice(changed)) this.decor.shade(this.room)
    // Plants are permeable in the flow solver. Editing one never changes
    // the outlets, solid obstacles, heaters or anemone refuges.
    if (!changed || changed === 'cuba') this.life.pearls = this.decor.pearls
    if (!changed || !isPlant(changed)) this.life.refresh()
    else if (changed === 'cuba') this.life.settleCarpet()
    this.optics.reset()
    this.persist()
  }
  pickItem(x: number, y: number) {
    const ray = this.rig.aim(x, y)
    return this.nearestItem(ray)
  }
  private nearestItem(ray: T.Raycaster) {
    const hits = ray.intersectObjects([...this.decor.objects.values()], true)
    for (const hit of hits) {
      let model: T.Object3D | null = hit.object
      if (!model.visible) continue
      while (model && !model.userData.uid) model = model.parent
      if (!model) continue
      const p = hit.point
      if (Math.abs(p.x) > EDGE || p.y > WATER + 0.02 || p.z > FRONT || p.z < BACK) continue
      if (model.name === 'cuba' && hit.uv && hit.uv.x < -3.5) {
        if (Math.hypot(hit.uv.x + 5, 2 * hit.uv.y - 1) > 1) continue
      }
      if (isPlant(model.name) && hit.uv && hit.uv.x > 0.00001) {
        const { x, y } = hit.uv
        if (!visibleAt(x > 1 ? this.art.maps.fronds : this.art.maps.leaves, x > 1 ? x - 1 : x, y, 0.42))
          continue
      }
      return this.room.items.find((i) => i.uid === model.userData.uid)
    }
  }
  beginPlacement(x: number, y: number) {
    const obj = this.selected!
    this.offset.setScalar(0)
    if (this.pickItem(x, y) !== obj) return
    const wall = isWall(obj.id)
    if (wall) this.ground.set(v(0, 0, 1), -obj.z)
    else this.ground.set(v(0, 1, 0), -floorY(obj.x, obj.z, this.tank) - obj.y)
    if (!this.rig.aim(x, y).ray.intersectPlane(this.ground, this.pose)) return
    this.offset.set(obj.x, objectY(obj, this.tank), obj.z).sub(this.pose)
  }
  place(x: number, y: number) {
    const i = this.selected
    if (!i) return
    const wall = isWall(i.id),
      ray = this.rig.aim(x, y).ray
    if (wall) {
      this.ground.set(v(0, 0, 1), -i.z)
    } else {
      this.ground.set(v(0, 1, 0), -floorY(i.x, i.z, this.tank) - i.y)
    }
    if (!ray.intersectPlane(this.ground, this.pose)) return
    this.pose.add(this.offset)
    i.x = clamp(this.pose.x, -EDGE + 0.48, EDGE - 0.48)
    if (wall) i.y = clamp(this.pose.y, 1.43, WATER - 0.44)
    else i.z = clamp(this.pose.z, BACK + 0.64, FRONT - 0.71)
    this.decor.move(i)
    this.select(i)
    if (isPlant(i.id)) this.decor.shade(this.room)
    if (i.id === 'cuba') this.life.settleCarpet()
    this.optics.reset()
  }
  pickAnimal(x: number, y: number) {
    const ray = this.rig.aim(x, y)
    if (this.rig.mode === 'display') throughPane(ray.ray)
    try {
      const animal = this.animals.pick(ray, this.renderer)
      if (animal && !this.nearestItem(ray)) return animal
    } finally {
      ray.far = Infinity
    }
  }
  touchWater(x: number, y: number) {
    if (this.rig.mode !== 'display' || this.camera.position.y <= WATER || this.paused || !this.settings.waves)
      return false
    const ray = this.rig.aim(x, y).ray
    const bar = ray.intersectPlane(this.ground.set(v(0, 1, 0), -lightBar.y), this.pose)
    if (bar && Math.abs(bar.x) < lightBar.width * 0.5 && Math.abs(bar.z - lightBar.z) < lightBar.depth * 0.5)
      return false
    const surface = this.ground.set(v(0, 1, 0), -WATER)
    if (!ray.intersectPlane(surface, this.pose)) return false
    const p = this.pose
    if (Math.abs(p.x) >= EDGE || p.z < BACK || p.z > FRONT) return false
    this.life.addRipple(p.x, p.z, 1.72, 'touch')
    return true
  }
  feed() {
    if (!this.life.animals.length) {
      this.notify(this.text.needAnimals)
      return
    }
    this.paused = false
    this.camera.getWorldDirection(this.pose)
    const x = this.rig.mode === 'display' ? 0 : clamp(this.camera.position.x + this.pose.x * 3, -7.6, 7.6)
    const z =
      this.rig.mode === 'outside' || this.rig.mode === 'display'
        ? -0.31
        : clamp(this.camera.position.z + this.pose.z * 3, -2.4, 3.21)
    const plankton = this.life.feed(x, z)
    this.notify(plankton ? this.text.fineFood : this.text.fed)
  }
  capture() {
    const visible = this.marker.visible
    this.marker.visible = false
    this.render(performance.now())
    this.canvas.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'Aquaria-' + this.tank + '-' + Date.now() + '.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 15000)
      this.notify(this.text.photoSaved)
    }, 'image/png')
    this.marker.visible = visible
    this.dirty = true
  }
}
