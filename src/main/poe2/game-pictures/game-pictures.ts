import path from 'node:path'
import type { PictureKey } from '../../../shared/poe2/game-pictures'
import { pictureType } from './picture-bytes'
import { addressOf } from './picture-index'
import { readPictureMemory, savePictureMemory, type PictureMemory } from './picture-memory'
import { requestPicture } from './picture-request'
import { pictureStore } from './picture-store'

const MOST_AT_ONCE = 4
export const TRY_AGAIN_MS = 6 * 60 * 60 * 1000
/** With no internet for a moment, the pictures are not to be missing for the rest of the day. */
export const AWAY_MS = 2 * 60 * 1000
export const STOP_MS = 24 * 60 * 60 * 1000

const asData = (bytes: Buffer): string =>
  `data:${pictureType(bytes)};base64,${bytes.toString('base64')}`

export type GamePictures = {
  isOn: () => Promise<boolean>
  setOn: (on: boolean) => Promise<void>
  get: (key: PictureKey) => Promise<string | null>
}

/** Does nothing at all until it is asked for something. */
export function gamePictures(
  userDataDir: string,
  send: (url: string, init: RequestInit) => Promise<Response>,
  now: () => number = Date.now
): GamePictures {
  const store = pictureStore(path.join(userDataDir, 'game-pictures'))
  const coming = new Map<string, Promise<Buffer | null>>()
  /** Only while the app is open: opened again, it tries again. */
  const away = new Map<string, number>()
  const waiting: (() => void)[] = []
  let running = 0
  let stop = new AbortController()
  let reading: Promise<PictureMemory> | null = null
  let saving: Promise<void> = Promise.resolve()

  const remembered = (): Promise<PictureMemory> => (reading ??= readPictureMemory(userDataDir))
  function save(memory: PictureMemory): Promise<void> {
    const saved = saving.then(() => savePictureMemory(userDataDir, memory))
    saving = saved.catch(() => {})
    return saved
  }
  /** A time ahead of the clock is of a clock that was wrong. */
  const isWithin = (at: number | null | undefined, wait: number): boolean =>
    typeof at === 'number' && now() >= at && now() - at < wait
  const mayAsk = (memory: PictureMemory, address: string): boolean =>
    memory.on &&
    !isWithin(memory.stoppedAt, STOP_MS) &&
    !isWithin(memory.failed[address], TRY_AGAIN_MS) &&
    !isWithin(away.get(address), AWAY_MS)

  /** Whoever is under way ends here, and whoever waits finds that it may no longer ask. */
  function stopAll(): void {
    stop.abort()
    stop = new AbortController()
  }

  async function bring(address: string, memory: PictureMemory): Promise<Buffer | null> {
    if (!mayAsk(memory, address)) {
      return null
    }
    const { signal } = stop
    const answer = await requestPicture(address, send, signal)
    if (signal.aborted) {
      return null
    }
    if (answer.is === 'away') {
      away.set(address, now())
      return null
    }
    if (answer.is === 'picture') {
      delete memory.failed[address]
      await store.keep(address, answer.bytes).catch(() => {})
      return answer.bytes
    }
    if (answer.is === 'stop') {
      memory.stoppedAt = now()
      stopAll()
    } else {
      memory.failed = Object.fromEntries(
        Object.entries(memory.failed).filter(([, at]) => isWithin(at, TRY_AGAIN_MS))
      )
      memory.failed[address] = now()
    }
    await save(memory).catch(() => {})
    return null
  }

  async function inTurn(address: string, memory: PictureMemory): Promise<Buffer | null> {
    if (running >= MOST_AT_ONCE) {
      await new Promise<void>((resume) => waiting.push(resume))
    } else {
      running += 1
    }
    try {
      return await bring(address, memory)
    } finally {
      const next = waiting.shift()
      if (next) {
        next()
      } else {
        running -= 1
      }
    }
  }

  async function find(address: string, memory: PictureMemory): Promise<Buffer | null> {
    return (await store.read(address)) ?? inTurn(address, memory)
  }

  return {
    isOn: async () => (await remembered()).on,
    setOn: async (on) => {
      const memory = await remembered()
      memory.on = on
      if (!on) {
        stopAll()
      }
      await save(memory)
    },
    get: async (key) => {
      const memory = await remembered()
      const address = memory.on ? await addressOf(key) : null
      if (!address) {
        return null
      }
      // Two names may have the same picture, and two screens the same name.
      let picture = coming.get(address)
      if (!picture) {
        picture = find(address, memory).finally(() => coming.delete(address))
        coming.set(address, picture)
      }
      const bytes = await picture
      return bytes && memory.on ? asData(bytes) : null
    }
  }
}
