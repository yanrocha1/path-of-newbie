import {
  NO_CLEANING,
  SIMPLE_BASE,
  type ByAi,
  type FilterAsked,
  type FilterBase,
  type FilterCleaning,
  type FilterStep
} from '../../../shared/poe2/session-help'
import type { BaseList } from './base-list'
import { moved, type CleanMove } from './clean-moves'
import type { Cleaning } from './filter-cuts'
import { raisedBase, raisedText } from './filter-family'
import type { FilterFolder } from './filter-folder'
import { stepOfMoment } from './filter-moment'
import {
  NEW_HERE,
  NO_STEPS,
  type FilterSteps,
  type HowClean,
  type StepOf
} from './filter-steps-file'
import type { HelpedPerson } from './piece-statuses'
import { soughtBases } from './sought-bases'
import type { Wanted } from './wanted-pieces'

/** For this long after a cleaning, the way back stays in sight. */
export const FRESH_MS = 30 * 60_000

type Here = {
  readonly who: string
  readonly build: string
  readonly level: number | null
  readonly due: FilterStep | null
}
export type HowToWrite = { readonly keep: StepOf['keep']; readonly cleaning: Cleaning | null }

/** The build by the id it is kept with, which stays when it comes again. */
const buildIdOf = (buildKey: string): string => buildKey.split('/').at(-2) ?? buildKey

/** The step of each character, and what it makes of the filter. The desk writes the file. */
export function filterCleaner(of: {
  readonly steps: FilterSteps
  readonly files: Pick<FilterFolder, 'read'>
  readonly clock: () => number
}) {
  const { steps, files, clock } = of
  let kept = NO_STEPS
  let here: Here | null = null
  let asked: FilterAsked | null = null
  const entry = (): StepOf => (here && kept.of[here.who]) || NEW_HERE

  async function keep(next: StepOf): Promise<void> {
    if (!here) {
      return
    }
    // The newest last: those are the ones that stay when there are too many.
    const { [here.who]: _, ...others } = kept.of
    const now = {
      ...kept,
      of: { ...others, [here.who]: next },
      last: { who: here.who, build: here.build }
    }
    if (JSON.stringify(now) !== JSON.stringify(kept)) {
      await steps.write(now)
      kept = now
    }
  }

  /** While the app does not know which character it is, the last one with the same build goes on, unless
   *  the level says that it is somebody else. */
  function whoIs({ character, buildKey, level }: HelpedPerson): Omit<Here, 'due' | 'level'> {
    const build = buildIdOf(buildKey)
    const { last } = kept
    const before = last && kept.of[last.who]?.level
    const goesOn =
      last?.build === build && (level === null || typeof before !== 'number' || level >= before)
    return { who: character ?? (goesOn ? last.who : `build/${build}`), build }
  }

  /** The filter to go under, up the family as far as the step went. `gone` when one is not there. */
  async function under(
    base: string,
    bases: readonly FilterBase[],
    list: BaseList,
    { step, raise, on }: Pick<StepOf, 'step' | 'raise' | 'on'>
  ): Promise<{ readonly text: string | null; readonly raised: number } | 'gone'> {
    if (base === SIMPLE_BASE) {
      return { text: null, raised: 0 }
    }
    const own = await files.read(base)
    if (own === null) {
      return 'gone'
    }
    const found = raisedBase(bases, base, on === base ? raise : 0, step)
    if (found.raised === 0) {
      return { text: own, raised: 0 }
    }
    const stricter = await files.read(found.id)
    if (stricter === null) {
      return 'gone'
    }
    const text = raisedText(own, stricter, list)
    return text === null ? { text: own, raised: 0 } : { text, raised: found.raised }
  }

  return {
    async load(): Promise<void> {
      kept = await steps.read()
    },
    entry,
    /** Of whoever the file in the game's folder was last made for. */
    lastEntry: (): StepOf => (kept.last && kept.of[kept.last.who]) || NEW_HERE,
    /** Another version of the same filter took the place of `from`: each goes on as far up as it was. */
    async rebase(from: string, to: string): Promise<void> {
      const other = <T extends HowClean>(one: T): T => (one.on === from ? { ...one, on: to } : one)
      const now = {
        ...kept,
        of: Object.fromEntries(
          Object.entries(kept.of).map(([who, one]) => [
            who,
            { ...other(one), before: one.before && other(one.before) }
          ])
        )
      }
      if (JSON.stringify(now) !== JSON.stringify(kept)) {
        await steps.write(now)
        kept = now
      }
    },
    under,
    isKnown: (): boolean => here !== null,
    /** Whether another character had things hidden, and this one is not it. */
    isAfterClean: (character: string | null): boolean =>
      character !== null &&
      kept.last !== null &&
      kept.last.who !== character &&
      (kept.of[kept.last.who]?.step ?? 0) > 0,
    /** Whose turn it is now. True when somebody new comes after one whose filter was clean. */
    see(who: HelpedPerson | null): boolean {
      const before = here?.who
      if (!who) {
        here = null
        return false
      }
      here = {
        ...whoIs(who),
        level: who.level,
        due: stepOfMoment(who.level, who.act ?? null)
      }
      if (before !== undefined && before !== here.who) {
        asked = null
      }
      const last = kept.last?.who
      return (
        last !== undefined &&
        last !== here.who &&
        entry().step === 0 &&
        (kept.of[last]?.step ?? 0) > 0
      )
    },
    /** After the file is written, so that a step never says what the file does not have. */
    async settle(next: StepOf = entry()): Promise<void> {
      if (here) {
        await keep({ ...next, level: here.level ?? next.level })
      }
    },
    move: (what: CleanMove, base: string, byAi: ByAi | null): StepOf | null =>
      here && moved(entry(), what, { base, due: here.due, at: clock(), byAi }),
    howToWrite(
      who: HelpedPerson,
      wanted: readonly Wanted[],
      bases: BaseList,
      now: StepOf
    ): HowToWrite {
      const { step, keep: always, level } = now
      return {
        keep: always,
        cleaning:
          step === 0
            ? null
            : {
                step,
                keep: always,
                level: who.level ?? level ?? 1,
                sought: soughtBases(who, wanted, bases)
              }
      }
    },
    /** The next step is due, and the person did not hear of it. */
    due(): FilterStep | null {
      const { step, asked: heard } = entry()
      const due = here?.due ?? null
      return due !== null && due > step && due > heard ? due : null
    },
    wait(what: FilterAsked | null): void {
      asked = what
    },
    waiting: (): FilterAsked | null => asked,
    later: (step: FilterStep): Promise<void> =>
      keep({ ...entry(), asked: step > entry().asked ? step : entry().asked }),
    fine: (): Promise<void> => keep({ ...entry(), cleanedAt: null }),
    /** How long the way back stays in sight; null when it does not. */
    freshFor(): number | null {
      const { cleanedAt, step } = entry()
      const left = cleanedAt === null ? 0 : cleanedAt + FRESH_MS - clock()
      // A clock put back would keep it for ever.
      return here && step > 0 && left > 0 && left <= FRESH_MS ? left : null
    },
    /** After the change is written: one that failed leaves the older file for the way back. */
    async keepFile(text: string | null): Promise<void> {
      if (text !== null && here) {
        await steps.keepBefore(text)
        kept = { ...kept, fileOf: here.who }
      }
    },
    /** Never the file of another character, which may hide more. */
    fileBefore: async (): Promise<string | null> =>
      here && kept.fileOf === here.who ? steps.readBefore() : null,
    state(
      choices: { readonly suggests: boolean; readonly byItself: boolean },
      isQuiet: boolean
    ): FilterCleaning {
      const { suggests, byItself } = choices
      if (!here) {
        return { ...NO_CLEANING, suggests, byItself }
      }
      const { step, keep: always, byAi } = entry()
      return {
        step,
        due: here.due,
        suggested: isQuiet && !asked && suggests && !byItself ? this.due() : null,
        keep: always,
        suggests,
        byItself,
        isFresh: this.freshFor() !== null,
        asked,
        byAi
      }
    },
    async forget(): Promise<void> {
      kept = NO_STEPS
      here = null
      asked = null
      await steps.forget()
    }
  }
}
