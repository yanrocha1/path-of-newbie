import type { ReleaseToGet, UpdateStep } from '../../../shared/poe2/app-version'
import { UpdateStopped } from './installer-fetch'
import type { InstallerShelf } from './installer-shelf'
import { isSameFile } from './same-file'

export type UpdateOutside = {
  readonly shelf: InstallerShelf
  /** Null in a copy that may download nothing. */
  readonly fetchInstaller:
    | ((
        release: ReleaseToGet,
        path: string,
        signal: AbortSignal,
        onBytes: (bytes: number) => void
      ) => Promise<void>)
    | null
  readonly isGameOpen: () => Promise<boolean | null>
  /** Closes the app and opens the installer. Answers only when the app stayed open. */
  readonly open: (path: string, wanted: ReleaseToGet['file']) => Promise<void>
  readonly stillMs?: number
}

/** Without a single byte for this long, the person is told that the internet stopped. */
const STILL_MS = 20_000

const IDLE: UpdateStep = { kind: 'idle' }

/** Downloads the version told, and opens its installer. It does nothing without a press. */
export function createUpdateDesk(outside: UpdateOutside) {
  const { shelf, stillMs = STILL_MS } = outside
  let target: ReleaseToGet | null = null
  let step: UpdateStep = IDLE
  let changed = (): void => {}
  let run: AbortController | null = null
  let working: Promise<void> = Promise.resolve()
  let isAimed = false
  let isTidy = false
  /** While the folder is being tidied, a press waits: what it began would be swept away with the rest. */
  let aiming: Promise<void> | null = null

  function go(next: UpdateStep): void {
    step = next
    changed()
  }
  const isPlaying = async (): Promise<boolean> =>
    (await outside.isGameOpen().catch(() => null)) === true
  const failed = (error: unknown): UpdateStep => {
    console.warn('[poe2] the update stopped', error)
    return { kind: 'failed', why: error instanceof UpdateStopped ? error.why : 'disk' }
  }

  async function bring(release: ReleaseToGet, stop: AbortController): Promise<void> {
    /** Not of one that gave its place to another: that one speaks for itself. */
    const end = (next: UpdateStep): void => {
      if (run === stop) {
        go(stop.signal.aborted ? IDLE : next)
      }
    }
    let still: NodeJS.Timeout | undefined
    try {
      if (!(await shelf.has(release))) {
        await shelf.makeRoom(release)
        still = setTimeout(() => {
          if (step.kind === 'downloading' && !stop.signal.aborted) {
            go({ ...step, isStalled: true })
          }
        }, stillMs)
        await outside.fetchInstaller?.(release, shelf.partOf(release), stop.signal, (bytes) => {
          still?.refresh()
          const percent = Math.floor((bytes / release.file.size) * 100)
          const isNews =
            step.kind === 'downloading' && (step.percent !== percent || step.isStalled === true)
          if (isNews && !stop.signal.aborted) {
            go({ kind: 'downloading', percent })
          }
        })
        clearTimeout(still)
        await shelf.keep(release)
      }
      end({ kind: 'ready', isPlaying: await isPlaying() })
    } catch (error) {
      clearTimeout(still)
      await shelf.dropPart(release).catch(() => {
        isTidy = false
      })
      end(failed(error))
    }
  }

  async function openInstaller(release: ReleaseToGet): Promise<void> {
    go({ kind: 'installing' })
    try {
      const isRight =
        (await shelf.has(release)) &&
        (await isSameFile(shelf.pathOf(release), release.file)) === 'right'
      if (!isRight) {
        await shelf.drop(release)
        throw new UpdateStopped('wrong')
      }
      // Asked last: reading the whole file takes a while, and the game may open meanwhile.
      if (await isPlaying()) {
        go({ kind: 'ready', isPlaying: true })
        return
      }
      await outside.open(shelf.pathOf(release), release.file)
      go({ kind: 'ready', isPlaying: false })
    } catch (error) {
      go(failed(error instanceof UpdateStopped ? error : new UpdateStopped('notOpened', error)))
    }
  }

  async function aimAt(release: ReleaseToGet | null): Promise<void> {
    const next = outside.fetchInstaller ? release : null
    const isSame = isAimed && JSON.stringify(next) === JSON.stringify(target)
    const isBusy = step.kind === 'installing' || (isSame && step.kind === 'downloading')
    if (isBusy || (isSame && isTidy)) {
      return
    }
    if (isSame) {
      isTidy = await shelf.keepOnly(next)
      return
    }
    run?.abort()
    await working
    target = next
    isAimed = true
    const why = shelf.takeNote()
    isTidy = await shelf.keepOnly(why === 'wrong' ? null : next)
    if (next && why) {
      step = { kind: 'failed', why }
    } else {
      step = next && (await shelf.has(next)) ? { kind: 'ready', isPlaying: false } : IDLE
    }
  }
  /** Of the version there was at the press, and of no other. */
  function onPress(act: (release: ReleaseToGet) => void): void {
    const pressed = target
    const now = (): void => {
      if (pressed && pressed === target) {
        act(pressed)
      }
    }
    if (aiming) {
      void aiming.then(now)
    } else {
      now()
    }
  }

  return {
    step: (): UpdateStep => step,
    listen(callback: () => void): void {
      changed = callback
    },
    canGet: (release: ReleaseToGet | null): boolean =>
      release !== null && outside.fetchInstaller !== null,

    /** Which version it is about, now or no longer. A download of another one stops, and its file goes. */
    aim(release: ReleaseToGet | null): Promise<void> {
      const mine = (aiming ?? Promise.resolve())
        .then(() => aimAt(release))
        .finally(() => {
          aiming = aiming === mine ? null : aiming
        })
      aiming = mine
      return mine
    },
    gameIs(playing: boolean): void {
      if (step.kind === 'ready') {
        step = { kind: 'ready', isPlaying: playing }
      }
    },
    /** The second of two presses finds the first at work. */
    start(): void {
      onPress((release) => {
        const isStalled = step.kind === 'downloading' && step.isStalled === true
        if (step.kind === 'idle' || step.kind === 'failed' || isStalled) {
          run?.abort()
          const mine = new AbortController()
          run = mine
          go({ kind: 'downloading', percent: 0 })
          // The one before has the same file open until it ends.
          working = working.then(() => bring(release, mine))
        }
      })
    },
    async cancel(): Promise<void> {
      if (step.kind === 'downloading') {
        run?.abort()
        await working
      }
    },
    install(): void {
      onPress((release) => {
        if (step.kind === 'ready') {
          working = openInstaller(release)
        }
      })
    }
  }
}

export type UpdateDesk = ReturnType<typeof createUpdateDesk>
