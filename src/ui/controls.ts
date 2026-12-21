import type { Aquarium } from '../app.ts'
import { frameLimit } from '../frameRate.ts'
import { isDevice } from '../world/catalog.ts'
import { Resources, roomResources } from '../scene/resources.ts'
import { isLanguage, languageSettings, type Language } from '../language.ts'
import { localizeDocument } from './locales/index.ts'
import type { Kind, Tank, Prop, Settings } from '../world/catalog.ts'
import type { Animal } from '../world/life.ts'
import type { Quality } from '../world/setups.ts'
import { defaultLevels } from '../world/setups.ts'
import { travelKeys } from '../scene/camera.ts'
import { AquariumAudio } from './audio.ts'
import { icon, logo } from './icons.ts'
import {
  speciesName,
  button,
  tool,
  tabbed,
  isPanel,
  gallery,
  animalList,
  environment,
  options,
  soundOptions,
  guide,
  thumb,
  equipment,
} from './panels.ts'
import type { Page, Tab } from './panels.ts'

const $ = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector)!
const viewItems = () => !window.matchMedia('(max-width: 760px)').matches

export class Controls {
  app: Aquarium
  audio: AquariumAudio
  page: Page = ''
  tabs: Record<Tab, number> = { fish: 0, decor: 0, gear: 0, water: 0, options: 0 }
  chosen?: Animal
  detail?: Kind
  hidden = false
  private ask = false
  private beforeDim = new WeakMap<Settings, number>()
  private timer = 0
  private promptTimer = 0
  private moved = false
  private pointers = new Map<number, { x: number; y: number; startX: number; startY: number }>()
  private pinching = false
  constructor(app: Aquarium) {
    this.app = app
    this.audio = new AquariumAudio(app)
    this.renderHud()
    app.notify = (message) => this.toast(message)
    app.frameHook = () => this.tick()
    const hud = $('#hud')
    hud.addEventListener('click', (ev) => {
      const btn = (ev.target as Element).closest<HTMLElement>('[data-act]')
      if (btn) this.action(btn.dataset.act!)
    })
    hud.addEventListener('input', (e) => this.input(e.target as HTMLInputElement))
    hud.addEventListener('change', (ev) => {
      const input = ev.target as HTMLInputElement
      if (input.dataset.value === 'brightness' && app.settings.brightness > 0)
        this.beforeDim.set(app.settings, app.settings.brightness)
      if (input.id === 'photo-picker' && input.files?.length) this.changePhoto(input.files[0])
    })
    this.bindKeys()
    this.bindCanvas()
    document.addEventListener('fullscreenchange', () => this.sync())
    this.sync()
  }
  private renderHud() {
    const t = this.app.text
    $('#hud').innerHTML = `
      <header>
        <div class="identity"><div class="wordmark">${logo}<span>Aquaria</span></div>
          <button class="roomName" aria-label="${t.panels.tanks}" data-act="tanks"><span></span>${icon('ChevronDown')}</button>
        </div>
        <div class="topTools">
          <button type="button" class="tool viewOnly" data-act="hide" aria-keyshortcuts="H" title="${t.hide} (H)">
            ${icon('EyeOff')}<span>${t.hide}</span>
          </button>
          ${tool('room', 'Moon', t.room, 'exterior')}${tool('overhead', 'Waves', t.above, 'exterior')}${tool('display', 'Box', t.exterior, 'exterior')}${tool('pause', 'Pause', t.pause)}${tool('sound', 'VolumeX', t.unmute)}
          ${tool('capture', 'Camera', t.screenshot, 'photo')}${tool('full', 'Maximize', t.full, 'full')}
          ${tool('options', 'Settings', t.panels.options)}
        </div>
      </header>
      <nav id="dock" aria-label="${t.dock}">
        ${button('fish', t.panels.fish, 'Fish', 'action')}${button('decor', t.decorate, 'Sprout', 'action')}
        ${button('gear', t.gear, 'Filter', 'action')}${button('water', t.environment, 'Sun', 'action')}
        <i class="bar"></i>
        ${button('feed', t.feed, 'Food', 'action')}
        ${button('dive', t.dive, 'Dive', 'dive')}
      </nav>
      <aside class="glass" id="panel" aria-label="${t.editor}" hidden></aside>
      <section id="card" class="glass" hidden aria-label="${t.info}"></section>
      <div id="assist" hidden></div>
      <div id="joystick" aria-label="${t.joystick}"><i></i></div>
      <div id="vertical">${tool('up', 'ArrowUp', t.up)}${tool('down', 'ArrowDown', t.down)}</div>
      <div id="recenter">${tool('home', 'Focus', t.home)}</div>
      <div id="diveBar">${button('leave', t.exit, 'ArrowLeft', 'exit')}${tool('help', 'CircleHelp', t.panels.help)}</div>
      <div id="info" hidden></div>
      <div id="toast" role="status" aria-live="polite" hidden></div>`
    this.touchPilot()
  }
  private changeLanguage(choice: Language | undefined, action: string) {
    const a = this.app
    const next = languageSettings(choice)
    // Selecting the current language explicitly also pins it for future launches.
    if (a.save.language === next.language && a.save.autoLanguage === next.autoLanguage) return
    Object.assign(a.save, next)
    localizeDocument(next.language)
    // Only replace the HUD contents. The canvas, simulation, sound and input
    // listeners on the HUD container stay live.
    clearTimeout(this.timer)
    clearTimeout(this.promptTimer)
    this.renderHud()
    this.paint()
    this.sync()
    $('button[data-act="' + action + '"]').focus({ preventScroll: true })
    a.persist(true)
  }
  toast(message: string) {
    const el = $('#toast')
    clearTimeout(this.timer)
    el.hidden = false
    el.textContent = message
    this.timer = window.setTimeout(() => {
      el.hidden = true
    }, 2250)
  }
  private hint(message: string) {
    clearTimeout(this.promptTimer)
    const el = $('#assist')
    el.hidden = false
    el.textContent = message
    this.promptTimer = window.setTimeout(() => {
      el.hidden = true
    }, 5100)
  }
  private tick() {
    const a = this.app
    $('#recenter').classList.toggle(
      'visible',
      !this.page && (a.rig.mode === 'display' || (a.rig.mode === 'outside' && a.rig.uncentered)),
    )
    this.audio.update()
    if (a.selected?.id === 'heater') {
      const output = $('#temperature')
      const value = a.life.current.temperature.toFixed(1) + ' °C'
      if (output && value !== output.textContent) output.textContent = value
    }
    if (a.debug) {
      const info = a.renderer.info.render
      const label =
        (a.paused ? a.text.paused : Math.round(a.fps) + ' fps') +
        ' · ' +
        (info.triangles / 1000).toFixed(0) +
        'k △ · ' +
        a.canvas.width +
        ' × ' +
        a.canvas.height
      if ($('#info').textContent !== label) $('#info').textContent = label
    }
  }
  private sync() {
    const a = this.app
    const t = a.text
    const hud = $('#hud')
    hud.classList.toggle('diving', a.rig.mode === 'dive')
    hud.classList.toggle('watching', a.rig.mode === 'follow')
    hud.classList.toggle('editing', !!this.page)
    hud.classList.toggle('invisible', this.hidden)
    hud.inert = this.hidden
    hud.classList.toggle('picking', !!a.selected)
    a.canvas.classList.toggle('placing', !!a.selected)
    $('#info').hidden = !a.debug
    $('.roomName span').innerText = t.tanks[a.tank].name
    const refresh = (action: string, i: Parameters<typeof icon>[0], name: string) => {
      const btn = $('.topTools [data-act="' + action + '"]')
      btn.innerHTML = icon(i)
      btn.setAttribute('aria-label', name)
      btn.title = action === 'sound' ? name + ' (M)' : name
    }
    refresh(
      'display',
      a.rig.mode === 'display' ? 'Focus' : 'Box',
      a.rig.mode === 'display' ? t.closeUp : t.exterior,
    )
    $('.topTools [data-act="display"]').setAttribute('aria-pressed', String(a.rig.mode === 'display'))
    refresh('room', a.settings.darkRoom ? 'Sun' : 'Moon', a.settings.darkRoom ? t.toBright : t.toDark)
    $('.topTools [data-act="room"]').hidden = a.rig.mode !== 'display'
    $('.topTools [data-act="overhead"]').hidden = a.rig.mode !== 'display'
    refresh('pause', a.paused ? 'Play' : 'Pause', a.paused ? t.resume : t.pause)
    refresh('sound', this.audio.enabled ? 'Volume2' : 'VolumeX', this.audio.enabled ? t.mute : t.unmute)
    const playing = String(this.audio.enabled)
    const speaker = $('.topTools [data-act="sound"]')
    speaker.setAttribute('aria-pressed', playing)
    speaker.setAttribute('aria-keyshortcuts', 'M')
    document.querySelector('#panel [data-act="sound"]')?.setAttribute('aria-checked', playing)
    refresh(
      'full',
      document.fullscreenElement ? 'Minimize' : 'Maximize',
      document.fullscreenElement ? t.exitFull : t.full,
    )
    for (const btn of document.querySelectorAll<HTMLElement>('.action,.roomName,.topTools .tool')) {
      const active =
        btn.dataset.act === this.page ||
        (btn.dataset.act === 'display' && a.rig.mode === 'display') ||
        (btn.dataset.act === 'sound' && this.audio.enabled)
      btn.classList.toggle('active', active)
      if (isPanel(btn.dataset.act!)) btn.setAttribute('aria-expanded', String(active))
    }
    const card = $('#card')
    card.hidden = !this.chosen || !!this.page
    if (this.chosen) {
      const k = this.chosen.kind,
        d = t.animals[k]
      card.innerHTML = `<div class="cardTop">${thumb(k)}<div>${speciesName(a, k, true)}</div>${tool('dismiss', 'X', t.dismiss)}</div>
        ${a.rig.mode === 'follow' ? '' : '<p>' + d.note + '</p>'}
        ${a.rig.mode === 'follow' ? button('endFollow', t.endFollow, 'ArrowLeft') : button('follow', t.follow, 'Focus')}`
    }
  }
  private paint(keep = false) {
    const panel = $('#panel')
    const p = this.page,
      a = this.app
    const t = a.text
    panel.hidden = !p
    if (!p) {
      panel.replaceChildren()
      return
    }
    const scroll = keep ? panel.querySelector('.content')?.scrollTop || 0 : 0
    const currentTab = tabbed(p) ? this.tabs[p] : 0
    const details = a.selected
    const tabs =
      tabbed(p) && !details
        ? `<div class="tabs">${t.tabs[p]
            .map(
              (name, i) => `<button data-act="tab:${i}" aria-pressed="${i === currentTab}">${name}</button>`,
            )
            .join('')}</div>`
        : ''
    const body =
      p === 'tanks'
        ? gallery(a)
        : p === 'fish'
          ? animalList(a, currentTab, this.detail)
          : p === 'water'
            ? environment(a, currentTab)
            : p === 'options'
              ? currentTab === 1
                ? soundOptions(a, this.audio.enabled)
                : options(a, this.ask)
              : p === 'help'
                ? guide(t)
                : equipment(a, p === 'gear', currentTab)
    panel.dataset.page = p
    panel.innerHTML = `<div class="panelHead">${details ? tool('placed', 'ArrowLeft', t.back) : ''}<h2>${details ? t.edit : t.panels[p]}</h2>
      ${tool('close', 'X', t.close)}</div>${tabs}<div class="content">${body}</div>`
    if (details) {
      // Keep the confirmation buttons outside the scroll view on phones.
      const buttons = panel.querySelector('.edit .buttons')!
      const footer = document.createElement('div')
      footer.className = 'editBar'
      footer.append(buttons)
      panel.append(footer)
    }
    $('.content').scrollTop = scroll
  }
  open(p: Page) {
    this.pageRevision++
    this.page = p
    if ((p === 'decor' || p === 'gear') && this.app.rig.mode === 'display') {
      this.app.rig.home(true)
      this.app.optics.reset()
    }
    this.app.select()
    this.app.rig.clearKeys()
    if (p && this.chosen) this.dismiss()
    this.ask = false
    this.detail = undefined
    $('#assist').hidden = true
    this.paint()
    this.sync()
  }
  private dismiss() {
    this.chosen = undefined
    if (this.app.rig.mode === 'follow') this.app.rig.release()
    this.sync()
  }
  private hide() {
    this.hidden = !this.hidden
    if (this.hidden) {
      this.open('')
      this.app.flow = false
      this.app.select()
      this.hint(this.app.text.restoreHint)
    } else $('#assist').hidden = true
    this.sync()
  }
  private lights(enabled: boolean) {
    const s = this.app.settings
    s.lights = enabled
    if (enabled && s.brightness === 0) s.brightness = this.beforeDim.get(s) || 100
  }
  private async sound(enabled: boolean) {
    if (enabled && !this.app.save.sound.volume) {
      this.app.save.sound.volume = defaultLevels.volume
      this.app.persist()
      if (this.page === 'options') this.paint(true)
    }
    try {
      const ready = this.audio.setEnabled(enabled)
      this.sync()
      await ready
    } catch {
      this.sync()
      this.toast(this.app.text.soundError)
    }
  }
  private loading?: Promise<void>
  private pageRevision = 0
  private async action(token: string): Promise<void> {
    const [cmd, arg] = token.split(':')
    // A new destination or a different object supersedes an outstanding
    // choice. Fish +/- taps are cumulative and stay in arrival order.
    if (['tank', 'add', 'select', 'placed', 'tab'].includes(cmd)) this.pageRevision++
    if (!['tank', 'reset', 'more', 'less', 'add', 'delete', 'background', 'floor'].includes(cmd))
      return this.apply(token)
    // Queue repeated increments during the first decode. A late request
    // must never dispose the files another edit is about to use.
    const revision = this.pageRevision
    const panel = $('#panel')
    const cancelled = () =>
      revision !== this.pageRevision || panel !== $('#panel') || (cmd === 'reset' && !this.ask)
    while (this.loading) await this.loading
    if (cancelled()) return
    const a = this.app
    let files = new Resources()
    if (cmd === 'tank') files = a.resources(arg as Tank)
    if (cmd === 'reset') files = a.resources(a.tank, true)
    if (cmd === 'more') files.animal(arg as Kind)
    if (cmd === 'add') files.prop(arg as Prop)
    if (cmd === 'background') files.backdrop(arg)
    if (cmd === 'floor')
      files = roomResources(a.tank, {
        ...a.room,
        settings: { ...a.settings, floor: arg as Settings['floor'] },
      })
    if (a.art.missing(files)) {
      panel.setAttribute('aria-busy', 'true')
      let failed = false
      this.loading = a.art.load(undefined, files).catch(() => {
        failed = true
      })
      await this.loading
      this.loading = undefined
      panel.removeAttribute('aria-busy')
      if (failed || cancelled()) {
        a.art.retain(a.resources(a.tank))
        if (failed && !cancelled()) this.toast(a.text.failed)
        return
      }
    }
    await this.apply(token)
    a.art.retain(a.resources(a.tank))
  }
  private async apply(token: string) {
    const a = this.app,
      rig = a.rig,
      s = a.settings,
      t = a.text
    const [cmd, arg] = token.split(':')
    const k = arg as Kind
    if (isPanel(cmd)) {
      if (cmd === 'gear' && this.page === 'water') this.tabs.gear = 1
      this.open(this.page === cmd ? '' : cmd)
      return
    }
    const item = a.room.items.find((i) => i.uid === Number(arg))
    switch (cmd) {
      case 'autoLanguage':
        this.changeLanguage(a.save.autoLanguage ? a.save.language : undefined, cmd)
        return
      case 'language':
        if (isLanguage(arg)) this.changeLanguage(arg, token)
        return
      case 'close':
        this.open('')
        return
      case 'pause':
        a.paused = !a.paused
        break
      case 'sound':
        return this.sound(!this.audio.enabled)
      case 'soundMix':
        this.tabs.options = 1
        this.open('options')
        return
      case 'capture':
        a.capture()
        break
      case 'full':
        try {
          if (document.fullscreenElement) await document.exitFullscreen()
          else if (document.documentElement.requestFullscreen)
            await document.documentElement.requestFullscreen()
          else this.hide()
        } catch {
          this.hide()
        }
        break
      case 'feed':
        a.feed()
        break
      case 'hide':
        this.hide()
        return
      case 'home':
        rig.home()
        this.dismiss()
        a.optics.reset()
        $('#assist').hidden = true
        break
      case 'room':
      case 'overhead': {
        const outside = rig.mode === 'display'
        this.open('')
        this.dismiss()
        if (cmd === 'room') s.darkRoom = arg ? arg === 'dark' : !outside || !s.darkRoom
        if (!outside || cmd === 'overhead') rig.display(cmd === 'overhead')
        if (cmd === 'overhead') this.hint(t.overheadHint)
        else this.toast(s.darkRoom ? t.dark : t.bright)
        a.optics.reset()
        a.persist()
        break
      }
      case 'display':
        this.open('')
        this.dismiss()
        if (rig.mode === 'display') rig.home(true)
        else {
          rig.display()
          this.hint(
            matchMedia('(pointer:coarse),(max-width:760px)').matches ? t.exteriorTouch : t.exteriorKeys,
          )
        }
        a.optics.reset()
        break
      case 'inspectPlant':
      case 'dive':
        this.open('')
        this.dismiss()
        rig.dive()
        if (cmd === 'inspectPlant' && item) rig.lookAtPlant(item, a.life)
        this.hint(matchMedia('(pointer:coarse),(max-width:760px)').matches ? t.diveTouch : t.diveKeys)
        break
      case 'leave':
        this.open('')
        rig.home()
        this.dismiss()
        break
      case 'follow':
      case 'observe': {
        const animal = cmd === 'observe' ? a.life.animals.find((f) => f.kind === k) : this.chosen
        if (!animal) return
        this.open('')
        this.chosen = animal
        rig.follow(animal)
        break
      }
      case 'endFollow':
      case 'dismiss':
        this.dismiss()
        break
      case 'tab':
        if (tabbed(this.page)) this.tabs[this.page] = Number(arg)
        this.detail = undefined
        this.paint()
        return
      case 'tank': {
        const display = rig.mode === 'display'
        a.switch(arg as Tank)
        if (display) rig.display()
        this.open('')
        return
      }
      case 'detail':
        this.detail = this.detail === k ? undefined : k
        this.paint(true)
        return
      case 'more':
      case 'less':
        a.fish(k, (a.room.counts[k] || 0) + (cmd === 'more' ? 1 : -1))
        this.paint(true)
        return
      case 'add':
        a.add(arg as Prop)
        this.paint()
        break
      case 'select':
        a.select(item)
        this.paint()
        break
      case 'placed':
        a.select()
        this.paint()
        break
      case 'delete':
        a.remove()
        this.paint()
        break
      case 'toggle':
        if (item) {
          item.enabled = !item.enabled
          a.decor.move(item)
          a.rebuild()
        }
        this.paint(true)
        break
      case 'backdrops':
        this.tabs.water = 2
        this.open('water')
        return
      case 'choosePhoto':
        $<HTMLInputElement>('#photo-picker').click()
        return
      case 'forgetPhoto':
        await this.changePhoto()
        return
      case 'flow':
        a.flow = !a.flow
        this.paint(true)
        break
      case 'lights':
        this.lights(!s.lights || !s.brightness)
        a.optics.reset()
        a.persist()
        this.paint(true)
        break
      case 'lighting':
      case 'palette':
      case 'background':
      case 'floor':
        Object.assign(s, { [cmd]: arg })
        if (cmd === 'floor') a.decor.newFloor(a.room)
        if (cmd === 'lighting') this.lights(true)
        a.optics.reset()
        a.persist()
        this.paint(true)
        break
      case 'quality':
        a.save.quality = arg as Quality
        a.resize()
        a.persist()
        this.paint(true)
        break
      case 'frameLimit':
        a.setFrameLimit(frameLimit(Number(arg)))
        this.paint(true)
        break
      case 'fps':
        a.debug = !a.debug
        this.paint(true)
        break
      case 'confirmReset':
        this.ask = true
        this.paint(true)
        break
      case 'cancelReset':
        this.ask = false
        this.paint(true)
        break
      case 'reset':
        a.switch(a.tank, true)
        this.open('')
        this.toast(t.resetDone)
        break
    }
    this.sync()
  }

  private async changePhoto(file?: File) {
    const a = this.app
    const tank = a.tank
    try {
      const stored = await a.photos.set(tank, file)
      if (a.tank !== tank) return
      if (file) a.settings.background = 'photo'
      a.activatePhoto()
      a.optics.reset()
      a.persist()
      this.toast(stored ? (file ? a.text.photoSet : a.text.photoDeleted) : a.text.photoLocal)
    } catch {
      this.toast(file ? a.text.photoError : a.text.deleteError)
    }
    this.paint(true)
  }
  private input(el: HTMLInputElement) {
    const a = this.app
    const key = el.dataset.value
    if (!key) return
    const [scope, name] = key.split(':')
    const n = Number(el.value)
    el.style.setProperty('--level', ((n - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100 + '%')
    el.parentElement!.querySelector('output')!.textContent = el.value + (el.dataset.unit || '')
    if (scope === 'audio' && Object.hasOwn(a.save.sound, name)) {
      a.save.sound[name as keyof typeof a.save.sound] = n
      if (name === 'volume' && !!n !== this.audio.enabled) void this.sound(!!n)
      this.audio.update(true)
      a.persist()
    } else if (scope === 'item' && a.selected) {
      if (name === 'scale') a.selected.scale = n / 100
      else if (name === 'temperature') a.selected.power = (n - 16) * 10
      else Object.assign(a.selected, { [name]: n })
      a.changeItem()
    } else if (scope === 'size') {
      a.room.sizes[name as Kind] = n
      a.life.populate()
      a.persist()
    } else {
      if (key === 'brightness' && a.settings.brightness > 0 && !this.beforeDim.has(a.settings))
        this.beforeDim.set(a.settings, a.settings.brightness)
      Object.assign(a.settings, { [key as keyof Settings]: n })
      if (key === 'current') a.life.refresh()
      if (key === 'growth') a.decor.cover(n)
      if (key === 'pebbles' || key === 'litter') a.decor.scatter(a.room)
      if (key === 'brightness') {
        this.lights(n > 0)
        $('[data-act="lights"]').setAttribute('aria-checked', String(n > 0))
      }
      a.optics.reset()
      a.persist()
    }
  }

  private bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const key = e.key.toLowerCase()
      const a = this.app
      if (e.target instanceof HTMLInputElement && (key.startsWith('arrow') || key === ' ')) return
      if (e.target instanceof HTMLButtonElement && key === ' ' && e.target.matches(':focus-visible')) return
      if (travelKeys.includes(key)) {
        if (!this.page) {
          e.preventDefault()
          a.rig.keys.add(key)
        }
        return
      }
      if (e.repeat) return
      if (key === 'escape') {
        if (this.hidden) this.hide()
        else if (a.selected) this.action('placed')
        else if (this.page) this.open('')
        else if (this.chosen) this.dismiss()
        else if (a.rig.mode === 'dive') this.action('leave')
        else this.action('home')
        return
      }
      if (key === 'h') this.hide()
      if (key === 'p') this.action('pause')
      if (key === 'm' || e.code === 'KeyM') this.action('sound')
      if (key === 'f') this.action('feed')
      if (key === 'g') this.action('display')
      if (key === 'n') this.action('room')
      if (key === 't') this.action('overhead')
      if (key === 'v') this.action(a.rig.inWater ? 'leave' : 'dive')
    })
    window.addEventListener('keyup', (e) => this.app.rig.keys.delete(e.key.toLowerCase()))
  }
  private bindCanvas() {
    const a = this.app,
      c = a.canvas
    let tap = 0
    const distance = () => {
      const [p, q] = [...this.pointers.values()]
      return Math.hypot(p.x - q.x, p.y - q.y)
    }
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (!a.selected) a.rig.wheel(e.deltaY)
      },
      { passive: false },
    )
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      c.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY })
      this.moved = false
      if (a.selected) a.beginPlacement(e.clientX, e.clientY)
      if (this.pointers.size > 1) this.pinching = true
    })
    c.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId)
      if (!p) return
      const x = e.clientX,
        y = e.clientY
      const before = this.pointers.size === 2 ? distance() : 0
      const dx = x - p.x,
        dy = y - p.y
      p.x = x
      p.y = y
      if (Math.hypot(p.startX - x, p.startY - y) > 4) this.moved = true
      if (this.pinching) {
        if (before) a.rig.wheel((before - distance()) * 2.82)
      } else if (this.moved) {
        if (a.selected) {
          a.place(x, y)
          if (viewItems()) this.paint(true)
        } else if (!this.page) a.rig.drag(dx, dy)
      }
    })
    const end = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return
      if (this.pinching) {
        if (!this.pointers.size) {
          this.pinching = false
          if (a.selected) a.rebuild()
        }
        return
      }
      if (e.type === 'pointercancel') {
        if (a.selected) a.rebuild()
        return
      }
      const x = e.clientX,
        y = e.clientY
      if (a.selected) {
        a.place(x, y)
        a.rebuild()
        this.paint(true)
        return
      }
      if (this.moved) return
      if (this.hidden) {
        this.hide()
        return
      }
      if (this.page) {
        if (this.page === 'decor' || this.page === 'gear') {
          const pick = a.pickItem(x, y)
          if (pick && isDevice(pick.id) === (this.page === 'gear')) {
            this.pageRevision++
            a.select(pick)
            this.paint()
            this.sync()
            return
          }
        }
        this.open('')
        return
      }
      if (a.touchWater(x, y)) return
      const hit = a.pickAnimal(x, y)
      if (hit) {
        this.chosen = hit
        if (a.rig.mode === 'follow') a.rig.follow(hit)
        this.sync()
      } else if (this.chosen) this.dismiss()
      else if (performance.now() - tap < 310) {
        this.hide()
        tap = 0
      } else tap = performance.now()
    }
    c.addEventListener('pointerup', end)
    c.addEventListener('pointercancel', end)
  }
  private touchPilot() {
    const joy = $('#joystick')
    const stick = $('#joystick i')
    const rig = this.app.rig
    const move = (e: PointerEvent) => {
      if (!joy.hasPointerCapture(e.pointerId)) return
      const box = joy.getBoundingClientRect()
      const x = (e.clientX - box.x - box.width / 2) / 33,
        y = (e.clientY - box.y - box.height / 2) / 33
      rig.stick.set(x, y).clampLength(0, 1)
      stick.style.transform = 'translate(' + rig.stick.x * 31 + 'px,' + rig.stick.y * 31 + 'px)'
    }
    joy.onpointerdown = (e) => {
      joy.setPointerCapture(e.pointerId)
      move(e)
    }
    joy.onpointermove = move
    joy.onlostpointercapture = () => {
      rig.stick.set(0, 0)
      stick.style.transform = 'none'
    }
    for (const id of ['up', 'down']) {
      const btn = $('[data-act="' + id + '"]')
      btn.onpointerdown = (e) => {
        btn.setPointerCapture(e.pointerId)
        rig.rise = id === 'up' ? 1 : -1
      }
      btn.onlostpointercapture = () => {
        rig.rise = 0
      }
    }
  }
}
