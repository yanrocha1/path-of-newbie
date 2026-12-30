import { givenBy } from '../../../shared/poe2/copied-item/item-gives'
import {
  missingWith,
  NOTHING,
  RESISTANCES,
  runesFor,
  solveSet,
  tally,
  type Need,
  type RunePut,
  type SetOffer,
  type SetProblem,
  type ShopPlace,
  type Tally
} from '../../../shared/poe2/shopping'
import type { TradeAd } from '../../../shared/poe2/trade-tools'
import type { RuneUse } from '../build-tools/engine-effects'

const GIVEN_AS = { strength: 'str', dexterity: 'dex', intelligence: 'int' } as const
const linesOf = ({ lines }: Pick<TradeAd, 'lines'>): readonly string[] =>
  lines.flatMap(({ text }) => text.split('\n'))
const shownIn = ({ shows }: Pick<TradeAd, 'shows'>, name: string): number =>
  Number(shows.find((line) => line.startsWith(`${name}: `))?.slice(name.length + 2)) || 0

const tallyOf = (lines: readonly string[]): Tally => {
  const given = new Map(givenBy(lines).map(({ what, amount }) => [what, amount ?? 0]))
  return tally((need) => given.get(isAttribute(need) ? GIVEN_AS[need] : need) ?? 0)
}
const isAttribute = (need: Need): need is keyof typeof GIVEN_AS => Object.hasOwn(GIVEN_AS, need)

/** A rough order, only to choose which few the engine measures: the engine has the last word. */
function strengthOf(ad: TradeAd, isChaosImmune: boolean): number {
  const given = new Map(givenBy(linesOf(ad)).map(({ what, amount }) => [what, amount ?? 0]))
  const of = (what: 'life' | 'shield' | 'chaos' | 'moveSpeed'): number => given.get(what) ?? 0
  const shield = shownIn(ad, 'Energy Shield') || of('shield')
  return of('life') + shield + (isChaosImmune ? 0 : of('chaos')) + 2 * of('moveSpeed')
}

/** What was found for each place, as the count needs it. What has no price in the money of the list, or
 *  asks for a higher level, is left out. */
export function offersFrom(
  found: ReadonlyMap<ShopPlace, readonly TradeAd[]>,
  level: number,
  costOf: (ad: TradeAd) => number | null,
  isChaosImmune = false
): readonly SetOffer[] {
  return [...found].flatMap(([place, ads]) => {
    const usable = ads.flatMap((ad) => {
      const cost = costOf(ad)
      return cost === null || (ad.requires.level ?? 0) > level
        ? []
        : [{ ad, cost, raw: strengthOf(ad, isChaosImmune) }]
    })
    const most = Math.max(1, ...usable.map(({ raw }) => raw))
    return usable.map(({ ad, cost, raw }) => {
      const gives = tallyOf(linesOf(ad))
      const { str = 0, dex = 0, int = 0 } = ad.requires
      return {
        id: ad.id,
        place,
        gives: { ...gives, spirit: gives.spirit + shownIn(ad, 'Spirit') },
        asks: { ...NOTHING, strength: str, dexterity: dex, intelligence: int },
        cost,
        strength: raw / most
      }
    })
  })
}

const STEP = 5
const FURTHEST = 60

/** The runes that would let a set close, when none does without them. */
export function runesThatHelp(
  problem: SetProblem,
  sockets: Parameters<typeof runesFor>[1],
  runes: readonly RuneUse[],
  level: number
): readonly RunePut[] | null {
  const usable = runes
    .filter(({ place }) => place === 'armour')
    .map(({ name, level: asked, lines }) => ({ name, level: asked, gives: tallyOf(lines) }))
  // The nearest to closing: with a little less asked of all three, some set does.
  for (let less = STEP; less <= FURTHEST; less += STEP) {
    const asks = tally(
      (need) => problem.asks[need] - (RESISTANCES.some((one) => one === need) ? less : 0)
    )
    const [near] = solveSet({ ...problem, asks })
    if (near) {
      return runesFor(missingWith(problem, near.chosen), sockets, usable, level)
    }
  }
  return null
}
