import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = promisify(execFile)
const sandbox = '/usr/bin/sandbox-exec'

test(
  'Mac launcher starts when the project folder cannot be used as a working directory',
  {
    skip: process.platform !== 'darwin' || !existsSync(sandbox),
  },
  async (t) => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'aquaria-test-')))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const project = join(dir, 'Library', 'CloudStorage', '내 드라이브', '수족관')
    const local = join(dir, 'local cache')
    const name = '수족관 열기.command'
    await mkdir(local)
    await mkdir(join(project, 'dist'), { recursive: true })
    await mkdir(join(project, 'tools'))
    await cp(new URL('../' + name, import.meta.url), join(project, name))
    await writeFile(join(project, 'dist/index.html'), 'AQUARIA')
    // Exercise Node startup and path resolution without opening a browser or port.
    await writeFile(
      join(project, 'tools/open.mjs'),
      [
        'import {readFile,realpath} from "node:fs/promises"',
        'process.cwd()',
        'const entry=await realpath(new URL("../dist/index.html",import.meta.url))',
        'console.log(await readFile(entry,"utf8"),process.argv[2])',
      ].join('\n'),
    )
    const profile = '(version 1)(allow default)(deny file-read-metadata (literal ' + JSON.stringify(project) + '))'
    const args = ['-p', profile]
    const env = { ...process.env, HOME: dir, TMPDIR: local }
    await assert.rejects(
      run(sandbox, [...args, process.execPath, 'tools/open.mjs'], { cwd: project, env }),
      (err) => err.stderr.includes('uv_cwd') && err.stderr.includes('EPERM'),
    )
    const result = await run(sandbox, [...args, join(project, name), '--no-open'], { cwd: dir, env })
    assert.equal(result.stdout.trim(), 'AQUARIA --no-open')
    assert.deepEqual(await readdir(local), [])

    const mac = join(dir, 'Applications', 'Aquaria')
    await cp(project, mac, { recursive: true })
    await writeFile(join(mac, 'dist/index.html'), 'LOCAL')
    const blocked = profile + '(deny file-read-data (subpath ' + JSON.stringify(join(project, 'dist')) + '))'
    const fallback = await run(sandbox, ['-p', blocked, join(project, name), '--no-open'], { cwd: dir, env })
    assert.match(fallback.stdout.trim(), /LOCAL --no-open$/)
    assert.deepEqual(await readdir(local), [])
  },
)
