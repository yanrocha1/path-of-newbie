import { randomUUID } from 'node:crypto'
import type { CountState } from '../../../shared/poe2/count'
import { PING_MINUTES, type Ping } from '../../../shared/poe2/count/ping'
import { NEW_COUNT, type CountMemory } from './count-memory'

const MINUTE_MS = 60_000
/** After the app is up, and with time to read the notice and turn it off. */
export const FIRST_PING_MS = 30_000
const MOST_WAIT_MINUTES = 60

export type CountOutside = {
  readonly version: string
  /** Null in a copy that never counts. */
  readonly send: ((ping: Ping, signal: AbortSignal) => Promise<number | null>) | null
  readonly remember: () => Promise<CountMemory>
  readonly save: (memory: CountMemory) => Promise<void>
  readonly changed: (state: CountState) => void
}

/** Says from time to time that the app is open. Whatever goes wrong is told to nobody and only waits
 *  for the next time. */
export function createCountDesk(outside: CountOutside) {
  const { send } = outside
  let memory: CountMemory = NEW_COUNT
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopping = new AbortController()
  let isRunning = false
  let saving: Promise<void> = Promise.resolve()

  const state = (): CountState => ({
    isHere: send !== null,
    on: memory.on,
    notice: send !== null && memory.on && memory.told !== 'closed'
  })
  /** One write at a time, and always of the latest. */
  function keep(change: Partial<CountMemory>): Promise<void> {
    memory = { ...memory, ...change }
    saving = saving.catch(() => {}).then(() => outside.save(memory))
    return saving
  }

  async function ping(signal: AbortSignal): Promise<number | null> {
    if (memory.id === null) {
      try {
        await keep({ id: randomUUID() })
      } catch (error) {
        // One that is not kept would be another person at each opening.
        memory = { ...memory, id: null }
        throw error
      }
    }
    const { id } = memory
    return signal.aborted || !send || id === null
      ? null
      : send({ id, version: outside.version }, signal)
  }

  function pingLater(ms: number, afterFailure: number): void {
    const { signal } = stopping
    timer = setTimeout(() => {
      void ping(signal)
        .catch(() => null)
        .then((again) => {
          if (!signal.aborted) {
            const wait = again ?? afterFailure
            const next = again === null ? afterFailure * 2 : PING_MINUTES
            pingLater(wait * MINUTE_MS, Math.min(MOST_WAIT_MINUTES, next))
          }
        })
    }, ms)
    timer.unref?.()
  }
  function run(): void {
    if (send && !isRunning && memory.on && memory.told !== 'no') {
      isRunning = true
      stopping = new AbortController()
      pingLater(FIRST_PING_MS, PING_MINUTES)
    }
  }
  function stop(): void {
    isRunning = false
    clearTimeout(timer)
    stopping.abort()
  }

  const ready = outside.remember().then((kept) => {
    memory = kept
    run()
  })

  async function tell(told: 'shown' | 'closed'): Promise<void> {
    await ready
    if (!send || memory.told === told || memory.told === 'closed') {
      return
    }
    await keep({ told }).catch((error: unknown) =>
      console.warn('[poe2] that the count was explained was not kept', error)
    )
    run()
    outside.changed(state())
  }

  return {
    stop,
    async get(): Promise<CountState> {
      await ready
      return state()
    },
    shown: () => tell('shown'),
    close: () => tell('closed'),
    async setOn(on: boolean): Promise<CountState> {
      // Before anything is waited for: off is off at this very moment.
      if (!on) {
        stop()
      }
      await ready
      if (!on) {
        stop()
        await keep({ on: false, told: 'closed', id: null })
      } else if (!memory.on) {
        try {
          await keep({ on: true, told: 'closed', id: null })
        } catch (error) {
          // On counts only once it is kept: the person was told it failed.
          memory = { ...memory, on: false }
          throw error
        }
        run()
      }
      outside.changed(state())
      return state()
    }
  }
}
