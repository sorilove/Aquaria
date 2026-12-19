// Start only the prebuilt files on a loopback address. No npm dependencies.
import { createServer } from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { join, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const root = await realpath(fileURLToPath(new URL('../dist/', import.meta.url)))
const entry = await readFile(join(root, 'index.html'), 'utf8')
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
}
const server = createServer(async (req, res) => {
  const send = (status = 404) => {
    res.writeHead(status)
    res.end()
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405)
  const path = req.url.split('?')[0]
  if (path !== '/' && !/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+$/.test(path)) return send()
  const name = path === '/' ? 'index.html' : path
  const mime = types[extname(name)]
  if (!mime) return send()
  try {
    const full = await realpath(join(root, name))
    if (!full.startsWith(root + sep)) return send()
    const body = await readFile(full)
    res.writeHead(200, {
      'Content-Type': mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
      'Content-Length': body.length,
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch {
    send()
  }
})

const host = '127.0.0.1'
const listen = (port) =>
  new Promise((done, fail) => {
    function stop(error) {
      server.off('listening', ready)
      fail(error)
    }
    function ready() {
      server.off('error', stop)
      done()
    }
    server.once('error', stop)
    server.once('listening', ready)
    server.listen(port, host)
  })
const start = Number(process.env.AQUARIA_PORT || 4173)
let found = false
for (let port = start; port < start + 20; port++) {
  const url = 'http://' + host + ':' + port + '/'
  try {
    await listen(port)
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(700), redirect: 'error' })
      if (!response.ok || (await response.text()) !== entry) continue
    } catch {
      continue
    }
  }
  found = true
  console.log('Aquaria  ' + url)
  if (server.listening) console.log('수족관을 보는 동안 이 창을 열어 두세요. Control + C를 누르면 종료합니다.')
  if (!process.argv.includes('--no-open') && process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref()
  }
  break
}
if (!found) {
  console.error('사용 가능한 포트가 없습니다. AQUARIA_PORT로 시작 포트를 바꿔 주세요.')
  process.exitCode = 1
}
