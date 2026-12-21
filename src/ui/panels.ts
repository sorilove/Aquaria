import {
  tankList,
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
import { frameLimits } from '../frameRate.ts'
import { mediaUrl } from '../media.ts'
import { icon } from './icons.ts'
import type { Icon } from './icons.ts'
import { languageList, languages } from '../language.ts'
import { translations } from './locales/index.ts'
import type { Locale } from './locales/ko.ts'

export type Panel = keyof Locale['panels']
export type Page = Panel | ''
export type Tab = keyof Locale['tabs']
export const isPanel = (key: string): key is Panel => Object.hasOwn(translations.ko.panels, key)
export const tabbed = (p: Page): p is Tab => Object.hasOwn(translations.ko.tabs, p)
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
export function speciesName(app: Aquarium, k: Kind, bold = false) {
  const { name } = app.text.animals[k]
  const english = kinds[k].english
  const primary = bold ? `<strong>${name}</strong>` : name
  return primary + (name === english ? '' : `<small lang="en">${english}</small>`)
}
export function animalList(app: Aquarium, tab: number, detail?: Kind) {
  const t = app.text
  const list = speciesList.filter(
    (k) =>
      tab === 0 ||
      (tab === 4 && app.room.counts[k]) ||
      (tab === 3 && ['marine', 'turtle', 'macro'].includes(kinds[k].page)) ||
      (tab === 1 && isFresh(k) && kinds[k].page !== 'macro') ||
      (tab === 2 && ['reef', 'exotic'].includes(kinds[k].page)),
  )
  return (
    `<div class="subheading">${t.residents} <b>${t.count(countAll(app.room))}</b></div>` +
    list
      .map((k) => {
        const d = t.animals[k],
          n = app.room.counts[k] || 0
        return `<div class="specimen${detail === k ? ' open' : ''}">
      <div class="row">
        <button class="species" data-act="detail:${k}" aria-expanded="${detail === k}">
          ${thumb(k)}<span>${speciesName(app, k)}</span>
        </button>
        <div class="stepper">
          <button data-act="less:${k}" aria-label="${t.subtract(d.name)}" ${n === 0 ? 'disabled' : ''}>${icon('Minus')}</button>
          <b>${n}</b>
          <button data-act="more:${k}" aria-label="${t.add(d.name)}">${icon('Plus')}</button>
        </div>
      </div>
      ${detail === k ? `<div class="bio"><p>${d.note}</p>${n ? slider('size:' + k, t.size, app.room.sizes[k] || 100, 50, 150) + button('observe:' + k, t.follow, 'Focus') : button('more:' + k, t.addToTank, 'Plus')}</div>` : ''}
    </div>`
      })
      .join('') +
    (list.length ? '' : `<p class="empty">${t.noAnimals}</p>`)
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
export function equipment(app: Aquarium, gear: boolean, tab: number) {
  const t = app.text
  const selected = app.selected
  if (selected) return edit(selected, app.life.current.temperature, t)
  const controls = gear ? switches('flow', t.flow, app.flow, 'Waves') : ''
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
        <button class="species" data-act="select:${it.uid}">${propThumb(it.id)}<span>${t.items[it.id]} ${n}
          <small>${isDevice(it.id) ? (it.enabled ? t.running : t.off) : t.size + ' ' + Math.round(it.scale * 100) + '%'}</small></span></button>
        ${gear ? tool('toggle:' + it.uid, 'Power', t.toggleItem(t.items[it.id]), it.enabled ? 'on' : '') : ''}
        ${tool('select:' + it.uid, 'ChevronRight', t.editItem(t.items[it.id]))}
      </div>`
            })
            .join('')}</div>`
        : `<p class="empty">${t.noItems}</p>`)
    )
  }
  const list = gear
    ? (Object.keys(devices) as Prop[])
    : propList.slice(decorSections[tab], decorSections[tab + 1])
  return (
    controls +
    `<div class="collection">${list
      .map(
        (id) => `<button data-act="add:${id}" aria-label="${t.placeItem(t.items[id])}">
    ${propThumb(id)}<span>${t.items[id]}</span>${icon('Plus')}</button>`,
      )
      .join('')}</div>
    <p class="hint">${gear ? t.gearHint : t.decorHint}</p>`
  )
}
function edit(i: Item, water: number, t: Locale) {
  const device = isDevice(i.id),
    wall = isWall(i.id)
  const turn = ['pump', 'filter', 'spray'].includes(i.id)
  const powerLabel =
    i.id === 'lamp'
      ? t.brightness
      : i.id === 'air'
        ? t.bubbleRate
        : i.id === 'heater'
          ? t.setTemp
          : t.flowRate
  return `<div class="edit">
    <div class="editTitle">${propThumb(i.id)}<h3>${t.items[i.id]}</h3>
      ${i.id === 'cuba' ? button('inspectPlant:' + i.uid, t.inspectPlant, 'Focus') : ''}
    </div>
    <p class="hint">${isDevice(i.id) ? t.notes[i.id] : t.moveHint}</p>
    ${device ? switches('toggle:' + i.uid, t.power, i.enabled, 'Power') + (i.id === 'heater' ? slider('item:temperature', powerLabel, Math.round(16 + i.power * 0.1), 16, 31, '°C') : slider('item:power', powerLabel, i.power, 0, 150)) : ''}
    ${i.id === 'heater' ? `<div class="subheading">${t.temperature} <b id="temperature">${water.toFixed(1)} °C</b></div>` : ''}
    ${slider('item:x', t.leftRight, i.x, -13.2, 13.2, '', 0.1)}
    ${wall ? '' : slider('item:z', t.depth, i.z, -5.9, 5.2, '', 0.1)}
    ${slider('item:y', t.height, i.y, wall ? 0.6 : 0, wall ? 9.6 : 8.6, '', 0.1)}
    ${slider('item:angle', turn ? t.direction : t.rotation, i.angle, turn ? -80 : -180, turn ? 80 : 180, '°')}
    ${slider('item:scale', t.size, Math.round(i.scale * 100), 30, 200)}
    <div class="buttons">${button('delete', t.remove, 'Trash2', 'lineButton danger')}${button('placed', t.done, 'Check', 'lineButton primary')}</div></div>`
}

const tones = ['#30bcd6', '#53bf9a', '#186fdf', '#6558cc', '#dca765']
export function environment(app: Aquarium, tab: number) {
  const t = app.text
  const s = app.settings
  if (tab === 0) {
    const icons: Icon[] = ['Sun', 'Sunset', 'Moon', 'Droplets']
    return (
      `<div class="subheading">${t.outside}</div><div class="modes">` +
      button('room:dark', t.dark, 'Moon', s.darkRoom ? 'active' : '') +
      button('room:bright', t.bright, 'Sun', !s.darkRoom ? 'active' : '') +
      button('overhead', t.top, 'Waves', '') +
      '</div>' +
      switches('lights', t.lighting, s.lights, 'Power') +
      slider('brightness', t.brightness, s.brightness, 0, 150) +
      `<div class="subheading">${t.lightColor}</div><div class="modes">${lightModes
        .map((id, i) => button('lighting:' + id, t.lights[id], icons[i], s.lighting === id ? 'active' : ''))
        .join('')}</div>` +
      slider('angle', t.lightPosition, s.angle) +
      slider('shafts', t.shafts, s.shafts, 0, 150) +
      slider('caustics', t.caustics, s.caustics, 0, 150)
    )
  }
  if (tab === 1)
    return (
      switches('flow', t.flow, app.flow, 'Waves') +
      slider('current', t.current, s.current, 0, 150) +
      slider('waves', t.waves, s.waves) +
      slider('bubbles', t.bubbles, s.bubbles, 0, 150) +
      slider('dust', t.dust, s.dust) +
      slider('haze', t.haze, s.haze) +
      button('gear', t.openGear, 'Filter') +
      button('soundMix', t.soundSettings, 'Volume2')
    )
  const url = app.photos.urls.get(app.tank)
  return `<div class="subheading">${t.background}</div>
    <div class="backdrops">${backgrounds
      .map(
        (id, i) =>
          `<button data-act="${id === 'photo' && !url ? 'choosePhoto' : 'background:' + id}" class="${s.background === id ? 'active' : ''}">
        <i class="${id}" ${i < landscapes.length ? 'style="background-image:url(' + mediaUrl('tex/' + id + '.webp') + ')"' : id === 'photo' && url ? 'style="background-image:url(' + url + ')"' : ''}>${id === 'photo' && !url ? icon('Plus') : ''}</i>
        <span>${t.backgrounds[id]}</span></button>`,
      )
      .join('')}</div>
    <input hidden type="file" id="photo-picker" accept="image/jpeg,image/webp,image/png,image/avif">
    ${url ? '<div class="buttons">' + button('choosePhoto', t.changePhoto, 'Picture') + button('forgetPhoto', t.removePhoto, 'Trash2', 'lineButton danger') + '</div>' : ''}
    <p class="hint">${t.photoPrivacy}</p>
    <div class="subheading">${t.waterColor}</div><div class="swatches">${palettes.map((id, i) => `<button aria-label="${t.colors[id]}" data-act="palette:${id}" style="--swatch:${tones[i]}" aria-pressed="${s.palette === id}">${s.palette === id ? icon('Check') : ''}</button>`).join('')}</div>
    <div class="subheading">${t.substrate}</div>
    <div class="backdrops floor">${stones.map((id) => `<button data-act="floor:${id}" class="${s.floor === id ? 'active' : ''}"><i style="background-image:url(${mediaUrl('tex/' + id + '_diff.webp')})"></i><span>${t.floors[id]}</span></button>`).join('')}</div>
    ${slider('pebbles', t.pebbles, s.pebbles)}
    ${slider('litter', ['reef', 'moon', 'ruin'].includes(app.tank) || s.floor === 'coral' ? t.shells : t.leaves, s.litter)}
    <div class="subheading">${t.surfaces}</div>
    ${slider('growth', t.growth, s.growth)}`
}
function displayOption(app: Aquarium) {
  const t = app.text
  return button('display', app.rig.mode === 'display' ? t.closeUp : t.exterior, 'Box')
}
export function gallery(app: Aquarium) {
  const t = app.text
  return (
    displayOption(app) +
    `<div class="rooms">${tankList
      .map(
        (k) => `<button data-act="tank:${k}" class="${app.tank === k ? 'active' : ''}">
    <i class="cover" style="background-image:url('${mediaUrl('preview/' + k + '.webp')}')"></i>
    <span><small>${t.tanks[k].type}</small>${t.tanks[k].name}</span>
    ${app.tank === k ? icon('Check') : k === 'studio' ? icon('Plus') : ''}</button>`,
      )
      .join('')}</div>
    <p class="hint">${t.autosave}</p>`
  )
}
export function soundOptions(app: Aquarium, enabled: boolean) {
  const t = app.text
  const levels = app.save.sound
  return `${switches('sound', t.audio, enabled, 'Volume2')}
    ${slider('audio:volume', t.volume, levels.volume)}
    <div class="soundTracks">
      ${slider('audio:water', t.waterAudio, levels.water)}
      ${slider('audio:bubbles', t.bubbleAudio, levels.bubbles)}
      ${slider('audio:equipment', t.gearAudio, levels.equipment)}
    </div>
    <p class="hint">${t.volumeHint}</p>`
}
export function options(app: Aquarium, confirm: boolean) {
  const t = app.text
  const qualities = ['auto', 'high', 'low'] as const
  return `<div class="languageLabel">
      <span id="language-label">${icon('Languages')}${t.language}</span>
      ${switches('autoLanguage', t.autoLanguage, app.save.autoLanguage)}
    </div>
    <div class="languages" role="group" aria-labelledby="language-label">${languageList
      .map(
        (id) =>
          `<button type="button" data-act="language:${id}" lang="${id}" aria-pressed="${app.save.language === id}">${languages[id]}</button>`,
      )
      .join('')}</div>
    <div class="subheading">${t.quality}</div>
    <div class="modes horizontal">${qualities.map((id) => button('quality:' + id, t.qualities[id], undefined, app.save.quality === id ? 'active' : '')).join('')}</div>
    <div id="frame-limit-label" class="subheading">${t.frameLimit}</div>
    <div class="modes horizontal" role="group" aria-labelledby="frame-limit-label">${frameLimits
      .map(
        (limit) =>
          `<button type="button" data-act="frameLimit:${limit}" aria-pressed="${limit === app.save.frameLimit}" class="${limit === app.save.frameLimit ? 'active' : ''}"><span>${limit ? limit + ' fps' : t.nativeRate}</span></button>`,
      )
      .join('')}</div>
    ${slider('speed', t.speed, app.settings.speed, 25, 200)}
    ${slider('blur', t.blur, app.settings.blur)}
    ${switches('fps', t.fps, app.debug)}
    ${displayOption(app)}
    ${button('backdrops', t.backdrops, 'Picture')}
    ${button('capture', t.capture, 'Camera', 'lineButton smallCamera')}
    ${button('hide', t.hide, 'EyeOff')}
    ${button('help', t.panels.help, 'CircleHelp')}
    ${confirm ? `<p class="hint">${t.resetAsk}</p><div class="buttons">${button('cancelReset', t.cancel)}${button('reset', t.reset, undefined, 'lineButton danger')}</div>` : button('confirmReset', t.resetTank, 'RotateCcw', 'lineButton dim')}`
}
export function guide(t: Locale) {
  const rows = [
    [t.info, t.clickAnimal],
    [t.moveView, t.drag],
    [t.zoom, t.zoomKeys],
    [t.swim, t.swimKeys],
    [t.vertical, 'E / Q'],
    [t.accelerate, 'Shift'],
    [t.pause, 'P'],
    [t.soundToggle, 'M'],
    [t.hide, t.hideKeys],
    [t.feed, 'F'],
    [t.dive, 'V'],
    [t.outside, 'G'],
    [t.room, 'N'],
    [t.above, 'T'],
    [t.ripples, t.touchWater],
    [t.previous, 'Esc'],
  ]
  return `<div class="guide">${rows.map(([name, key]) => `<div><span>${name}</span><b>${key}</b></div>`).join('')}</div>
     <p class="hint">${t.pilotHint}</p>
     <p class="hint">${t.simulationHint}</p>`
}
