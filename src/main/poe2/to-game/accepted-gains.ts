import { STATS, type ItemSlot } from '../../../shared/poe2/highlight-targets'
import type { SwapCard, SwapPiece } from '../../../shared/poe2/swap'
import type { ToGameGain } from '../../../shared/poe2/to-game'

const MOST_GAINS = 2

/** What the accepted swaps are known to have been for. */
export type AcceptedGains = {
  readonly gem: (gem: string, skill: string) => readonly ToGameGain[] | undefined
  /** By the point's English name. */
  readonly points: Readonly<Record<string, readonly ToGameGain[]>>
  /** The places whose piece a swap changed: what the author wrote there was about another. */
  readonly slots: ReadonlySet<ItemSlot>
}

/** The numbers that got better, the biggest first. A swap may have been taken for something else, and
 *  then the app does not say what for. */
function gainsOf({ before, after }: SwapCard): readonly ToGameGain[] {
  const share = ({ before: was, after: is }: ToGameGain): number => (is - was) / Math.max(1, was)
  return STATS.flatMap((stat): ToGameGain[] => {
    const [was, is] = [before[stat], after[stat]]
    return typeof was === 'number' && typeof is === 'number' && Math.round(is) > Math.round(was)
      ? [{ stat, before: Math.round(was), after: Math.round(is) }]
      : []
  })
    .toSorted((a, b) => share(b) - share(a))
    .slice(0, MOST_GAINS)
}

/** `cards`: those of the build as it is, newest first. */
export function acceptedGains(cards: readonly SwapCard[]): AcceptedGains {
  const gems = new Map<string, readonly ToGameGain[]>()
  const points = new Map<string, readonly ToGameGain[]>()
  const slots = cards.flatMap((card) =>
    card.in.flatMap((piece) => {
      const slot = piece.slot ?? card.slot
      return (piece.kind ?? card.kind) === 'item' && slot ? [slot] : []
    })
  )
  const keyOf = (gem: string, skill: string): string => `${skill}\n${gem}`
  for (const card of cards) {
    const gains = gainsOf(card)
    if (gains.length === 0) {
      continue
    }
    const kindOf = ({ kind }: SwapPiece): string => kind ?? card.kind
    for (const piece of card.in) {
      const skill = piece.skill ?? card.skill?.name
      if (kindOf(piece) === 'support' && skill) {
        const key = keyOf(piece.name, skill)
        gems.set(key, gems.get(key) ?? gains)
      } else if (kindOf(piece) === 'point') {
        points.set(piece.name, points.get(piece.name) ?? gains)
      }
    }
  }
  return {
    gem: (gem, skill) => gems.get(keyOf(gem, skill)),
    points: Object.fromEntries(points),
    slots: new Set(slots)
  }
}
