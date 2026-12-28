import {
  SIMPLE_BASE,
  type ByAi,
  type CleaningChange,
  type FilterAsked,
  type FilterState,
  type FilterTrouble
} from '../../../shared/poe2/session-help'
import type { BaseList } from './base-list'
import type { CleanMove } from './clean-moves'
import { pressClean } from './clean-press'
import type { filterCleaner } from './filter-cleaner'
import type { FilterFolder } from './filter-folder'
import type { StepOf } from './filter-steps-file'
import { filterText, withUnder } from './filter-text'
import { areTheSame, todoLeft, wrongInGame } from './filter-in-game'
import { todoAfter } from './filter-todo'
import type { HelpChoices } from './session-help-file'
import type { HelpedPerson, pieceStatuses } from './piece-statuses'
import { writtenFor, type Written } from './written-for'

/** What one change of the step came to. */
export type CleanDone = 'done' | 'nothing' | FilterTrouble

type NowOfWriter = Omit<FilterState, 'neverSink'>

/** Writes the app's own file, as the person, the build or the step ask. One call at a time: the desk
 *  sees to it. */
export function filterWriter(of: {
  readonly files: FilterFolder
  readonly cleaner: ReturnType<typeof filterCleaner>
  readonly statuses: ReturnType<typeof pieceStatuses>
  readonly bases: () => Promise<BaseList>
  readonly person: () => Promise<HelpedPerson | null>
  readonly withoutBuild: () => Promise<string | null>
  readonly isBuildGone: (buildKey: string | null) => Promise<boolean>
  readonly isGameOpen: () => boolean | null
  readonly launchedAt?: () => number | null
  readonly kept: () => HelpChoices
  readonly choose: (change: Partial<HelpChoices>) => Promise<void>
  /** Of now: it stops when the filter is turned off. */
  readonly signal: () => AbortSignal
}) {
  const { files, cleaner, statuses, person, kept, choose } = of
  let there: Awaited<ReturnType<FilterFolder['look']>> = null
  let hasLooked = false
  /** The last two readings of the game's settings say the same. */
  let isSure = false
  let trouble: FilterTrouble | null = null
  let isWorking = false
  let last: Written | null = null
  let isMade = false
  let baseChanged = false
  /** The person took another version of the filter under it, and is told what to do in any case. */
  let isRebasing = false

  const wrong = (): FilterState['inGame'] =>
    kept().on && isMade && isSure && trouble === null
      ? wrongInGame(kept(), there, of.isGameOpen())
      : null

  const state = (): NowOfWriter => ({
    on: kept().on,
    isWorking,
    trouble,
    base: kept().base ?? SIMPLE_BASE,
    bases: there?.bases ?? [],
    made:
      isMade && kept().on
        ? {
            level: last?.level ?? null,
            slots: [...new Set(last?.wanted.map(({ slot }) => slot) ?? [])],
            knowsBuild: last !== null
          }
        : null,
    todo: kept().todo,
    todoAbout: kept().todoAbout,
    inGame: wrong(),
    isOffByChoice: !kept().on && kept().turnedOff,
    folder: hasLooked ? (there ? 'found' : 'missing') : null,
    under: there?.bases.find(({ id }) => id === (kept().base ?? there?.inUse))?.name ?? null,
    cleaning: cleaner.state(
      kept(),
      // One notice of the filter at a time.
      kept().on &&
        isMade &&
        trouble === null &&
        kept().todo === null &&
        wrong() === null &&
        cleaner.freshFor() === null
    )
  })

  const saw = (now: typeof there): void => {
    isSure = areTheSame(there, now)
    there = now
  }
  async function look(): Promise<void> {
    saw(await files.look())
    hasLooked = true
    await settle()
  }
  /** Once written, when it changed counts from now. */
  async function write(text: string): ReturnType<FilterFolder['write']> {
    const done = await files.write(text)
    if (done === 'new' || done === 'changed') {
      saw((await files.look()) ?? there)
    }
    return done
  }
  const settle = (): Promise<void> =>
    choose({ todo: todoLeft(kept().todo, there, of.launchedAt?.() ?? null) })

  /** `next`: the step the person just chose; nothing of it stays when the file cannot be written. */
  async function writeFilter(
    who: HelpedPerson | null,
    next: { readonly step: StepOf; readonly about: HelpChoices['todoAbout'] } | null = null
  ): Promise<void> {
    const signal = of.signal()
    await look()
    if (!there) {
      trouble = 'no-folder'
      return
    }
    if (kept().base === null) {
      await choose({ base: there.inUse ?? SIMPLE_BASE })
    }
    const base = kept().base ?? SIMPLE_BASE
    const before = last?.key
    // Somebody else, of whom only the character is known, never plays with what was hidden for the last.
    const isOther = !who && cleaner.isAfterClean(await of.withoutBuild())
    const isGone = !who && (isOther || (await of.isBuildGone(last?.buildKey ?? null)))
    last = isGone ? null : last
    // Nobody is known yet, as when the app has just opened: what is there says more.
    const isAsItWas = !who && !last && !isGone && there.hasOurs
    if (isAsItWas && !baseChanged) {
      trouble = null
      isMade = true
      return
    }
    const bases = await of.bases()
    // Not known for a moment, as while the log is read, is not somebody else.
    const isNewHere = (who || isGone) && cleaner.see(who)
    const step = next?.step ?? (isAsItWas ? cleaner.lastEntry() : cleaner.entry())
    const under = await cleaner.under(base, there.bases, bases, step)
    const wasRaised = !next && !baseChanged && step.on === base ? step.raise : 0
    if (under === 'gone' || under.raised < wasRaised) {
      trouble = 'base-gone'
      return
    }
    const written = last
    if (who) {
      const now = await writtenFor(who, { bases, statuses, signal, cleaner, step })
      if (signal.aborted) {
        return
      }
      last = now
    }
    const fileBefore = next || isAsItWas ? await files.readOurs() : null
    const done = await write(
      (isAsItWas && fileBefore !== null && withUnder(fileBefore, under.text, bases)) ||
        filterText(last?.wanted ?? [], under.text, bases, last?.how)
    )
    if (done !== 'same' && done !== 'new' && done !== 'changed') {
      last = written
      trouble = done
      return
    }
    trouble = null
    isMade = true
    if (next) {
      await cleaner.keepFile(fileBefore)
    }
    if (who) {
      await cleaner.settle({ ...step, raise: under.raised })
    }
    const about =
      next?.about ?? (isNewHere || isOther ? 'character' : isRebasing ? 'under' : 'build')
    const todo = todoAfter({
      done,
      there,
      about,
      now: kept().todo,
      isGameOpen: of.isGameOpen(),
      isOtherUnder: baseChanged,
      isWorthTelling: isGone || before !== last?.key || baseChanged || about !== 'build'
    })
    if (todo) {
      await choose(todo)
    }
    baseChanged = false
  }

  async function change(move: CleanMove, byAi: ByAi | null = null): Promise<CleanDone> {
    const who = kept().on ? await person() : null
    if (!who) {
      return 'failed'
    }
    cleaner.see(who)
    const base = kept().base ?? there?.inUse ?? SIMPLE_BASE
    const before = cleaner.entry()
    const step = cleaner.move(move, base, byAi)
    if (!step) {
      return 'nothing'
    }
    const isCleaner =
      step.step > before.step ||
      (step.step === before.step && step.keep.length < before.keep.length)
    try {
      await writeFilter(who, { step, about: isCleaner ? 'cleaner' : 'looser' })
      const isBack = !isCleaner && step.step === before.before?.step
      const text = trouble === 'base-gone' && isBack ? await cleaner.fileBefore() : null
      if (text !== null && !['taken', 'no-folder'].includes(await write(text))) {
        // What was under it is gone, but the file of before the change was kept whole.
        await cleaner.settle({ ...step, raise: before.before?.raise ?? 0 })
        await choose({ todo: 'reload', todoAbout: 'looser' })
        return 'done'
      }
    } catch (error) {
      trouble = 'failed'
      console.error('[poe2] the filter was not cleaned', (error as NodeJS.ErrnoException).code)
    }
    return trouble ?? 'done'
  }

  const clean = (what: CleaningChange): Promise<void> =>
    pressClean({ cleaner, person, choose, change }, what)

  /** What the AI asks for in the name of the person: done now with an `id`, and otherwise a
   *  question to them. */
  async function ask(
    read: (now: NowOfWriter) => FilterAsked | 'before' | null,
    id: string | null
  ): Promise<CleanDone | 'waiting' | 'off' | 'nobody'> {
    if (!kept().on) {
      return 'off' as const
    }
    cleaner.see(await person())
    if (!cleaner.isKnown()) {
      return 'nobody' as const
    }
    const wish = read(state())
    const before = cleaner.entry().before
    const to = wish === 'before' ? before && { step: before.step, keep: before.keep } : wish
    const { step, keep } = cleaner.entry()
    const isSame = to?.step === step && to.keep.toSorted().join() === keep.toSorted().join()
    if (!to || isSame) {
      return 'nothing' as const
    }
    if (id === null) {
      cleaner.wait(to)
      return 'waiting' as const
    }
    cleaner.wait(null)
    return change(wish === 'before' ? { to: 'before' } : { to: 'keep', ...to }, {
      id,
      isUndone: false
    })
  }

  return {
    state,
    look,
    clean,
    ask,
    trouble: (): FilterTrouble | null => trouble,
    /** Whether the game says something new of the filter, without writing anything. */
    async glance(): Promise<void> {
      const isRead = isSure && (await files.saidAt()) === (there?.saidAt ?? null)
      await (isRead ? settle() : look())
    },
    /** The person did it, or wants to hear no more of it until the game says it again. */
    seen: (isOnPurpose = false): Promise<void> =>
      choose({
        todo: null,
        seenAt: there?.saidAt ?? 0,
        ...(isOnPurpose && { quietOther: true })
      }),
    working(is: boolean): void {
      isWorking = is
    },
    async follow(who: HelpedPerson | null): Promise<void> {
      try {
        await writeFilter(who)
        const due = kept().suggests && kept().byItself && !trouble && who ? cleaner.due() : null
        if (due !== null && !of.signal().aborted) {
          await change({ to: 'step', step: due })
        }
      } catch (error) {
        trouble = 'failed'
        console.error('[poe2] the filter was not written', (error as NodeJS.ErrnoException).code)
      }
    },
    /** All that is the app's goes. If the file cannot go now, nothing else does. */
    async clear(): Promise<void> {
      await files.remove()
      await cleaner.forget()
      last = null
      isMade = false
    },
    begin(on: boolean): void {
      isWorking = on
      trouble = null
    },
    async setBase(id: string): Promise<void> {
      if (id !== SIMPLE_BASE && !there?.bases.some((base) => base.id === id)) {
        throw new Error('Blocked by Path of Newbie: invalid filter')
      }
      baseChanged = id !== kept().base
      await choose({ base: id })
    },
    /** What is under it now, once somebody looked. */
    base: (): string => kept().base ?? there?.inUse ?? SIMPLE_BASE,
    /** Writes it over what the person just took, and tells them so in any case. */
    async writeUnder(): Promise<FilterTrouble | null> {
      baseChanged = true
      isRebasing = true
      try {
        await writeFilter(await person())
      } catch (error) {
        trouble = 'failed'
        console.error('[poe2] the filter was not changed', (error as NodeJS.ErrnoException).code)
      }
      isRebasing = false
      baseChanged = false
      return trouble
    }
  }
}
