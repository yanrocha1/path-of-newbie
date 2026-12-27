import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import { buildPobEngineEnv } from './pob-engine-process'

/** Opens the engine, gives it a calculation that never comes back and says which process it is.
 *  Detached, as Node ends the others by itself and Electron does not. */
const PRETEND_APP = `
const [entry, env] = JSON.parse(process.argv[1])
const engine = require('node:child_process').fork(entry, [], { env, detached: true, stdio: 'ignore' })
engine.on('message', ({ id }) => {
  if (id === 0) {
    engine.send({ id: 1, op: 'faultHang' }, () => console.log(engine.pid))
  }
})`

function isAlive(pid: number): boolean {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
it.runIf(process.platform === 'win32')(
  'ends with an app that Windows ended, even in the middle of a calculation',
  async () => {
    const isolatedDir = await mkdtemp(path.join(tmpdir(), 'poe2-engine-orphan-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    const env = buildPobEngineEnv({
      pobRoot,
      harnessPath,
      isolatedDir,
      workerEntryPath,
      allowFaultInjection: true
    })
    const app = spawn(process.execPath, ['-e', PRETEND_APP, JSON.stringify([workerEntryPath, env])])
    let engine = 0
    try {
      engine = await new Promise((resolve) => {
        app.stdout.once('data', (pid) => resolve(Number(pid)))
      })
      // In the calculation by now: nothing of ours runs in that process any more.
      await new Promise((resolve) => setTimeout(resolve, 500))
      expect(isAlive(engine)).toBe(true)
      app.kill('SIGKILL')
      await expect.poll(() => isAlive(engine), { timeout: 5_000 }).toBe(false)
    } finally {
      app.kill('SIGKILL')
      if (engine && isAlive(engine)) {
        process.kill(engine, 'SIGKILL')
      }
      await rm(isolatedDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  },
  60_000
)
