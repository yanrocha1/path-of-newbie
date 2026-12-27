import {
  Poe2EngineError,
  type Poe2EngineInitMessage,
  type Poe2EngineMemorySnapshot,
  type Poe2EngineRequest,
  type Poe2EngineResponseMessage
} from '../../../shared/poe2/engine'
import type {
  PobEngineProcess,
  PobEngineSpawnConfig,
  SpawnPobEngineProcess
} from './pob-engine-process'

type PendingEntry = {
  resolve: (msg: Extract<Poe2EngineResponseMessage, { ok: true }>) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export const isOutOfMemory = (message: string): boolean => message.includes('not enough memory')

const closedError = (): Poe2EngineError =>
  new Poe2EngineError('ENGINE_CLOSED', 'Motor PoB ja encerrado')

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

export type Poe2EngineRequestBody = DistributiveOmit<Poe2EngineRequest, 'id'>

export type PobEngineCallResult<T> = {
  readonly data: T
  readonly ms: number
  readonly mem: Poe2EngineMemorySnapshot
}

/**
 * Manages the lifecycle of a single active PoB2 worker process:
 * startup handshake, single in-flight request timeout, crash rejection, and graceful shutdown.
 */
export class PobEngineWorkerSession {
  private readonly spawnConfig: PobEngineSpawnConfig
  private readonly spawnProcess: SpawnPobEngineProcess
  private readonly defaultTimeoutMs: number
  private readonly startupTimeoutMs: number
  private readonly onMemory: (mem: Poe2EngineMemorySnapshot) => void
  private readonly onStarted: () => void

  private child: PobEngineProcess | null = null
  private readyPromise: Promise<Extract<Poe2EngineInitMessage, { ok: true }>> | null = null
  private pending: PendingEntry | null = null
  private nextId = 1
  private closed = false
  private stopping: Promise<void> = Promise.resolve()

  constructor(options: {
    readonly spawnConfig: PobEngineSpawnConfig
    readonly spawnProcess: SpawnPobEngineProcess
    readonly defaultTimeoutMs: number
    readonly startupTimeoutMs: number
    readonly onMemory: (mem: Poe2EngineMemorySnapshot) => void
    readonly onStarted: () => void
  }) {
    this.spawnConfig = options.spawnConfig
    this.spawnProcess = options.spawnProcess
    this.defaultTimeoutMs = options.defaultTimeoutMs
    this.startupTimeoutMs = options.startupTimeoutMs
    this.onMemory = options.onMemory
    this.onStarted = options.onStarted
  }

  isRunning(): boolean {
    return this.child !== null
  }

  getPid(): number | null {
    return this.child?.pid ?? null
  }

  hasPending(): boolean {
    return this.pending !== null
  }

  async send<T>(body: Poe2EngineRequestBody, timeoutMs?: number): Promise<PobEngineCallResult<T>> {
    const child = await this.ensureWorker()
    if (this.child !== child) {
      throw this.closed
        ? closedError()
        : new Poe2EngineError('WORKER_CRASHED', 'Motor PoB encerrou antes do pedido')
    }
    const id = this.nextId++
    const limit = timeoutMs ?? this.defaultTimeoutMs
    return new Promise<PobEngineCallResult<T>>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending) {
          this.pending = null
        }
        void this.drop(child)
        reject(
          new Poe2EngineError('TIMEOUT', `Tempo limite excedido (${limit} ms) em '${body.op}'`)
        )
      }, limit)

      this.pending = {
        resolve: (msg) => resolve({ data: msg.data as T, ms: msg.ms, mem: msg.mem }),
        reject,
        timer
      }
      child.postMessage({ id, ...body } as Poe2EngineRequest)
    })
  }

  /** For good: whatever was still being asked cannot bring a new process up. */
  close(): Promise<void> {
    this.closed = true
    return this.stopCleanly()
  }

  /** Settles once every process told to stop so far is gone, not only the latest one. */
  stopCleanly(): Promise<void> {
    return this.child ? this.drop(this.child) : this.stopping
  }

  private drop(child: PobEngineProcess): Promise<void> {
    this.detach(child)
    const earlier = this.stopping
    const latest = this.stopProcess(child)
    this.stopping = earlier.then(() => latest)
    return this.stopping
  }

  private async stopProcess(child: PobEngineProcess): Promise<void> {
    const id = this.nextId++
    try {
      child.postMessage({ id, op: 'shutdown' })
    } catch {
      // ignore if already gone
    }
    await Promise.race([
      this.end(child),
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          void this.end(child)
          resolve()
        }, 1_500)
        timer.unref?.()
      })
    ])
  }

  /** One that Windows does not let end is let go: kept as a failure, it would stop every restart after it. */
  private async end(child: PobEngineProcess): Promise<void> {
    try {
      await child.terminate()
    } catch (error) {
      console.error('[poe2] the engine process did not end', error)
    }
  }

  private async ensureWorker(): Promise<PobEngineProcess> {
    if (this.closed) {
      throw closedError()
    }
    if (this.child && this.readyPromise) {
      const running = this.child
      await this.readyPromise
      return running
    }
    // One at a time: the one before may still hold its memory.
    await this.stopping
    if (this.closed) {
      throw closedError()
    }
    const child = this.spawnProcess(this.spawnConfig)
    this.onStarted()
    this.child = child

    let settled = false
    let resolveReady!: (msg: Extract<Poe2EngineInitMessage, { ok: true }>) => void
    let rejectReady!: (err: Error) => void
    const readyPromise = new Promise<Extract<Poe2EngineInitMessage, { ok: true }>>(
      (resolve, reject) => {
        resolveReady = resolve
        rejectReady = reject
      }
    )
    this.readyPromise = readyPromise

    const startupTimer = setTimeout(() => {
      if (!settled) {
        settled = true
        void this.drop(child)
        rejectReady(new Poe2EngineError('TIMEOUT', 'Tempo esgotado ao iniciar o motor PoB'))
      }
    }, this.startupTimeoutMs)

    child.on('message', (raw) => {
      if (!raw || typeof raw !== 'object') {
        return
      }
      const msg = raw as Poe2EngineInitMessage | Poe2EngineResponseMessage
      if (msg.id === 0) {
        clearTimeout(startupTimer)
        if (!settled) {
          settled = true
          const init = msg as Poe2EngineInitMessage
          if (init.ok) {
            this.onMemory(init.mem)
            resolveReady(init)
          } else {
            this.detach(child)
            rejectReady(new Poe2EngineError('WORKER_CRASHED', init.error))
          }
        }
        return
      }
      const entry = this.pending
      if (!entry) {
        return
      }
      this.pending = null
      clearTimeout(entry.timer)
      const resp = msg as Poe2EngineResponseMessage
      if (resp.ok) {
        this.onMemory(resp.mem)
        entry.resolve(resp)
      } else {
        // At its limit it can do nothing more, and only another process gives that memory back.
        if (isOutOfMemory(resp.error)) {
          void this.drop(child)
        }
        entry.reject(new Poe2EngineError('ENGINE_ERROR', resp.error))
      }
    })

    child.on('exit', (code) => {
      clearTimeout(startupTimer)
      if (!settled) {
        settled = true
        rejectReady(
          new Poe2EngineError('WORKER_CRASHED', `Motor PoB encerrou ao iniciar (code=${code})`)
        )
      }
      const entry = this.pending
      if (entry) {
        this.pending = null
        clearTimeout(entry.timer)
        entry.reject(
          new Poe2EngineError('WORKER_CRASHED', `Motor PoB encerrou inesperadamente (code=${code})`)
        )
      }
      this.detach(child)
    })

    await readyPromise
    return child
  }

  private detach(child: PobEngineProcess): void {
    if (this.child === child) {
      this.child = null
      this.readyPromise = null
    }
  }
}
