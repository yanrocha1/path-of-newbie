import { withMatched, type Matched } from '../../../shared/poe2/leveling/match-game'
import { bonusStep, type LevelingMarks } from '../../../shared/poe2/leveling/leveling-saved'
import type { LiveState } from '../../../shared/poe2/live'
import type { Played } from '../live/played'
import type { LevelingFiles } from './leveling-files'
import { marksOfPerson, toldBy, whoseMarks, withMarksOf } from './marks-by-person'

const OF_BONUS = bonusStep('')
const ofBonuses = <T>(all: Readonly<Record<string, T>>): Record<string, T> =>
  Object.fromEntries(Object.entries(all).filter(([step]) => step.startsWith(OF_BONUS)))

/** What is marked here comes first: only what it does not say comes from the other build. */
const withBonusesOf = (marks: LevelingMarks, from: LevelingMarks): LevelingMarks => ({
  ...marks,
  steps: { ...ofBonuses(from.steps), ...marks.steps },
  options: { ...ofBonuses(from.options), ...marks.options },
  ...(from.matched && { matched: from.matched })
})

/** The bonuses found in the numbers of the game, kept with the marks of the character in the build they
 *  play. They are of the character: another build of theirs takes them along. */
export function matchedBonuses(of: {
  readonly marks: LevelingFiles['marks']
  readonly folderOf: (build: string) => string
  readonly played: () => Promise<Played>
  readonly state: () => LiveState
  readonly builds: () => Promise<readonly { readonly id: string }[]>
}) {
  const { marks, folderOf, played, state, builds } = of
  return {
    /** False while it is not known which build they play. */
    keep: async (found: Matched): Promise<boolean> => {
      const now = await played()
      if (!now.kept) {
        return false
      }
      await marks.change(folderOf(now.kept.id), (file) =>
        withMarksOf(file, whoseMarks(now), toldBy(state(), now.rival), (mine) =>
          withMatched(mine, found)
        )
      )
      return true
    },
    /** True when the build they play now had none of theirs and took those of another. */
    carry: async (): Promise<boolean> => {
      const now = await played()
      const whose = whoseMarks(now)
      const { kept } = now
      if (!kept || whose === null) {
        return false
      }
      const told = toldBy(state(), now.rival)
      const mine = marksOfPerson(await marks.read(folderOf(kept.id)), whose, told)
      if (mine?.matched) {
        return false
      }
      for (const { id } of (await builds()).filter((one) => one.id !== kept.id)) {
        // Another build that does not open is no reason to leave the rest unread.
        const file = await marks.read(folderOf(id)).catch(() => null)
        const from = file?.whose === whose ? file : file?.others?.[whose]
        if (from?.matched) {
          await marks.change(folderOf(kept.id), (here) =>
            withMarksOf(here, whose, told, (marksNow) => withBonusesOf(marksNow, from))
          )
          return true
        }
      }
      return false
    }
  }
}
