import {
  isLaterVersion,
  readVersionFile,
  releaseToGet,
  type FileAnswer,
  type NewestVersion,
  type UpdatePress,
  type VersionAnswer,
  type VersionState
} from '../../../shared/poe2/app-version'
import { isSameFile } from './same-file'
import type { UpdateDesk } from './update-desk'
import type { VersionMemory } from './version-memory'

export const FIRST_LOOK_MS = 45_000
export const NEXT_LOOK_MS = 60_000
/** Opening the app asks again, unless it was only closed and opened. */
const OPENING_MS = 10 * 60_000
const HOUR_MS = 60 * 60_000

export type VersionOutside = {
  /** The version of this app. */
  readonly current: string
  /** Null in a copy that may ask nobody. */
  readonly fetchFile: ((signal: AbortSignal) => Promise<string>) | null
  readonly remember: () => Promise<VersionMemory>
  readonly save: (memory: VersionMemory) => Promise<void>
  /** Null when that cannot be known. */
  readonly isGameOpen: () => Promise<boolean | null>
  readonly open: (link: string) => Promise<void>
  readonly updates: UpdateDesk
  readonly changed: (state: VersionState) => void
  readonly now?: () => number
}

/** Tells the person when there is a later version. It downloads nothing by itself: `updates` does, by
 *  their press. */
export function createVersionDesk(outside: VersionOutside) {
  const { updates, now = Date.now } = outside
  let memory: VersionMemory = { on: true, askedAt: null, found: null, told: null }
  let newest: NewestVersion | null = null
  let isPlaying = true
  let opened: string | null = null
  /** The version the person is in the middle of, with the game open or not. */
  let begun: string | null = null
  /** Closed with its file already here: it is offered again when the app opens again. */
  let leftFor: string | null = null
  let said = ''
  let asking: Promise<VersionAnswer> | null = null
  let stopAsking = new AbortController()
  let saving: Promise<void> = Promise.resolve()
  let timer: ReturnType<typeof setTimeout> | undefined

  const takeFound = async (): Promise<void> => {
    const read = memory.found === null ? 'none' : readVersionFile(memory.found)
    newest = typeof read === 'object' && isLaterVersion(read.version, outside.current) ? read : null
    await updates.aim(releaseToGet(newest))
    if (updates.step().kind === 'failed') {
      begun = newest?.version ?? null
    }
  }
  /** The person's own update, begun in the settings too, tells how it ends wherever they are. */
  const isUnderWay = (): boolean =>
    begun !== null && begun === newest?.version && !opened && updates.step().kind !== 'idle'
  const isUntold = (): boolean =>
    newest !== null &&
    leftFor !== newest.version &&
    (isUnderWay() || (memory.on && memory.told !== newest.version))
  const isWaiting = (): boolean => isPlaying && begun !== newest?.version
  const state = (): VersionState => ({
    on: memory.on,
    offer: newest && {
      version: newest.version,
      notes: newest.notes,
      size: newest.file?.size ?? null,
      canCheck: newest.file !== null,
      canGet: updates.canGet(releaseToGet(newest))
    },
    notice: isUntold() && !isWaiting(),
    opened: newest !== null && opened === newest.version,
    update: updates.step()
  })

  function tell(): void {
    const next = JSON.stringify(state())
    if (next !== said) {
      said = next
      outside.changed(state())
    }
  }
  /** One write at a time, and always of the latest. */
  function keep(change: Partial<VersionMemory>): Promise<void> {
    memory = { ...memory, ...change }
    saving = saving.catch(() => {}).then(() => outside.save(memory))
    return saving
  }
  const keepQuietly = (change: Partial<VersionMemory>): Promise<void> =>
    keep(change).catch((error: unknown) =>
      console.warn('[poe2] what was said of the new version was not kept', error)
    )

  async function lookAtGame(): Promise<void> {
    isPlaying = (await outside.isGameOpen().catch(() => null)) === true
    updates.gameIs(isPlaying)
    tell()
  }

  async function askOnce(): Promise<VersionAnswer> {
    const { fetchFile } = outside
    if (!fetchFile) {
      return 'failed'
    }
    stopAsking = new AbortController()
    const { signal } = stopAsking
    // Kept before the question, so a failure also waits for the next hour.
    await keepQuietly({ askedAt: now() })
    try {
      const text = await fetchFile(signal)
      if (signal.aborted || readVersionFile(text) === 'bad') {
        return 'failed'
      }
      await keepQuietly({ found: text })
      await takeFound()
      return newest ? 'new' : 'same'
    } catch {
      return 'failed'
    }
  }
  function ask(): Promise<VersionAnswer> {
    asking ??= askOnce().finally(() => {
      asking = null
    })
    return asking
  }

  const isDue = (after: number): boolean =>
    memory.askedAt === null || memory.askedAt > now() || now() - memory.askedAt >= after

  async function look(after: number): Promise<void> {
    if (memory.on && isDue(after)) {
      await ask()
    }
    // Also takes away what the installer still held when the app opened.
    await updates.aim(releaseToGet(newest))
    if (isUntold() || updates.step().kind === 'ready') {
      await lookAtGame()
    } else {
      // A version that was withdrawn leaves the screen too.
      tell()
    }
  }
  function lookLater(ms: number, after: number): void {
    timer = setTimeout(() => {
      void look(after).finally(() => lookLater(NEXT_LOOK_MS, HOUR_MS))
    }, ms)
    timer.unref?.()
  }

  const ready = outside.remember().then(async (kept) => {
    memory = kept
    await takeFound()
    // The screen asks for this one when it opens.
    said = JSON.stringify(state())
    updates.listen(tell)
  })

  return {
    start(): void {
      void ready.then(() => lookLater(FIRST_LOOK_MS, OPENING_MS))
    },
    stop(): void {
      clearTimeout(timer)
      stopAsking.abort()
    },
    async get(): Promise<VersionState> {
      await ready
      return state()
    },
    async setOn(on: boolean): Promise<VersionState> {
      await ready
      if (!on) {
        stopAsking.abort()
      }
      const before = memory.on
      try {
        await keep({ on })
      } catch (error) {
        // Off counts at once. On counts only once it is kept: the person was told it failed.
        memory = { ...memory, on: on && before }
        throw error
      }
      tell()
      return state()
    },
    /** The person asked, so it also works with the rest turned off, and no notice repeats the answer. */
    async askNow(): Promise<VersionAnswer> {
      await ready
      const answer = await ask()
      if (answer === 'new' && newest) {
        await keepQuietly({ told: newest.version })
      }
      tell()
      return answer
    },
    async download(): Promise<boolean> {
      await ready
      if (!newest) {
        return false
      }
      const { link, version } = newest
      try {
        await outside.open(link)
      } catch {
        return false
      }
      opened = version
      begun = version
      tell()
      return true
    },
    async checkFile(choose: () => Promise<string | null>): Promise<FileAnswer> {
      await ready
      const wanted = newest?.file
      if (!wanted) {
        return 'unreadable'
      }
      const path = await choose()
      return path === null ? 'cancelled' : isSameFile(path, wanted)
    },
    async dismiss(): Promise<void> {
      await ready
      if (!newest) {
        return
      }
      if (updates.step().kind === 'ready') {
        leftFor = newest.version
      } else {
        begun = null
        await keepQuietly({ told: newest.version })
      }
      tell()
    },
    async step(press: UpdatePress): Promise<void> {
      await ready
      if (press === 'cancel') {
        await updates.cancel()
      } else if (press === 'install') {
        updates.install()
      } else {
        begun = newest?.version ?? null
        leftFor = null
        // What is said of the browser's file would be of another one.
        opened = null
        updates.start()
        tell()
      }
    }
  }
}

export type VersionDesk = ReturnType<typeof createVersionDesk>
