import type { Language } from '../../language.ts'
import { ko } from './ko.ts'
import type { Locale } from './ko.ts'
import { en } from './en.ts'
import { ja } from './ja.ts'
import { zhCN } from './zh-CN.ts'

export const translations: Record<Language, Locale> = { ko, en, ja, 'zh-CN': zhCN }

export function localizeDocument(language: Language) {
  const t = translations[language]
  document.documentElement.lang = language
  document.title = 'Aquaria · ' + t.title
  document.getElementById('scene')!.setAttribute('aria-label', t.canvas)
  document.getElementById('splash')?.setAttribute('aria-label', t.loading)
  document.querySelector('#failure h2')!.textContent = t.failed
  document.querySelector('#failure p')!.textContent = t.webgl
  const retry = document.querySelector<HTMLAnchorElement>('#failure a')!
  retry.textContent = t.reload
  retry.href = location.href
}
