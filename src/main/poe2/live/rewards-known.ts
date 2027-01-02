import {
  personRewards,
  type PersonRewards,
  type ToldOfPerson
} from '../../../shared/poe2/leveling/person-rewards'
import type { LiveState } from '../../../shared/poe2/live'
import { marksOfPerson, toldBy, whoseMarks, type MarksFile } from '../leveling/marks-by-person'
import type { Played } from './played'

/** The bonuses of who is in play. Reading what they marked takes a moment, and what the game tells is
 *  taken after it, so that it is of the same character as the level and the points. */
export type RewardsOf = (
  played: Pick<Played, 'kept' | 'who' | 'rival'>,
  /** Of another of their characters than the one in play. */
  other?: ToldOfPerson
) => Promise<() => PersonRewards>

export function rewardsKnown(
  state: () => Pick<LiveState, 'campaign' | 'character'>,
  /** Of a build, whichever one is on the screens. */
  marksOf: (build: string) => Promise<MarksFile | null> = async () => null
): RewardsOf {
  return async ({ kept, who, rival }, other) => {
    const file =
      kept &&
      (await marksOf(kept.id).catch((error: NodeJS.ErrnoException) => {
        console.error('[poe2] the marked bonuses were not read', error.code ?? error.name)
        return null
      }))
    return () => {
      const now = other ?? state()
      const told = toldBy(now, rival)
      const level = told.level ?? (who.is === 'build' ? who.character.level : null)
      const marks = marksOfPerson(file, whoseMarks({ who }), { ...told, level })
      return personRewards({ campaign: now.campaign, character: { level } }, marks)
    }
  }
}

/** Tells when the bonuses of who is in play are others than those told last. */
export function bonusesWatch(of: {
  readonly rewardsOf: RewardsOf
  readonly played: () => Promise<Played>
  readonly told: () => Promise<unknown>
}): () => void {
  let last: string | null = null
  const look = async (): Promise<void> => {
    const now = JSON.stringify((await of.rewardsOf(await of.played()))())
    if (now !== last) {
      last = now
      await of.told()
    }
  }
  return () =>
    void look().catch((error: NodeJS.ErrnoException) =>
      console.error('[poe2] the marked bonuses were not read', error.code ?? error.name)
    )
}
