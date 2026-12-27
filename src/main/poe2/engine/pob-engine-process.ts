import { fork, type ChildProcess } from 'node:child_process'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import type { Poe2EngineRequest } from '../../../shared/poe2/engine'

export const POB_UTILITY_PROCESS_NAME = 'Path of Newbie PoB Engine'

/** Windows gives the process no more than this, whatever the build. It has to fit in what is asked to be
 *  free before one is opened, `MIN_POB_ENGINE_FREE_BYTES`. */
const MOST_ENGINE_MEMORY_MB = 1_200

export type PobEngineSpawnConfig = {
  readonly workerEntryPath: string
  readonly pobRoot: string
  readonly harnessPath: string
  readonly isolatedDir: string
  readonly allowFaultInjection?: boolean
  readonly mostMemoryMB?: number
}

export type PobEngineProcess = {
  readonly pid: number | null
  postMessage(message: Poe2EngineRequest): void
  on(event: 'message', listener: (message: unknown) => void): unknown
  on(event: 'exit', listener: (code: number) => void): unknown
  terminate(): Promise<number>
}

export type SpawnPobEngineProcess = (config: PobEngineSpawnConfig) => PobEngineProcess

/** Builds an isolated, proxy-free environment so PoB never touches Documents or the network. */
export function buildPobEngineEnv(config: PobEngineSpawnConfig): NodeJS.ProcessEnv {
  const envTmp = path.join(config.isolatedDir, 'env-tmp')
  const pobUser = path.join(config.isolatedDir, 'pob-user')
  fs.mkdirSync(envTmp, { recursive: true })
  fs.mkdirSync(pobUser, { recursive: true })

  return {
    ...process.env,
    HOME: envTmp,
    USERPROFILE: envTmp,
    APPDATA: envTmp,
    LOCALAPPDATA: envTmp,
    TEMP: envTmp,
    TMP: envTmp,
    POB_ROOT: config.pobRoot,
    POB_SRC: path.join(config.pobRoot, 'src'),
    POB_RUNTIME: path.join(config.pobRoot, 'runtime'),
    POB_USER: pobUser,
    POB_HARNESS: config.harnessPath,
    POB_ALLOW_FAULT_INJECTION: config.allowFaultInjection ? '1' : '0',
    POB_MOST_MEMORY_MB: String(config.mostMemoryMB ?? MOST_ENGINE_MEMORY_MB),
    HTTP_PROXY: '',
    HTTPS_PROXY: '',
    ALL_PROXY: ''
  }
}

class ManagedPobEngineProcess extends EventEmitter implements PobEngineProcess {
  private exited = false
  private readonly exitPromise: Promise<number>
  private resolveExit!: (code: number) => void
  private readonly sendImpl: (message: Poe2EngineRequest) => void
  private readonly killImpl: () => void
  private readonly getPidImpl: () => number | null

  constructor(hooks: {
    send: (message: Poe2EngineRequest) => void
    kill: () => void
    getPid: () => number | null
  }) {
    super()
    this.sendImpl = hooks.send
    this.killImpl = hooks.kill
    this.getPidImpl = hooks.getPid
    this.exitPromise = new Promise<number>((resolve) => {
      this.resolveExit = resolve
    })
  }

  get pid(): number | null {
    return this.getPidImpl()
  }

  postMessage(message: Poe2EngineRequest): void {
    if (!this.exited) {
      this.sendImpl(message)
    }
  }

  terminate(): Promise<number> {
    if (!this.exited) {
      this.killImpl()
    }
    return this.exitPromise
  }

  receiveMessage(message: unknown): void {
    this.emit('message', message)
  }

  receiveExit(code: number | null): void {
    if (this.exited) {
      return
    }
    this.exited = true
    const finalCode = code ?? 1
    this.emit('exit', finalCode)
    this.resolveExit(finalCode)
  }
}

/** Minimal Electron utilityProcess interface so this module imports cleanly outside Electron too. */
export type ElectronUtilityProcessLike = {
  fork(
    modulePath: string,
    args?: string[],
    options?: {
      serviceName?: string
      env?: NodeJS.ProcessEnv
      stdio?: ('pipe' | 'ignore' | 'inherit')[]
      execArgv?: string[]
    }
  ): {
    readonly pid?: number
    readonly stderr?: NodeJS.ReadableStream | null
    postMessage(message: unknown): void
    kill(): boolean
    on(event: 'message', listener: (message: unknown) => void): unknown
    on(event: 'error', listener: (error: unknown) => void): unknown
    on(event: 'exit', listener: (code: number) => void): unknown
  }
}

/** Spawns the PoB engine inside Electron's utilityProcess (used by the desktop app). */
export function createElectronUtilityProcessSpawner(
  utilityProcessApi: ElectronUtilityProcessLike
): SpawnPobEngineProcess {
  return (config: PobEngineSpawnConfig): PobEngineProcess => {
    const child = utilityProcessApi.fork(config.workerEntryPath, [], {
      serviceName: POB_UTILITY_PROCESS_NAME,
      execArgv: ['--js-flags=--max-semi-space-size=4'],
      stdio: ['ignore', 'ignore', 'pipe'],
      env: buildPobEngineEnv(config)
    })
    const managed = new ManagedPobEngineProcess({
      send: (message) => child.postMessage(message),
      kill: () => {
        child.kill()
      },
      getPid: () => child.pid ?? null
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      console.error('[poe2-pob-engine]', String(chunk).trimEnd())
    })
    child.on('message', (message) => managed.receiveMessage(message))
    child.on('error', () => undefined)
    child.on('exit', (code) => managed.receiveExit(code))
    return managed
  }
}

/** Spawns the PoB engine as a plain Node child_process.fork (used in unit tests outside Electron). */
export function spawnNodeForkEngineProcess(config: PobEngineSpawnConfig): PobEngineProcess {
  const child: ChildProcess = fork(config.workerEntryPath, [], {
    cwd: path.dirname(config.workerEntryPath),
    env: buildPobEngineEnv(config),
    stdio: ['ignore', 'pipe', 'pipe', 'ipc']
  })
  const managed = new ManagedPobEngineProcess({
    send: (message) => {
      child.send(message)
    },
    kill: () => {
      try {
        child.kill('SIGKILL')
      } catch {
        // already exited
      }
    },
    getPid: () => child.pid ?? null
  })
  child.on('message', (message) => managed.receiveMessage(message))
  child.on('exit', (code) => managed.receiveExit(code))
  return managed
}
