import '@fontsource-variable/pretendard/dynamic-subset.css'
import './ui/style.css'
import { Aquarium } from './app.ts'
import { Controls } from './ui/controls.ts'
import { logo } from './ui/icons.ts'
import { localizeDocument } from './ui/locales/index.ts'
import { restore } from './world/setups.ts'
import { tankList } from './world/catalog.ts'
import type { Tank } from './world/catalog.ts'

async function main() {
  const save = restore()
  localizeDocument(save.language)
  document.querySelector('#splash .wordmark')!.innerHTML = logo + '<span>Aquaria</span>'
  const a = new Aquarium(document.querySelector('canvas')!, save)
  const query = new URLSearchParams(location.search)
  const target = query.get('tank') as Tank
  if (tankList.includes(target)) a.save.tank = target
  await a.boot((progress) => {
    document.querySelector<HTMLElement>('.progress i')!.style.width = progress * 100 + '%'
  })
  const ui = new Controls(a)
  if (import.meta.env.DEV && query.has('inspect')) Object.assign(window, { aquarium: a, controls: ui })
  document.body.addEventListener('transitionend', (e) => {
    if (e.target === document.querySelector('#splash')) (e.target as HTMLElement).remove()
  })
}
main().catch((err) => {
  console.error(err)
  document.getElementById('splash')?.remove()
  document.getElementById('failure')!.hidden = false
})
