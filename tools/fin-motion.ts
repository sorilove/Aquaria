// Development only. Run the production swim and cutout shaders with no
// background, camera blur, or persistent tank settings.
import * as T from 'three'
import { Animals } from '../src/scene/animals.ts'
import { Assets } from '../src/scene/assets.ts'
import { plans } from '../src/scene/fish.ts'
import { TransmittedLight } from '../src/scene/lens.ts'
import { kinds, tankList, type Kind } from '../src/world/catalog.ts'
import { Life, type Animal } from '../src/world/life.ts'
import { preset } from '../src/world/setups.ts'
import { beginHold } from '../src/world/station.ts'
import { writeSpine } from '../src/world/swimming.ts'

const query = new URLSearchParams(location.search)
const size = Math.max(80, Math.min(2048, Math.floor(Number(query.get('size'))) || 832))
const creatures = query.has('creatures')
const marine = query.has('marine') || creatures
const flank = marine ? 0 : Math.sign(Number(query.get('flank')) || 0)
const oblique = flank !== 0 && query.has('oblique')
const orbit = query.has('orbit')
const free = query.has('free')
const idle = !free && query.has('rest')
const slow = !free && query.has('slow')
const overhead = query.has('steep')
const turning = query.has('turn') || marine || overhead || orbit || flank !== 0 || free || idle || slow
const shift = Number(query.get('shift')) || 0
const poses = orbit ? 480 : turning ? 240 : 160
if (flank) {
  document.querySelector('#criterion')!.textContent =
    '몸통에 가려지는 부분을 빼고 카메라 쪽 가슴지느러미만 봅니다. 한 픽셀이라도 따로 떨어지거나 지느러미 전체가 사라지면 표시합니다.'
}
document.querySelector('#mode')!.textContent =
  (free
    ? '기본 수조 자유 유영 · '
    : idle
      ? '제자리 유지와 출발 · '
      : slow
        ? '느린 이동과 물살 변화 · '
        : '') +
  (flank
    ? (oblique ? '비스듬히 본 가슴지느러미 · ' : '가슴지느러미 단독 검사 · ') +
      (flank > 0 ? '왼쪽' : '오른쪽')
    : orbit
      ? '전 방향에서 본 연속 회전'
      : overhead
        ? '위아래에서 본 급회전'
        : turning
          ? '실제 좌우 회전'
          : '시점과 자세 변화') +
  ' · 종류별 ' +
  poses +
  '장 · ' +
  size +
  '×' +
  size
// The transparent jelly bell and its wispy fringe are not a solid
// silhouette. Its rim attachments are checked on the vertex positions.
const species: Kind[] = creatures
  ? ['seahorse', 'ray', 'turtle', 'crab', 'star', 'snail']
  : marine
    ? ['seahorse', 'ray']
    : (Object.keys(plans) as Kind[])
if (creatures) {
  document.querySelector('h1')!.textContent = '생물 연결과 선택 검사'
  document.querySelector('th')!.textContent = '생물'
  document.querySelector('#criterion')!.textContent +=
    ' 30장마다 몸통을 눌러 그 생물이 선택되는지도 확인합니다.'
}
const output = document.querySelector('output')!
const progress = document.querySelector('progress')!
const rows = document.querySelector('tbody')!
const pixels = new Uint8Array(size * size * 4)
const queue = new Int32Array(size * size)

// Hit the middle of the longest visible span. The projected origin may
// lie outside the body when a seahorse curls or a ray rolls. Use a real
// rendered pixel, then test the independent single-pixel picking pass.
function pointOnBody(camera: T.Camera) {
  let longest = 0,
    centre = 0
  for (let row = 0; row < size; row++) {
    let span = 0
    for (let x = 0; x < size; x++) {
      const i = row * size + x
      span = pixels[4 * i] ? span + 1 : 0
      if (span > longest) {
        longest = span
        centre = i - Math.floor(span / 2)
      }
    }
  }
  if (!longest) throw new Error('선택할 생물이 없습니다.')
  const point = new T.Vector2(centre % size, Math.floor(centre / size))
  point
    .addScalar(0.5)
    .multiplyScalar(2 / size)
    .subScalar(1)
  const ray = new T.Raycaster()
  ray.setFromCamera(point, camera)
  return ray
}

// Flood-fill the red channel in place. Reject any silhouette touching a
// border so a clipped fin can't silently influence the result.
function detachedArea() {
  let largest = 0,
    second = 0
  for (let i = 0; i < queue.length; i++) {
    if (!pixels[4 * i]) continue
    queue[0] = i
    pixels[4 * i] = 0
    let end = 1
    for (let head = 0; head < end; head++) {
      const j = queue[head]
      if (j < size || j >= queue.length - size || j % size === 0 || j % size === size - 1)
        throw new Error('물고기가 화면 경계에 닿았습니다.')
      for (let row = j - size; row <= j + size; row += size) {
        for (let p = row - 1; p <= row + 1; p++) {
          if (!pixels[4 * p]) continue
          pixels[4 * p] = 0
          queue[end++] = p
        }
      }
    }
    if (end > largest) {
      second = largest
      largest = end
    } else second = Math.max(end, second)
  }
  if (flank && !largest) throw new Error('옆에서 볼 때 가슴지느러미가 몸통에 가려졌습니다.')
  if (!flank && largest < Math.min(1000, size * size * 0.003)) throw new Error('몸통을 찾을 수 없습니다.')
  return second
}

function pose(fish: Animal, camera: T.PerspectiveCamera, i: number) {
  const t = (i * 2 * Math.PI) / poses
  const s = fish.stroke!
  fish.pos.set(0, 4.16, 2)
  fish.velocity.set(0.01, 0, 0.01)
  fish.phase = 5 * t
  fish.turn = 1.83 * Math.sin(3.6 * t)
  fish.breath = 3.9 * t + 0.97
  fish.bite = 0.47 * (1 + Math.sin(2.5 * t))
  fish.drive = 0.64 + 0.572 * Math.cos(4 * t + 0.72)
  s.fin = 7 * t + 0.12
  s.split = 1.45 * Math.sin(t * 2.8)
  s.slow = 0.5 + 0.5 * Math.cos(2 * t)
  s.left = 0.66 + 0.58 * Math.sin(t * 4.1)
  s.right = 0.66 + 0.58 * Math.cos(t * 5.1)
  s.spread = 0.714 + 0.414 * Math.sin(3.8 * t)
  s.tail = fish.drive
  s.correction = 0.17 * Math.sin(t * 4.3)
  s.fringe = 8.7 * t
  s.ripple = 0.73 + 0.33 * Math.sin(1.73 * t)
  s.drift = 2.59 * t
  s.flutter = s.slow * 0.86
  s.brake = 0.5 + 0.499 * Math.sin(2.77 * t)
  s.front = Math.sin(3.1 * t)
  s.back = Math.sin(3.1 * t - 1.01)
  s.lean = 0.22 * s.front
  s.pitchRate = 0.5 * Math.sin(5.13 * t)
  fish.yaw = fish.pitch = 0
  writeSpine(fish, 0.02)
  aim(fish, camera, t + 0.073, 0.39 * Math.sin(4 * t + 0.27))
}

// Set destinations only. Shoulder, tail, brakes, spine and roll are all
// advanced by the same two 60 Hz steps used for the real aquarium.
function setGoal(fish: Animal, i: number) {
  if (!i) {
    fish.pos.set(0, 4.9, 0)
    fish.velocity.set(-1, 0, 0)
    fish.yaw = fish.pitch = fish.turn = 0
    fish.goal.set(-12, 5.2, 0)
    fish.timer = 30
  }
  if (i === 12) fish.goal.set(11.9, 6.3, 2.8)
  if (i === 119) fish.goal.set(-11.9, 3.5, 3.8)
  if (i === 225 && orbit) fish.goal.set(11.5, 7.51, -4.1)
  if (i === 338) fish.goal.set(-9.4, 2.3, -3.2)
  if (i === 410) fish.goal.set(9.4, 5.1, 3.7)
}

function turn(life: Life, fish: Animal, camera: T.PerspectiveCamera, i: number) {
  if (idle || slow) {
    // Keep the real controller, water solve, geometry and shader. Only
    // choose the starting course, desired pace and when to pause.
    if (!i) {
      setGoal(fish, i)
      fish.velocity.set(-kinds[fish.kind].speed * 0.37, 0, 0)
      fish.cruise = 0.39
      if (fish.stroke) fish.stroke.station.delay = 35
      if (fish.undulation) fish.undulation.wait = idle ? 0.48 * fish.freq : 35
      life.setup.settings.current = 0
    }
    if (idle && i === 14 && fish.stroke) beginHold(fish, 4.87, false)
    if (i === 63) life.setup.settings.current = 180
    if (i === 132) life.setup.settings.current = 22
    if (i === 179) fish.goal.set(-8.8, 6.76, -4.52)
    if (i === 216 && !idle) fish.goal.set(6.5, 3.05, 2.7)
    if (i === 282 && idle && fish.stroke) beginHold(fish, 4.28, false)
    if (i === 282 && idle && fish.undulation) fish.undulation.wait = 0
    if (i === 338) life.setup.settings.current = 143
  } else if (!free) setGoal(fish, i)
  for (let j = 0; j < 2; j++) life.update(1 / 60)
  const t = (2 * Math.PI * i) / poses
  if (flank) {
    // Sweep either side of broadside but keep the near shoulder in view.
    // A fin behind the entire body is expected to disappear in a full orbit.
    const azimuth = oblique ? 0.412 * Math.sin(i * 0.195 + shift) : 0
    const elevation = oblique ? 0.28 * Math.cos(i * 0.2152 + 0.42 * shift) : 0
    aim(fish, camera, fish.yaw + (flank < 0 ? Math.PI : 0) + azimuth, elevation)
  } else if (orbit) {
    // Distribute view directions on a sphere, scrambling the elevation so
    // consecutive pitches are tested at unrelated phases of the turn.
    const index = (i * 197) % poses
    const azimuth = 2.39996323 * index + shift
    const elevation = Math.asin((2 * (index + 0.5)) / poses - 1)
    aim(fish, camera, fish.yaw + azimuth, elevation)
    camera.rotateZ(0.29 * Math.sin(i * 1.786 + shift))
  } else if (overhead) {
    // Expose the narrow shoulder at maximum abduction on both strokes.
    // Also sweep across the back and the underside of the caudal fork.
    aim(fish, camera, 0.19 + 1.31 * t, 1.52 * Math.sin(2.4 * t - 0.38))
  } else aim(fish, camera, fish.yaw + 2.17 * t - 0.19, 0.73 * Math.sin(3.2 * t + 0.81))
}

function aim(fish: Animal, camera: T.PerspectiveCamera, yaw: number, pitch: number) {
  // Keep the full span of the extended angelfish pelvic filaments in frame.
  const d =
    fish.length *
    (fish.kind === 'ray'
      ? 4.24
      : fish.kind === 'seahorse'
        ? 3.81
        : fish.kind === 'angel' || fish.kind === 'koiAngel'
          ? 3.32
          : orbit
            ? 2.82
            : 2.18)
  const horizontal = d * Math.cos(pitch)
  camera.position.set(horizontal * Math.sin(yaw), d * Math.sin(pitch), horizontal * Math.cos(yaw))
  camera.position.add(fish.pos)
  camera.lookAt(fish.pos)
}

function silhouette(material: T.Material) {
  const compile = material.onBeforeCompile
  material.customProgramCacheKey = () => 'fin-coverage'
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    const end = '#include <opaque_fragment>'
    if (!shader.fragmentShader.includes(end)) throw new Error('물고기 셰이더의 출력 단계를 확인하세요.')
    // An intact outer silhouette can conceal a pectoral clipping through
    // the flank. Retain body depth and mark only the nearer pectoral.
    const coverage = flank
      ? 'gl_FragColor=vec4(paired && vf.y*float(' + flank + ')>0.?1.:0.,0.,0.,1.);return;'
      : 'gl_FragColor = vec4(1.); return;'
    shader.fragmentShader = shader.fragmentShader.replace(end, coverage)
  }
  material.blending = T.NoBlending
}

async function run() {
  const art = new Assets()
  await art.load(() => {})
  const life = new Life('studio', preset('studio'))
  // Keep neighbours, obstacles and currents in the simulation, but draw
  // only the tracked fish so another body cannot hide a detached fin.
  const schools = free ? tankList.map((id) => new Life(id, preset(id))) : []
  const renderer = new T.WebGLRenderer()
  if (creatures) renderer.setSize(size, size, false)
  const target = new T.WebGLRenderTarget(size, size)
  const film = new TransmittedLight()
  const camera = new T.PerspectiveCamera(31, 1, 0.04, 50)
  const scene = new T.Scene()
  progress.max = species.length * poses
  renderer.setClearColor(0, 0)
  renderer.setRenderTarget(target)
  let picked = 0
  let done = 0,
    failures = 0,
    maximum = 0
  try {
    for (const k of species) {
      const school = schools.find((s) => s.animals.some((a) => a.kind === k))
      if (free) {
        const target = school?.animals.find((a) => a.kind === k)
        if (!target) throw new Error('기본 수조에 없는 어종 ' + k)
        life.animals = [target]
      } else {
        life.setup.counts = { [k]: 1 }
        life.populate()
      }
      const fish = life.animals[0]
      if (fish?.kind !== k || life.animals.length !== 1) throw new Error(k)
      const animals = new Animals(life, art.maps, film)
      if (marine && query.has('detail')) life.observing = fish
      for (const { mesh } of animals.batches) {
        if (Array.isArray(mesh.material)) throw new Error(k)
        silhouette(mesh.material)
      }
      scene.add(animals.group)
      let worst = 0,
        index = 0,
        count = 0
      try {
        for (let i = 0; i < poses; i++) {
          if (i % 16 === 0) {
            progress.value = done
            output.value = kinds[k].name + ' 검사 중 · ' + done + ' / ' + progress.max
            await new Promise(requestAnimationFrame)
          }
          if (turning) turn(school ?? life, fish, camera, i)
          else pose(fish, camera, i)
          // Optional reproducible subpixel offsets. The fish and its spine
          // take exactly the same path through the water in both runs.
          if (shift)
            camera.setViewOffset(
              size,
              size,
              (shift * 0.5 + 0.618033989 * i) % 1,
              (shift * 0.31 + 0.41421356 * i) % 1,
              size,
              size,
            )
          animals.update(1)
          animals.shadows.visible = false
          renderer.render(scene, camera)
          renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels)
          if (creatures && i % 30 === 0) {
            if (animals.pick(pointOnBody(camera), renderer) !== fish)
              throw new Error(kinds[k].name + ' ' + (i + 1) + '번째 자세를 선택하지 못했습니다.')
            picked++
          }
          const area = detachedArea()
          if (area > worst) {
            worst = area
            index = i
          }
          if (area > 0) count++
          done++
        }
      } finally {
        animals.dispose()
      }
      failures += count
      maximum = Math.max(maximum, worst)
      const row = rows.insertRow()
      if (count) row.className = 'warn'
      for (const value of [kinds[k].name, worst + '픽셀', worst ? index + 1 : '–', count + '개'])
        row.insertCell().textContent = String(value)
    }
    progress.value = done
    output.value = done + '장 검사 완료 · 떨어진 조각 최대 ' + maximum + '픽셀 · 분리 ' + failures + '장'
    if (picked) output.value += ' · 선택 ' + picked + '회 통과'
    document.body.dataset.result = failures ? 'fail' : 'pass'
  } finally {
    renderer.setRenderTarget(null)
    target.dispose()
    for (const map of Object.values(art.maps)) map.dispose()
    renderer.dispose()
  }
}

run().catch((error) => {
  document.body.dataset.result = 'fail'
  output.value += ' · ' + error.message
  console.error(error)
})
