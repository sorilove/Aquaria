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
