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
import type { filterCleaner } from './filter-cleaner'
import type { FilterFolder } from './filter-folder'
import type { StepOf } from './filter-steps-file'
import { filterText, withUnder } from './filter-text'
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
  readonly kept: () => HelpChoices
  readonly choose: (change: Partial<HelpChoices>) => Promise<void>
  /** Of now: it stops when the filter is turned off. */
  readonly signal: () => AbortSignal
}) {
  const { files, cleaner, statuses, person, kept, choose } = of
  let there: Awaited<ReturnType<FilterFolder['look']>> = null
  let hasLooked = false
  let trouble: FilterTrouble | null = null
  let isWorking = false
  let last: Written | null = null
  let isMade = false
  let baseChanged = false
  /** The person took another version of the filter under it, and is told what to do in any case. */
  let isRebasing = false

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
    isOffByChoice: !kept().on && kept().turnedOff,
    folder: hasLooked ? (there ? 'found' : 'missing') : null,
    under: there?.bases.find(({ id }) => id === (kept().base ?? there?.inUse))?.name ?? null,
    cleaning: cleaner.state(
      kept(),
      // One notice of the filter at a time.
      kept().on && isMade && trouble === null && kept().todo === null && cleaner.freshFor() === null
    )
  })

  async function look(): Promise<void> {
    there = await files.look()
    hasLooked = true
    if (there?.isOursInUse && kept().todo === 'choose') {
      await choose({ todo: null })
    }
  }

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
    const done = await files.write(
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
      if (text !== null && !['taken', 'no-folder'].includes(await files.write(text))) {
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

  async function clean(what: CleaningChange): Promise<void> {
    if ('accept' in what || 'asked' in what || 'undo' in what) {
      // Another character may be in play since the question came up.
      cleaner.see(await person())
    }
    const waiting = cleaner.waiting()
    if ('suggests' in what || 'byItself' in what) {
      await choose(what)
    } else if ('later' in what) {
      await cleaner.later(what.later)
    } else if ('fine' in what) {
      await cleaner.fine()
    } else if ('accept' in what) {
      const due = cleaner.due()
      if (due !== null && what.accept <= due) {
        await change({ to: 'step', step: what.accept })
      }
    } else if ('step' in what) {
      await change({ to: 'step', step: what.step })
    } else if ('tooMuch' in what) {
      await change({ to: 'looser' })
    } else if ('undo' in what) {
      const { byAi } = cleaner.entry()
      if (byAi?.id === what.undo && !byAi.isUndone) {
        await change({ to: 'before' }, { ...byAi, isUndone: true })
      }
    } else if ('mayHide' in what) {
      const { step, keep } = cleaner.entry()
      await change({ to: 'keep', step, keep: keep.filter((one) => one !== what.mayHide) })
    } else {
      cleaner.wait(null)
      if (what.asked && waiting) {
        await change({ to: 'keep', ...waiting })
      }
    }
  }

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
