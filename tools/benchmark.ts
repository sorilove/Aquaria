import { Aquarium } from '../src/app.ts'
import { tanks, type Tank } from '../src/world/catalog.ts'
import { restore } from '../src/world/setups.ts'

const all: [Tank, string?][] = [
  ['forest'],
  ['meadow'],
  ['reef'],
  ['zen'],
  ['moon'],
  ['ruin'],
  ['forest', '수중'],
  ['forest', '새우 따라가기'],
  ['forest', '외관'],
  ['studio'],
]
const status = document.querySelector('output')!
const next = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const options = new URLSearchParams(location.search)
const large = options.has('large')
const fpsOnly = options.has('fps')
const shots = large ? all.filter(([, view], i) => i < 3 || view === '새우 따라가기') : all
const [width, height] = large ? [3200, 1800] : [1920, 1080]
const [warm, samples] = fpsOnly ? [26, 90] : large ? [22, 64] : [32, 104]
document.querySelector('#settings')!.textContent =
  `고화질 ${width} × ${height}에서 장면마다 ${warm}장을 먼저 그린 뒤 ${samples}장을 측정합니다.`
for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a'))
  if (new URL(link.href).search === location.search) link.setAttribute('aria-current', 'page')

async function measure() {
  const a = new Aquarium(document.querySelector('canvas')!, {
    ...restore(),
    rooms: {},
    tank: 'forest',
    quality: 'high',
  })
  a.persist = () => {}
  await a.boot(() => {})
  const renderer = a.renderer
  renderer.setAnimationLoop(null)
  const gl = renderer.getContext() as WebGL2RenderingContext
  const timer = !fpsOnly && gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  const number = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 })
  let t = 1000
  let interrupted = false
  const interrupt = () => {
    interrupted = true
  }
  window.addEventListener('resize', interrupt)
  document.addEventListener('visibilitychange', interrupt)
  for (const [i, [tank, view]] of shots.entries()) {
    const name = tanks[tank].name + (view ? ' · ' + view : '')
    status.value = `${i + 1} / ${shots.length}　${name}`
    await next()
    a.rig.resize(width, height)
    renderer.setSize(width, height, false)
    a.optics.resize(width, height, true)
    // Also run against releases that loaded every asset at boot.
    if (a.resources) await a.art.load(undefined, a.resources(tank, true))
    a.switch(tank, true)
    if (a.resources) a.art.retain(a.resources(tank))
    if (view === '수중') a.rig.dive()
    if (view === '외관') a.rig.display()
    if (view === '새우 따라가기') a.rig.follow(a.life.animals.find((f) => f.kind === 'shrimp')!)
    for (let j = 0; j < warm; j++) {
      a.render((t += 1000 / 60))
      if (j % 6 === 0) await next()
    }
    finish()
    const queries: WebGLQuery[] = []
    let triangles = 0,
      calls = 0
    try {
      const start = performance.now()
      for (let j = 0; j < samples; j++) {
        await next()
        if (interrupted) throw new Error('창 상태가 바뀌었습니다. 새로고침해서 다시 측정하세요.')
        const query = timer && gl.createQuery()
        if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
        a.render((t += 1000 / 60))
        if (query) {
          gl.endQuery(timer.TIME_ELAPSED_EXT)
          queries.push(query)
        }
        triangles += renderer.info.render.triangles
        calls += renderer.info.render.calls
      }
      finish()
      const fps = (1000 * samples) / (performance.now() - start)
      // Capture the measured view outside the timer, before the browser
      // discards the default framebuffer at the next animation callback.
      const thumbnail = document.createElement('canvas')
      thumbnail.width = 192
      thumbnail.height = 108
      thumbnail.setAttribute('aria-hidden', 'true')
      thumbnail.getContext('2d')!.drawImage(a.canvas, 0, 0, thumbnail.width, thumbnail.height)
      if (gl.getError() !== gl.NO_ERROR) throw new Error('그래픽 처리 중 오류가 발생했습니다.')
      const ready = (q: WebGLQuery) => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)
      for (let n = 0; n < 12 && !queries.every(ready); n++) await next()
      let mean = '—',
        p95 = '—'
      if (
        timer &&
        queries.length === samples &&
        queries.every(ready) &&
        !gl.getParameter(timer.GPU_DISJOINT_EXT)
      ) {
        const ms = queries.map((q) => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).sort((a, b) => a - b)
        mean = (ms.reduce((acc, v) => acc + v, 0) / samples).toFixed(2) + ' ms'
        p95 = ms[Math.floor(samples * 0.95)].toFixed(2) + ' ms'
      }
      const row = document.querySelector('tbody')!.insertRow()
      for (const value of [
        name,
        fps.toFixed(1),
        mean,
        p95,
        number.format(triangles / samples),
        number.format(calls / samples),
        Object.keys(a.art.maps).length + '장',
      ])
        row.insertCell().textContent = value
      row.cells[0].prepend(thumbnail)
    } finally {
      for (const query of queries) gl.deleteQuery(query)
    }
  }
  window.removeEventListener('resize', interrupt)
  document.removeEventListener('visibilitychange', interrupt)
  status.value = '모든 장면의 측정을 마쳤습니다.'
  document.body.dataset.done = 'true'
}
measure().catch((error) => {
  status.value = error.message
  document.body.dataset.done = 'error'
  console.error(error)
})
