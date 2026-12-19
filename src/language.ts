// Keep the names readable even when the current interface is unfamiliar.
export const languages = {
  ko: '한국어',
  en: 'English',
  ja: '日本語',
  'zh-CN': '简体中文',
}
export type Language = keyof typeof languages
export const languageList = Object.keys(languages) as Language[]
export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(languages, value)
}

type BrowserLocale = Pick<Navigator, 'language' | 'languages'>

export function browserLanguage(browser: Partial<BrowserLocale> = globalThis.navigator ?? {}): Language {
  // Respect the primary preference. Unsupported languages always fall back to English.
  const tag = browser.languages?.[0] || browser.language || ''
  const base = tag.trim().toLowerCase().split(/[-_]/, 1)[0]
  if (base === 'zh') return 'zh-CN'
  return isLanguage(base) ? base : 'en'
}

export function languageSettings(choice?: Language) {
  return { language: choice ?? browserLanguage(), autoLanguage: choice === undefined }
}
