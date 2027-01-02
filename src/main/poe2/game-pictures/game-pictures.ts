import path from 'node:path'
import { SKILL_DRAWING, type PictureKey } from '../../../shared/poe2/game-pictures'
import { pictureType } from './picture-bytes'
import { isOnWiki, isSkillDrawing } from './picture-address'
import { addressOf, insteadOf } from './picture-index'
import { readPictureMemory, savePictureMemory, type PictureMemory } from './picture-memory'
import { requestPicture } from './picture-request'
import { pictureStore } from './picture-store'

const MOST_AT_ONCE = 4
export const TRY_AGAIN_MS = 6 * 60 * 60 * 1000
/** With no internet for a moment, the pictures are not to be missing for the rest of the day. */
export const AWAY_MS = 2 * 60 * 1000
/** The wiki is of volunteers: what did not come once is not asked again for long. */
export const WIKI_AGAIN_MS = 30 * 24 * 60 * 60 * 1000
export const STOP_MS = 24 * 60 * 60 * 1000

/** What comes after the # is for the screen, which draws a square in another way. */
const asData = (bytes: Buffer, address: string): string =>
  `data:${pictureType(bytes, isOnWiki(address))};base64,${bytes.toString('base64')}${isSkillDrawing(address) ? SKILL_DRAWING : ''}`

const againMs = (address: string): number => (isOnWiki(address) ? WIKI_AGAIN_MS : TRY_AGAIN_MS)
const stopOf = (address: string): 'stoppedAt' | 'wikiStoppedAt' =>
  isOnWiki(address) ? 'wikiStoppedAt' : 'stoppedAt'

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
  /** One for each site: the trouble of one is not of the other. */
  const stops = { stoppedAt: new AbortController(), wikiStoppedAt: new AbortController() }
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
    !isWithin(memory[stopOf(address)], STOP_MS) &&
    !isWithin(memory.failed[address], againMs(address)) &&
    !isWithin(away.get(address), AWAY_MS)

  /** Whoever is under way ends here, and whoever waits finds that it may no longer ask. */
  function stopAll(of: keyof typeof stops): void {
    stops[of].abort()
    stops[of] = new AbortController()
  }

  async function bring(address: string, memory: PictureMemory): Promise<Buffer | null> {
    if (!mayAsk(memory, address)) {
      return null
    }
    const site = stopOf(address)
    const { signal } = stops[site]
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
      memory[site] = now()
      stopAll(site)
    } else {
      memory.failed = Object.fromEntries(
        Object.entries(memory.failed).filter(([one, at]) => isWithin(at, againMs(one)))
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

  async function pictureOf(key: PictureKey): Promise<string | null> {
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
    return bytes && memory.on ? asData(bytes, address) : null
  }

  return {
    isOn: async () => (await remembered()).on,
    setOn: async (on) => {
      const memory = await remembered()
      memory.on = on
      if (!on) {
        stopAll('stoppedAt')
        stopAll('wikiStoppedAt')
      }
      await save(memory)
    },
    get: async (key) => {
      const own = await pictureOf(key)
      const instead = own ? null : await insteadOf(key)
      return own ?? (instead && pictureOf(instead))
    }
  }
}
