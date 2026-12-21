import * as T from 'three'
import { Aquarium } from '../src/app.ts'
import { makeItem, preset } from '../src/world/setups.ts'
import { propList, tankList } from '../src/world/catalog.ts'
import { Scenery } from '../src/scene/scenery.ts'

// Development tool. It never persists the temporary showcase arrangements.
const container = document.querySelector('#preview')!
function exportFrame(frame: HTMLCanvasElement, name: string) {
  const anchor = document.createElement('a')
  const img = document.createElement('img')
  img.src = frame.toDataURL('image/webp', 0.91)
  img.style.width = name === 'props' ? '820px' : '294px'
  img.alt = name
  anchor.download = name + '.webp'
  anchor.href = img.src
  anchor.append(img)
  container.append(anchor)
}
const a = new Aquarium(document.createElement('canvas'))
a.persist = () => {}
a.save = { ...a.save, tank: 'studio', rooms: {}, quality: 'high' }
await a.boot(() => {}, true)
a.paused = true
a.renderer.setAnimationLoop(null)
const w = 808,
  h = 480
a.rig.resize(w, h)
a.renderer.setSize(w, h, false)
a.optics.resize(w, h, true)
for (const key of tankList) {
  a.switch(key, true)
  a.render(performance.now())
  exportFrame(a.canvas, key)
}

const size = 168,
  cols = 7
const sheets = document.createElement('canvas')
sheets.width = cols * size
sheets.height = Math.ceil(propList.length / cols) * size
const ctx = sheets.getContext('2d')!
const rig = new T.WebGLRenderer({ antialias: true, alpha: true })
rig.setSize(size * 2, size * 2)
const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 51)
const scene = new T.Scene()
scene.add(new T.HemisphereLight(0xfffaff, 0x9aba98, 1.7))
for (const [color, power, x, y, z] of [
  [0xfff1dd, 2.61, -4, 5, 4],
  [0xe9faff, 2.3, 1, 3, -3],
  [0x9edbfc, 1, 4, 1, 3],
]) {
  const light = new T.DirectionalLight(color, power)
  light.position.set(x, y, z)
  scene.add(light)
}
const gallery = new Scenery(a.art, 'studio', preset('studio'))
const center = new T.Vector3(),
  extent = new T.Vector3()
for (const [n, id] of propList.entries()) {
  // Keep the same specimen for every existing tile after inserting Cuba.
  const item = makeItem(id, n > propList.indexOf('cuba') ? n : n + 1, 0, 0)
  const prop = gallery.add(item)
  scene.add(prop)
  prop.position.set(0, 0, 0)
  const box = new T.Box3().setFromObject(prop)
  box.getSize(extent)
  box.getCenter(center)
  let edge = Math.max(extent.x, extent.y, extent.z)
  if (id === 'filter' || id === 'heater' || id === 'pump' || id === 'spray') {
    center.y = id === 'heater' ? -0.25 : id === 'spray' ? 0.46 : 0
    center.x = id === 'spray' ? -0.24 : 0
    edge = id === 'spray' ? 5.17 : id === 'pump' ? 1.61 : 4.09
  } else if (id === 'air' || id === 'bio' || id === 'lamp') {
    center.set(0, id === 'bio' ? 1.24 : 0.16, -0.16)
    edge = id === 'bio' ? 2.76 : 1.53
  }
  const long = ['spray', 'bridge', 'gate', 'arch', 'fan'].includes(id)
  const eye = new T.Vector3(long ? 0.18 : 0.44, id === 'air' || id === 'lamp' ? 0.82 : 0.28, 1)
  if (id === 'cuba') eye.set(0.27, 1.13, 1)
  cam.position.copy(eye.normalize().multiplyScalar(19)).add(center)
  cam.lookAt(center)
  cam.zoom = 1.78 / edge
  cam.updateProjectionMatrix()
  rig.render(scene, cam)
  ctx.drawImage(rig.domElement, (n % cols) * size, Math.floor(n / cols) * size, size, size)
  scene.remove(prop)
  prop.visible = false
  gallery.remove(item.uid)
}
gallery.dispose()
exportFrame(sheets, 'props')
document.querySelector('p')!.textContent = '클릭하면 WebP 형식으로 저장합니다.'
document.body.dataset.done = 'true'
