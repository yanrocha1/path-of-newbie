import type { LiveMemory } from './live-memory'
import type { LiveDesk } from './live-desk-type'
import type { PassivePoints } from './passive-points'
import type { Rebuilt } from './rebuilt'
import { toldCampaign, toldPoints, vouchedAt } from './shown-character'

/** What the log tells of any of their characters, in play or not. */
export const toldOfAny = (
  now: () => {
    readonly rebuilt: Rebuilt | null
    readonly points: PassivePoints | null
    readonly signs: LiveMemory['signs']
  }
): Pick<LiveDesk, 'pointsOf' | 'campaignOf' | 'vouchedAt'> => ({
  pointsOf: (character) => {
    const { rebuilt, points } = now()
    return points && toldPoints(rebuilt, points, character)
  },
  campaignOf: (character) => {
    const { rebuilt, signs } = now()
    return toldCampaign(rebuilt, signs, character)
  },
  vouchedAt: (character) => vouchedAt(now().rebuilt, character)
})
