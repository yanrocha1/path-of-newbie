import { CAMPAIGN } from './campaign-table'
import type { MatchedNumber } from './leveling-saved'
import { CHOICES, type PersonRewards } from './person-rewards'

/** What the numbers read in the game say of some bonuses: the option taken, or whether they have it. */
export type FoundBonuses = Readonly<Record<string, string | boolean>>
/** What was marked of them before: by the person's own hand or written by the game, and by matching. */
export type SaidBonuses = { readonly byHand: FoundBonuses; readonly byMatch: FoundBonuses }

/** One set of bonuses that could be theirs. */
export type Way = {
  readonly bonuses: FoundBonuses
  /** Explained by what the app knows with those bonuses. */
  readonly fits: readonly MatchedNumber[]
  /** No bonus makes up the difference: it is of a piece or a jewel. */
  readonly unfit: readonly MatchedNumber[]
}

export type MatchOption = {
  readonly key: string
  /** What tells it from the others; null is none of them: what they marked stays, or they lack none. */
  readonly bonuses: FoundBonuses | null
}
/** What only the person can say, before anything is kept. */
export type MatchQuestion = {
  /** `marked`: the game only matches with something they marked changed. `missed`: only if they lack a
   *  bonus that is of everybody. `which`: more than one fits. */
  readonly why: 'marked' | 'missed' | 'which'
  readonly options: readonly MatchOption[]
}

export const rewardOf = (id: string) => CAMPAIGN.rewards.find((one) => one.id === id)!
export const hasOf = ({ has }: PersonRewards, id: string): boolean =>
  has.some(({ node }) => node === rewardOf(id).node)
export const gaveOf = (known: PersonRewards, id: string, option: string): boolean =>
  known.has.some(({ effectId }) => effectId === CHOICES[`${id}/${option}`]!.effectId)

/** Of those that let one choose, the option a number of the person tells. */
export const CHOSEN_BY_NUMBER: Readonly<Record<string, string>> = {
  'a4-tat-fogo': 'fire',
  'a4-tat-frio': 'cold',
  'a4-tat-raio': 'lightning',
  'a4-licao': 'one-defence'
}

const hasChoice = (id: string): boolean => rewardOf(id).options.length > 0
/** Everybody past its act has it. */
const isOfAll = (id: string): boolean => !hasChoice(id) && rewardOf(id).level !== null

const isAsKnown = (known: PersonRewards, id: string, found: string | boolean): boolean =>
  typeof found === 'string'
    ? gaveOf(known, id, found)
    : found
      ? hasOf(known, id)
      : !hasOf(known, id)

/** Another thing than what was said of it. A choice marked as taken with no option lets any be it. */
function isAgainst(said: FoundBonuses, id: string, found: string | boolean): boolean {
  const before = said[id]
  return before === undefined || (before === true && hasChoice(id))
    ? false
    : before === false
      ? found !== false
      : found !== before
}

const keyOf = (part: string, { bonuses, unfit }: Way): string =>
  JSON.stringify([part, Object.entries(bonuses).toSorted(([a], [b]) => a.localeCompare(b)), unfit])

/** Those with the least of it. */
function least<T>(all: readonly T[], of: (one: T) => number): readonly T[] {
  const low = Math.min(...all.map(of))
  return all.filter((one) => of(one) === low)
}

/** The way to go, or what to ask when only the person knows: the likeliest is never taken for theirs.
 *  What they marked only changes if they say so. `picks` are the keys of their answers. */
export function decide(
  part: string,
  ways: readonly Way[],
  {
    known,
    said,
    picks
  }: {
    readonly known: PersonRewards
    readonly said: SaidBonuses
    readonly picks: readonly string[]
  }
): Way | MatchQuestion {
  const count = ({ bonuses }: Way, isIt: (id: string, found: string | boolean) => boolean) =>
    Object.entries(bonuses).filter(([id, found]) => isIt(id, found)).length
  const against = (id: string, found: string | boolean): boolean =>
    isAgainst(said.byHand, id, found) && !isAsKnown(known, id, found)
  const isChanged = (way: Way): boolean => count(way, against) > 0
  /** One the app counts for everybody would go, and nobody said that they lack it. */
  const isMissed = (id: string, found: string | boolean): boolean =>
    found === false && isOfAll(id) && !isAsKnown(known, id, found) && said.byHand[id] !== true
  const missed = (way: Way): number => count(way, isMissed)
  const again = (way: Way): number => count(way, (id, found) => isAgainst(said.byMatch, id, found))
  const unfit = (way: Way): number => way.unfit.length

  const lacksNone = JSON.stringify([part, 'lacks-none'])
  const open = picks.includes(lacksNone) ? ways.filter((way) => missed(way) === 0) : ways
  const likely = least(least(open, unfit), missed)
  if (missed(likely[0]!) > 0) {
    const calm = likely.filter((way) => !isChanged(way))
    const lacking = calm.length > 0 ? calm : least(likely, (way) => count(way, against))
    return (
      lacking.find((way) => picks.includes(keyOf(part, way))) ?? {
        why: 'missed',
        options: [
          ...lacking.map((way) => ({
            key: keyOf(part, way),
            bonuses: Object.fromEntries(
              Object.entries(way.bonuses).filter(([id, found]) => !isAsKnown(known, id, found))
            )
          })),
          { key: lacksNone, bonuses: null }
        ]
      }
    )
  }
  const isAsked = likely.every(isChanged)
  const keep = JSON.stringify([part, 'keep'])
  const isKept = isAsked && picks.includes(keep)
  const loud = isAsked
    ? least(
        least(likely, (way) => count(way, against)),
        again
      )
    : []
  if (isAsked && !isKept) {
    const picked = loud.find((way) => picks.includes(keyOf(part, way)))
    return (
      picked ?? {
        why: 'marked',
        options: [
          ...loud.map((way) => ({
            key: keyOf(part, way),
            bonuses: Object.fromEntries(
              Object.entries(way.bonuses).filter(([id, found]) => against(id, found))
            )
          })),
          { key: keep, bonuses: null }
        ]
      }
    )
  }
  const quiet = (isKept ? open : likely).filter((way) => !isChanged(way))
  // The same one without what goes against their marks.
  const isPartOf = ({ bonuses }: Way): boolean =>
    Object.entries(bonuses).every(([id, found]) => loud[0]!.bonuses[id] === found)
  const best = isKept ? least(quiet.filter(isPartOf), unfit).slice(0, 1) : least(quiet, again)
  const same = best.find((way) => count(way, (id, found) => !isAsKnown(known, id, found)) === 0)
  const sure = best.length === 1 || best[0]!.fits.length === 0 ? best[0] : same
  const picked = sure ?? best.find((way) => picks.includes(keyOf(part, way)))
  if (picked) {
    return picked
  }
  const ids = new Set(best.flatMap(({ bonuses }) => Object.keys(bonuses)))
  const differ = [...ids].filter((id) =>
    best.some(({ bonuses }) => bonuses[id] !== best[0]!.bonuses[id])
  )
  return {
    why: 'which',
    options: best.map((way) => ({
      key: keyOf(part, way),
      bonuses: Object.fromEntries(
        differ.flatMap((id) => (way.bonuses[id] === undefined ? [] : [[id, way.bonuses[id]]]))
      )
    }))
  }
}
export const isQuestion = (one: Way | MatchQuestion): one is MatchQuestion => 'why' in one

/** Every choice of some of these. */
export const someOf = <T>(all: readonly T[]): readonly (readonly T[])[] =>
  Array.from({ length: 2 ** all.length }, (_, way) => all.filter((_one, at) => way & (1 << at)))
