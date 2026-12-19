import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { build } from 'vite'

// The primary deliverable is one file. The HTTP version remains split and cacheable.
const { output } = await build({
  configFile: false,
  mode: 'standalone',
  base: './',
  build: {
    target: 'es2022',
    write: false,
    modulePreload: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
function one(suffix) {
  const files = output.filter((entry) => entry.fileName.endsWith(suffix))
  assert.equal(files.length, 1, 'Expected a single ' + suffix + ' file')
  return files[0]
}
const js = one('.js')
const css = one('.css')
const template = one('.html').source
const base64 = async (key) => (await readFile('public/' + key)).toString('base64')
const tags = []
const mediaTypes = { glb: 'model/gltf-binary', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav' }
for (const dir of ['models', 'tex', 'preview', 'sound']) {
  for (const name of (await readdir('public/' + dir)).sort()) {
    const type = mediaTypes[name.split('.').at(-1)]
    if (!type || name === 'props.webp') continue
    assert.match(name, /^[a-z0-9_-]+\.(glb|webp|mp3|wav)$/i)
    const key = dir + '/' + name
    tags.push('<script type="' + type + '" id="media/' + key + '">' + (await base64(key)) + '</script>')
  }
}
const licenses = []
for (const file of (await readdir('public/credits')).sort()) {
  if (file.endsWith('.txt')) licenses.push(file + '\n' + (await readFile('public/credits/' + file, 'utf8')))
}
const styles = css.source.replaceAll(
  '../preview/props.webp',
  'data:image/webp;base64,' + (await base64('preview/props.webp')),
)
assert.doesNotMatch(styles, /url\((?!["']?data:)/)
assert.equal(js.imports.length + js.dynamicImports.length, 0)
const safeScript = (str) => str.replace(/<\/script/gi, '<\\/script')
const html = template
  .replace('./aquaria.svg', 'data:image/svg+xml;base64,' + (await base64('aquaria.svg')))
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + styles + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace('</body>', () =>
    [
      ...tags,
      '<script type="text/plain" id="credits">' + safeScript(licenses.join('\n\n')) + '</script>',
      '<script type="module">' + safeScript(js.code) + '</script>',
      '</body>',
    ].join('\n'),
  )
assert.doesNotMatch(html, /<(script|link)\b[^>]*\b(?:src|href)=["'](?!data:)/)
await mkdir('output', { recursive: true })
// Only replace the last working aquarium once every byte is on disk.
const pending = 'output/.Aquaria-' + process.pid + '.tmp'
try {
  await writeFile(pending, html)
  await rename(pending, 'output/Aquaria.html')
} finally {
  await rm(pending, { force: true })
}
console.log('output/Aquaria.html  ' + (Buffer.byteLength(html) / 1e6).toFixed(1) + ' MB')
