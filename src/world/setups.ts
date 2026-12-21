import { frameLimit, type FrameLimit } from '../frameRate.ts'
import {
  BACK,
  FRONT,
  EDGE,
  WATER,
  floorY,
  clamp,
  rng,
  isWall,
  kinds,
  props,
  tankList,
  maxAnimals,
  maxItems,
  backgrounds,
  palettes,
  lightModes,
  stones,
} from './catalog.ts'
import type { Item, Prop, Tank, Settings, Setup, Kind } from './catalog.ts'
import { isLanguage, languageSettings, type Language } from '../language.ts'

export function makeItem(
  id: Prop,
  uid: number,
  x: number,
  z: number,
  scale = 1,
  angle = 0,
  y = 0,
  power = 85,
): Item {
  const wall = isWall(id)
  return {
    uid,
    id,
    x,
    z: wall ? BACK + 0.32 : z,
    y: y || (wall ? (id === 'spray' ? 9.22 : id === 'heater' ? 3.9 : 6.8) : 0),
    angle,
    scale,
    enabled: true,
    power,
  }
}

export function objectY(obj: Item, tank: Tank) {
  return isWall(obj.id) ? obj.y : floorY(obj.x, obj.z, tank) + obj.y
}
const defaults: Settings = {
  lights: true,
  darkRoom: true,
  brightness: 100,
  lighting: 'sun',
  angle: 32,
  shafts: 80,
  caustics: 72,
  palette: 'lagoon',
  background: 'river',
  haze: 42,
  current: 52,
  bubbles: 75,
  waves: 54,
  dust: 45,
  floor: 'sand',
  pebbles: 56,
  litter: 46,
  growth: 68,
  speed: 100,
  blur: 64,
}
export function preset(tank: Tank): Setup {
  const items: Item[] = []
  const settings = { ...defaults }
  let counts: Setup['counts'] = {}
  const r = rng(8741 + tankList.indexOf(tank) * 23)
  const add = (id: Prop, x: number, z: number, scale = 1, angle = 0, y = 0, power = 85) => {
    items.push(makeItem(id, items.length + 1, x, z, scale, angle, y, power))
  }
  const pair = (fn: (s: number) => void) => {
    fn(-1)
    fn(1)
  }
  function line(
    id: Prop,
    from: number,
    to: number,
    z: number,
    n: number,
    min: number,
    max: number,
    spread = 0.5,
  ) {
    for (let i = 0; i < n; i++)
      add(id, from + ((to - from) * (i + 0.5)) / n, z + r(-spread, spread), r(min, max), r(-180, 180))
  }
  function banks(s: number) {
    add('cliff', s * 9.1, -2.75, 1.28, s * 54)
    add('peak', s * 6.7, -2.3, 1.18, -s * 27)
    add('stone', s * 8.35, -0.38, 1.44, -s * 101)
    add('stone', s * 4.75, -1.33, 0.95, 63 * s)
    add('stone', s * 3.56, -2.25, 0.56, s * 89)
    // Leave the open shell a clear patch of sand on the right bank.
    if (tank === 'reef' && s > 0) add('pile', 4.5, 0.28, 1.03)
    else add('pile', s * 4.67, 0.91, 1.37)
    add('pile', s * 2.87, -0.86, 0.87)
  }
  function tech(x: number, z: number) {
    add('filter', -8.25, BACK, 0.92, 56, 6.45, 82)
    add('air', x, z, 0.88, 0, 0, 93)
  }
  if (tank === 'forest') {
    Object.assign(settings, {
      background: 'roots',
      brightness: 117,
      haze: 36,
      angle: 23,
      shafts: 65,
      caustics: 91,
    })
    counts = {
      red: 1,
      blue: 1,
      angel: 2,
      koiAngel: 1,
      tetra: 21,
      rasbora: 8,
      rainbow: 4,
      cory: 4,
      shrimp: 3,
      snail: 1,
    }
    tech(5.11, 0.82)
    add('air', -3.36, 0.62, 0.72, 0, 0, 53)
    pair((s) => {
      banks(s)
      line('vallis', s * 6.27, s * 12.85, -4.62, 5, 0.65, 1.24)
      line('willow', s * 3.39, s * 9.57, -4.6, 5, 0.44, 1.04)
      line('fern', s * 5.9, s * 11.2, -0.75, 4, 0.98, 1.42)
      line('nana', s * 3.63, s * 9.8, 0.26, 6, 0.85, 1.48)
      line('pearl', s * 4.85, s * 9.5, 1.32, 5, 0.87, 1.38)
      line('carpet', s * 3.54, s * 8.45, 1.91, 6, 0.69, 1.31)
      add('sword', s * 8.66, 0.76, 1.55, s * 83)
      add('sword', s * 4.06, -1.98, 0.85, 32)
      add('willow', s * 10.38, -1.44, 1.4)
      add('stone', s * 6.47, 1.16, 0.63, -s * 23)
      add('nana', s * 6.88, 1.96, 0.9)
    })
    add('wood', -6.11, -2.65, 1.16, -7)
    add('wood', 8.04, -2.62, 0.76, 159)
    add('stone', -3.25, -0.63, 0.65, 74)
    add('redStem', -6.8, -0.38, 1.18)
    add('redStem', 5.9, -0.45, 1.02)
    add('redStem', 7.6, -0.59, 0.74, 73)
    add('redStem', -3.94, -1.77, 0.68, 42)
    add('vallis', -8.3, -1.64, 1.27)
    add('vallis', 8.12, -2.07, 0.93, 65)
    add('sword', -5.84, 0.43, 0.66, 150)
    add('nana', -2.62, -0.37, 0.8)
    add('pearl', 4.49, 0.73, 0.83)
    add('willow', -3.17, -4.93, 0.38)
    add('stone', -1.63, -4.3, 0.89, 4)
    add('stone', -0.46, -4.35, 0.41, 73)
    add('pile', 0.93, -4.35, 0.86, 3)
    add('peak', 4.74, -2.62, 1.39, -23)
    add('peak', 6.28, -0.32, 0.93, 39)
    add('stone', 2.65, -3.33, 0.77, 62)
    add('fern', 3.2, -3.72, 0.94)
    line('carpet', -4.1, 2.64, -3.97, 6, 0.74, 1.57)
    line('pearl', -3.87, -1.67, -3.01, 3, 0.74, 1.43)
    line('pearl', 2.41, 3.41, -2.44, 3, 0.59, 1.11)
    add('nana', -5.31, -1.37, 0.94, 34, 1.91)
    add('nana', -6.18, -1.47, 0.62, 89, 3.9)
    add('moss', -5.44, -2.04, 0.94, 27, 3.48)
    add('moss', -4.16, -1.89, 0.72, 8, 2.01)
    add('moss', -3.19, -0.61, 0.69, 17, 0.66)
    add('moss', 4.37, -2.06, 1.2, 22, 2.44)
    add('moss', 5.46, -1.44, 0.91, 18, 1.72)
    add('moss', 3.64, -2.47, 0.8, 42, 1.25)
    add('moss', 6.83, 0.34, 0.93, 34, 1.5)
    add('moss', 2.71, -3.19, 0.61, 63, 0.62)
    add('nana', 4.53, -1.57, 1.17, 39, 1.33)
    add('fern', 6.96, -2.11, 1, 42, 2.71)
    add('willow', -5.3, -4.19, 1.31)
    add('redStem', -3.2, -3.41, 0.89, -27)
    add('willow', -3.75, -4.54, 0.87)
    add('vallis', 6.61, -4.52, 0.98, 32)
    add('sword', 4.33, -3.28, 1.15, -22, 0.24)
    add('pearl', 2.96, -0.98, 1.36, 36)
    add('stone', -2.18, -0.62, 0.36, 43)
    add('carpet', 2.16, -1.82, 1.31, 78)
    add('carpet', -2.81, 0.47, 0.92, 18)
    add('stone', 4.45, 0.26, 1.08, 15)
    add('nana', 4.48, 1.11, 0.84)
    add('pearl', -4.61, 0.28, 1.32, 16)
    add('nana', -4.72, -0.63, 1.21, 24, 0.87)
  } else if (tank === 'reef') {
    Object.assign(settings, {
      palette: 'ocean',
      background: 'canyon',
      floor: 'coral',
      brightness: 122,
      haze: 32,
      angle: 60,
      shafts: 67,
    })
    counts = {
      clown: 4,
      yellow: 2,
      regal: 2,
      gramma: 3,
      copper: 1,
      chromis: 12,
      anthias: 7,
      turtle: 1,
      ray: 1,
      star: 3,
      crab: 1,
      seahorse: 2,
    }
    tech(-4.46, 0.7)
    pair((s) => {
      banks(s)
      add('cliff', s * 10.67, -4.77, 1.68, s * 67)
      add('peak', s * 4.85, -4.18, 0.9, s * 24)
      add('stone', s * 7, 0.83, 1.12, s * 26)
      add('stone', s * 2.91, -2.89, 0.73, s * 37)
      add('fan', s * 7.68, -2.53, 1.28, s * 14, 2.41)
      add('fan', s * 3.74, -3.65, 0.85, s * 34, 1.37)
      add('antler', s * 5.68, -1.52, 1.22, s * 45, 1.65)
      add('plate', s * 7.37, -0.29, 1.45, s * 89, 1.24)
      add('sponge', s * 4.06, -0.63, 0.97, s * 152)
      add('anemone', s * 2.35, -2.08, 0.72, s * 94)
      add('antler', s * 7.4, 1.7, 0.79, s * 14)
      add('antler', s * 3.66, -2.75, 0.7, 36, 0.73)
      add('sponge', s * 8.83, 0.68, 0.97)
      add('plate', s * 5.45, 0.39, 0.74, 76, 0.43)
      add('anemone', s * 6.91, 1.93, 0.84, s * 21)
      line('carpet', s * 2.94, s * 8.4, 0.71, 4, 0.55, 1)
    })
    add('peak', -8.23, -3.2, 1.67, 43)
    add('plate', -7.5, -2.71, 1.5, 83, 3.55)
    add('shell', 3.96, 2.52, 0.64, -21)
    add('pile', -1.9, 2.2)
    add('air', 5.68, 0.92, 0.62, 0, 0, 56)
    add('brain', 4.94, 1.51, 0.64, 87)
    add('brain', -5.77, 1.51, 0.69, 33)
    add('brain', -3.22, -1.07, 0.87, 12)
    add('brain', 7.42, -1.21, 1.27, 89, 2.81)
    add('brain', 3.01, -3.46, 0.92, -81, 0.5)
    add('antler', -9.37, -0.76, 1.05, 41, 1.34)
    add('antler', 4.41, -2.9, 1.21, 4, 2.19)
    add('fan', 6.51, -3.34, 1.6, 33, 3.02)
    add('plate', -3.7, -2.48, 1.27, -17, 0.93)
    add('anemone', -4.25, 0.97, 0.91, -32)
    add('plate', 3.84, -0.76, 0.67, 35, 0.82)
    add('stone', 5.11, 1.3, 0.64, 93)
    add('stone', -4.91, 0.51, 0.84, 49)
  } else if (tank === 'zen') {
    Object.assign(settings, {
      palette: 'jade',
      background: 'pond',
      lighting: 'warm',
      floor: 'pebbles',
      waves: 32,
      shafts: 64,
      angle: 44,
      pebbles: 33,
    })
    counts = { cap: 3, gold: 4, kohaku: 3, showa: 2, snail: 3 }
    tech(-7.8, -1.1)
    add('gate', 1.3, -4.56, 1.21, -13)
    add('toro', -5.41, -0.69, 1.14, 18)
    add('bridge', 0.08, -2.87, 1.18, -13)
    pair((s) => {
      add('peak', s * 7.65, -2.83, 1.39, s * 14)
      add('cliff', s * 10.29, -4.09, 1.6)
      line('stone', s * 4.03, s * 9.63, -1.48, 4, 0.69, 1.56)
      line('willow', s * 3.4, s * 10, -4.95, 5, 0.89, 1.34)
      line('carpet', s * 3.47, s * 8.47, 0.56, 5, 0.87, 1.54)
      add('lotus', s * 5.66, -1.86, 1, s * 20)
      add('lotus', s * 8.55, -0.81, 1, s * 55)
      add('sword', s * 8.11, -0.38, 1.18)
      add('nana', s * 4.25, -0.14)
      add('pile', s * 2.42, -1.14)
    })
    add('toro', 6.45, -0.24, 0.86, -12)
    line('moss', -7.43, -2.09, -0.17, 6, 0.7, 1)
    line('moss', 2.39, 7.29, 0.14, 6, 0.8, 1.36)
  } else if (tank === 'ruin') {
    Object.assign(settings, {
      palette: 'ocean',
      background: 'temple',
      lighting: 'aqua',
      floor: 'gravel',
      angle: 21,
      brightness: 105,
      haze: 34,
      shafts: 82,
    })
    counts = {
      emperor: 2,
      copper: 2,
      seahorse: 4,
      ray: 2,
      chromis: 9,
      gramma: 3,
      crab: 3,
      star: 4,
      krill: 14,
      regal: 1,
    }
    tech(3.01, -1.2)
    add('pump', 8.76, BACK, 1, -45, 6.25, 89)
    add('arch', -1.95, -4.57, 1.28, 16)
    add('column', -6.88, -2.5, 1.41, 23)
    add('column', 3.14, -3.76, 1.18, -28)
    add('column', 6.2, -2.33, 1.44, -2)
    add('column', 5.97, -0.45, 0.58, 43)
    add('chest', 3.61, 0.11, 1, -26)
    add('anchor', -4.56, -0.1, 1.13, 18)
    add('pot', -2.84, 0.49, 0.94, -26)
    add('pot', -2.14, 0.2, 0.65, -45)
    pair((s) => {
      add('cliff', s * 9.7, -3.34, 1.58, s * 81)
      add('fan', s * 7.63, -2.83, 1.5, 27, 1.23)
      line('stone', s * 5.08, s * 9.53, -1.48, 4, 0.6, 1.51)
      line('carpet', s * 0.89, s * 8.6, -1.49, 6, 0.61, 1.46)
      add('antler', s * 7.38, 0.25)
      add('sponge', s * 6.65, 0.85, 0.94)
      add('pile', s * 2.95, 1.17, 1.5)
      add('nana', s * 4.8, -1.51)
    })
    add('lamp', -1, -3.7, 1, -10, 0, 86)
  } else if (tank === 'moon') {
    Object.assign(settings, {
      palette: 'indigo',
      background: 'gradient',
      lighting: 'moon',
      brightness: 73,
      haze: 38,
      bubbles: 35,
      angle: 54,
      shafts: 40,
      caustics: 28,
      waves: 39,
      dust: 63,
      current: 29,
      pebbles: 15,
    })
    counts = { jelly: 13, krill: 28, star: 2 }
    add('air', -6.95, -1.51, 0.66, 0, 0, 68)
    add('air', 6.07, -3.9, 0.68, 0, 0, 57)
    pair((s) => {
      add('cliff', s * 10.33, -4.03, 1.57, s * 47)
      line('stone', s * 4.54, s * 9.48, -2.71, 4, 0.79, 1.62)
      add('fan', s * 7.36, -1.42, 1.36, s * 40)
      add('anemone', s * 5.81, -1.12, 1.1)
      add('sponge', s * 8.62, -0.65, 1.35)
      add('lamp', s * 3.95, -0.62, 1, -s * 84, 0, 59)
    })
  } else if (tank === 'meadow') {
    Object.assign(settings, {
      palette: 'jade',
      background: 'spring',
      floor: 'gravel',
      angle: 63,
      brightness: 110,
      caustics: 95,
      haze: 36,
      pebbles: 17,
    })
    counts = { rainbow: 7, rasbora: 18, tetra: 22, cory: 6, shrimp: 8, snail: 3 }
    add('bio', 6.23, -1.27, 1.26, 15)
    add('spray', -4.83, BACK, 1, 18)
    add('peak', -3.4, -1.55, 1.44, -19)
    add('peak', -5.49, -0.7, 0.91, 61)
    add('peak', -1.23, -1.94, 0.72, 49)
    add('stone', -0.86, -0.21, 0.7)
    add('peak', 4.72, -1.21, 0.86, 22)
    add('stone', 3.45, -0.84, 1.21, 57)
    add('peak', 7.11, -3.23, 1.24, 69)
    pair((s) => {
      line('willow', s * 4.36, s * 11.23, -4.91, 6, 0.83, 1.47)
      line('sword', s * 6.53, s * 10.41, -2.5, 4, 0.84, 1.36)
      line('pearl', s * 0.55, s * 9.62, -0.68, 9, 0.85, 1.43)
      line('carpet', s * 0.19, s * 9.48, 0.24, 9, 0.92, 1.44)
      line('carpet', s * 1.62, s * 9.28, 1.52, 7, 0.56, 1.19)
      add('vallis', s * 9.1, -1.48, 1)
    })
  } else {
    settings.pebbles = 0
    settings.litter = 0
  }
  // Carry the planted banks around the corners. Leave the front open as
  // a swimming lane and taper out to a few stones at the side panes.
  if (tank !== 'studio')
    pair((s) => {
      const bank = s < 0 ? 0.56 : -0.38
      add('stone', s * 11.24, bank - 0.84, r(0.88, 1.27), r(-168, 168))
      add('stone', s * 10.1, bank + 0.46, r(0.42, 0.79), r(-126, 126))
      add('pile', s * 11.3, bank + 0.97, 0.91, r(-177, 177))
      add('pile', s * 12.35, bank - 1.21, 0.85, r(-135, 135))
      if (tank === 'moon') return
      if (tank === 'reef' || tank === 'ruin') {
        add('peak', s * 11.93, -2.9, r(0.81, 1.18), r(-111, 111))
        add('sponge', s * 11.96, bank - 1.8, r(0.83, 1.41), r(-166, 175))
        add('plate', s * 10.55, bank - 1.49, r(0.86, 1.21), r(-133, 133), 1.16)
        add('brain', s * 10.61, bank + 0.49, 0.7, r(-147, 147))
        if (tank === 'reef') {
          add('antler', s * 11.83, bank + 0.44, 0.78, r(-125, 125))
          add('fan', s * 11.61, -3.62, 1.19, s * 71, 1.91)
        }
      } else {
        line('vallis', s * 10.48, s * 12.43, -2.55, 3, 0.73, 1.11, 1.62)
        add('sword', s * 11.63, bank - 0.84, r(0.79, 1.12), s * 58)
        add('fern', s * 10.65, bank - 0.24, 1.09, r(-150, 150))
        if (tank === 'forest') add('redStem', s * 11.93, bank - 0.31, 0.76, s * 41)
        line('nana', s * 9.97, s * 12.19, bank + 0.42, 3, 0.76, 1.14, 0.81)
        line('pearl', s * 8.82, s * 12.36, bank + 1.39, 3, 0.84, 1.29)
        line('carpet', s * 8.35, s * 11.89, bank + 2.06, 4, 0.66, 1.18)
        add('stone', s * 9.95, bank + 1.86, 0.42, s * 80)
      }
    })
  // Keep the earlier seeds for the established banks. Short runners along
  // their toes frame an open gravel path down the middle of the tank.
  if (tank === 'meadow') {
    add('cuba', -5.14, 2.34, 1.32, -17)
    add('cuba', -3.39, 2.71, 1.17, 14)
    add('cuba', -2.13, 2.11, 1.04, 36)
    add('cuba', -1.04, 1.46, 0.83, 4)
    add('cuba', 1.94, 1.56, 1.06, -28)
    add('cuba', 3.47, 2.08, 1.42, -8)
    add('cuba', 5.24, 2.43, 1.11, 23)
  }
  return { settings, counts, items, sizes: {} }
}

export const storageKey = 'aquaria.v1'
export type Quality = 'auto' | 'high' | 'low'
export const defaultLevels = { volume: 64, water: 82, bubbles: 76, equipment: 38 }
export type SoundLevels = typeof defaultLevels
export function readLevels(saved?: Partial<SoundLevels>): SoundLevels {
  const levels = { ...defaultLevels }
  for (const key of Object.keys(levels) as (keyof SoundLevels)[]) {
    const value = saved?.[key]
    if (typeof value === 'number' && Number.isFinite(value)) levels[key] = clamp(Math.round(value), 0, 100)
  }
  return levels
}
export interface Save {
  tank: Tank
  language: Language
  autoLanguage: boolean
  rooms: Partial<Record<Tank, Setup>>
  quality: Quality
  frameLimit: FrameLimit
  sound: SoundLevels
}
export const limits = {
  brightness: 150,
  angle: 100,
  shafts: 150,
  caustics: 150,
  haze: 100,
  current: 150,
  bubbles: 150,
  waves: 100,
  dust: 100,
  pebbles: 100,
  litter: 100,
  growth: 100,
  speed: 200,
  blur: 100,
}
export function readSetup(tank: Tank, data?: Setup) {
  if (!data || !Array.isArray(data.items)) return preset(tank)
  const settings = { ...defaults }
  if (tank === 'studio') settings.litter = 0
  const raw = data.settings
  for (const [key, max] of Object.entries(limits)) {
    const k = key as keyof typeof limits
    if (Number.isFinite(raw?.[k])) settings[k] = clamp(raw[k], k === 'speed' ? 25 : 0, max)
  }
  if (backgrounds.includes(raw?.background)) settings.background = raw.background
  if (palettes.includes(raw?.palette)) settings.palette = raw.palette
  if (lightModes.includes(raw?.lighting)) settings.lighting = raw.lighting
  if (stones.includes(raw?.floor)) settings.floor = raw.floor
  settings.darkRoom = raw?.darkRoom !== false
  settings.lights = raw?.lights !== false && settings.brightness > 0
  const counts: Setup['counts'] = {},
    sizes: Setup['sizes'] = {}
  let space = maxAnimals
  for (const key of Object.keys(kinds) as Kind[]) {
    const n = clamp(Math.floor(Number(data.counts?.[key]) || 0), 0, space)
    if (n > 0) counts[key] = n
    space -= n
    if (data.sizes?.[key]) sizes[key] = clamp(+data.sizes[key] || 100, 50, 150)
  }
  const items: Item[] = []
  const ids = new Set<number>()
  for (const i of data.items.slice(0, maxItems)) {
    if (!i || !Object.hasOwn(props, i.id)) continue
    const x = clamp(+i.x || 0, -EDGE, EDGE),
      z = clamp(+i.z || 0, BACK, FRONT)
    // Stable IDs also seed the natural variation of leaves, stone and coral.
    let uid = Number.isSafeInteger(i.uid) && i.uid > 0 && i.uid < 1e9 ? i.uid : items.length + 1
    while (ids.has(uid)) uid++
    ids.add(uid)
    const item = makeItem(
      i.id,
      uid,
      x,
      z,
      clamp(+i.scale || 1, 0.3, 2),
      clamp(+i.angle || 0, -180, 180),
      clamp(+i.y || 0, 0, WATER - 0.1),
      clamp(+i.power || 0, 0, 150),
    )
    item.enabled = i.enabled !== false
    items.push(item)
  }
  return { counts, sizes, settings, items }
}
export function restore(): Save {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (data && tankList.includes(data.tank)) {
      const rooms: Save['rooms'] = {}
      for (const id of tankList) if (data.rooms?.[id]) rooms[id] = readSetup(id, data.rooms[id])
      // v1.1.0 saved a language without a mode. Preserve those choices, including Korean.
      const manual = data.autoLanguage !== true && isLanguage(data.language) ? data.language : undefined
      return {
        tank: data.tank,
        ...languageSettings(manual),
        rooms,
        quality: ['high', 'low'].includes(data.quality) ? data.quality : 'auto',
        frameLimit: frameLimit(data.frameLimit),
        sound: readLevels(data.sound),
      }
    }
  } catch {
    /* Storage can be disabled. Keep the simulation usable in memory. */
  }
  return { tank: 'forest', ...languageSettings(), rooms: {}, quality: 'auto', frameLimit: 0, sound: readLevels() }
}
