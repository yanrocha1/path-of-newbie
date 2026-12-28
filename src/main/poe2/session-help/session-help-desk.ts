import {
  FILTER_NAME,
  NO_NEVER_SINK,
  NO_SESSION_HELP,
  type CleaningChange,
  type NeverSinkPress,
  type SessionHelp,
  type SessionHelpSeen
} from '../../../shared/poe2/session-help'
import type { NeverSinkWish, Renewed } from '../neversink/carrying'
import { neverSinkRenewer } from '../neversink/renewer'
import type { NeverSinkSource } from '../neversink/source'
import type { BaseList } from './base-list'
import { filterCleaner } from './filter-cleaner'
import type { FilterFolder } from './filter-folder'
import type { FilterSteps } from './filter-steps-file'
import { filterWriter } from './filter-writer'
import {
  FIRST_CHOICES,
  type helpChoices,
  type HelpChoices,
  type vendorLevels
} from './session-help-file'
import { pieceStatuses, type HelpedPerson, type MeasurePiece } from './piece-statuses'
import { vendorReminders } from './vendor-reminders'

/** Several things change at once when a level comes. */
const WAIT_MS = 1_500
/** The game makes its folder the first time it opens. */
const LOOK_AGAIN_MS = 30_000
/** The settings of the game are only read when it wrote them again. */
const GLANCE_MS = 10_000
/** For a later version of NeverSink's filter: the project itself is asked once a day at most. */
const FIRST_ASK_MS = 45_000
const NEXT_ASK_MS = 60 * 60_000

export function createSessionHelpDesk(of: {
  readonly choices: ReturnType<typeof helpChoices>
  readonly levels: ReturnType<typeof vendorLevels>
  readonly files: FilterFolder
  readonly steps: FilterSteps
  /** NeverSink's filter as the app has it. */
  readonly neverSink?: NeverSinkSource
  readonly bases: () => Promise<BaseList>
  /** Null while it is not known which build is played. */
  readonly person: () => Promise<HelpedPerson | null>
  /** The character in play, when it is known and its build is not. */
  readonly withoutBuild: () => Promise<string | null>
  /** The person removed that build; without one, whether they have none at all. */
  readonly isBuildGone: (buildKey: string | null) => Promise<boolean>
  readonly measure: MeasurePiece
  /** Null when nobody knows. */
  readonly isGameOpen: () => boolean | null
  /** When the game open now, or the last one, began; null when its log did not tell. */
  readonly launchedAt?: () => number | null
  readonly changed: (state: SessionHelp) => void
  readonly wait?: number
  readonly lookAgain?: number
  readonly clock?: () => number
}) {
  const { choices, levels, person, wait = WAIT_MS, lookAgain = LOOK_AGAIN_MS } = of
  const files = of.neverSink?.over(of.files) ?? of.files
  const cleaner = filterCleaner({ steps: of.steps, files, clock: of.clock ?? Date.now })
  let kept: HelpChoices = FIRST_CHOICES
  const statuses = pieceStatuses(of.measure)
  const writer = filterWriter({
    ...of,
    files,
    cleaner,
    statuses,
    kept: () => kept,
    choose,
    signal: () => stopping.signal
  })
  const vendors = vendorReminders({ levels, bases: of.bases, statusesOf: statuses.of })

  const renewer =
    of.neverSink &&
    neverSinkRenewer({
      source: of.neverSink,
      files,
      bases: of.bases,
      isOn: () => kept.on,
      base: writer.base,
      move: async (from, to) => {
        await choose({ base: to })
        await cleaner.rebase(from, to)
      },
      write: writer.writeUnder,
      tellReload: () => choose({ todo: 'reload', todoAbout: 'under' }),
      inLine: (work) => inLine(work),
      tell: () => void tell()
    })

  const state = (): SessionHelp => ({
    filter: { ...writer.state(), neverSink: renewer?.state() ?? NO_NEVER_SINK },
    vendors: {
      on: kept.vendors,
      reminder: vendors.reminder()
    }
  })
  let lastTold = JSON.stringify(NO_SESSION_HELP)
  let freshTimer: NodeJS.Timeout | undefined
  function tell(): SessionHelp {
    const now = state()
    clearTimeout(freshTimer)
    const left = cleaner.freshFor()
    if (left !== null) {
      freshTimer = setTimeout(tell, left + 1)
      freshTimer.unref()
    }
    if (JSON.stringify(now) !== lastTold) {
      lastTold = JSON.stringify(now)
      of.changed(now)
    }
    return now
  }
  async function choose(change: Partial<HelpChoices>): Promise<void> {
    const next = { ...kept, ...change }
    if (JSON.stringify(next) !== JSON.stringify(kept)) {
      await choices.write(next)
      kept = next
    }
  }

  /** One thing at a time: two at once could write the file twice, or after it was turned off. */
  let line: Promise<unknown> = Promise.resolve()
  const inLine = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = line.then(work)
    line = mine.catch(() => undefined)
    return mine
  }
  let stopping = new AbortController()

  async function follow(): Promise<void> {
    const { signal } = stopping
    const who = await person()
    await vendors.look(who, kept.vendors, signal)
    if (!kept.on || signal.aborted) {
      tell()
      return
    }
    writer.working(true)
    tell()
    await writer.follow(who)
    writer.working(false)
    await renewer?.refresh()
    tell()
    if (writer.trouble() === 'no-folder' && kept.on) {
      later(lookAgain)
    }
  }

  const failed = (error: NodeJS.ErrnoException): void =>
    console.error('[poe2] the help while playing failed', error.code)
  let timer: NodeJS.Timeout | undefined
  const later = (ms: number): void => {
    clearTimeout(timer)
    timer = setTimeout(() => void now().catch(failed), ms)
    timer.unref()
  }
  const now = (): Promise<void> => {
    clearTimeout(timer)
    return inLine(follow)
  }
  const ready = inLine(async () => {
    kept = await choices.read()
    await cleaner.load()
    await of.neverSink?.load()
  })
  let askTimer: NodeJS.Timeout | undefined
  /** Also when the filter is off: the next look counts once it is on. */
  function askLater(ms: number): void {
    clearTimeout(askTimer)
    askTimer = setTimeout(() => {
      void renewer
        ?.askIfDue()
        .then(tell)
        .catch(failed)
        .finally(() => askLater(NEXT_ASK_MS))
    }, ms)
    askTimer.unref()
  }
  /** What did not work may have left the words of a try that was undone. */
  const thenFollow = <T>(done: T): T => {
    if (!['taken', 'no-folder'].includes(writer.trouble() ?? 'taken')) {
      later(0)
    }
    return done
  }
  const stop = (): void => {
    stopping.abort()
    stopping = new AbortController()
  }

  return {
    /** The person, their build or their pieces may be others now. */
    follow(): void {
      later(wait)
    },
    /** For who waits for it: all that was asked until now is done. */
    settled: now,
    async get(): Promise<SessionHelp> {
      await ready
      return state()
    },
    /** The filter the game was left with, only by name; null when it says none that is there. */
    async inGame(): Promise<string | null> {
      const there = await files.look()
      return there?.isOursInUse
        ? FILTER_NAME
        : (there?.bases.find(({ id }) => id === there.inUse)?.name ?? null)
    },
    async look(): Promise<SessionHelp> {
      await inLine(writer.look)
      return tell()
    },
    /** From now on, what the game says of its filter is seen by itself. */
    watchGame(): void {
      const glance = async (): Promise<void> => {
        await inLine(async () => kept.on && writer.glance())
        tell()
      }
      setInterval(() => void glance().catch(failed), GLANCE_MS).unref()
    },
    /** From now on, once in a while, a later version of NeverSink's filter is asked for. */
    watchNeverSink: (): void => askLater(FIRST_ASK_MS),
    /** The same, now, for who waits for it. */
    async askNeverSink(): Promise<SessionHelp> {
      await ready
      await renewer?.askIfDue()
      return tell()
    },
    async pressNeverSink(press: NeverSinkPress): Promise<SessionHelp> {
      await ready
      await renewer?.press(press).finally(() => thenFollow(tell()))
      return state()
    },
    /** What the AI asks for in the name of the person: as `ask`. */
    async wishNeverSink(wish: NeverSinkWish, id: string | null): Promise<Renewed> {
      await ready
      const done = (await renewer?.ask(wish, id)) ?? { is: 'nothing' as const }
      tell()
      return thenFollow(done)
    },
    async aboutNeverSink() {
      await ready
      return (await renewer?.about().finally(tell)) ?? null
    },
    async setFilter(on: boolean): Promise<SessionHelp> {
      if (!on) {
        stop()
      }
      await inLine(async () => {
        if (!on) {
          // First of all: if the file cannot go now, the switch stays on for the person to try again.
          await writer.clear()
        }
        await choose({ on, todo: null, turnedOff: !on, seenAt: 0, quietOther: false })
        writer.begin(on)
      })
      if (on) {
        void now().catch(failed)
      }
      return tell()
    },
    async setBase(id: string): Promise<SessionHelp> {
      await inLine(() => writer.setBase(id))
      void now().catch(failed)
      return tell()
    },
    async clean(what: CleaningChange): Promise<SessionHelp> {
      await inLine(() => writer.clean(what))
      if ('byItself' in what || 'suggests' in what) {
        void now().catch(failed)
      }
      return tell()
    },
    /** See `filter-writer.ts`. */
    async ask(
      ...how: Parameters<typeof writer.ask>
    ): Promise<Awaited<ReturnType<typeof writer.ask>>> {
      return inLine(() => writer.ask(...how)).finally(tell)
    },
    async setVendors(on: boolean): Promise<SessionHelp> {
      await inLine(async () => {
        await choose({ vendors: on })
        if (!on) {
          vendors.seen()
        }
      })
      return tell()
    },
    async seen(what: SessionHelpSeen): Promise<SessionHelp> {
      await inLine(async () => {
        if (what === 'vendors') {
          vendors.seen()
        } else {
          await writer.seen(what === 'other-filter')
        }
      })
      return tell()
    },
    /** What it keeps of the person goes; the filter, which has only names of the game, stays. */
    async forget(): Promise<boolean> {
      stop()
      return inLine(async () => {
        statuses.forget()
        await cleaner.forget()
        await vendors.forget()
        tell()
      }).then(
        () => true,
        () => false
      )
    }
  }
}

export type SessionHelpDesk = ReturnType<typeof createSessionHelpDesk>
