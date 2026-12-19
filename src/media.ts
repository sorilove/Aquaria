// Local HTML files can't always fetch neighbouring files. Decode each
// embedded asset once and share its URL between Three.js and the controls.
const urls = new Map<string, string>()
export function mediaUrl(path: string): string {
  if (import.meta.env.MODE !== 'standalone') return import.meta.env.BASE_URL + path
  const cached = urls.get(path)
  if (cached) return cached
  const tag = document.getElementById('media/' + path) as HTMLScriptElement | null
  if (!tag) throw new Error('Missing embedded resource ' + path)
  const raw = atob(tag.textContent!)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([bytes], { type: tag.type }))
  urls.set(path, url)
  tag.remove()
  return url
}
