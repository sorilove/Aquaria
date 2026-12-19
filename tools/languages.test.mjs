import test from 'node:test'
import assert from 'node:assert/strict'
import { languageList, languages, isLanguage } from '../src/language.ts'
import { translations } from '../src/ui/locales/index.ts'
import { restore, preset, storageKey, defaultLevels } from '../src/world/setups.ts'
import {
  backgrounds,
  devices,
  kinds,
  lightModes,
  maxAnimals,
  palettes,
  propList,
  speciesList,
  stones,
  tankList,
} from '../src/world/catalog.ts'

test('Every language covers all menus, tabs, catalog entries and observation notes', () => {
  assert.deepEqual(languageList, ['ko', 'en', 'ja', 'zh-CN'])
  assert.deepEqual(Object.keys(translations), languageList)
  for (const code of languageList) {
    const t = translations[code]
    const check = (s) => {
      assert.equal(typeof s, 'string')
      assert.ok(s.trim())
      assert.doesNotMatch(s, /undefined|\{\w+\}|\uFFFD/)
      if (code !== 'ko') assert.doesNotMatch(s, /[가-힣]/)
    }
    assert.ok(isLanguage(code) && languages[code])
    assert.deepEqual(Object.keys(t).sort(), Object.keys(translations.ko).sort())
    for (const value of Object.values(t)) if (typeof value === 'string') check(value)
    for (const [group, ids] of [
      [t.panels, Object.keys(translations.ko.panels)],
      [t.items, propList],
      [t.notes, Object.keys(devices)],
      [t.backgrounds, backgrounds],
      [t.colors, palettes],
      [t.lights, lightModes],
      [t.floors, stones],
      [t.qualities, ['auto', 'high', 'low']],
    ])
      for (const id of ids) check(group[id])
    for (const [key, tabs] of Object.entries(translations.ko.tabs)) {
      assert.equal(t.tabs[key].length, tabs.length)
      t.tabs[key].forEach(check)
    }
    for (const id of speciesList) {
      const { name, note } = t.animals[id]
      check(name)
      check(note)
      if (code === 'en') assert.equal(name, kinds[id].english)
      for (const label of [t.add(name), t.subtract(name)]) {
        check(label)
        assert.ok(label.includes(name))
      }
    }
    for (const id of tankList) {
      check(t.tanks[id].name)
      check(t.tanks[id].type)
    }
    for (const label of [t.editItem, t.toggleItem, t.placeItem]) {
      const result = label(t.items.pump)
      check(result)
      assert.ok(result.includes(t.items.pump))
    }
    assert.ok(t.animalLimit.includes(String(maxAnimals)))
    assert.ok(t.count(47).includes('47'))
  }
})

test('Language persists across tanks and older saves retain their rooms, quality and sound', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let saved = null
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key) {
        assert.equal(key, storageKey)
        return saved
      },
    },
  })
  try {
    assert.equal(restore().language, 'ko')
    const old = {
      tank: 'reef',
      rooms: { reef: preset('reef'), zen: preset('zen') },
      quality: 'high',
      sound: { ...defaultLevels, volume: 17 },
    }
    old.rooms.reef.settings.speed = 55
    for (const value of [...languageList, undefined, null, 'fr', 'constructor', '__proto__', ['en']]) {
      saved = JSON.stringify({ ...old, language: value })
      const expected = languageList.includes(value) ? value : 'ko'
      assert.deepEqual(restore(), { ...old, language: expected })
    }
    saved = 'invalid JSON'
    assert.equal(restore().language, 'ko')
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})
