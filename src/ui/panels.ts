import {
  tanks,
  tankList,
  props,
  propList,
  decorSections,
  devices,
  isDevice,
  isFresh,
  isWall,
  countAll,
  atlasSize,
  speciesList,
  kinds,
  backgrounds,
  landscapes,
  palettes,
  lightModes,
  stones,
} from '../world/catalog.ts'
import type { Kind, Prop, Item } from '../world/catalog.ts'
import type { Aquarium } from '../app.ts'
import { mediaUrl } from '../media.ts'
import { icon } from './icons.ts'
import type { Icon } from './icons.ts'

export const panels = {
  tanks: '수조 선택',
  fish: '생물',
  decor: '수초와 소품',
  gear: '장비',
  water: '물과 조명',
  options: '설정',
  help: '조작 방법',
}
export type Panel = keyof typeof panels
export type Page = Panel | ''
export const categories = {
  fish: ['전체', '담수어', '해수어', '기타 생물', '내 수조'],
  decor: ['수초', '산호', '돌과 유목', '소품', '배치 목록'],
  gear: ['장비 추가', '설치 목록'],
  water: ['조명', '물살과 기포', '배경과 바닥'],
  options: ['일반', '소리'],
}
export type Tab = keyof typeof categories
export const tabbed = (p: Page): p is Tab => p in categories
export function tool(action: string, i: Icon, label: string, addition = '') {
  return `<button type="button" class="tool ${addition}" data-act="${action}" title="${label}" aria-label="${label}">${icon(i)}</button>`
}
export function button(action: string, label: string, i?: Icon, cls = 'lineButton') {
  return `<button class="${cls}" data-act="${action}">${i ? icon(i) : ''}<span>${label}</span></button>`
}
function slider(id: string, title: string, value: number, min = 0, max = 100, unit = '%', step = 1) {
  const cur = ((value - min) / (max - min)) * 100
  return `<label class="slider"><span>${title}</span><output>${Number(value.toFixed(1))}${unit}</output>
    <input type="range" aria-label="${title}" data-value="${id}" data-unit="${unit}" min="${min}" max="${max}" value="${value}" step="${step}" style="--level:${cur}%"></label>`
}
function switches(id: string, title: string, active: boolean, i?: Icon) {
  return `<button class="switch" role="switch" aria-checked="${active}" data-act="${id}">${i ? icon(i) : ''}<span>${title}</span><i></i></button>`
}
export function thumb(k: Kind) {
  const d = kinds[k],
    [x, y, w, h] = d.crop,
    [sw, sh] = atlasSize(d.page)
  const narrow = w / h < 1.4
  return `<div class="thumb"><i style="aspect-ratio:${w}/${h};${narrow ? 'height' : 'width'}:100%;background-image:url('${mediaUrl('tex/' + d.page + '.webp')}');background-position:${(x / (sw - w)) * 100}% ${(y / (sh - h)) * 100}%;background-size:${(sw / w) * 100}% ${(sh / h) * 100}%"></i></div>`
}
export function animalList(app: Aquarium, tab: number, detail?: Kind) {
  const list = speciesList.filter(
    (k) =>
      tab === 0 ||
      (tab === 4 && app.room.counts[k]) ||
      (tab === 3 && ['marine', 'turtle', 'macro'].includes(kinds[k].page)) ||
      (tab === 1 && isFresh(k) && kinds[k].page !== 'macro') ||
      (tab === 2 && ['reef', 'exotic'].includes(kinds[k].page)),
  )
  return (
    '<div class="subheading">수조 속 생물 <b>' +
    countAll(app.room) +
    '마리</b></div>' +
    list
      .map((k) => {
        const d = kinds[k],
          n = app.room.counts[k] || 0
        return `<div class="specimen${detail === k ? ' open' : ''}">
      <div class="row">
        <button class="species" data-act="detail:${k}" aria-expanded="${detail === k}">
          ${thumb(k)}<span>${d.name}<small>${d.english}</small></span>
        </button>
        <div class="stepper">
          <button data-act="less:${k}" aria-label="${d.name} 빼기" ${n === 0 ? 'disabled' : ''}>${icon('Minus')}</button>
          <b>${n}</b>
          <button data-act="more:${k}" aria-label="${d.name} 추가">${icon('Plus')}</button>
        </div>
      </div>
      ${detail === k ? `<div class="bio"><p>${d.note}</p>${n ? slider('size:' + k, '크기', app.room.sizes[k] || 100, 50, 150) + button('observe:' + k, '따라가기', 'Focus') : button('more:' + k, '수조에 넣기', 'Plus')}</div>` : ''}
    </div>`
      })
      .join('') +
    (list.length ? '' : '<p class="empty">아직 생물이 없어요. 전체 목록에서 생물을 추가해 보세요.</p>')
  )
}
export function propThumb(id: Prop) {
  const idx = propList.indexOf(id),
    cols = 7,
    rows = Math.ceil(propList.length / cols)
  const x = ((idx % cols) / (cols - 1)) * 100,
    y = (Math.floor(idx / cols) / (rows - 1)) * 100
  return `<i class="prop-picture" aria-hidden="true" style="background-size:${cols * 100}% ${rows * 100}%;background-position:${x}% ${y}%"></i>`
}
const notes: Partial<Record<Prop, string>> = {
  filter: '아래에서 물을 흡입해 위쪽 출수구로 내보냅니다.',
  bio: '스펀지를 통과한 물과 기포가 관을 따라 올라옵니다.',
  air: '미세한 기포와 함께 상승하는 물살을 만듭니다.',
  pump: '노즐을 돌려 수조 안에 강한 물살을 만듭니다.',
  spray: '작은 출수구 일곱 곳에서 물을 고르게 내보냅니다.',
  lamp: '바닥에서 위쪽을 비추는 수중 조명입니다.',
  heater: '설정 온도까지 서서히 물을 데워요. 가상 수온은 실제보다 빠르게 변합니다.',
}
export function equipment(app: Aquarium, gear: boolean, tab: number) {
  const selected = app.selected
  if (selected) return edit(selected, app.life.current.temperature)
  const controls = gear ? switches('flow', '물살 표시', app.flow, 'Waves') : ''
  if (tab === (gear ? 1 : 4)) {
    const items = app.room.items.filter((i) => isDevice(i.id) === gear)
    const nums: Record<string, number> = {}
    return (
      controls +
      (items.length
        ? `<div class="installed">${items
            .map((it) => {
              const n = (nums[it.id] = (nums[it.id] || 0) + 1)
              return `<div class="row">
        <button class="species" data-act="select:${it.uid}">${propThumb(it.id)}<span>${props[it.id]} ${n}
          <small>${isDevice(it.id) ? (it.enabled ? '작동 중' : '꺼짐') : '크기 ' + Math.round(it.scale * 100) + '%'}</small></span></button>
        ${gear ? tool('toggle:' + it.uid, 'Power', props[it.id] + ' 전원', it.enabled ? 'on' : '') : ''}
        ${tool('select:' + it.uid, 'ChevronRight', props[it.id] + ' 편집')}
      </div>`
            })
            .join('')}</div>`
        : '<p class="empty">아직 배치한 항목이 없어요.</p>')
    )
  }
  const list = gear
    ? (Object.keys(devices) as Prop[])
    : propList.slice(decorSections[tab], decorSections[tab + 1])
  return (
    controls +
    `<div class="collection">${list
      .map(
        (id) => `<button data-act="add:${id}" aria-label="${props[id]} 배치">
    ${propThumb(id)}<span>${props[id]}</span>${icon('Plus')}</button>`,
      )
      .join('')}</div>
    <p class="hint">항목을 선택하면 수조에 추가됩니다. ${gear ? '설치' : '배치'} 목록에서 언제든 편집할 수 있어요.</p>`
  )
}
export function edit(i: Item, water: number) {
  const device = isDevice(i.id),
    wall = isWall(i.id)
  const turn = ['pump', 'filter', 'spray'].includes(i.id)
  const powerLabel =
    i.id === 'lamp' ? '밝기' : i.id === 'air' ? '기포량' : i.id === 'heater' ? '설정 온도' : '유량'
  return `<div class="edit">
    <div class="editTitle">${propThumb(i.id)}<h3>${props[i.id]}</h3></div>
    <p class="hint">${notes[i.id] || '화면을 누르거나 드래그해서 위치를 바꿀 수 있어요.'}</p>
    ${device ? switches('toggle:' + i.uid, '전원', i.enabled, 'Power') + (i.id === 'heater' ? slider('item:temperature', powerLabel, Math.round(16 + i.power * 0.1), 16, 31, '°C') : slider('item:power', powerLabel, i.power, 0, 150)) : ''}
    ${i.id === 'heater' ? '<div class="subheading">가상 수온 <b id="temperature">' + water.toFixed(1) + ' °C</b></div>' : ''}
    ${slider('item:x', '좌우 위치', i.x, -13.2, 13.2, '', 0.1)}
    ${wall ? '' : slider('item:z', '앞뒤 위치', i.z, -5.9, 5.2, '', 0.1)}
    ${slider('item:y', '높이', i.y, wall ? 0.6 : 0, wall ? 9.6 : 8.6, '', 0.1)}
    ${slider('item:angle', turn ? '출수 방향' : '회전', i.angle, turn ? -80 : -180, turn ? 80 : 180, '°')}
    ${slider('item:scale', '크기', Math.round(i.scale * 100), 30, 200)}
    <div class="buttons">${button('delete', '꺼내기', 'Trash2', 'lineButton danger')}${button('placed', '완료', 'Check', 'lineButton primary')}</div></div>`
}

const bgNames = [
  '뿌리 숲',
  '산호 계곡',
  '수초 숲',
  '깊은 강',
  '푸른 바다',
  '계류',
  '해저 유적',
  '수몰 신전',
  '연못',
  '그라데이션',
  '검은 배경',
  '내 사진',
]
const floorNames = ['고운 모래', '잔자갈', '강돌', '산호사']
const tones = ['#30bcd6', '#53bf9a', '#186fdf', '#6558cc', '#dca765']
const waterNames = ['청록', '비취', '바다', '남색', '황금']
export function environment(app: Aquarium, tab: number) {
  const s = app.settings
  if (tab === 0) {
    const names = ['햇살', '노을', '달빛', '청색']
    const icons: Icon[] = ['Sun', 'Sunset', 'Moon', 'Droplets']
    return (
      '<div class="subheading">수조 외관</div><div class="modes">' +
      button('room:dark', '어두운 방', 'Moon', s.darkRoom ? 'active' : '') +
      button('room:bright', '밝은 방', 'Sun', !s.darkRoom ? 'active' : '') +
      button('overhead', '위에서 보기', 'Waves', '') +
      '</div>' +
      switches('lights', '수조 조명', s.lights, 'Power') +
      slider('brightness', '밝기', s.brightness, 0, 150) +
      `<div class="subheading">빛 색상</div><div class="modes">${lightModes
        .map((id, i) => button('lighting:' + id, names[i], icons[i], s.lighting === id ? 'active' : ''))
        .join('')}</div>` +
      slider('angle', '광원 위치', s.angle) +
      slider('shafts', '빛줄기', s.shafts, 0, 150) +
      slider('caustics', '물결 반사광', s.caustics, 0, 150)
    )
  }
  if (tab === 1)
    return (
      switches('flow', '물살 표시', app.flow, 'Waves') +
      slider('current', '물살 세기', s.current, 0, 150) +
      slider('waves', '수면 물결', s.waves) +
      slider('bubbles', '장비 기포량', s.bubbles, 0, 150) +
      slider('dust', '부유물', s.dust) +
      slider('haze', '물의 탁도', s.haze) +
      button('gear', '여과기와 수류 장비', 'Filter') +
      button('soundMix', '수족관 소리 설정', 'Volume2')
    )
  const url = app.photos.urls.get(app.tank)
  return `<div class="subheading">배경</div>
    <div class="backdrops">${backgrounds
      .map(
        (id, i) =>
          `<button data-act="${id === 'photo' && !url ? 'choosePhoto' : 'background:' + id}" class="${s.background === id ? 'active' : ''}">
        <i class="${id}" ${i < landscapes.length ? 'style="background-image:url(' + mediaUrl('tex/' + id + '.webp') + ')"' : id === 'photo' && url ? 'style="background-image:url(' + url + ')"' : ''}>${id === 'photo' && !url ? icon('Plus') : ''}</i>
        <span>${bgNames[i]}</span></button>`,
      )
      .join('')}</div>
    <input hidden type="file" id="photo-picker" accept="image/jpeg,image/webp,image/png,image/avif">
    ${url ? '<div class="buttons">' + button('choosePhoto', '사진 바꾸기', 'Picture') + button('forgetPhoto', '사진 지우기', 'Trash2', 'lineButton danger') + '</div>' : ''}
    <p class="hint">내 사진은 이 기기의 브라우저에만 저장됩니다.</p>
    <div class="subheading">물 색상</div><div class="swatches">${palettes.map((id, i) => `<button aria-label="${waterNames[i]}" data-act="palette:${id}" style="--swatch:${tones[i]}" aria-pressed="${s.palette === id}">${s.palette === id ? icon('Check') : ''}</button>`).join('')}</div>
    <div class="subheading">바닥재</div>
    <div class="backdrops floor">${stones.map((id, i) => `<button data-act="floor:${id}" class="${s.floor === id ? 'active' : ''}"><i style="background-image:url(${mediaUrl('tex/' + id + '_diff.webp')})"></i><span>${floorNames[i]}</span></button>`).join('')}</div>
    ${slider('pebbles', '자갈 양', s.pebbles)}
    ${slider('litter', ['reef', 'moon', 'ruin'].includes(app.tank) || s.floor === 'coral' ? '조개껍데기와 산호 조각' : '낙엽과 잔가지', s.litter)}
    <div class="subheading">소품 표면</div>
    ${slider('growth', '이끼와 부착 생물', s.growth)}`
}
function displayOption(app: Aquarium) {
  return button('display', app.rig.mode === 'display' ? '수조 가까이 보기' : '수조 외관 보기', 'Box')
}
export function gallery(app: Aquarium) {
  return (
    displayOption(app) +
    `<div class="rooms">${tankList
      .map(
        (k) => `<button data-act="tank:${k}" class="${app.tank === k ? 'active' : ''}">
    <i class="cover" style="background-image:url('${mediaUrl('preview/' + k + '.webp')}')"></i>
    <span><small>${tanks[k].type}</small>${tanks[k].name}</span>
    ${app.tank === k ? icon('Check') : k === 'studio' ? icon('Plus') : ''}</button>`,
      )
      .join('')}</div>
    <p class="hint">수조마다 바꾼 내용을 이 브라우저에 자동 저장합니다.</p>`
  )
}
export function soundOptions(app: Aquarium, enabled: boolean) {
  const levels = app.save.sound
  return `${switches('sound', '수족관 소리', enabled, 'Volume2')}
    ${slider('audio:volume', '전체 음량', levels.volume)}
    <div class="soundTracks">
      ${slider('audio:water', '물소리', levels.water)}
      ${slider('audio:bubbles', '기포 소리', levels.bubbles)}
      ${slider('audio:equipment', '장비 소리', levels.equipment)}
    </div>
    <p class="hint">모든 수조에 같은 음량이 적용돼요.</p>`
}
export function options(app: Aquarium, confirm: boolean) {
  return `<div class="subheading">화질</div>
    <div class="modes horizontal">${['auto', 'high', 'low'].map((id, i) => button('quality:' + id, ['자동', '고화질', '절전'][i], undefined, app.save.quality === id ? 'active' : '')).join('')}</div>
    ${slider('speed', '시간 속도', app.settings.speed, 25, 200)}
    ${slider('blur', '생물을 따라갈 때 배경 흐림', app.settings.blur)}
    ${switches('fps', '프레임 정보', app.debug)}
    ${displayOption(app)}
    ${button('backdrops', '배경과 바닥', 'Picture')}
    ${button('capture', '수조 사진 저장', 'Camera', 'lineButton smallCamera')}
    ${button('hide', '화면만 보기', 'EyeOff')}
    ${button('help', '조작 방법', 'CircleHelp')}
    ${confirm ? `<p class="hint">지금 보고 있는 수조의 생물과 환경을 처음 상태로 되돌릴까요?</p><div class="buttons">${button('cancelReset', '취소')}${button('reset', '초기화', undefined, 'lineButton danger')}</div>` : button('confirmReset', '이 수조 초기화', 'RotateCcw', 'lineButton dim')}`
}
export function guide() {
  const rows = [
    ['생물 정보', '생물 클릭'],
    ['시점 이동', '드래그'],
    ['확대 · 축소', '휠 / 두 손가락'],
    ['물속 이동', 'W A S D / 방향키'],
    ['상승 · 하강', 'E / Q'],
    ['빠르게 이동', 'Shift'],
    ['일시정지', 'P'],
    ['소리 켜기 · 끄기', 'M'],
    ['화면만 보기', 'H / 빈 곳 두 번 터치'],
    ['먹이 주기', 'F'],
    ['수중 탐험', 'V'],
    ['수조 외관', 'G'],
    ['실내 조명 전환', 'N'],
    ['수조 위에서 보기', 'T'],
    ['파문 만들기', '수면 클릭'],
    ['이전 화면', 'Esc'],
  ]
  return `<div class="guide">${rows.map(([name, key]) => `<div><span>${name}</span><b>${key}</b></div>`).join('')}</div>
     <p class="hint">수중 탐험에서 화면을 드래그하면 시선을 돌릴 수 있어요. 터치 화면은 왼쪽 조이스틱으로 이동하고 오른쪽 화살표로 높이를 바꿔요.</p>
     <p class="hint">감상용 가상 수조입니다. 생물의 크기, 서식 환경과 합사는 실제 사육 기준과 다를 수 있어요.</p>`
}
