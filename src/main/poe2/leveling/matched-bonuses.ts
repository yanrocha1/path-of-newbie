import {
  saidBonuses,
  withMatched,
  type Matched,
  type SaidBonuses
} from '../../../shared/poe2/leveling/match-game'
import {
  bonusStep,
  NO_MARKS,
  withRestTaken,
  type LevelingMarks
} from '../../../shared/poe2/leveling/leveling-saved'
import type { LiveState } from '../../../shared/poe2/live'
import type { Played } from '../live/played'
import type { LevelingFiles } from './leveling-files'
import { marksOfPerson, toldBy, whoseMarks, withMarksOf, type MarksFile } from './marks-by-person'

const OF_BONUS = bonusStep('')
const only = <T>(
  all: Readonly<Record<string, T>>,
  isIt: (step: string) => boolean
): Record<string, T> => Object.fromEntries(Object.entries(all).filter(([step]) => isIt(step)))

/** The newest answer, over an older one. What was marked by hand here stays. */
function withNewest(marks: LevelingMarks, from: LevelingMarks): LevelingMarks {
  const isOld = (step: string): boolean => marks.byMatch?.includes(step) === true
  const steps = only(marks.steps, (step) => !isOld(step))
  const isBonus = (step: string): boolean => step.startsWith(OF_BONUS) && steps[step] === undefined
  const { byMatch, matched, matchedAt } = from
  return {
    ...marks,
    steps: { ...only(from.steps, isBonus), ...steps },
    options: { ...only(from.options, isBonus), ...only(marks.options, (step) => !isOld(step)) },
    ...(byMatch && { byMatch: byMatch.filter(isBonus) }),
    ...(matched && { matched }),
    ...(matchedAt !== undefined && { matchedAt })
  }
}

const ofPerson = (file: MarksFile | null, whose: string): LevelingMarks | null | undefined =>
  file?.whose === whose ? file : file?.others?.[whose]

/** The bonuses found in the numbers of the game, kept with the marks of the character. They are of the
 *  character: every build of theirs has the newest answer. */
export function matchedBonuses(of: {
  readonly marks: LevelingFiles['marks']
  readonly folderOf: (build: string) => string
  readonly played: () => Promise<Played>
  readonly state: () => LiveState
  readonly builds: () => Promise<readonly { readonly id: string }[]>
}) {
  const { marks, folderOf, played, state, builds } = of
  const now = async () => {
    const one = await played()
    return { kept: one.kept, whose: whoseMarks(one), told: toldBy(state(), one.rival) }
  }
  /** What this character marked in the other builds. One that does not open is no reason to leave the
   *  rest unread. */
  async function elsewhere(whose: string, kept: string) {
    const all = (await builds()).filter(({ id }) => id !== kept)
    const read = await Promise.all(
      all.map(async ({ id }) => {
        const file = await marks.read(folderOf(id)).catch(() => null)
        return { folder: folderOf(id), marks: ofPerson(file, whose) }
      })
    )
    return read.flatMap(({ folder, marks: mine }) => (mine ? [{ folder, marks: mine }] : []))
  }
  /** False while it is not known which build they play. */
  async function changeAll(
    alterAt: (level: number | null) => (mine: LevelingMarks) => LevelingMarks
  ): Promise<boolean> {
    const { kept, whose, told } = await now()
    if (!kept) {
      return false
    }
    const alter = alterAt(told.level)
    await marks.change(folderOf(kept.id), (file) => withMarksOf(file, whose, told, alter))
    for (const { folder } of whose === null ? [] : await elsewhere(whose, kept.id)) {
      await marks
        .change(folder, (file) => withMarksOf(file, whose, told, alter))
        .catch((error: NodeJS.ErrnoException) =>
          // It takes the newest one when it is played.
          console.error('[poe2] another build did not get the bonuses', error.code ?? error.name)
        )
    }
    return true
  }
  return {
    /** What they said of each bonus, in this build and then in the others. */
    said: async (): Promise<SaidBonuses> => {
      const { kept, whose, told } = await now()
      if (!kept) {
        return saidBonuses(NO_MARKS)
      }
      const here = marksOfPerson(await marks.read(folderOf(kept.id)), whose, told)
      const others = whose === null ? [] : await elsewhere(whose, kept.id)
      const all = [...others.map((one) => one.marks), here ?? NO_MARKS].map(saidBonuses)
      return {
        byHand: Object.assign({}, ...all.map(({ byHand }) => byHand)),
        byMatch: all.at(-1)!.byMatch
      }
    },
    keep: (found: Matched): Promise<boolean> => {
      const at = Date.now()
      return changeAll((level) => (mine) => withMatched(mine, found, { level, at }))
    },
    /** They have all that comes after the campaign. */
    tookRest: (): Promise<boolean> => changeAll(() => withRestTaken),
    /** True when the build they play now took a newer answer, given in another. */
    carry: async (): Promise<boolean> => {
      const { kept, whose, told } = await now()
      if (!kept || whose === null) {
        return false
      }
      const mine = marksOfPerson(await marks.read(folderOf(kept.id)), whose, told)
      const at = (one: LevelingMarks | null): number => one?.matchedAt ?? -1
      const [newest] = (await elsewhere(whose, kept.id))
        .map((one) => one.marks)
        .toSorted((a, b) => at(b) - at(a))
      if (!newest || at(newest) <= at(mine)) {
        return false
      }
      await marks.change(folderOf(kept.id), (here) =>
        withMarksOf(here, whose, told, (marksNow) => withNewest(marksNow, newest))
      )
      return true
    }
  }
}
