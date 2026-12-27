import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2EngineRequest } from '../../../shared/poe2/engine'
import { parsePob2Xml } from '../build/pob-parser'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { PobEngineController } from './pob-engine-controller'
import type { PobEngineProcess } from './pob-engine-process'
import { PobEngineService } from './pob-engine-service'

const GB = 1024 ** 3
const LOAD_MS = 500
const BUILD = parsePob2Xml(PRETEND_XML, {
  kind: 'file',
  importedAt: '2026-12-24T00:00:00.000Z',
  fileName: 'mine.xml'
})
const MEMORY = { workingSetMB: 400 }

/** Opens and answers in half a second, and exits when told to. */
class PretendProcess implements PobEngineProcess {
  readonly pid = undefined as never
  isAlive = true
  private readonly onMessage: ((message: unknown) => void)[] = []
  private readonly onExit: ((code: number) => void)[] = []

  constructor() {
    this.later({ id: 0, ok: true, mem: MEMORY })
  }

  on(event: 'message' | 'exit', listener: (value: never) => void): void {
    const listeners: unknown[] = event === 'message' ? this.onMessage : this.onExit
    listeners.push(listener)
  }

  postMessage(message: Poe2EngineRequest): void {
    if (message.op !== 'shutdown') {
      this.later({ id: message.id, ok: true, ms: 1, mem: MEMORY, data: {} })
    }
  }

  async terminate(): Promise<number> {
    if (this.isAlive) {
      this.isAlive = false
      this.onExit.forEach((listener) => listener(0))
    }
    return 0
  }

  private later(message: unknown): void {
    setTimeout(() => this.isAlive && this.onMessage.forEach((tell) => tell(message)), LOAD_MS)
  }
}

let free: number
let isGameOpen: boolean | null
let processes: PretendProcess[]
let service: PobEngineService
const looks = vi.fn(async () => isGameOpen)
const alive = (): number => processes.filter((one) => one.isAlive).length
const passes = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)
/** One request of somebody, half a second long once the engine is open. */
const asks = () => service.borrow((engine) => engine.recalc())

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  free = 8 * GB
  isGameOpen = true
  processes = []
  service = new PobEngineService({
    buildStore: {
      getUserDataDir: () => 'nowhere',
      getSaved: async () => ({ build: BUILD, xml: PRETEND_XML }),
      subscribe: () => () => {}
    } as never,
    spawnProcess: () => {
      const opened = new PretendProcess()
      processes.push(opened)
      return opened
    },
    memoryGuard: { getFreeMemoryBytes: () => free, isGameOpen: looks },
    enabled: true
  })
  service.inGame.awaitItems(true)
})
afterEach(async () => {
  await service.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const opens = async (): Promise<void> => {
  const end = service.inGame.warmUp()
  await passes(3 * LOAD_MS)
  expect(await end).toBe('open')
  expect(alive()).toBe(1)
}

it('gives the memory back within two seconds of the game taking it all', async () => {
  await opens()
  await passes(60 * 60_000)
  expect(alive()).toBe(1)
  expect(looks.mock.calls.length).toBeLessThan(70)
  free = 1.4 * GB
  await passes(2_100)
  expect(alive()).toBe(0)
  // Nothing brings it back until there is room for both again.
  free = 2.9 * GB
  expect(await service.inGame.warmUp()).toBe('not-now')
  free = 3 * GB
  await opens()
})

it('gives it back even when items are copied one after the other', async () => {
  await opens()
  free = 1.4 * GB
  for (let at = 0; at < 6; at += 1) {
    void asks()
    await passes(1_000)
  }
  expect(alive()).toBe(0)
  expect(processes).toHaveLength(1)
  expect(await asks()).toEqual({ reason: 'low-memory' })
})

it('stops opening ahead when the memory falls meanwhile, and may try later', async () => {
  // The two seconds end while the build loads.
  vi.spyOn(PretendProcess.prototype, 'postMessage').mockImplementation(() => {})
  const end = service.inGame.warmUp()
  await passes(1_000)
  expect(alive()).toBe(1)
  free = 1 * GB
  await passes(1_100)
  expect(alive()).toBe(0)
  expect(await end).toBe('not-now')
})

it('ends first what somebody waits for', async () => {
  await opens()
  await passes(400)
  free = 1.4 * GB
  const answer = vi.fn()
  const asked = asks().then(answer)
  await passes(150)
  expect(alive()).toBe(1)
  await passes(1_500)
  await asked
  expect(answer.mock.lastCall?.[0]).not.toHaveProperty('reason')
  expect(alive()).toBe(0)
})

it('stays when the memory is back before its turn to leave', async () => {
  await opens()
  await passes(400)
  free = 1.4 * GB
  const asked = asks()
  await passes(150)
  free = 2 * GB
  await passes(5_000)
  await asked
  expect(alive()).toBe(1)
})

it('stays while the game is closed, and goes when that is not known', async () => {
  await opens()
  isGameOpen = false
  free = 1.4 * GB
  await passes(10_000)
  expect(alive()).toBe(1)
  isGameOpen = null
  await passes(2_100)
  expect(alive()).toBe(0)
})

it('brings no process up after the app closed in the middle of opening it', async () => {
  const end = service.inGame.warmUp()
  await passes(700)
  await service.close()
  await passes(5_000)
  expect(await end).not.toBe('open')
  expect(processes).toHaveLength(1)
  expect(alive()).toBe(0)
})

it('goes on after a process that Windows does not let end', async () => {
  await opens()
  vi.spyOn(PretendProcess.prototype, 'terminate').mockImplementationOnce(() => {
    throw new Error('not allowed')
  })
  free = 1.4 * GB
  await passes(2_100)
  expect(console.error).toHaveBeenCalledOnce()
  processes[0]!.isAlive = false
  free = 8 * GB
  await opens()
  free = 1.4 * GB
  await passes(2_100)
  expect(alive()).toBe(0)
  await expect(service.close()).resolves.toBeUndefined()
})

it('keeps looking after one time that failed', async () => {
  await opens()
  vi.spyOn(PobEngineController.prototype, 'leave').mockRejectedValueOnce(new Error('failed'))
  free = 1.4 * GB
  await passes(2_100)
  expect(alive()).toBe(1)
  await passes(2_100)
  expect(alive()).toBe(0)
})
